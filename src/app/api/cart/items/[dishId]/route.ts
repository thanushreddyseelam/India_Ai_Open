import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { removeFromCart, updateCartItem } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

const UpdateQtySchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ dishId: string }> }
) {
  try {
    const user = await requireUser(req);
    const { dishId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = UpdateQtySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid quantity (0..50)." }, { status: 400 });
    }
    const cart = await updateCartItem(user, dishId, parsed.data.quantity);
    return NextResponse.json(cart);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ dishId: string }> }
) {
  try {
    const user = await requireUser(req);
    const { dishId } = await context.params;
    const cart = await removeFromCart(user, dishId);
    return NextResponse.json(cart);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
