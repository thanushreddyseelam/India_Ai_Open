import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getEffectiveUserForConversation, previewOrder } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as {
      conversationId?: string;
      recordInChat?: boolean;
    };
    const requestedConvId =
      typeof body?.conversationId === "string" && body.conversationId.trim()
        ? body.conversationId.trim()
        : undefined;
    const effectiveUser = await getEffectiveUserForConversation(user, requestedConvId);
    const preview = await previewOrder(effectiveUser);

    let activeConvId = requestedConvId;
    if (body?.recordInChat) {
      const db = await getDb();
      if (activeConvId) {
        const [owned] = await db
          .select({ id: schema.conversations.id })
          .from(schema.conversations)
          .where(
            and(
              eq(schema.conversations.id, activeConvId),
              eq(schema.conversations.userId, user.id)
            )
          )
          .limit(1);
        if (!owned) activeConvId = undefined;
      }
      if (!activeConvId) {
        activeConvId = `cnv_${crypto.randomUUID()}`;
        await db.insert(schema.conversations).values({
          id: activeConvId,
          userId: user.id,
          title: `Order from ${preview.restaurant?.name ?? "cart"}`,
        });
      }
      await db.insert(schema.messages).values({
        id: `msg_${crypto.randomUUID()}`,
        conversationId: activeConvId,
        role: "assistant",
        content: `Prepared your order preview for **${preview.restaurant?.name ?? "your cart"}** (₹${preview.total}).`,
        metadata: {
          preview,
          highValuePreview: Boolean(preview.requires_high_value_confirmation),
          overBudgetPreview: Boolean(preview.exceeds_budget),
        },
      });
      await db
        .update(schema.conversations)
        .set({ updatedAt: new Date() })
        .where(eq(schema.conversations.id, activeConvId));
    }

    return NextResponse.json({
      ...preview,
      ...(activeConvId ? { conversationId: activeConvId } : {}),
    });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
