import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";
import type { Diet } from "@/lib/constants";

export async function GET(req: Request) {
  try {
    const user = await authenticateRequest(req);
    const { searchParams } = new URL(req.url);

    const num = (k: string) => {
      const v = searchParams.get(k);
      if (v === null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const dietRaw = searchParams.get("diet");
    const diet =
      dietRaw === "veg" || dietRaw === "jain" || dietRaw === "eggetarian" || dietRaw === "nonveg"
        ? (dietRaw as Diet)
        : undefined;

    const allergensRaw = searchParams.get("exclude_allergens");
    const excludeAllergens = allergensRaw
      ? allergensRaw.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const sortRaw = searchParams.get("sort");
    const sort =
      sortRaw === "eta" || sortRaw === "price" || sortRaw === "distance" || sortRaw === "rating"
        ? sortRaw
        : "rating";

    const result = await searchRestaurants(user, {
      city: searchParams.get("city")?.trim() || undefined,
      cuisine: searchParams.get("cuisine") ?? undefined,
      query: searchParams.get("query") ?? searchParams.get("q") ?? undefined,
      diet,
      excludeAllergens,
      maxPrice: num("max_price"),
      minRating: num("min_rating"),
      maxEta: num("max_eta"),
      spiceMin: num("spice_min"),
      spiceMax: num("spice_max"),
      openOnly: searchParams.get("open_only") === "true",
      sort,
      limit: num("limit") ?? 60,
      applyUserSafety: searchParams.get("apply_safety") !== "false",
    });

    return NextResponse.json(result);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
