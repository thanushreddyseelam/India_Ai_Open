"use client";

import React, { useState } from "react";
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
} from "lucide-react";
import { useApp } from "./AppProvider";
import { VegDot } from "./FoodBadges";

export function LiveCartPanel({
  conversationId,
  onPreviewGenerated,
  onAskGenie,
}: {
  conversationId?: string | null;
  onPreviewGenerated?: (preview: Record<string, unknown>) => void;
  onAskGenie?: (text: string) => void;
}) {
  const { user, cart, setCart, refreshCart } = useApp();
  const [busyDish, setBusyDish] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupUrl, setGroupUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateQty = async (dishId: string, quantity: number) => {
    setBusyDish(dishId);
    setError(null);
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
      setError(e instanceof Error ? e.message : "Error updating cart");
    } finally {
      setBusyDish(null);
    }
  };

  const handleClear = async () => {
    setError(null);
    const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) setCart(await res.json());
  };

  const handlePreview = async () => {
    setPreviewBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orders/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(conversationId ? { conversationId } : {}),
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

  if (!user) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7E2DA] p-5 h-fit">
        <div className="flex items-center gap-2 text-stone-900 font-bold mb-2">
          <ShoppingBag className="w-4 h-4 text-[#FC8019]" />
          Live Cart
        </div>
        <p className="text-sm text-stone-500">Sign in to build a diet-safe, allergen-verified cart.</p>
      </div>
    );
  }

  const budgetPct =
    cart && cart.userBudget > 0 ? Math.min(100, Math.round((cart.total / cart.userBudget) * 100)) : 0;

  return (
    <div id="live-cart" className="bg-white rounded-2xl border border-[#E7E2DA] flex flex-col lg:max-h-[calc(100vh-104px)] shadow-[0_2px_12px_rgba(28,25,23,0.04)] overflow-hidden min-w-0">
      <div className="px-4 py-3.5 border-b border-[#EFEBE4] flex items-center justify-between bg-[#FFFCF9]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#FFF2E6] flex items-center justify-center">
            <ShoppingBag className="w-4 h-4 text-[#FC8019]" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-stone-900 leading-none">Live Cart</h2>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {cart?.itemCount ? `${cart.itemCount} item${cart.itemCount > 1 ? "s" : ""}` : "Synced with MCP"}
            </p>
          </div>
        </div>
        {cart && cart.items.length > 0 && (
          <button
            onClick={() => void handleClear()}
            className="text-xs font-semibold text-stone-400 hover:text-rose-600 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        {!cart || cart.items.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 mx-auto flex items-center justify-center">
              <ShoppingBag className="w-6 h-6 text-stone-300" />
            </div>
            <div>
              <p className="text-sm font-bold text-stone-700">Your cart is empty</p>
              <p className="text-xs text-stone-500 mt-1 max-w-[200px] mx-auto">
                Ask Genie for a meal or browse restaurants — every dish added is guardrail-checked.
              </p>
            </div>
            {onAskGenie && (
              <button
                onClick={() =>
                  onAskGenie(
                    `Find me something tasty under ₹${user.budget} in ${user.city}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF2E6] text-[#D46205] text-xs font-bold hover:bg-orange-100 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Let Genie pick
              </button>
            )}
          </div>
        ) : (
          <>
            {cart.restaurant && (
              <div className="rounded-xl bg-stone-50 border border-stone-200/80 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-stone-900">{cart.restaurant.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {cart.restaurant.cuisine} · {cart.restaurant.city} · ⭐ {cart.restaurant.rating}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="w-3 h-3" /> Safe
                  </span>
                </div>
                {cart.etaMinutes !== null && (
                  <div className="mt-2 pt-2 border-t border-stone-200/70 flex items-center justify-between text-[11px] text-stone-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
                      {cart.etaMinutes} min ETA
                    </span>
                    <span>
                      {cart.distanceKm} km ({cart.travelMinutes}m travel)
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <div
                  key={item.dishId}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-stone-100 bg-white hover:border-stone-200 transition-colors"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="mt-1">
                      <VegDot type={item.vegType} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 leading-snug line-clamp-2 break-words">{item.name}</p>
                      <p className="text-[11px] text-stone-500">
                        ₹{item.unitPrice}
                        {item.addedBy && item.addedBy !== "you" ? (
                          <span className="ml-1 text-orange-600 font-semibold">
                            · by {item.addedBy}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center rounded-lg border border-stone-200 bg-stone-50">
                      <button
                        disabled={busyDish === item.dishId}
                        onClick={() => void updateQty(item.dishId, item.quantity - 1)}
                        className="p-1 text-stone-600 hover:text-stone-900 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-extrabold text-stone-900">
                        {item.quantity}
                      </span>
                      <button
                        disabled={busyDish === item.dishId}
                        onClick={() => void updateQty(item.dishId, item.quantity + 1)}
                        className="p-1 text-stone-600 hover:text-stone-900 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-stone-900 w-11 text-right">
                      ₹{item.lineTotal}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Budget Gauge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-stone-600">Budget ₹{cart.userBudget}</span>
                <span
                  className={`font-bold ${
                    cart.exceedsBudget ? "text-amber-700" : "text-emerald-700"
                  }`}
                >
                  {cart.exceedsBudget
                    ? `₹${cart.total - cart.userBudget} over`
                    : `₹${cart.userBudget - cart.total} left`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    cart.requiresHighValueConfirmation
                      ? "bg-rose-500"
                      : cart.exceedsBudget
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.max(6, budgetPct)}%` }}
                />
              </div>
            </div>

            {cart.requiresHighValueConfirmation && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 flex items-start gap-2 text-[11px] text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">High-value guardrail (&gt; ₹2,000)</p>
                  <p className="text-amber-800 mt-0.5">
                    Requires explicit second confirmation before placing.
                  </p>
                </div>
              </div>
            )}

            {/* Bill Breakdown */}
            <div className="pt-2 border-t border-stone-100 space-y-1.5 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Item subtotal</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Delivery fee {cart.deliveryFee === 0 ? "(Free ≥₹499)" : ""}</span>
                <span>{cart.deliveryFee === 0 ? "FREE" : `₹${cart.deliveryFee}`}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>GST (5%)</span>
                <span>₹{cart.taxes}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-stone-900 pt-1.5 border-t border-stone-100">
                <span>To Pay</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            <div className="flex items-start gap-1.5 text-[11px] text-stone-500">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
              <span className="truncate">{cart.deliveryAddress}</span>
            </div>

            {groupUrl && (
              <div className="rounded-xl bg-orange-50 border border-orange-200 p-2.5 text-[11px]">
                <p className="font-bold text-orange-900 mb-1 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Group link {copied ? "copied!" : "ready"}
                </p>
                <a
                  href={groupUrl}
                  className="text-[#D46205] underline break-all font-medium"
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
        <div className="p-3.5 border-t border-[#EFEBE4] bg-[#FFFCF9] space-y-2">
          <button
            disabled={previewBusy}
            onClick={() => void handlePreview()}
            className="btn-shimmer w-full py-2.5 rounded-xl text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {previewBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            Preview & Confirm Order
          </button>
          <button
            disabled={groupBusy}
            onClick={() => void handleShareGroup()}
            className="btn-tactile w-full py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            {groupBusy ? "Creating link..." : "Start Group Order Link"}
          </button>
        </div>
      )}
    </div>
  );
}
