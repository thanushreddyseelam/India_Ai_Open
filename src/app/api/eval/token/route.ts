import { NextResponse } from "next/server";
import { z } from "zod";
import { createEvalUser } from "@/lib/auth";
import { formatErrorResponse } from "@/lib/errors";
import type { Diet } from "@/lib/constants";

function normalizeDiet(raw: string): Diet | null {
  const s = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (s === "veg" || s === "vegetarian") return "veg";
  if (s === "jain") return "jain";
  if (s === "eggetarian" || s === "egg" || s === "eggiterian") return "eggetarian";
  if (s === "nonveg" || s === "nonvegetarian") return "nonveg";
  return null;
}

const EvalTokenSchema = z.object({
  diet: z.string().min(1),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default("Bengaluru"),
  budget: z.number().finite().positive().optional().default(500),
  address: z.string().optional(),
  name: z.string().optional(),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = EvalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const diet = normalizeDiet(parsed.data.diet);
    if (!diet) {
      return NextResponse.json(
        {
          error: 'Invalid diet. Expected one of: "veg", "jain", "eggetarian", "nonveg".',
          code: "INVALID_DIET",
        },
        { status: 400 }
      );
    }

    const { user, token } = await createEvalUser({
      ...parsed.data,
      diet,
    });

    return NextResponse.json(
      {
        token,
        userId: user.id,
        profile: {
          diet: user.diet,
          allergens: user.allergens,
          city: user.city,
          address: user.address,
          budget: user.budget,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
