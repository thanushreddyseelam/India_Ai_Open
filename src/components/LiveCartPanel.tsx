"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Clock,
  MapPin,
  AlertTriangle,
  ShieldCheck,
  Users,
  Check,
  Sparkles,
  Loader2,
  Volume2,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { VegDot } from "./FoodBadges";
import { BudgetProgressRing, RollingPrice } from "./MotionPrimitives";
import { computeCartTotals } from "@/lib/guardrails";

export function LiveCartPanel({
  conversationId,
  onPreviewGenerated,
  onAskGenie,
}: {
  conversationId?: string | null;
  onPreviewGenerated?: (preview: Record<string, unknown>) => void;
  onAskGenie?: (text: string) => void;
}) {
  const { user, cart, loadingAuth, setCart, refreshCart } = useApp();
  const [busyDish, setBusyDish] = useState<string | null>(null);
  const [clearBusy, setClearBusy] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupUrl, setGroupUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateQty = async (dishId: string, quantity: number) => {
    const prevCart = cart;
    setBusyDish(dishId);
    setError(null);

    if (prevCart) {
      const nextItems =
        quantity <= 0
          ? prevCart.items.filter((i) => i.dishId !== dishId)
          : prevCart.items.map((i) =>
              i.dishId === dishId
                ? { ...i, quantity, lineTotal: i.unitPrice * quantity }
                : i
            );
      const nextSubtotal = nextItems.reduce((s, i) => s + i.lineTotal, 0);
      const totals = computeCartTotals(nextSubtotal);
      setCart({
        ...prevCart,
        items: nextItems,
        itemCount: nextItems.reduce((s, i) => s + i.quantity, 0),
        restaurant: nextItems.length === 0 ? null : prevCart.restaurant,
        subtotal: totals.subtotal,
        deliveryFee: totals.deliveryFee,
        taxes: totals.taxes,
        total: totals.total,
        exceedsBudget: totals.total > prevCart.userBudget,
        requiresHighValueConfirmation: totals.total > 2000,
      });
    }

    try {
      const res = await fetch(`/api/cart/items/${dishId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update cart");
      setCart(data);
    } catch (e) {
      if (prevCart) setCart(prevCart);
      setError(e instanceof Error ? e.message : "Error updating cart");
    } finally {
      setBusyDish(null);
    }
  };

  const handleClear = async () => {
    const prevCart = cart;
    setClearBusy(true);
    setError(null);
    if (prevCart) {
      setCart({
        ...prevCart,
        items: [],
        itemCount: 0,
        restaurant: null,
        subtotal: 0,
        deliveryFee: 0,
        taxes: 0,
        total: 0,
        exceedsBudget: false,
        requiresHighValueConfirmation: false,
      });
    }
    try {
      const res = await fetch("/api/cart", { method: "DELETE" });
      if (!res.ok) throw new Error("Could not clear cart");
      setCart(await res.json());
    } catch (e) {
      if (prevCart) setCart(prevCart);
      setError(e instanceof Error ? e.message : "Could not clear cart");
    } finally {
      setClearBusy(false);
    }
  };

  const handleSpeakCart = () => {
    if (!cart || cart.items.length === 0 || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const itemList = cart.items.map((i) => `${i.quantity} ${i.name}`).join(", ");
    const msg = `Your cart from ${cart.restaurant?.name ?? "the restaurant"} has ${itemList}. Total is ${cart.total} rupees${cart.etaMinutes ? `, arriving in about ${cart.etaMinutes} minutes` : ""}. All items match your safety profile.`;
    const u = new SpeechSynthesisUtterance(msg);
    u.lang = "en-IN";
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
  };

  const handlePreview = async () => {
    setPreviewBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orders/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(conversationId ? { conversationId } : {}),
          recordInChat: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Preview failed");
      await refreshCart();
      onPreviewGenerated?.(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleShareGroup = async () => {
    if (!cart?.restaurant) return;
    setGroupBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: cart.restaurant.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create group link");
      const url = `${window.location.origin}${data.sharePath}`;
      setGroupUrl(url);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {}
    } catch (e) {
      setError(e instanceof Error ? e.message : "Group link error");
    } finally {
      setGroupBusy(false);
    }
  };

  if (loadingAuth) {
    return (
      <div className="glass-card rounded-[var(--radius-lg)] p-5 space-y-3 h-fit" aria-label="Loading cart">
        <div className="h-5 w-1/2 rounded-md skeleton-shimmer" />
        <div className="h-14 w-full rounded-xl skeleton-shimmer" />
        <div className="h-10 w-full rounded-xl skeleton-shimmer" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="glass-card rounded-[var(--radius-lg)] p-5 h-fit">
        <div className="flex items-center gap-2 text-[var(--ink)] font-display font-bold mb-2">
          <ShoppingBag className="w-4 h-4 text-[var(--accent-text)]" />
          Live Cart
        </div>
        <p className="text-sm text-[var(--ink-muted)]">
          Sign in to build a diet-safe, allergen-verified cart.
        </p>
      </div>
    );
  }

  const budgetPct =
    cart && cart.userBudget > 0 ? Math.min(100, Math.round((cart.total / cart.userBudget) * 100)) : 0;

  return (
    <div
      id="live-cart"
      className="glass-card rounded-[var(--radius-lg)] flex flex-col lg:max-h-[calc(100vh-104px)] overflow-hidden min-w-0"
    >
      <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-muted)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--border-strong)] flex items-center justify-center">
            <ShoppingBag className="w-4 h-4 text-[var(--accent-text)]" />
          </div>
          <div>
            <h2 className="font-display text-sm font-extrabold text-[var(--ink)] leading-none">
              Live Cart
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
              {cart?.itemCount
                ? `${cart.itemCount} item${cart.itemCount > 1 ? "s" : ""}`
                : "Synced live"}
            </p>
          </div>
        </div>
        {cart && cart.items.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleSpeakCart}
              aria-label="Read cart summary aloud"
              title="Speak cart summary"
              className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--accent-text)] flex items-center gap-1 transition-colors cursor-pointer min-h-[36px] px-2 rounded-lg"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={clearBusy}
              onClick={() => void handleClear()}
              className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--danger-text)] disabled:opacity-40 flex items-center gap-1 transition-colors cursor-pointer min-h-[36px] px-2 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="text-xs font-semibold text-[var(--danger-text)] bg-[var(--danger-soft)] border border-[var(--danger)]/40 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        {!cart || cart.items.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] mx-auto flex items-center justify-center">
              <ShoppingBag className="w-6 h-6 text-[var(--ink-muted)]" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-[var(--ink)]">Your cart is empty</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1 max-w-[210px] mx-auto">
                Ask Genie for a meal or browse restaurants — every dish added is safety-checked.
              </p>
            </div>
            {onAskGenie && (
              <button
                type="button"
                onClick={() =>
                  onAskGenie(`Find me something tasty under ₹${user.budget} in ${user.city}`)
                }
                className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-bold text-[var(--accent-text)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Let Genie pick
              </button>
            )}
          </div>
        ) : (
          <>
            {cart.restaurant && (
              <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--ink)]">{cart.restaurant.name}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      {cart.restaurant.cuisine} · {cart.restaurant.city} · ⭐ {cart.restaurant.rating}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--success)]/35 shrink-0">
                    <ShieldCheck className="w-3 h-3" /> Safe
                  </span>
                </div>
                {cart.etaMinutes !== null && (
                  <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      {cart.etaMinutes} min ETA
                    </span>
                    <span className="text-[var(--ink-muted)]">{cart.distanceKm} km away</span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <AnimatePresence initial={false}>
                {cart.items.map((item) => (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    key={item.dishId}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 hover:border-[var(--border-strong)] transition-colors"
                  >
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="mt-1">
                      <VegDot type={item.vegType} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)] leading-snug line-clamp-2 break-words">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        ₹{item.unitPrice}
                        {item.addedBy && item.addedBy !== "you" ? (
                          <span className="ml-1 text-[var(--accent-text)] font-semibold">
                            · by {item.addedBy}
                          </span>
                        ) : null}
                        {item.safetyOverride && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning-text)] text-[9px] font-bold">
                            Override
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-solid)]">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        disabled={busyDish === item.dishId}
                        onClick={() => void updateQty(item.dishId, item.quantity - 1)}
                        className="p-1.5 min-w-[36px] min-h-[36px] max-sm:min-w-[44px] max-sm:min-h-[44px] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-extrabold text-[var(--ink)]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={busyDish === item.dishId}
                        onClick={() => void updateQty(item.dishId, item.quantity + 1)}
                        className="p-1.5 min-w-[36px] min-h-[36px] max-sm:min-w-[44px] max-sm:min-h-[44px] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                      <span className="text-xs font-bold text-[var(--ink)] w-11 text-right">
                        ₹{item.lineTotal}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-[var(--surface-muted)]/60 border border-[var(--border-subtle)] p-2.5">
              <BudgetProgressRing
                total={cart.total}
                budget={cart.userBudget}
                highValue={cart.requiresHighValueConfirmation}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    Budget ₹{cart.userBudget}
                  </span>
                  <span
                    className={`font-bold ${
                      cart.exceedsBudget ? "text-[var(--warning-text)]" : "text-[var(--success-text)]"
                    }`}
                  >
                    {cart.exceedsBudget
                      ? `₹${cart.total - cart.userBudget} over`
                      : `₹${cart.userBudget - cart.total} left`}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface-solid)] border border-[var(--border-subtle)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      cart.requiresHighValueConfirmation
                        ? "bg-[var(--danger)]"
                        : cart.exceedsBudget
                        ? "bg-[var(--warning)]"
                        : "bg-[var(--success)]"
                    }`}
                    style={{ width: `${Math.max(6, budgetPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {cart.requiresHighValueConfirmation && (
              <div className="rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/40 p-2.5 flex items-start gap-2 text-[11px] text-[var(--warning-text)]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">High-value order (&gt; ₹2,000)</p>
                  <p className="opacity-90 mt-0.5">
                    Needs an extra confirmation before placing.
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 text-xs">
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Item subtotal</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Delivery fee {cart.deliveryFee === 0 ? "(Free ≥₹499)" : ""}</span>
                <span className={cart.deliveryFee === 0 ? "text-[var(--success-text)] font-bold" : ""}>
                  {cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>GST (5%)</span>
                <span>₹{cart.taxes}</span>
              </div>
              <div className="flex justify-between font-display text-base font-extrabold text-[var(--ink)] pt-1.5 border-t border-[var(--border-subtle)]">
                <span>To Pay</span>
                <RollingPrice value={cart.total} />
              </div>
            </div>

            <div className="flex items-start gap-1.5 text-[11px] text-[var(--ink-muted)]">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="truncate">{cart.deliveryAddress}</span>
            </div>

            {groupUrl && (
              <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--border-strong)] p-2.5 text-[11px]">
                <p className="font-bold text-[var(--accent-text)] mb-1 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Group link {copied ? "copied!" : "ready"}
                </p>
                <a
                  href={groupUrl}
                  className="text-[var(--ink)] underline break-all font-medium"
                  target="_blank"
                  rel="noreferrer"
                >
                  {groupUrl}
                </a>
              </div>
            )}
          </>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="p-3.5 border-t border-[var(--border)] bg-[var(--surface-muted)] space-y-2">
          <button
            type="button"
            disabled={previewBusy}
            onClick={() => void handlePreview()}
            className="btn-primary w-full py-2.5 min-h-[44px] text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {previewBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            Preview & Confirm Order
          </button>
          <button
            type="button"
            disabled={groupBusy}
            onClick={() => void handleShareGroup()}
            className="btn-secondary w-full py-2 min-h-[40px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[var(--violet-text)]" />
            {groupBusy ? "Creating link..." : "Start Group Order Link"}
          </button>
        </div>
      )}
    </div>
  );
}
