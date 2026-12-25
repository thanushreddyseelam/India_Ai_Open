import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { clearCart, viewCart } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const cart = await viewCart(user);
    return NextResponse.json(cart);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    const cart = await clearCart(user);
    return NextResponse.json(cart);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
