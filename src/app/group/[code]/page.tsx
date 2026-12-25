"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Users, Plus, Loader2, CheckCircle2, ShoppingCart } from "lucide-react";
import { VegDot } from "@/components/FoodBadges";
import { useApp } from "@/components/AppProvider";

interface GroupPayload {
  group: { code: string; title: string; isOpen: boolean; isHost: boolean };
  restaurant: { id: string; name: string; city: string; cuisine: string; rating: number; isOpen: boolean } | null;
  dishes: { id: string; name: string; vegType: string; price: number; allergens: string[] }[];
  items: { id: string; memberName: string; dishId: string; dishName: string; vegType: string; quantity: number; lineTotal: number }[];
  totals: { subtotal: number; deliveryFee: number; taxes: number; total: number };
}

export default function GroupOrderPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { refreshCart } = useApp();
  const [data, setData] = useState<GroupPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [memberName, setMemberName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/group/${code}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  const addItem = async (dishId: string) => {
    if (!memberName.trim()) {
      setMsg("Enter your name first so the host knows who added this!");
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
      if (res.ok) {
        setMsg(`Added ${dishId} for ${memberName}!`);
        await load();
      }
    } finally {
      setBusy(null);
    }
  };

  const importToCart = async () => {
    setBusy("import");
    try {
      const res = await fetch(`/api/group/${code}`, { method: "PUT" });
      const body = await res.json();
      if (!res.ok) {
        setMsg(body.error || "Could not import");
      } else {
        await refreshCart();
        setMsg(
          `Imported ${body.imported} item(s) into your cart${body.skipped?.length ? ` (${body.skipped.length} blocked by your safety guardrails)` : ""}!`
        );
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
      <div className="flex-1 flex items-center justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-[#FC8019]" />
      </div>
    );
  }

  if (!data || !data.restaurant) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center">
        <h1 className="text-xl font-extrabold text-stone-900">Group order link not found</h1>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-2xl border border-[#E7E2DA] p-5 space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF2E6] text-[#D46205] text-[11px] font-bold">
            <Users className="w-3.5 h-3.5" /> Group Order · {data.group.code}
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900">{data.group.title}</h1>
          <p className="text-xs text-stone-500">
            {data.restaurant.name} ({data.restaurant.cuisine}, {data.restaurant.city}) · ⭐ {data.restaurant.rating}
          </p>
          <input
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            placeholder="Your name (e.g., Ananya)"
            className="mt-2 w-full sm:w-72 px-3.5 py-2 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
          {msg && (
            <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> {msg}
            </p>
          )}
        </div>

        <div className="space-y-2">
          {data.dishes.map((d) => (
            <div
              key={d.id}
              className="bg-white rounded-xl border border-[#E7E2DA] p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <VegDot type={d.vegType} />
                  <span className="text-sm font-bold text-stone-900">{d.name}</span>
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  ₹{d.price}
                  {d.allergens.length > 0 ? ` · Allergens: ${d.allergens.join(", ")}` : ""}
                </p>
              </div>
              <button
                disabled={busy === d.id}
                onClick={() => void addItem(d.id)}
                className="px-3 py-1.5 rounded-xl bg-[#FFF2E6] hover:bg-[#FC8019] text-[#D46205] hover:text-white border border-orange-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="bg-white rounded-2xl border border-[#E7E2DA] p-5 space-y-4 sticky top-20">
          <h2 className="text-sm font-extrabold text-stone-900">Group Cart ({data.items.length})</h2>
          {data.items.length === 0 ? (
            <p className="text-xs text-stone-500 py-6 text-center">No friend items yet — be the first!</p>
          ) : (
            <div className="space-y-2">
              {data.items.map((it) => (
                <div key={it.id} className="flex justify-between items-center text-xs border-b border-stone-100 pb-2">
                  <div>
                    <p className="font-bold text-stone-900">{it.quantity}× {it.dishName}</p>
                    <p className="text-[11px] text-orange-600 font-semibold">Added by {it.memberName}</p>
                  </div>
                  <span className="font-bold">₹{it.lineTotal}</span>
                </div>
              ))}
              <div className="pt-2 flex justify-between text-sm font-extrabold">
                <span>Group Total</span>
                <span>₹{data.totals.total}</span>
              </div>
            </div>
          )}
          {data.group.isHost && data.items.length > 0 && (
            <button
              disabled={busy === "import"}
              onClick={() => void importToCart()}
              className="w-full py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E06A08] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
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
