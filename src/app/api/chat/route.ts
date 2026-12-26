import crypto from "crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import {
  getEffectiveUserForConversation,
  mergeConversationRestrictionsFromMessage,
} from "@/lib/commerce";
import { formatErrorResponse, TwiggyError } from "@/lib/errors";
import { runGenieAgent } from "@/lib/genie-agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ChatRequestSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(1500),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: "Message is required (1..1500 chars)." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const db = await getDb();
    let conversationId = parsed.data.conversationId?.trim();

    if (conversationId) {
      const [existing] = await db
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.id, conversationId),
            eq(schema.conversations.userId, user.id)
          )
        )
        .limit(1);
      if (!existing) {
        throw new TwiggyError("CONVERSATION_NOT_FOUND", "Conversation not found.", 404);
      }
    } else {
      conversationId = `cnv_${crypto.randomUUID()}`;
      await db.insert(schema.conversations).values({
        id: conversationId,
        userId: user.id,
        title: parsed.data.message.slice(0, 60),
      });
    }

    const priorRows = await db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, conversationId))
      .orderBy(asc(schema.messages.createdAt));

    const history = priorRows.map((r) => ({
      role: r.role as "user" | "assistant",
      content: r.content,
      metadata: (r.metadata ?? {}) as Record<string, unknown>,
    }));

    // Persist user message and any chat-stated safety restrictions immediately
    await db.insert(schema.messages).values({
      id: `msg_${crypto.randomUUID()}`,
      conversationId,
      role: "user",
      content: parsed.data.message.trim(),
    });

    const restrictions = await mergeConversationRestrictionsFromMessage(
      user.id,
      conversationId,
      parsed.data.message
    );
    const effectiveUser = await getEffectiveUserForConversation(user, conversationId);

    const encoder = new TextEncoder();
    const convIdFinal = conversationId;

    const stream = new ReadableStream({
      async start(controller) {
        const emit = (type: string, data: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(JSON.stringify({ type, ...data }) + "\n"));
        };

        emit("meta", { conversationId: convIdFinal, restrictions });

        try {
          const result = await runGenieAgent(effectiveUser, history, parsed.data.message.trim(), {
            onDelta: (text) => emit("delta", { text }),
            onToolStart: (entry) => emit("tool_start", { tool: entry }),
            onToolResult: (entry) => emit("tool_result", { tool: entry }),
            onCart: (cart) => emit("cart", { cart }),
            onPreview: (preview) => emit("preview", { preview }),
            onOrderCreated: (order) => emit("order_created", { order }),
          });

          const assistantMsgId = `msg_${crypto.randomUUID()}`;
          await db.insert(schema.messages).values({
            id: assistantMsgId,
            conversationId: convIdFinal,
            role: "assistant",
            content: result.reply,
            toolCalls: result.toolCalls,
            metadata: {
              preview: result.preview,
              highValuePreview: Boolean(result.preview?.requires_high_value_confirmation),
              overBudgetPreview: Boolean(result.preview?.exceeds_budget),
              orderCreated: result.orderCreated,
              latencyMs: result.latencyMs,
              promptTokens: result.promptTokens,
              completionTokens: result.completionTokens,
              estimatedCostUsd: result.estimatedCostUsd,
              model: result.model,
              provider: result.provider,
            },
          });

          await db
            .update(schema.conversations)
            .set({ updatedAt: new Date() })
            .where(eq(schema.conversations.id, convIdFinal));

          emit("done", {
            messageId: assistantMsgId,
            conversationId: convIdFinal,
            reply: result.reply,
            toolCalls: result.toolCalls,
            preview: result.preview,
            orderCreated: result.orderCreated,
            cart: result.cart,
            latencyMs: result.latencyMs,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            estimatedCostUsd: result.estimatedCostUsd,
            model: result.model,
            provider: result.provider,
          });
        } catch (err) {
          emit("error", {
            error: err instanceof Error ? err.message : "Agent execution failed",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }
}
