"use client";

import React, { useEffect, useState } from "react";
import { Radio, FastForward, XCircle } from "lucide-react";
import { OrderLifecycleStepper } from "./FoodBadges";
import { OrderConfetti, StampedReceiptBadge } from "./MotionPrimitives";

export interface TrackedOrder {
  id: string;
  restaurantName: string;
  status: string;
  progressPercent: number;
  total: number;
  etaMinutes: number;
  canCancel: boolean;
  events: { status: string; message: string; createdAt: string }[];
}

export function InlineOrderTracker({
  orderId,
  initialOrder,
}: {
  orderId: string;
  initialOrder?: TrackedOrder;
}) {
  const [order, setOrder] = useState<TrackedOrder | null>(initialOrder ?? null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (initialOrder?.status === "DELIVERED" || initialOrder?.status === "CANCELLED") {
      return;
    }
    let closedByUs = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const closeStream = () => {
      closedByUs = true;
      setLive(false);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      es?.close();
      es = null;
    };

    const connect = () => {
      if (closedByUs) return;
      es = new EventSource(`/api/orders/${orderId}/stream`);
      setLive(true);
      es.addEventListener("order", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as TrackedOrder;
          setOrder(data);
          if (data.status === "DELIVERED" || data.status === "CANCELLED") {
            closeStream();
          }
        } catch {}
      });
      es.addEventListener("reconnect", () => {
        es?.close();
        if (!closedByUs) {
          reconnectTimer = setTimeout(connect, 1000);
        }
      });
      es.onerror = () => {
        setLive(false);
        es?.close();
      };
    };

    connect();
    window.addEventListener("pagehide", closeStream);
    window.addEventListener("beforeunload", closeStream);
    return () => {
      window.removeEventListener("pagehide", closeStream);
      window.removeEventListener("beforeunload", closeStream);
      closeStream();
    };
  }, [orderId, initialOrder?.status]);

  const advance = async () => {
    const res = await fetch(`/api/orders/${orderId}/advance`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setOrder(data.order);
    }
  };

  const cancel = async () => {
    const res = await fetch(`/api/orders/${orderId}/cancel`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setOrder(data.order);
    }
  };

  if (!order) {
    return (
      <div className="glass-card rounded-2xl p-3 text-xs text-[var(--ink-muted)]">
        Connecting live tracker for {orderId}...
      </div>
    );
  }

  return (
    <div className="relative glass-card rounded-2xl border-[var(--border-strong)] p-4 space-y-3 mt-2 overflow-hidden">
      <OrderConfetti fire={order.status === "PLACED" || order.status === "DELIVERED"} />
      <div className="flex items-center justify-between gap-2 relative z-10">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-extrabold font-mono text-[var(--ink)]">{order.id}</span>
            <StampedReceiptBadge label={order.status === "CANCELLED" ? "CANCELLED" : order.status === "DELIVERED" ? "DELIVERED" : "CONFIRMED"} />
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] mt-1">
            {order.restaurantName} · ₹{order.total} · ETA ~{order.etaMinutes} mins
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
            live
              ? "bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success)]/40"
              : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] border-[var(--border)]"
          }`}
        >
          <Radio className={`w-3 h-3 ${live ? "animate-pulse-dot" : ""}`} />
          {live ? "LIVE" : order.status}
        </span>
      </div>

      <OrderLifecycleStepper status={order.status} />

      {order.events.length > 0 && (
        <p className="text-[11px] text-[var(--ink-secondary)] bg-[var(--surface-muted)] border border-[var(--border-subtle)] rounded-xl px-3 py-2">
          {order.events[order.events.length - 1].message}
        </p>
      )}

      {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void advance()}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-[11px] font-bold cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Next step
          </button>
          {order.canCancel && (
            <button
              type="button"
              onClick={() => void cancel()}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger-text)] text-[11px] font-bold cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              Cancel order
            </button>
          )}
        </div>
      )}
    </div>
  );
}
