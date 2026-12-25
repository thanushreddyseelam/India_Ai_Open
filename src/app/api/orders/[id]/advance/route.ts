import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { advanceOrderStatus } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const order = await advanceOrderStatus(user, id);
    return NextResponse.json({ order });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
