import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { resolveLlmConfig } from "@/lib/genie-agent";
import { getTimeOfDayContext } from "@/lib/guardrails";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const rCount = await db.execute(sql`SELECT COUNT(*)::int AS cnt FROM restaurants`);
    const dCount = await db.execute(sql`SELECT COUNT(*)::int AS cnt FROM dishes`);
    const getCnt = (res: unknown) => {
      const arr = Array.isArray(res)
        ? (res as { cnt: number | string }[])
        : ((res as { rows?: { cnt: number | string }[] }).rows ?? []);
      return Number(arr[0]?.cnt ?? 0);
    };
    const restaurants = getCnt(rCount);
    const dishes = getCnt(dCount);
    const llm = resolveLlmConfig();
    return NextResponse.json({
      status: "ok",
      database: process.env.DATABASE_URL ? "postgres" : "local-pglite",
      catalog: { restaurants, dishes },
      mcpEndpoint: "/mcp",
      evalTokenEndpoint: "/api/eval/token",
      llmConfigured: Boolean(llm),
      llmProvider: llm ? `${llm.provider}/${llm.model}` : null,
      timeOfDay: getTimeOfDayContext(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
