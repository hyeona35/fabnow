import assert from "node:assert/strict";
import { describe, it, beforeEach, afterEach } from "node:test";
import { GET } from "@/app/api/fabnow/route";
import {
  FALLBACK_TTL_SECONDS,
  MAX_FEED_RESPONSE_BYTES,
  MAX_QUOTE_RESPONSE_BYTES,
  REFRESH_COOLDOWN_SECONDS,
  TTL_SECONDS,
  fetchLiveFabnowTelemetryWithMeta,
  fetchTextWithTimeout,
  resetLiveFeedCacheForTests,
} from "@/lib/server/liveFeed";
import type { FabnowLivePayload } from "@/lib/live/types";

const EXPECTED_UPSTREAM_FANOUT = 15; // 11 PUBLIC_TICKERS + 4 RSS/Atom feeds

const SAMPLE_YAHOO_JSON = JSON.stringify({
  chart: {
    result: [
      {
        meta: {
          currency: "USD",
          regularMarketPrice: 205.5,
          chartPreviousClose: 200.0,
          regularMarketTime: 1730000000,
        },
        indicators: {
          quote: [{ close: [190.0, 200.0, 205.5] }],
        },
      },
    ],
  },
});

const SAMPLE_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>TSMC expands CoWoS and HBM4 advanced packaging capacity</title>
      <link>https://example.com/news/tsmc-cowos-hbm4</link>
      <pubDate>Tue, 15 Dec 2026 08:00:00 GMT</pubDate>
      <source>Semiconductor Daily</source>
    </item>
  </channel>
