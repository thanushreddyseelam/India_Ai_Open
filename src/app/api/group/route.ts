import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatErrorResponse, TwiggyError } from "@/lib/errors";

const CreateGroupSchema = z.object({
  restaurantId: z.string().min(1),
  title: z.string().min(1).max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = CreateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "restaurantId is required" }, { status: 400 });
    }

    const db = await getDb();
    const [rest] = await db
      .select()
      .from(schema.restaurants)
      .where(eq(schema.restaurants.id, parsed.data.restaurantId.toUpperCase()))
      .limit(1);

    if (!rest) {
      throw new TwiggyError("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404);
    }
    if (!rest.isOpen) {
      throw new TwiggyError("RESTAURANT_CLOSED", `${rest.name} is closed right now.`, 409);
    }

    const code = crypto.randomBytes(3).toString("hex").toUpperCase();
    const title = parsed.data.title?.trim() || `${user.name.split(" ")[0]}'s ${rest.name} group order`;

    await db.insert(schema.groupOrders).values({
      code,
      hostUserId: user.id,
      restaurantId: rest.id,
      title,
      isOpen: true,
    });

    return NextResponse.json(
      {
        code,
        sharePath: `/group/${code}`,
        restaurantId: rest.id,
        restaurantName: rest.name,
        title,
      },
      { status: 201 }
    );
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
