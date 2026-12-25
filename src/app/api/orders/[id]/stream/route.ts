import { requireUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * G3: Real-time Server-Sent Events (SSE) order tracker.
 * Streams live lifecycle updates directly into the Genie chat and /orders view.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    // Validate ownership immediately
    const initialOrder = await trackOrder(user, id);

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        let lastStatus = initialOrder.status;
        let lastEventCount = initialOrder.events.length;
        send("order", initialOrder);

        if (initialOrder.status === "DELIVERED" || initialOrder.status === "CANCELLED") {
          controller.close();
          return;
        }

        const startedAt = Date.now();
        const maxDurationMs = 50_000; // close gracefully before Vercel's 60s maxDuration cutoff

        const interval = setInterval(async () => {
          try {
            if (req.signal.aborted || Date.now() - startedAt > maxDurationMs) {
              clearInterval(interval);
              try {
                if (!req.signal.aborted) {
                  send("reconnect", { orderId: id });
                }
                controller.close();
              } catch {}
              return;
            }
            const latest = await trackOrder(user, id);
            if (latest.status !== lastStatus || latest.events.length !== lastEventCount) {
              lastStatus = latest.status;
              lastEventCount = latest.events.length;
              send("order", latest);
            } else {
              send("ping", { ts: Date.now(), status: latest.status });
            }
            if (latest.status === "DELIVERED" || latest.status === "CANCELLED") {
              clearInterval(interval);
              controller.close();
            }
          } catch {
            clearInterval(interval);
            try {
              controller.close();
            } catch {}
          }
        }, 3000);

        req.signal.addEventListener("abort", () => {
          clearInterval(interval);
          try {
            controller.close();
          } catch {}
        });
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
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
