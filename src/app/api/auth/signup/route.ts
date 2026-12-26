import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, hashPassword, setSessionCookie, toSafeUser } from "@/lib/auth";
import { formatErrorResponse } from "@/lib/errors";
import { normalizeAllergens, normalizeCity } from "@/lib/guardrails";

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().min(1).max(80),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default("Bengaluru"),
  address: z.string().optional(),
  budget: z.number().int().min(50).max(50000).optional().default(500),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid signup details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = await getDb();
    const email = parsed.data.email.trim().toLowerCase();
    const existing = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists.", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }

    const cityInfo = normalizeCity(parsed.data.city);
    const allergens = normalizeAllergens(parsed.data.allergens, { strict: true });
    const id = `usr_${crypto.randomUUID()}`;
    const [inserted] = await db
      .insert(schema.users)
      .values({
        id,
        email,
        name: parsed.data.name.trim(),
        passwordHash: hashPassword(parsed.data.password),
        diet: parsed.data.diet,
        allergens,
        city: cityInfo.name,
        address: parsed.data.address?.trim() || cityInfo.defaultAddress,
        lat: cityInfo.lat,
        lng: cityInfo.lng,
        budget: parsed.data.budget,
        isEval: false,
      })
      .returning();

    const { token, expiresAt } = await createSession(id, "web");
    const res = NextResponse.json({ user: toSafeUser(inserted), token }, { status: 201 });
    setSessionCookie(res, token, expiresAt, req);
    return res;
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
