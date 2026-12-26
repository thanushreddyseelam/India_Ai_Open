import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, hashPassword, setSessionCookie, toSafeUser } from "@/lib/auth";
import { CITIES, DEMO_PERSONAS } from "@/lib/constants";
import { formatErrorResponse } from "@/lib/errors";

const DemoLoginSchema = z.object({
  email: z.string().email().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
});

/**
 * One-click demo login: creates a fresh, isolated copy of the requested persona
 * so concurrent evaluators/users never share carts, orders, or chats.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = DemoLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo persona request." }, { status: 400 });
    }

    const persona =
      DEMO_PERSONAS.find(
        (p) =>
          (parsed.data.email && p.email.toLowerCase() === parsed.data.email.trim().toLowerCase()) ||
          (parsed.data.diet && p.diet === parsed.data.diet)
      ) ?? null;

    if (!persona) {
      return NextResponse.json(
        { error: "Unknown demo persona.", code: "UNKNOWN_DEMO_PERSONA" },
        { status: 404 }
      );
    }

    const db = await getDb();
    const cityInfo = CITIES[persona.city.toLowerCase()] ?? CITIES.bengaluru;
    const id = `usr_demo_copy_${persona.diet}_${crypto.randomUUID()}`;
    const email = `${persona.diet}.${crypto.randomBytes(4).toString("hex")}@demo.twiggy.local`;

    const [inserted] = await db
      .insert(schema.users)
      .values({
        id,
        email,
        name: persona.name,
        passwordHash: hashPassword(crypto.randomBytes(16).toString("hex")),
        diet: persona.diet,
        allergens: [...persona.allergens],
        city: cityInfo.name,
        address: cityInfo.defaultAddress,
        lat: cityInfo.lat,
        lng: cityInfo.lng,
        budget: persona.budget,
        isEval: false,
      })
      .returning();

    const { token, expiresAt } = await createSession(id, "demo");
    const res = NextResponse.json({ user: toSafeUser(inserted), token }, { status: 201 });
    setSessionCookie(res, token, expiresAt, req);
    return res;
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
