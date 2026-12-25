"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Package, FastForward, XCircle, Loader2, RefreshCw } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { OrderLifecycleStepper } from "@/components/FoodBadges";

interface OrderRecord {
  id: string;
  restaurantName: string;
  status: string;
  progressPercent: number;
  total: number;
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  etaMinutes: number;
  deliveryAddress: string;
  canCancel: boolean;
  placedAt: string;
  items: { dishId: string; dishName: string; quantity: number; lineTotal: number }[];
  events: { status: string; message: string; createdAt: string }[];
}

export default function OrdersPage() {
  const { user, loadingAuth } = useApp();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    void loadOrders();
    const timer = setInterval(() => void loadOrders(), 8000);
    return () => clearInterval(timer);
  }, [user]);

  const advance = async (id: string) => {
    const res = await fetch(`/api/orders/${id}/advance`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
    }
  };

  const cancel = async (id: string) => {
    const res = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
    }
  };

  if (loadingAuth || loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-[#FC8019]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-4">
        <Package className="w-10 h-10 text-[#FC8019] mx-auto" />
        <h1 className="text-xl font-extrabold text-stone-900">Sign in to track your orders</h1>
        <Link
          href="/auth"
          className="inline-flex px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-bold"
        >
          Sign in / Demo Persona
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Your Orders ({orders.length})</h1>
          <p className="text-sm text-stone-500">
            Live order tracker: Placed → Accepted → Preparing → On the way → Delivered (auto-advances every ~15–25s).
          </p>
        </div>
        <button
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7E2DA] p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-stone-300 mx-auto" />
          <p className="text-sm font-bold text-stone-700">No orders yet</p>
          <Link
            href="/"
            className="inline-flex px-4 py-2 rounded-xl bg-[#FC8019] text-white text-xs font-bold"
          >
            Order with Genie
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div
              key={o.id}
              className="card-hover animate-fade-up bg-white rounded-2xl border border-[#E7E2DA] p-4 sm:p-5 space-y-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold font-mono text-stone-900">{o.id}</span>
                    <span className="text-sm font-bold text-stone-600">· {o.restaurantName}</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {new Date(o.placedAt).toLocaleString()} · ETA ~{o.etaMinutes} mins · {o.deliveryAddress}
                  </p>
                </div>
                <span className="text-lg font-extrabold text-stone-900">₹{o.total}</span>
              </div>

              <OrderLifecycleStepper status={o.status} />

              <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    Items
                  </p>
                  {o.items.map((it) => (
                    <div key={it.dishId} className="flex justify-between text-xs text-stone-700">
                      <span>
                        {it.quantity}× {it.dishName}
                      </span>
                      <span className="font-semibold">₹{it.lineTotal}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    Timeline
                  </p>
                  {o.events.map((e, i) => (
                    <p key={i} className="text-[11px] text-stone-600">
                      <span className="font-bold text-stone-800">{e.status}:</span> {e.message}
                    </p>
                  ))}
                </div>
              </div>

              {o.status !== "DELIVERED" && o.status !== "CANCELLED" && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => void advance(o.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    Advance Status (Simulator)
                  </button>
                  {o.canCancel && (
                    <button
                      onClick={() => void cancel(o.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel Order
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
