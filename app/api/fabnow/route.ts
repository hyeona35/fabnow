import { after, NextResponse } from "next/server";
import {
  FABNOW_CACHE_CONTROL,
  fetchLiveFabnowTelemetry,
} from "@/lib/server/liveFeed";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  const payload = await fetchLiveFabnowTelemetry({
    forceRefresh,
    cacheKeyUrl: request.url,
    waitUntil: (promise) => {
      after(promise);
    },
  });

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": forceRefresh ? "no-store" : FABNOW_CACHE_CONTROL,
    },
  });
}
