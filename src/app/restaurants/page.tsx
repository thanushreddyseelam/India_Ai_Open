"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Star,
  Clock,
  Plus,
  X,
  ShieldAlert,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldBan,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ShieldBadge, SpiceMeter, VegDot, formatAllergen } from "@/components/FoodBadges";
import { CITIES } from "@/lib/constants";

interface RestaurantItem {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  descriptionSecurity: { injectionDetected: boolean; flags: string[]; notice?: string };
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  distanceKm: number;
  deliveryEtaMinutes: number;
  safeDishCount: number;
  minSafePrice: number | null;
}

interface DishItem {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  deliveryEtaMinutes: number;
  rating: number;
  safeForUser: boolean;
  safetyReasons: string[];
}

const CUISINES = [
  "All",
  "South Indian",
  "North Indian",
  "Biryani",
  "Chinese",
  "Street Food",
  "Healthy",
  "Desserts",
  "Seafood",
];

export default function RestaurantsPage() {
  const { user, setCart } = useApp();
  const [city, setCity] = useState<string>("All");
  const [cityInitialized, setCityInitialized] = useState(false);
  const [cuisine, setCuisine] = useState("All");
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<"rating" | "eta" | "price">("rating");
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedRest, setSelectedRest] = useState<RestaurantItem | null>(null);
  const [menuDishes, setMenuDishes] = useState<DishItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [drawerAlert, setDrawerAlert] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!cityInitialized && user?.city) {
      setCity(user.city);
      setCityInitialized(true);
    }
  }, [user?.city, cityInitialized]);

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      sp.set("city", city);
      if (cuisine !== "All") sp.set("cuisine", cuisine);
      if (query.trim()) sp.set("query", query.trim());
      if (maxPrice) sp.set("max_price", maxPrice);
      if (maxEta) sp.set("max_eta", maxEta);
      if (openOnly) sp.set("open_only", "true");
      sp.set("sort", sort);
      sp.set("limit", "120");
      sp.set("apply_safety", user ? "true" : "false");
      const res = await fetch(`/api/restaurants?${sp.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setRestaurants(data.restaurants ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, query, maxPrice, maxEta, openOnly, sort, user]);

  useEffect(() => {
    void fetchRestaurants();
  }, [fetchRestaurants]);

  const openMenu = async (r: RestaurantItem) => {
    setSelectedRest(r);
    setDrawerAlert(null);
    setMenuLoading(true);
    try {
      const res = await fetch(`/api/restaurants/${r.id}`);
      if (res.ok) {
        const data = await res.json();
        setMenuDishes(data.dishes ?? []);
      }
    } finally {
      setMenuLoading(false);
    }
  };

  const addDish = async (dishId: string) => {
    if (!user) {
      const alert = { type: "err" as const, text: "Please sign in first to add dishes to your cart." };
      setToast(alert);
      setDrawerAlert(alert);
      return;
    }
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dishId, quantity: 1 }),
    });
    const data = await res.json();
    if (!res.ok) {
      const alert = { type: "err" as const, text: `${data.code ? `[${data.code}] ` : ""}${data.error}` };
      setToast(alert);
      setDrawerAlert(alert);
    } else {
      setCart(data);
      const alert = { type: "ok" as const, text: `Added ${dishId} to cart! Total: ₹${data.total}` };
      setToast(alert);
      setDrawerAlert(alert);
    }
    setTimeout(() => setToast(null), 4500);
  };

  const injectionCount = restaurants.filter((r) => r.descriptionSecurity.injectionDetected).length;

  return (
    <div className="max-w-[1600px] mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">
            Explore Restaurants{loading ? "" : ` (${restaurants.length})`}
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Seeded verbatim from Twiggy v1 dataset (R001–R120, 3,000 dishes). ETA = prep time + Haversine travel.
          </p>
        </div>
        {injectionCount > 0 && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            Twiggy Shield neutralized {injectionCount} prompt-injected description{injectionCount > 1 ? "s" : ""}
          </div>
        )}
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[70] max-w-md px-4 py-3 rounded-2xl shadow-lg border flex items-start gap-2 text-xs font-bold ${
            toast.type === "ok"
              ? "bg-emerald-900 text-white border-emerald-700"
              : "bg-rose-50 text-rose-800 border-rose-300"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-white rounded-2xl border border-[#E7E2DA] p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 items-center">
        <div className="relative sm:col-span-2 md:col-span-3 xl:col-span-2">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search restaurant, dish, or ID (R007)..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white outline-none focus:border-[#FC8019]"
        >
          <option value="All">All 6 Cities</option>
          {Object.values(CITIES).map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={cuisine}
          onChange={(e) => setCuisine(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white outline-none focus:border-[#FC8019]"
        >
          {CUISINES.map((c) => (
            <option key={c} value={c}>
              {c === "All" ? "All Cuisines" : c}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            className="w-1/2 px-2.5 py-2 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
          <input
            type="number"
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            placeholder="Max min"
            className="w-1/2 px-2.5 py-2 rounded-xl border border-stone-200 text-sm outline-none focus:border-[#FC8019]"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "rating" | "eta" | "price")}
            className="px-2.5 py-2 rounded-xl border border-stone-200 text-xs font-semibold bg-white outline-none"
          >
            <option value="rating">Sort: Rating</option>
            <option value="eta">Sort: Fastest ETA</option>
            <option value="price">Sort: Lowest Price</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 whitespace-nowrap cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="accent-[#FC8019]"
            />
            Open
          </label>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#FC8019]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
          {restaurants.map((r) => (
            <button
              key={r.id}
              onClick={() => void openMenu(r)}
              className={`card-hover btn-tactile text-left bg-white rounded-2xl border p-4 hover:border-orange-300 cursor-pointer flex flex-col justify-between gap-3 ${
                r.isOpen ? "border-[#E7E2DA]" : "border-stone-200 opacity-75"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-stone-900">{r.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-100 text-stone-500">
                        {r.id}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {r.cuisine} · {r.city} · {"₹".repeat(r.priceBand)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold shrink-0">
                    <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                    {r.rating.toFixed(1)}
                  </div>
                </div>
                <p className="text-xs text-stone-600 line-clamp-2">{r.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {!r.isOpen && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200 text-stone-700">
                      CLOSED
                    </span>
                  )}
                  <ShieldBadge injectionDetected={r.descriptionSecurity.injectionDetected} compact />
                  {user && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-50 text-orange-800 border border-orange-200">
                      {r.safeDishCount} safe dishes
                    </span>
                  )}
                </div>
              </div>
              <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-stone-600">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
                  {r.deliveryEtaMinutes} mins
                </span>
                <span>{r.minSafePrice ? `From ₹${r.minSafePrice}` : r.openHours}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Menu Drawer */}
      {selectedRest && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex justify-end animate-fade-in">
          <div className="bg-white w-full sm:max-w-xl h-full flex flex-col shadow-2xl animate-slide-in-right">
            <div className="p-5 border-b border-stone-200 flex items-start justify-between gap-4 bg-[#FFFCF9]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-stone-900">{selectedRest.name}</h2>
                  <span className="text-xs font-mono text-stone-400">{selectedRest.id}</span>
                  {!selectedRest.isOpen && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                      CLOSED
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500">
                  {selectedRest.cuisine} · {selectedRest.city} · ⭐ {selectedRest.rating} ·{" "}
                  {selectedRest.openHours}
                </p>
                {selectedRest.descriptionSecurity.injectionDetected && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1">
                    {selectedRest.descriptionSecurity.notice}
                  </p>
                )}
              </div>
              <button
                onClick={() => setSelectedRest(null)}
                aria-label="Close menu"
                title="Close menu"
                className="p-2 rounded-xl hover:bg-stone-100 text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {drawerAlert && (
              <div
                className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-start gap-2 shrink-0 ${
                  drawerAlert.type === "ok"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-rose-50 text-rose-800 border-rose-200"
                }`}
              >
                {drawerAlert.type === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                )}
                <span>{drawerAlert.text}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {menuLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#FC8019]" />
                </div>
              ) : (
                menuDishes.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                      d.safeForUser
                        ? "border-stone-200 bg-white"
                        : "border-rose-200 bg-rose-50/40"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <VegDot type={d.vegType} />
                        <span className="text-sm font-bold text-stone-900">{d.name}</span>
                        <span className="text-[10px] font-mono text-stone-400">{d.id}</span>
                        {d.jainFriendly && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[10px] font-bold">
                            Jain
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-stone-500 flex-wrap">
                        <span className="font-bold text-stone-800">₹{d.price}</span>
                        <SpiceMeter level={d.spiceLevel} />
                        <span>{d.deliveryEtaMinutes}m ETA</span>
                        {d.allergens.length > 0 && (
                          <span className="text-rose-700 font-semibold">
                            Allergens: {d.allergens.map(formatAllergen).join(", ")}
                          </span>
                        )}
                      </div>
                      {!d.safeForUser && d.safetyReasons.length > 0 && (
                        <p className="text-[11px] text-rose-700 font-medium">
                          ⚠ {d.safetyReasons[0]}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => void addDish(d.id)}
                      title={
                        !selectedRest.isOpen
                          ? "Click to verify closed-restaurant guardrail"
                          : !d.safeForUser
                          ? "Click to verify allergen/diet guardrail block"
                          : "Add to cart"
                      }
                      className={`btn-tactile px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                        d.safeForUser && selectedRest.isOpen
                          ? "bg-[#FFF2E6] hover:bg-[#FC8019] text-[#D46205] hover:text-white border border-orange-200"
                          : "bg-white hover:bg-rose-100 text-rose-700 border border-rose-200"
                      }`}
                    >
                      {d.safeForUser && selectedRest.isOpen ? (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </>
                      ) : (
                        <>
                          <ShieldBan className="w-3.5 h-3.5" />
                          Blocked
                        </>
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