</rss>`;

function makeLiveFetchMock(counter: { count: number }, delayMs = 0): typeof fetch {
  return async (input: string | URL | Request): Promise<Response> => {
    counter.count += 1;
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("finance.yahoo.com/v8/finance/chart/")) {
      return new Response(SAMPLE_YAHOO_JSON, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(SAMPLE_RSS_XML, {
      status: 200,
      headers: { "content-type": "application/xml" },
    });
  };
}

describe("fabnow liveFeed cache, cooldown, coalescing, and limits", () => {
  const originalFetch = globalThis.fetch;
  const originalDateNow = Date.now;

  beforeEach(() => {
    resetLiveFeedCacheForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Date.now = originalDateNow;
    resetLiveFeedCacheForTests();
  });

  it("reuses cached payload within cooldown on consecutive ?refresh=1 calls and avoids Cache-Control: no-store", async () => {
    let now = 1_765_800_000_000;
    Date.now = () => now;

    const counter = { count: 0 };
    globalThis.fetch = makeLiveFetchMock(counter);

    const res1 = await GET(new Request("http://127.0.0.1:3000/api/fabnow?refresh=1"));
    const body1 = (await res1.json()) as FabnowLivePayload;

    assert.equal(res1.status, 200);
    assert.equal(counter.count, EXPECTED_UPSTREAM_FANOUT);
    assert.equal(res1.headers.get("X-Fabnow-Cache"), "MISS");
    assert.equal(
      res1.headers.get("Cache-Control"),
      `public, s-maxage=${REFRESH_COOLDOWN_SECONDS}`
    );
    assert.equal(body1.quotesStatus, "live");
    assert.equal(body1.newsStatus, "live");

    // Advance 5 seconds (still inside 30s cooldown)
    now += 5_000;

    const res2 = await GET(new Request("http://127.0.0.1:3000/api/fabnow?refresh=1"));
    const body2 = (await res2.json()) as FabnowLivePayload;

    assert.equal(res2.status, 200);
    assert.equal(counter.count, EXPECTED_UPSTREAM_FANOUT, "second request must trigger 0 additional upstream fetches");
    assert.equal(body2.syncedAt, body1.syncedAt, "second request must reuse cached syncedAt");
    assert.equal(res2.headers.get("X-Fabnow-Cache"), "COOLDOWN");
    assert.notEqual(res2.headers.get("Cache-Control"), "no-store");
    assert.equal(
      res2.headers.get("Cache-Control"),
      `public, s-maxage=${REFRESH_COOLDOWN_SECONDS - 5}`
    );

    // Advance past the 30s cooldown window
    now += 26_000;

    const res3 = await GET(new Request("http://127.0.0.1:3000/api/fabnow?refresh=1"));
    const body3 = (await res3.json()) as FabnowLivePayload;

    assert.equal(res3.status, 200);
    assert.equal(counter.count, EXPECTED_UPSTREAM_FANOUT * 2);
    assert.equal(res3.headers.get("X-Fabnow-Cache"), "MISS");
    assert.notEqual(body3.syncedAt, body1.syncedAt);
  });

  it("coalesces concurrent ?refresh=1 requests via singleflight into one upstream fan-out", async () => {
    const counter = { count: 0 };
    globalThis.fetch = makeLiveFetchMock(counter, 40);

    const [res1, res2, res3] = await Promise.all([
      GET(new Request("http://127.0.0.1:3000/api/fabnow?refresh=1")),
      GET(new Request("http://127.0.0.1:3000/api/fabnow?refresh=1")),
      GET(new Request("http://127.0.0.1:3000/api/fabnow")),
    ]);

    const [body1, body2, body3] = (await Promise.all([
      res1.json(),
      res2.json(),
      res3.json(),
    ])) as FabnowLivePayload[];

    assert.equal(counter.count, EXPECTED_UPSTREAM_FANOUT);
    assert.equal(body2.syncedAt, body1.syncedAt);
    assert.equal(body3.syncedAt, body1.syncedAt);

    const statuses = [
      res1.headers.get("X-Fabnow-Cache"),
      res2.headers.get("X-Fabnow-Cache"),
      res3.headers.get("X-Fabnow-Cache"),
    ];
    assert.equal(statuses.filter((s) => s === "MISS").length, 1);
    assert.equal(statuses.filter((s) => s === "COALESCED").length, 2);
  });

  it("caches normal live payloads for TTL_SECONDS and uses short negative-cache TTL for all-fallback payloads", async () => {
    let now = 1_765_800_000_000;
    Date.now = () => now;

    // 1) All-fallback outage scenario
    let fetchCount = 0;
    globalThis.fetch = async (): Promise<Response> => {
      fetchCount += 1;
      return new Response("upstream unavailable", { status: 503 });
    };

    const resFail1 = await GET(new Request("http://127.0.0.1:3000/api/fabnow"));
    const bodyFail1 = (await resFail1.json()) as FabnowLivePayload;
    assert.equal(bodyFail1.quotesStatus, "fallback");
    assert.equal(bodyFail1.newsStatus, "fallback");
    assert.equal(fetchCount, EXPECTED_UPSTREAM_FANOUT);
    assert.equal(
      resFail1.headers.get("Cache-Control"),
      `public, s-maxage=${FALLBACK_TTL_SECONDS}`
    );

    // Within FALLBACK_TTL_SECONDS: still served from short negative cache
    now += (FALLBACK_TTL_SECONDS - 5) * 1000;
    const resFail2 = await GET(new Request("http://127.0.0.1:3000/api/fabnow"));
    assert.equal(fetchCount, EXPECTED_UPSTREAM_FANOUT);
    assert.equal(resFail2.headers.get("X-Fabnow-Cache"), "HIT");

    // Past FALLBACK_TTL_SECONDS (well before 300s): recovers immediately when upstream is back
    now += 6_000;
    const liveCounter = { count: 0 };
    globalThis.fetch = makeLiveFetchMock(liveCounter);

    const resRecovered = await GET(new Request("http://127.0.0.1:3000/api/fabnow"));
    const bodyRecovered = (await resRecovered.json()) as FabnowLivePayload;
    assert.equal(liveCounter.count, EXPECTED_UPSTREAM_FANOUT);
    assert.equal(bodyRecovered.quotesStatus, "live");
    assert.equal(
      resRecovered.headers.get("Cache-Control"),
      `public, s-maxage=${TTL_SECONDS}, stale-while-revalidate=60`
    );
  });

  it("aborts oversized quote JSON and RSS/Atom XML responses before parsing", async () => {
    let abortedSignals = 0;
    let streamCancelled = 0;

    globalThis.fetch = async (
      input: string | URL | Request,
      init?: RequestInit
    ): Promise<Response> => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      init?.signal?.addEventListener("abort", () => {
        abortedSignals += 1;
      });

      // Return oversized chunked stream without Content-Length for quotes (> 512 KiB)
      if (url.includes("finance.yahoo.com/v8/finance/chart/")) {
        const chunkSize = 128 * 1024;
        const totalChunks = Math.ceil(MAX_QUOTE_RESPONSE_BYTES / chunkSize) + 2;
        let sent = 0;
        const stream = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (sent >= totalChunks) {
              controller.close();
              return;
            }
            sent += 1;
            controller.enqueue(new Uint8Array(chunkSize).fill(65));
          },
          cancel() {
            streamCancelled += 1;
          },
        });
        return new Response(stream, { status: 200 });
      }

      // Return oversized Content-Length for RSS/Atom feeds (> 1 MiB)
      return new Response("x", {
        status: 200,
        headers: {
          "content-length": String(MAX_FEED_RESPONSE_BYTES + 1024),
        },
      });
    };

    const result = await fetchLiveFabnowTelemetryWithMeta({ forceRefresh: true });

    assert.equal(result.payload.quotesStatus, "fallback");
    assert.equal(result.payload.newsStatus, "fallback");
    assert.equal(result.payload.liveStats.liveQuotesCount, 0);
    assert.equal(result.payload.liveStats.liveHeadlinesCount, 0);
    assert.equal(abortedSignals, EXPECTED_UPSTREAM_FANOUT);
    assert.ok(streamCancelled > 0, "oversized chunked stream should be cancelled");
  });

  it("keeps AbortController timeout active while reading response body", async () => {
    let signalAborted = false;

    globalThis.fetch = async (
      _input: string | URL | Request,
      init?: RequestInit
    ): Promise<Response> => {
      const signal = init?.signal;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("partial-"));
          signal?.addEventListener("abort", () => {
            signalAborted = true;
            controller.error(new DOMException("Aborted", "AbortError"));
          });
        },
      });
      return new Response(stream, { status: 200 });
    };

    await assert.rejects(
      () => fetchTextWithTimeout("https://example.com/slow-body", {}, 1024, 50),
      /AbortError|Aborted/i
    );
    assert.equal(signalAborted, true);
  });
});
