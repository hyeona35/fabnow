import { NextResponse } from "next/server";
import { fetchLiveFabnowTelemetryWithMeta } from "@/lib/server/liveFeed";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  const {
    payload,
    cacheStatus,
    isAllFallback,
    remainingTtlSeconds,
    cooldownRemainingSeconds,
  } = await fetchLiveFabnowTelemetryWithMeta({ forceRefresh });

  const cacheControl = forceRefresh
    ? `public, s-maxage=${cooldownRemainingSeconds}`
    : isAllFallback
    ? `public, s-maxage=${remainingTtlSeconds}`
    : `public, s-maxage=${remainingTtlSeconds}, stale-while-revalidate=60`;

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": cacheControl,
      "X-Fabnow-Cache": cacheStatus.toUpperCase(),
    },
  });
}
