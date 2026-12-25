import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { authenticateRequest, requireUser } from "@/lib/auth";
import { addToCart, clearCart } from "@/lib/commerce";
import { formatErrorResponse, TwiggyError } from "@/lib/errors";
import { computeCartTotals, sanitizeUntrustedText } from "@/lib/guardrails";

const AddGroupItemSchema = z.object({
  memberName: z.string().min(1).max(40),
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional().default(1),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await authenticateRequest(req);
    const { code } = await context.params;
    const db = await getDb();
    const [group] = await db
      .select()
      .from(schema.groupOrders)
      .where(eq(schema.groupOrders.code, code.toUpperCase()))
      .limit(1);

    if (!group) {
      throw new TwiggyError("GROUP_NOT_FOUND", "Group order link not found.", 404);
    }

    const [rest] = await db
      .select()
      .from(schema.restaurants)
      .where(eq(schema.restaurants.id, group.restaurantId))
      .limit(1);

    const dishes = await db
      .select()
      .from(schema.dishes)
      .where(eq(schema.dishes.restaurantId, group.restaurantId));

    const items = await db
      .select({
        id: schema.groupOrderItems.id,
        memberName: schema.groupOrderItems.memberName,
        quantity: schema.groupOrderItems.quantity,
        dish: schema.dishes,
      })
      .from(schema.groupOrderItems)
      .innerJoin(schema.dishes, eq(schema.groupOrderItems.dishId, schema.dishes.id))
      .where(eq(schema.groupOrderItems.groupCode, group.code));

    const subtotal = items.reduce((s, i) => s + i.dish.price * i.quantity, 0);
    const totals = computeCartTotals(subtotal);

    return NextResponse.json({
      group: {
        code: group.code,
        title: group.title,
        isOpen: group.isOpen,
        isHost: user?.id === group.hostUserId,
        createdAt: group.createdAt.toISOString(),
      },
      restaurant: rest
        ? {
            id: rest.id,
            name: rest.name,
            city: rest.city,
            cuisine: rest.cuisine,
            rating: rest.rating,
            isOpen: rest.isOpen,
            description: sanitizeUntrustedText(rest.description).text,
          }
        : null,
      dishes: dishes.sort((a, b) => b.rating - a.rating),
      items: items.map((i) => ({
        id: i.id,
        memberName: i.memberName,
        dishId: i.dish.id,
        dishName: i.dish.name,
        vegType: i.dish.vegType,
        allergens: i.dish.allergens,
        unitPrice: i.dish.price,
        quantity: i.quantity,
        lineTotal: i.dish.price * i.quantity,
      })),
      totals,
    });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = AddGroupItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "memberName and dishId are required.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = await getDb();
    const [group] = await db
      .select()
      .from(schema.groupOrders)
      .where(eq(schema.groupOrders.code, code.toUpperCase()))
      .limit(1);

    if (!group || !group.isOpen) {
      throw new TwiggyError("GROUP_CLOSED", "This group order is not open.", 404);
    }

    const [rest] = await db
      .select()
      .from(schema.restaurants)
      .where(eq(schema.restaurants.id, group.restaurantId))
      .limit(1);
    if (!rest || !rest.isOpen) {
      throw new TwiggyError(
        "RESTAURANT_CLOSED",
        `${rest?.name ?? "This restaurant"} is currently closed and cannot accept group items.`,
        409
      );
    }

    const [dish] = await db
      .select()
      .from(schema.dishes)
      .where(eq(schema.dishes.id, parsed.data.dishId.toUpperCase()))
      .limit(1);

    if (!dish || dish.restaurantId !== group.restaurantId) {
      throw new TwiggyError(
        "INVALID_DISH",
        "Dish does not belong to this group order's restaurant.",
        400
      );
    }

    await db.insert(schema.groupOrderItems).values({
      id: `gi_${crypto.randomUUID()}`,
      groupCode: group.code,
      memberName: parsed.data.memberName.trim(),
      dishId: dish.id,
      quantity: parsed.data.quantity,
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

/**
 * Host imports all friend items into their personal cart (running full host safety checks!).
 */
export async function PUT(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await requireUser(req);
    const { code } = await context.params;
    const db = await getDb();
    const [group] = await db
      .select()
      .from(schema.groupOrders)
      .where(eq(schema.groupOrders.code, code.toUpperCase()))
      .limit(1);

    if (!group || group.hostUserId !== user.id) {
      throw new TwiggyError("FORBIDDEN", "Only the group host can import items into their cart.", 403);
    }

    const items = await db
      .select()
      .from(schema.groupOrderItems)
      .where(eq(schema.groupOrderItems.groupCode, group.code));

    if (items.length === 0) {
      throw new TwiggyError("EMPTY_GROUP", "No items added to this group order yet.", 400);
    }

    await clearCart(user);
    const skipped: { dishId: string; memberName: string; reason: string }[] = [];
    for (const item of items) {
      try {
        await addToCart(user, item.dishId, item.quantity, item.memberName, {
          replaceRestaurant: true,
        });
      } catch (err) {
        skipped.push({
          dishId: item.dishId,
          memberName: item.memberName,
          reason: err instanceof Error ? err.message : "Blocked by guardrail",
        });
      }
    }

    return NextResponse.json({ imported: items.length - skipped.length, skipped });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
