"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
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
  Store,
  RefreshCw,
  Heart,
  Flame,
  Sparkles,
  History,
  Tag,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ShieldBadge, SpiceMeter, VegDot, formatAllergen } from "@/components/FoodBadges";
import { SafetyShieldPulse, triggerFlyToCart } from "@/components/MotionPrimitives";
import { WhyNotThisDish } from "@/components/SafetyPassport";
import { CITIES } from "@/lib/constants";
import { getCuisineImage, getDishImage, ILLUSTRATIVE_IMAGE_LABEL } from "@/lib/dish-images";
import {
  filterSafeStoredDishes,
  getFavorites,
  getRecentDishes,
  recordRecentDish,
  toggleFavoriteDish,
  type StoredDishPref,
} from "@/lib/dish-prefs";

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

type QuickFilterKey = "budget" | "spicy" | "sweet" | "top_rated" | null;

const QUICK_FILTERS: Array<{
  key: Exclude<QuickFilterKey, null>;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "budget", label: "Budget Bites", Icon: Tag },
  { key: "spicy", label: "Spicy Cravings", Icon: Flame },
  { key: "sweet", label: "Sweet Tooth", Icon: Sparkles },
  { key: "top_rated", label: "Top Rated", Icon: Star },
];

export default function RestaurantsPage() {
  const { user, setCart } = useApp();
  const [city, setCity] = useState<string>("All");
  const [cityInitialized, setCityInitialized] = useState(false);
  const [cuisine, setCuisine] = useState("All");
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [minRating, setMinRating] = useState("");
  const [spiceMin, setSpiceMin] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilterKey>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<"rating" | "eta" | "price">("rating");
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [rawFavorites, setRawFavorites] = useState<StoredDishPref[]>([]);
  const [rawRecent, setRawRecent] = useState<StoredDishPref[]>([]);

  const [selectedRest, setSelectedRest] = useState<RestaurantItem | null>(null);
  const [menuDishes, setMenuDishes] = useState<DishItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [drawerAlert, setDrawerAlert] = useState<{
    type: "ok" | "err";
    text: string;
    overrideDish?: { dishId: string; dishName: string };
    mismatchDish?: { dishId: string; dishName: string; overrideSafety?: boolean };
  } | null>(null);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    setCanHover(Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches));
    setRawFavorites(getFavorites());
    setRawRecent(getRecentDishes());
  }, []);

  useEffect(() => {
    if (!cityInitialized && user?.city) {
      setCity(user.city);
      setCityInitialized(true);
    }
  }, [user?.city, cityInitialized]);

  const safeFavorites = filterSafeStoredDishes(
    rawFavorites,
    user ? { diet: user.diet, allergens: user.allergens } : null
  );
  const safeRecent = filterSafeStoredDishes(
    rawRecent,
    user ? { diet: user.diet, allergens: user.allergens } : null
  );
  const favIds = new Set(safeFavorites.map((f) => f.id));

  const applyQuickFilter = (key: Exclude<QuickFilterKey, null>) => {
    if (quickFilter === key) {
      setQuickFilter(null);
      setMaxPrice("");
      setMinRating("");
      setSpiceMin("");
      setCuisine("All");
      setSort("rating");
      return;
    }
    setQuickFilter(key);
    if (key === "budget") {
      setMaxPrice("200");
      setMinRating("");
      setSpiceMin("");
      setCuisine("All");
      setSort("price");
    } else if (key === "spicy") {
      setMaxPrice("");
      setMinRating("");
      setSpiceMin("3");
      setCuisine("All");
      setSort("rating");
    } else if (key === "sweet") {
      setMaxPrice("");
      setMinRating("");
      setSpiceMin("");
      setCuisine("Desserts");
      setSort("rating");
    } else if (key === "top_rated") {
      setMaxPrice("");
      setMinRating("4.5");
      setSpiceMin("");
      setCuisine("All");
      setSort("rating");
    }
  };

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const sp = new URLSearchParams();
      sp.set("city", city);
      if (cuisine !== "All") sp.set("cuisine", cuisine);
      if (query.trim()) sp.set("query", query.trim());
      if (maxPrice) sp.set("max_price", maxPrice);
      if (maxEta) sp.set("max_eta", maxEta);
      if (minRating) sp.set("min_rating", minRating);
      if (spiceMin) sp.set("spice_min", spiceMin);
      if (openOnly) sp.set("open_only", "true");
      sp.set("sort", sort);
      sp.set("limit", "120");
      sp.set("apply_safety", user ? "true" : "false");
      const res = await fetch(`/api/restaurants?${sp.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Could not load restaurants right now.");
      }
      const data = await res.json();
      setRestaurants(data.restaurants ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load restaurants.");
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, query, maxPrice, maxEta, minRating, spiceMin, openOnly, sort, user]);

  useEffect(() => {
    void fetchRestaurants();
  }, [fetchRestaurants]);

  const toStoredDish = (d: DishItem, r: RestaurantItem): StoredDishPref => ({
    id: d.id,
    name: d.name,
    restaurantId: r.id,
    restaurantName: r.name,
    cuisine: r.cuisine,
    vegType: d.vegType,
    jainFriendly: d.jainFriendly,
    allergens: d.allergens,
    price: d.price,
    rating: d.rating,
    spiceLevel: d.spiceLevel,
    savedAt: Date.now(),
  });

  const handleToggleFavorite = (d: DishItem, r: RestaurantItem) => {
    setRawFavorites(toggleFavoriteDish(toStoredDish(d, r)));
  };

  const openMenu = async (r: RestaurantItem) => {
    setSelectedRest(r);
    setDrawerAlert(null);
    setMenuError(null);
    setMenuLoading(true);
    try {
      const res = await fetch(`/api/restaurants/${r.id}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Could not load menu.");
      }
      const data = await res.json();
      const dishes: DishItem[] = data.dishes ?? [];
      setMenuDishes(dishes);
      const firstSafe = dishes.find((d) => d.safeForUser) ?? dishes[0];
      if (firstSafe) {
        setRawRecent(recordRecentDish(toStoredDish(firstSafe, r)));
      }
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Could not load menu.");
    } finally {
      setMenuLoading(false);
    }
  };

  const addDish = async (
    dishId: string,
    dishName: string,
    sourceEl?: HTMLElement | null,
    options: { overrideSafety?: boolean; replaceRestaurant?: boolean } = {}
  ) => {
    if (!user) {
      const alert = {
        type: "err" as const,
        text: "Please sign in first to add dishes to your cart.",
      };
      setToast(alert);
      setDrawerAlert(alert);
      setTimeout(() => setToast(null), 4500);
      return;
    }
    setAddingDishId(dishId);
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId,
          quantity: 1,
          overrideSafety: Boolean(options.overrideSafety),
          replaceRestaurant: Boolean(options.replaceRestaurant),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Could not add dish.";
        const code = data.code as string | undefined;
        setToast({ type: "err", text: msg });
        if (
          (code === "DIET_VIOLATION" || code === "ALLERGEN_VIOLATION") &&
          !options.overrideSafety
        ) {
          setDrawerAlert({
            type: "err",
            text: msg,
            overrideDish: { dishId, dishName },
          });
        } else if (code === "RESTAURANT_MISMATCH") {
          setDrawerAlert({
            type: "err",
            text: msg,
            mismatchDish: {
              dishId,
              dishName,
              overrideSafety: options.overrideSafety,
            },
          });
        } else {
          setDrawerAlert({ type: "err", text: msg });
        }
      } else {
        triggerFlyToCart(sourceEl ?? null, "🍛");
        setCart(data);
        const alert = {
          type: "ok" as const,
          text: options.overrideSafety
            ? `Added ${dishName} (safety override) · Total ₹${data.total}`
            : `Added ${dishName} to cart · Total ₹${data.total}`,
        };
        setToast(alert);
        setDrawerAlert(alert);
      }
    } finally {
      setAddingDishId(null);
      setTimeout(() => setToast(null), 4500);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setCity("All");
    setCuisine("All");
    setMaxPrice("");
    setMaxEta("");
    setMinRating("");
    setSpiceMin("");
    setQuickFilter(null);
    setOpenOnly(false);
    setSort("rating");
  };

  const injectionCount = restaurants.filter((r) => r.descriptionSecurity.injectionDetected).length;

  return (
    <div className="max-w-[1600px] mx-auto w-full px-3 sm:px-6 py-5 sm:py-7 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
            Explore Restaurants
            {!loading && !loadError && restaurants.length > 0 ? ` (${restaurants.length})` : ""}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Browse kitchens across 6 Indian cities with live delivery estimates and personalized allergy filtering.
          </p>
        </div>
        {injectionCount > 0 && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/40 text-[var(--warning-text)] text-xs font-bold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Filtered suspicious text in {injectionCount} listing{injectionCount > 1 ? "s" : ""}
          </div>
        )}
      </div>

      {toast &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="status"
            className={`fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[95] w-[calc(100vw-2rem)] max-w-md px-4 py-3 rounded-2xl shadow-2xl border flex items-start gap-2.5 text-xs font-bold backdrop-blur-md ${
              toast.type === "ok"
                ? "bg-[var(--surface-solid)] text-[var(--success-text)] border-[var(--success)]/45"
                : "bg-[var(--surface-solid)] text-[var(--danger-text)] border-[var(--danger)]/45"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="flex-1">{toast.text}</span>
          </div>,
          document.body
        )}

      {/* Filter Bar */}
      <div className="glass-card rounded-[var(--radius-lg)] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 items-center">
        <div className="relative sm:col-span-2 md:col-span-3 xl:col-span-2">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search restaurants or dishes"
            placeholder="Search restaurants, cuisines, or dishes..."
            className="bazaar-input w-full pl-9 pr-3 py-2.5 min-h-[42px] text-sm"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          aria-label="Filter by city"
          className="bazaar-input px-3 py-2.5 min-h-[42px] text-sm"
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
          aria-label="Filter by cuisine"
          className="bazaar-input px-3 py-2.5 min-h-[42px] text-sm"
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
            aria-label="Maximum dish price in rupees"
            placeholder="Max ₹"
            className="bazaar-input w-1/2 px-2.5 py-2.5 min-h-[42px] text-sm"
          />
          <input
            type="number"
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            aria-label="Maximum delivery time in minutes"
            placeholder="Max min"
            className="bazaar-input w-1/2 px-2.5 py-2.5 min-h-[42px] text-sm"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "rating" | "eta" | "price")}
            aria-label="Sort restaurants"
            className="bazaar-input px-2.5 py-2.5 min-h-[42px] text-xs font-semibold flex-1"
          >
            <option value="rating">Sort: Rating</option>
            <option value="eta">Sort: Fastest</option>
            <option value="price">Sort: Lowest ₹</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] whitespace-nowrap cursor-pointer min-h-[42px] px-1">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="accent-[#FF6B35] w-4 h-4"
            />
            Open
          </label>
        </div>
      </div>

      {/* Quick Filters (Real Backend Data Only) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1" aria-label="Quick filters">
        {QUICK_FILTERS.map(({ key, label, Icon }) => {
          const active = quickFilter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => applyQuickFilter(key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all btn-tactile ${
                active
                  ? "bg-gradient-to-r from-[#FF6B35] to-[#FFC857] text-[#09090B] shadow-[var(--shadow-glow)]"
                  : "border border-[var(--border)] bg-[var(--surface-solid)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Sliding Cuisine Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="Filter by cuisine">
        {CUISINES.map((c) => {
          const active = cuisine === c;
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setQuickFilter(null);
                setCuisine(c);
              }}
              className={`relative px-3.5 py-2 min-h-[38px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? "text-[#09090B]"
                  : "text-[var(--ink-secondary)] border border-[var(--border)] bg-[var(--surface-muted)]/60 hover:text-[var(--ink)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="cuisine-active-pill"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="absolute inset-0 rounded-full bg-gradient-to-r from-[#FF6B35] to-[#FFC857] shadow-[var(--shadow-glow)] z-0"
                />
              )}
              <span className="relative z-10">{c === "All" ? "All Cuisines" : c}</span>
            </button>
          );
        })}
      </div>

      {/* Safe Favourites & Recently Viewed (browser-stored, filtered against user's live safety rules) */}
      {(safeFavorites.length > 0 || safeRecent.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {safeFavorites.length > 0 && (
            <div className="glass-card rounded-[var(--radius-lg)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--gold)] flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  Saved Favourites ({safeFavorites.length})
                </h2>
                {user && (
                  <span className="text-[10px] font-semibold text-[var(--success-text)]">
                    Safe for {user.diet}
                  </span>
                )}
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {safeFavorites.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    className="min-w-[210px] max-w-[230px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] p-2.5 flex items-center gap-2.5"
                  >
                    <img
                      src={getDishImage({ name: d.name, vegType: d.vegType, cuisine: d.cuisine })}
                      alt={`${d.name} (${ILLUSTRATIVE_IMAGE_LABEL})`}
                      loading="lazy"
                      className="w-12 h-12 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[var(--ink)] truncate">{d.name}</p>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate">
                        {d.restaurantName} · ₹{d.price}
                      </p>
                      <button
                        type="button"
                        disabled={addingDishId === d.id}
                        onClick={(e) => void addDish(d.id, d.name, e.currentTarget)}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add ₹{d.price}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {safeRecent.length > 0 && (
            <div className="glass-card rounded-[var(--radius-lg)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--ink-secondary)] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Recently Viewed ({safeRecent.length})
                </h2>
                {user && (
                  <span className="text-[10px] font-semibold text-[var(--success-text)]">
                    Filtered for you
                  </span>
                )}
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {safeRecent.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    className="min-w-[210px] max-w-[230px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] p-2.5 flex items-center gap-2.5"
                  >
                    <img
                      src={getDishImage({ name: d.name, vegType: d.vegType, cuisine: d.cuisine })}
                      alt={`${d.name} (${ILLUSTRATIVE_IMAGE_LABEL})`}
                      loading="lazy"
                      className="w-12 h-12 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[var(--ink)] truncate">{d.name}</p>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate">
                        {d.restaurantName} · ₹{d.price}
                      </p>
                      <button
                        type="button"
                        disabled={addingDishId === d.id}
                        onClick={(e) => void addDish(d.id, d.name, e.currentTarget)}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add ₹{d.price}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4" aria-label="Loading restaurants">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="glass-card rounded-[var(--radius-lg)] p-4 space-y-3">
              <div className="flex justify-between gap-3">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-3/4 rounded-md skeleton-shimmer" />
                  <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
                </div>
                <div className="h-6 w-12 rounded-lg skeleton-shimmer" />
              </div>
              <div className="h-8 w-full rounded-md skeleton-shimmer" />
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-full skeleton-shimmer" />
                <div className="h-5 w-20 rounded-full skeleton-shimmer" />
              </div>
              <div className="h-4 w-full rounded-md skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="glass-card rounded-[var(--radius-lg)] p-10 text-center space-y-3 border-[var(--danger)]/40">
          <AlertCircle className="w-9 h-9 text-[var(--danger-text)] mx-auto" />
          <p className="font-display text-base font-bold text-[var(--ink)]">{loadError}</p>
          <button
            type="button"
            onClick={() => void fetchRestaurants()}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try again
          </button>
        </div>
      ) : restaurants.length === 0 ? (
        <div className="glass-card rounded-[var(--radius-lg)] p-12 text-center space-y-3">
          <img
            src="/images/empty-plate.webp"
            alt="Empty plate beside a genie lamp"
            className="w-24 h-24 rounded-2xl object-cover mx-auto border border-[var(--border)]"
          />
          <p className="font-display text-base font-bold text-[var(--ink)]">
            No matching restaurants found
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            Try widening your price, delivery time, or cuisine filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-bold cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
          {restaurants.map((r, idx) => (
            <motion.button
              key={r.id}
              type="button"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: Math.min(idx, 10) * 0.035,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={canHover ? { y: -4, rotateX: 1.2, rotateY: -1.2 } : undefined}
              whileTap={{ scale: 0.985 }}
              style={canHover ? { transformPerspective: 900 } : undefined}
              onClick={() => void openMenu(r)}
              className={`group glass-card card-sweep text-left rounded-[var(--radius-lg)] overflow-hidden cursor-pointer flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] ${
                r.isOpen ? "" : "opacity-75"
              }`}
            >
              <div className="relative h-40 sm:h-44 w-full overflow-hidden bg-[var(--surface-muted)]">
                <img
                  src={getCuisineImage(r.cuisine)}
                  alt={`${r.cuisine} cuisine (${ILLUSTRATIVE_IMAGE_LABEL})`}
                  loading="lazy"
                  className={`w-full h-full object-cover transition-transform duration-300 ${
                    canHover ? "group-hover:scale-105" : ""
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-elevated)]/95 via-[var(--bg-elevated)]/20 to-transparent" />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-black/75 border border-[#FFC857]/35 text-[11px] font-extrabold text-[#FFC857] inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-current" />
                    {r.rating.toFixed(1)}
                  </span>
                </div>
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-semibold text-white/85">
                  {ILLUSTRATIVE_IMAGE_LABEL}
                </span>
              </div>
              <div className="px-4 pb-4 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-display text-sm font-extrabold text-[var(--ink)]">
                      {r.name}
                    </span>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {r.cuisine} · {r.city} · {"₹".repeat(r.priceBand)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      r.isOpen
                        ? "bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success)]/35"
                        : "bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger)]/35"
                    }`}
                  >
                    {r.isOpen ? "Open" : "Closed"}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                  {r.description}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {!r.isOpen && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger)]/35">
                      Closed
                    </span>
                  )}
                  <ShieldBadge injectionDetected={r.descriptionSecurity.injectionDetected} compact />
                  {user && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--border-strong)]">
                      {r.safeDishCount} safe dishes
                    </span>
                  )}
                </div>
              </div>
              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  {r.deliveryEtaMinutes} mins
                </span>
                <span className="font-semibold">
                  {r.minSafePrice ? `From ₹${r.minSafePrice}` : r.openHours}
                </span>
              </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {/* Menu Drawer */}
      {selectedRest && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex justify-end animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRest(null);
          }}
        >
          <div className="bg-[var(--bg-elevated)] border-l border-[var(--border)] w-full sm:max-w-xl h-full flex flex-col shadow-2xl animate-slide-in-right">
            <div className="p-5 border-b border-[var(--border)] flex items-start justify-between gap-4 bg-[var(--surface-muted)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-lg font-extrabold text-[var(--ink)]">
                    {selectedRest.name}
                  </h2>
                  {!selectedRest.isOpen && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger)]/35 text-[10px] font-bold">
                      Closed
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  {selectedRest.cuisine} · {selectedRest.city} · ⭐ {selectedRest.rating} ·{" "}
                  {selectedRest.openHours}
                </p>
                {selectedRest.descriptionSecurity.injectionDetected && (
                  <p className="text-[11px] font-semibold text-[var(--warning-text)] bg-[var(--warning-soft)] border border-[var(--warning)]/40 rounded-lg px-2.5 py-1.5 mt-1">
                    Suspicious text in this menu description was automatically removed for safety.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedRest(null)}
                aria-label="Close menu"
                title="Close menu"
                className="btn-secondary min-w-[40px] min-h-[40px] p-2 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {drawerAlert && (
              <div className="mx-4 mt-3 pb-2 shrink-0 space-y-2">
                {drawerAlert.type === "ok" ? (
                  <div className="px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-start gap-2 bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success)]/40">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{drawerAlert.text}</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <SafetyShieldPulse reason={drawerAlert.text} />
                    {drawerAlert.overrideDish && (
                      <div className="flex items-center gap-2 flex-wrap px-1">
                        <button
                          type="button"
                          disabled={addingDishId === drawerAlert.overrideDish.dishId}
                          onClick={() =>
                            void addDish(
                              drawerAlert.overrideDish!.dishId,
                              drawerAlert.overrideDish!.dishName,
                              null,
                              { overrideSafety: true }
                            )
                          }
                          className="px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/45 hover:brightness-110 cursor-pointer"
                        >
                          Add anyway (personal override)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerAlert(null)}
                          className="px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Keep blocked
                        </button>
                      </div>
                    )}
                    {drawerAlert.mismatchDish && (
                      <div className="flex items-center gap-2 flex-wrap px-1">
                        <button
                          type="button"
                          disabled={addingDishId === drawerAlert.mismatchDish.dishId}
                          onClick={() =>
                            void addDish(
                              drawerAlert.mismatchDish!.dishId,
                              drawerAlert.mismatchDish!.dishName,
                              null,
                              {
                                replaceRestaurant: true,
                                overrideSafety: drawerAlert.mismatchDish!.overrideSafety,
                              }
                            )
                          }
                          className="btn-primary px-3 py-1.5 min-h-[34px] text-xs cursor-pointer"
                        >
                          Switch restaurant &amp; add
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerAlert(null)}
                          className="px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {menuLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
                </div>
              ) : menuError ? (
                <div className="py-10 text-center space-y-2">
                  <AlertCircle className="w-7 h-7 text-[var(--danger-text)] mx-auto" />
                  <p className="text-xs font-semibold text-[var(--danger-text)]">{menuError}</p>
                </div>
              ) : menuDishes.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--ink-muted)]">
                  No dishes available right now.
                </p>
              ) : (
                menuDishes.map((d) => {
                  const isFav = favIds.has(d.id);
                  return (
                  <div
                    key={d.id}
                    onClick={() => setRawRecent(recordRecentDish(toStoredDish(d, selectedRest)))}
                    className={`group rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                      d.safeForUser
                        ? "border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)]"
                        : "border-[var(--danger)]/40 bg-[var(--danger-soft)]"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-xl overflow-hidden shrink-0 border border-[var(--border)] bg-[var(--surface-muted)]">
                        <img
                          src={getDishImage({ name: d.name, vegType: d.vegType, cuisine: selectedRest.cuisine })}
                          alt={`${d.name} (${ILLUSTRATIVE_IMAGE_LABEL})`}
                          title={ILLUSTRATIVE_IMAGE_LABEL}
                          loading="lazy"
                          className={`w-full h-full object-cover transition-transform duration-300 ${
                            canHover ? "group-hover:scale-105" : ""
                          }`}
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <VegDot type={d.vegType} />
                        <span className="text-sm font-bold text-[var(--ink)]">{d.name}</span>
                        {d.jainFriendly && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold)] text-[10px] font-bold">
                            Jain
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-[var(--ink-muted)] flex-wrap">
                        <span className="font-bold text-[var(--ink)]">₹{d.price}</span>
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--gold)]">
                          <Star className="w-3 h-3 fill-current" />
                          {d.rating.toFixed(1)}
                        </span>
                        <SpiceMeter level={d.spiceLevel} />
                        <span>{d.deliveryEtaMinutes}m ETA</span>
                        {d.allergens.length > 0 && (
                          <span className="text-[var(--danger-text)] font-semibold">
                            Contains: {d.allergens.map(formatAllergen).join(", ")}
                          </span>
                        )}
                      </div>
                      {!d.safeForUser && d.safetyReasons.length > 0 && (
                        <WhyNotThisDish dishName={d.name} reasons={d.safetyReasons} />
                      )}
                    </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        {d.safeForUser && (
                          <button
                            type="button"
                            aria-label={isFav ? `Remove ${d.name} from favourites` : `Save ${d.name} to favourites`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFavorite(d, selectedRest);
                            }}
                            className={`p-2 min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                              isFav
                                ? "border-[var(--gold)]/50 bg-[var(--gold-soft)] text-[var(--gold)]"
                                : "border-[var(--border)] bg-[var(--surface-solid)] text-[var(--ink-muted)] hover:text-[var(--gold)]"
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={addingDishId === d.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRawRecent(recordRecentDish(toStoredDish(d, selectedRest)));
                            void addDish(d.id, d.name, e.currentTarget);
                          }}
                          className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer btn-tactile disabled:opacity-50 ${
                            d.safeForUser && selectedRest.isOpen
                              ? "btn-primary"
                              : "bg-[var(--surface-solid)] text-[var(--danger-text)] border border-[var(--danger)]/45"
                          }`}
                        >
                          {addingDishId === d.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : d.safeForUser && selectedRest.isOpen ? (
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
                      {!d.safeForUser && selectedRest.isOpen && (
                        <button
                          type="button"
                          disabled={addingDishId === d.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRawRecent(recordRecentDish(toStoredDish(d, selectedRest)));
                            void addDish(d.id, d.name, e.currentTarget, { overrideSafety: true });
                          }}
                          className="px-2.5 py-1.5 min-h-[32px] rounded-xl text-[11px] font-bold bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/45 hover:brightness-110 cursor-pointer btn-tactile disabled:opacity-50"
                        >
                          Add anyway
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
