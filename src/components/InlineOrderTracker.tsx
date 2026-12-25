"use client";

import React, { useEffect, useState } from "react";
import { Radio, FastForward, XCircle } from "lucide-react";
import { OrderLifecycleStepper } from "./FoodBadges";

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
    let closedByUs = false;
    let es: EventSource | null = null;

    const connect = () => {
      if (closedByUs) return;
      es = new EventSource(`/api/orders/${orderId}/stream`);
      setLive(true);
      es.addEventListener("order", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as TrackedOrder;
          setOrder(data);
          if (data.status === "DELIVERED" || data.status === "CANCELLED") {
            closedByUs = true;
            setLive(false);
            es?.close();
          }
        } catch {}
      });
      es.addEventListener("reconnect", () => {
        es?.close();
        if (!closedByUs) {
          setTimeout(connect, 1000);
        }
      });
      es.onerror = () => {
        setLive(false);
        es?.close();
      };
    };

    connect();
    return () => {
      closedByUs = true;
      es?.close();
    };
  }, [orderId]);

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
      <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-500">
        Connecting live tracker for {orderId}...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-[#FFF9F2] to-white p-4 shadow-sm space-y-3 mt-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-stone-900">{order.id}</span>
            <span className="text-xs font-semibold text-stone-500">· {order.restaurantName}</span>
          </div>
          <p className="text-[11px] text-stone-500">
            ₹{order.total} · ETA ~{order.etaMinutes} mins
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
            live
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-stone-100 text-stone-600 border border-stone-200"
          }`}
        >
          <Radio className={`w-3 h-3 ${live ? "animate-pulse" : ""}`} />
          {live ? "LIVE SSE" : order.status}
        </span>
      </div>

      <OrderLifecycleStepper status={order.status} />

      {order.events.length > 0 && (
        <p className="text-[11px] text-stone-600 bg-white/80 border border-stone-100 rounded-lg px-2.5 py-1.5">
          {order.events[order.events.length - 1].message}
        </p>
      )}

      {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => void advance()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
          >
            <FastForward className="w-3 h-3" />
            Advance status
          </button>
          {order.canCancel && (
            <button
              onClick={() => void cancel()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer"
            >
              <XCircle className="w-3 h-3" />
              Cancel order
            </button>
          )}
        </div>
      )}
    </div>
  );
}
