import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getEffectiveUserForConversation, previewOrder } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { conversationId?: string };
    const effectiveUser = await getEffectiveUserForConversation(
      user,
      typeof body?.conversationId === "string" ? body.conversationId : undefined
    );
    const preview = await previewOrder(effectiveUser);
    return NextResponse.json(preview);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
