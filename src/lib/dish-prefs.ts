"use client";

import { checkAllergenSafety, checkDietCompliance } from "./guardrails";

export type DietType = Parameters<typeof checkDietCompliance>[0];

export interface StoredDishPref {
  id: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
  price: number;
  rating: number;
  spiceLevel: number;
  savedAt: number;
}

const FAVORITES_KEY = "twiggy-favorites";
const RECENT_KEY = "twiggy-recent-dishes";
const MAX_ITEMS = 12;

function safeReadList(key: string): StoredDishPref[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteList(key: string, items: StoredDishPref[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getFavorites(): StoredDishPref[] {
  return safeReadList(FAVORITES_KEY);
}

export function getRecentDishes(): StoredDishPref[] {
  return safeReadList(RECENT_KEY);
}

export function toggleFavoriteDish(dish: StoredDishPref): StoredDishPref[] {
  const existing = safeReadList(FAVORITES_KEY);
  const found = existing.some((item) => item.id === dish.id);
  const next = found
    ? existing.filter((item) => item.id !== dish.id)
    : [{ ...dish, savedAt: Date.now() }, ...existing.filter((item) => item.id !== dish.id)];
  safeWriteList(FAVORITES_KEY, next);
  return next;
}

export function recordRecentDish(dish: StoredDishPref): StoredDishPref[] {
  const existing = safeReadList(RECENT_KEY).filter((item) => item.id !== dish.id);
  const next = [{ ...dish, savedAt: Date.now() }, ...existing].slice(0, MAX_ITEMS);
  safeWriteList(RECENT_KEY, next);
  return next;
}

/**
 * Filter saved browser-only dishes using the signed-in user's live diet and allergen rules.
 * If no user profile is present, returns items unmodified.
 */
export function filterSafeStoredDishes(
  items: StoredDishPref[],
  user: { diet: DietType; allergens: string[] } | null
): StoredDishPref[] {
  if (!user) return items;
  return items.filter((d) => {
    const dietCheck = checkDietCompliance(user.diet, {
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      name: d.name,
    });
    if (!dietCheck.ok) return false;

    const allergenCheck = checkAllergenSafety(user.allergens, {
      allergens: d.allergens,
      name: d.name,
      vegType: d.vegType,
    });
    return allergenCheck.ok;
  });
}
