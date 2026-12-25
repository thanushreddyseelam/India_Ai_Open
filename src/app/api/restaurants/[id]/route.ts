import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await authenticateRequest(req);
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const num = (k: string) => {
      const v = searchParams.get(k);
      if (v === null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const menu = await getMenu(user, id, {
      safeOnly: searchParams.get("safe_only") === "true",
      query: searchParams.get("query") ?? searchParams.get("q") ?? undefined,
      maxPrice: num("max_price"),
      spiceMin: num("spice_min"),
      spiceMax: num("spice_max"),
    });

    return NextResponse.json(menu);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
