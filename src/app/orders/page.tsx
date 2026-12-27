"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Package, FastForward, XCircle, Loader2, RefreshCw, AlertCircle } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null);

  const loadOrders = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load your orders.");
      const data = await res.json();
      setOrders(data.orders ?? []);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "Failed to load orders.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    void loadOrders(false);
    const timer = setInterval(() => void loadOrders(true), 8000);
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
      <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
        <p className="text-xs font-semibold text-[var(--ink-muted)]">Loading your orders...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border-strong)] mx-auto flex items-center justify-center">
          <Package className="w-7 h-7 text-[var(--accent-text)]" />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-[var(--ink)]">
          Sign in to track your orders
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">
          View live delivery progress, cancel early orders, or reorder your usuals.
        </p>
        <Link
          href="/auth"
          className="btn-primary inline-flex px-5 py-3 min-h-[44px] items-center text-sm"
        >
          Sign in / Demo Persona
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)]">
            Your Orders{orders.length > 0 ? ` (${orders.length})` : ""}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Live status updates automatically from Placed to Delivered.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="glass-card rounded-2xl border-[var(--danger)]/40 p-4 flex items-center gap-2 text-xs font-semibold text-[var(--danger-text)]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="glass-card rounded-[var(--radius-lg)] p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-[var(--ink-muted)] mx-auto" />
          <p className="font-display text-base font-bold text-[var(--ink)]">No orders yet</p>
          <p className="text-xs text-[var(--ink-muted)]">
            Chat with Genie or browse restaurants to place your first meal.
          </p>
          <Link
            href="/"
            className="btn-primary inline-flex px-4 py-2.5 min-h-[42px] items-center text-xs"
          >
            Order with Genie
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div
              key={o.id}
              className="glass-card card-hover animate-fade-up rounded-[var(--radius-lg)] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-sm font-extrabold font-mono text-[var(--ink)]">
                      {o.id}
                    </span>
                    <span className="text-sm font-bold text-[var(--ink-secondary)]">
                      · {o.restaurantName}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    {new Date(o.placedAt).toLocaleString()} · ETA ~{o.etaMinutes} mins ·{" "}
                    {o.deliveryAddress}
                  </p>
                </div>
                <span className="font-display text-xl font-extrabold text-[var(--ink)]">
                  ₹{o.total}
                </span>
              </div>

              <OrderLifecycleStepper status={o.status} />

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Items
                  </p>
                  {o.items.map((it) => (
                    <div key={it.dishId} className="flex justify-between text-xs text-[var(--ink-secondary)]">
                      <span>
                        {it.quantity}× {it.dishName}
                      </span>
                      <span className="font-semibold text-[var(--ink)]">₹{it.lineTotal}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Updates
                  </p>
                  {o.events.map((e, i) => (
                    <p key={i} className="text-[11px] text-[var(--ink-secondary)]">
                      <span className="font-bold text-[var(--ink)]">{e.status}:</span> {e.message}
                    </p>
                  ))}
                </div>
              </div>

              {o.status !== "DELIVERED" && o.status !== "CANCELLED" && (
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void advance(o.id)}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    Next Status
                  </button>
                  {o.canCancel && (
                    <button
                      type="button"
                      onClick={() => void cancel(o.id)}
                      className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger-text)] text-xs font-bold cursor-pointer"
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
