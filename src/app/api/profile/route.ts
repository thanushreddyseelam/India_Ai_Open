import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, requireUser, toSafeUser } from "@/lib/auth";
import { formatErrorResponse } from "@/lib/errors";
import { normalizeAllergens, normalizeCity } from "@/lib/guardrails";

const ProfileUpdateSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(3).max(250).optional(),
  budget: z.number().int().min(50).max(100000).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return NextResponse.json({ user });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = await getDb();
    const updates: Partial<typeof schema.users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.diet !== undefined) updates.diet = parsed.data.diet;
    if (parsed.data.allergens !== undefined) {
      updates.allergens = normalizeAllergens(parsed.data.allergens, { strict: true });
    }
    if (parsed.data.city !== undefined) {
      const cityInfo = normalizeCity(parsed.data.city);
      updates.city = cityInfo.name;
      updates.lat = cityInfo.lat;
      updates.lng = cityInfo.lng;
      if (parsed.data.address === undefined && user.city !== cityInfo.name) {
        updates.address = cityInfo.defaultAddress;
      }
    }
    if (parsed.data.address !== undefined) updates.address = parsed.data.address.trim();
    if (parsed.data.budget !== undefined) updates.budget = parsed.data.budget;

    const [updated] = await db
      .update(schema.users)
      .set(updates)
      .where(eq(schema.users.id, user.id))
      .returning();

    return NextResponse.json({ user: toSafeUser(updated) });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

/**
 * Generates a personal MCP Bearer token for the signed-in user (usable in Claude Desktop / Cursor / MCP Inspector).
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const label = typeof body?.label === "string" && body.label.trim() ? body.label.trim() : "mcp-client";
    const { token, expiresAt } = await createSession(user.id, label);
    return NextResponse.json({ token, expiresAt: expiresAt.toISOString(), label }, { status: 201 });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
