"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Users, Plus, Loader2, CheckCircle2, ShoppingCart, AlertCircle } from "lucide-react";
import { VegDot } from "@/components/FoodBadges";
import { useApp } from "@/components/AppProvider";

interface GroupPayload {
  group: { code: string; title: string; isOpen: boolean; isHost: boolean };
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    isOpen: boolean;
  } | null;
  dishes: { id: string; name: string; vegType: string; price: number; allergens: string[] }[];
  items: {
    id: string;
    memberName: string;
    dishId: string;
    dishName: string;
    vegType: string;
    quantity: number;
    lineTotal: number;
  }[];
  totals: { subtotal: number; deliveryFee: number; taxes: number; total: number };
}

export default function GroupOrderPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { refreshCart } = useApp();
  const [data, setData] = useState<GroupPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [memberName, setMemberName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/group/${code}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Group order link not found.");
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load group order.");
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  const addItem = async (dishId: string, dishName: string) => {
    if (!memberName.trim()) {
      setMsg({ type: "err", text: "Enter your name first so the host knows who added this!" });
      return;
    }
    setBusy(dishId);
    setMsg(null);
    try {
      const res = await fetch(`/api/group/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberName: memberName.trim(), dishId, quantity: 1 }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ type: "err", text: body.error || "Could not add item." });
        return;
      }
      setMsg({ type: "ok", text: `Added ${dishName} for ${memberName}!` });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const importToCart = async () => {
    setBusy("import");
    setMsg(null);
    try {
      const res = await fetch(`/api/group/${code}`, { method: "PUT" });
      const body = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: body.error || "Could not import" });
      } else {
        await refreshCart();
        setMsg({
          type: "ok",
          text: `Imported ${body.imported} item(s) into your cart${
            body.skipped?.length ? ` (${body.skipped.length} blocked by your safety rules)` : ""
          }!`,
        });
        if (body.imported > 0) {
          setTimeout(() => router.push("/"), 1500);
        }
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6" aria-label="Loading group cart">
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card rounded-[var(--radius-lg)] p-5 space-y-3">
            <div className="h-5 w-32 rounded-full skeleton-shimmer" />
            <div className="h-7 w-2/3 rounded-md skeleton-shimmer" />
            <div className="h-4 w-1/2 rounded-md skeleton-shimmer" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass-card rounded-xl p-4 flex justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-1/2 rounded-md skeleton-shimmer" />
                <div className="h-3 w-1/3 rounded-md skeleton-shimmer" />
              </div>
              <div className="h-9 w-16 rounded-xl skeleton-shimmer" />
            </div>
          ))}
        </div>
        <div className="lg:col-span-5">
          <div className="glass-card rounded-[var(--radius-lg)] p-5 space-y-3">
            <div className="h-5 w-1/3 rounded-md skeleton-shimmer" />
            <div className="h-16 w-full rounded-xl skeleton-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data || !data.restaurant) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[var(--danger-text)] mx-auto" />
        <h1 className="font-display text-xl font-extrabold text-[var(--ink)]">
          {error || "Group order link not found"}
        </h1>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-bold cursor-pointer"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-4">
        <div className="glass-card rounded-[var(--radius-lg)] p-5 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--border-strong)] text-[var(--accent-text)] text-[11px] font-bold">
            <Users className="w-3.5 h-3.5" /> Group Order · {data.group.code}
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[var(--ink)]">
            {data.group.title}
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            {data.restaurant.name} ({data.restaurant.cuisine}, {data.restaurant.city}) · ⭐{" "}
            {data.restaurant.rating}
          </p>
          <input
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            aria-label="Your name"
            placeholder="Your name (e.g., Ananya)"
            className="bazaar-input mt-2 w-full sm:w-72 px-3.5 py-2.5 min-h-[42px] text-sm"
          />
          {msg && (
            <p
              className={`text-xs font-semibold rounded-xl px-3 py-2 flex items-center gap-1.5 border ${
                msg.type === "ok"
                  ? "text-[var(--success-text)] bg-[var(--success-soft)] border-[var(--success)]/40"
                  : "text-[var(--danger-text)] bg-[var(--danger-soft)] border-[var(--danger)]/40"
              }`}
            >
              {msg.type === "ok" ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              {msg.text}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          {data.dishes.map((d) => (
            <div
              key={d.id}
              className="glass-card rounded-xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <VegDot type={d.vegType} />
                  <span className="text-sm font-bold text-[var(--ink)]">{d.name}</span>
                </div>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  ₹{d.price}
                  {d.allergens.length > 0 ? ` · Contains: ${d.allergens.join(", ")}` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={busy === d.id}
                onClick={() => void addItem(d.id, d.name)}
                className="btn-primary px-3 py-2 min-h-[40px] text-xs flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="glass-card rounded-[var(--radius-lg)] p-5 space-y-4 sticky top-20">
          <h2 className="font-display text-sm font-extrabold text-[var(--ink)]">
            Group Cart ({data.items.length})
          </h2>
          {data.items.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
              No friend items yet — be the first!
            </p>
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence initial={false}>
                {data.items.map((it) => (
                  <motion.div
                    key={it.id}
                    initial={{ opacity: 0, scale: 0.9, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    className="flex justify-between items-center text-xs border-b border-[var(--border-subtle)] pb-2 gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 520, damping: 16 }}
                        className="w-7 h-7 rounded-full bg-gradient-to-br from-[#FF6B35] to-[#FFC857] flex items-center justify-center text-[11px] font-extrabold text-[#09090B] shrink-0 shadow-[var(--shadow-glow)]"
                      >
                        {it.memberName.slice(0, 1).toUpperCase()}
                      </motion.div>
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--ink)] truncate">
                          {it.quantity}× {it.dishName}
                        </p>
                        <p className="text-[11px] text-[var(--accent-text)] font-semibold">
                          Added by {it.memberName}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-[var(--ink)] shrink-0">₹{it.lineTotal}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
              <div className="pt-2 flex justify-between font-display text-base font-extrabold text-[var(--ink)]">
                <span>Group Total</span>
                <span>₹{data.totals.total}</span>
              </div>
            </div>
          )}
          {data.group.isHost && data.items.length > 0 && (
            <button
              type="button"
              disabled={busy === "import"}
              onClick={() => void importToCart()}
              className="btn-primary w-full py-2.5 min-h-[44px] text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              Import Safe Items to Host Cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
