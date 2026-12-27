import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { addToCart, getEffectiveUserForConversation } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

const AddItemSchema = z.object({
  dishId: z.string().min(1).optional(),
  dish_id: z.string().min(1).optional(),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  replaceRestaurant: z.boolean().optional().default(false),
  overrideSafety: z.boolean().optional().default(false),
  conversationId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = AddItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cart item request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const dishId = parsed.data.dishId ?? parsed.data.dish_id;
    if (!dishId) {
      return NextResponse.json({ error: "dishId is required." }, { status: 400 });
    }
    const effectiveUser = await getEffectiveUserForConversation(user, parsed.data.conversationId);
    const cart = await addToCart(effectiveUser, dishId, parsed.data.quantity, "you", {
      replaceRestaurant: parsed.data.replaceRestaurant,
      overrideSafety: parsed.data.overrideSafety,
    });
    return NextResponse.json(cart);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
