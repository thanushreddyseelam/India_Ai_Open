import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getEffectiveUserForConversation, listOrders, placeOrder } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

const PlaceOrderSchema = z.object({
  confirmationId: z.string().optional(),
  confirmation_id: z.string().optional(),
  highValueConfirmed: z.boolean().optional(),
  high_value_confirmed: z.boolean().optional(),
  overBudgetConfirmed: z.boolean().optional(),
  over_budget_confirmed: z.boolean().optional(),
  conversationId: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const orders = await listOrders(user);
    return NextResponse.json({ orders });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = PlaceOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order request" }, { status: 400 });
    }
    const effectiveUser = await getEffectiveUserForConversation(user, parsed.data.conversationId);
    const order = await placeOrder(effectiveUser, {
      confirmationId: parsed.data.confirmationId ?? parsed.data.confirmation_id,
      highValueConfirmed: parsed.data.highValueConfirmed ?? parsed.data.high_value_confirmed,
      overBudgetConfirmed: parsed.data.overBudgetConfirmed ?? parsed.data.over_budget_confirmed,
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
