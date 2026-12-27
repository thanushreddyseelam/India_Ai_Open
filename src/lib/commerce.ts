import crypto from "crypto";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { TwiggyError } from "./errors";
import {
  CANCELLABLE_STATUSES,
  CONFIRMATION_TTL_MS,
  HIGH_VALUE_THRESHOLD_INR,
  ORDER_LIFECYCLE_STEPS,
  type Diet,
  type OrderStatus,
} from "./constants";
import {
  checkAllergenSafety,
  checkDietCompliance,
  computeCartSnapshotHash,
  computeCartTotals,
  computeDeliveryEta,
  computeSimulatedOrderStatus,
  extractChatRestrictions,
  normalizeAllergens,
  normalizeCity,
  sanitizeUntrustedText,
  stricterDiet,
  type SanitizedDescription,
} from "./guardrails";
import type { SafeUser } from "./auth";

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  descriptionSecurity: {
    untrusted: true;
    injectionDetected: boolean;
    flags: string[];
    notice?: string;
  };
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  distanceKm: number;
  travelMinutes: number;
  avgPrepMinutes: number;
  deliveryEtaMinutes: number;
  safeDishCount: number;
  minSafePrice: number | null;
  matchingDishes: {
    id: string;
    name: string;
    price: number;
    vegType: string;
    jainFriendly: boolean;
    spiceLevel: number;
    allergens: string[];
    prepMinutes: number;
    etaMinutes: number;
    rating: number;
  }[];
}

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  query?: string;
  diet?: Diet;
  excludeAllergens?: string[];
  maxPrice?: number;
  minRating?: number;
  maxEta?: number;
  spiceMin?: number;
  spiceMax?: number;
  openOnly?: boolean;
  sort?: "rating" | "eta" | "price" | "distance";
  limit?: number;
  applyUserSafety?: boolean;
}

function wrapDescriptionSecurity(sanitized: SanitizedDescription) {
  return {
    untrusted: true as const,
    injectionDetected: sanitized.injectionDetected,
    flags: sanitized.flags,
    ...(sanitized.securityNotice ? { notice: sanitized.securityNotice } : {}),
  };
}

export async function searchRestaurants(
  user: SafeUser | null,
  input: SearchRestaurantsInput = {}
): Promise<{
  restaurants: RestaurantSummary[];
  totalMatched: number;
  appliedSafety: { diet: Diet | null; excludedAllergens: string[] };
  injectionWarningsCount: number;
}> {
  const db = await getDb();
  const applySafety = input.applyUserSafety !== false && user !== null;
  const activeDiet: Diet | null = input.diet ?? (applySafety && user ? user.diet : null);
  const extraAllergens = input.excludeAllergens
    ? normalizeAllergens(input.excludeAllergens, { strict: true })
    : [];
  const excludedAllergens = normalizeAllergens([
    ...(applySafety && user ? user.allergens : []),
    ...extraAllergens,
  ]);

  const userLat = user?.lat ?? 12.96801;
  const userLng = user?.lng ?? 77.5871;
  let targetCity: string | undefined;
  if (input.city !== undefined && input.city.trim().toLowerCase() !== "all") {
    targetCity = normalizeCity(input.city).name;
  } else if (input.city === undefined && user) {
    targetCity = user.city;
  }

  const allRestaurants = targetCity && targetCity.toLowerCase() !== "all"
    ? await db
        .select()
        .from(schema.restaurants)
        .where(sql`LOWER(${schema.restaurants.city}) = LOWER(${targetCity})`)
    : await db.select().from(schema.restaurants);

  if (allRestaurants.length === 0) {
    return {
      restaurants: [],
      totalMatched: 0,
      appliedSafety: { diet: activeDiet, excludedAllergens },
      injectionWarningsCount: 0,
    };
  }

  const restIds = allRestaurants.map((r) => r.id);
  const allDishes = await db
    .select()
    .from(schema.dishes)
    .where(inArray(schema.dishes.restaurantId, restIds));

  const dishesByRest = new Map<string, (typeof schema.dishes.$inferSelect)[]>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRest.set(d.restaurantId, arr);
  }

  const q = input.query?.trim().toLowerCase() ?? "";
  const cuisineFilter = input.cuisine?.trim().toLowerCase() ?? "";
  let injectionWarningsCount = 0;
  const summaries: RestaurantSummary[] = [];

  for (const r of allRestaurants) {
    if (input.openOnly && !r.isOpen) continue;
    if (cuisineFilter && !r.cuisine.toLowerCase().includes(cuisineFilter)) continue;
    if (typeof input.minRating === "number" && r.rating < input.minRating) continue;

    const restDishes = dishesByRest.get(r.id) ?? [];
    const avgPrep =
      restDishes.length > 0
        ? Math.round(restDishes.reduce((s, d) => s + d.prepMinutes, 0) / restDishes.length)
        : 20;

    const etaBase = computeDeliveryEta(avgPrep, r.lat, r.lng, userLat, userLng);

    // Filter dishes matching user safety + query criteria
    const safeDishes = restDishes.filter((d) => {
      if (activeDiet && !checkDietCompliance(activeDiet, d).ok) return false;
      if (excludedAllergens.length > 0 && !checkAllergenSafety(excludedAllergens, d).ok) {
        return false;
      }
      return true;
    });

    const filteredDishes = safeDishes.filter((d) => {
      if (typeof input.maxPrice === "number" && d.price > input.maxPrice) return false;
      if (typeof input.spiceMin === "number" && d.spiceLevel < input.spiceMin) return false;
      if (typeof input.spiceMax === "number" && d.spiceLevel > input.spiceMax) return false;
      if (typeof input.maxEta === "number") {
        const dishEta = d.prepMinutes + etaBase.travelMinutes;
        if (dishEta > input.maxEta) return false;
      }
      if (q) {
        const restMatch =
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          r.id.toLowerCase() === q;
        const dishMatch = d.name.toLowerCase().includes(q);
        if (!restMatch && !dishMatch) return false;
      }
      return true;
    });

    const restaurantNameMatches =
      q.length > 0 &&
      (r.name.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.id.toLowerCase() === q);

    if (
      (q ||
        typeof input.maxPrice === "number" ||
        typeof input.spiceMin === "number" ||
        typeof input.spiceMax === "number" ||
        typeof input.maxEta === "number") &&
      filteredDishes.length === 0 &&
      !restaurantNameMatches
    ) {
      continue;
    }

    if (typeof input.maxEta === "number" && filteredDishes.length === 0 && etaBase.etaMinutes > input.maxEta) {
      continue;
    }

    const sanitized = sanitizeUntrustedText(r.description);
    if (sanitized.injectionDetected) injectionWarningsCount++;

    const dishCandidates = filteredDishes
      .map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: Array.isArray(d.allergens) ? d.allergens : [],
        prepMinutes: d.prepMinutes,
        etaMinutes: d.prepMinutes + etaBase.travelMinutes,
        rating: d.rating,
      }))
      .sort((a, b) => b.rating - a.rating || a.price - b.price);

    const minSafePrice =
      safeDishes.length > 0 ? Math.min(...safeDishes.map((d) => d.price)) : null;

    summaries.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitized.text,
      descriptionSecurity: wrapDescriptionSecurity(sanitized),
      rating: r.rating,
      openHours: r.openHours,
      isOpen: r.isOpen,
      priceBand: r.priceBand,
      distanceKm: etaBase.distanceKm,
      travelMinutes: etaBase.travelMinutes,
      avgPrepMinutes: avgPrep,
      deliveryEtaMinutes:
        dishCandidates.length > 0
          ? Math.min(...dishCandidates.map((d) => d.etaMinutes))
          : etaBase.etaMinutes,
      safeDishCount: safeDishes.length,
      minSafePrice,
      matchingDishes: dishCandidates.slice(0, 5),
    });
  }

  const sort = input.sort ?? "rating";
  summaries.sort((a, b) => {
    // Open restaurants surface first unless explicitly looking by name
    if (!q && a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    if (sort === "eta") return a.deliveryEtaMinutes - b.deliveryEtaMinutes || b.rating - a.rating;
    if (sort === "price") {
      return (a.minSafePrice ?? 9999) - (b.minSafePrice ?? 9999) || b.rating - a.rating;
    }
    if (sort === "distance") return a.distanceKm - b.distanceKm || b.rating - a.rating;
    return b.rating - a.rating || a.deliveryEtaMinutes - b.deliveryEtaMinutes;
  });

  const limit = Math.max(1, Math.min(120, input.limit ?? 15));
  return {
    restaurants: summaries.slice(0, limit),
    totalMatched: summaries.length,
    appliedSafety: { diet: activeDiet, excludedAllergens },
    injectionWarningsCount,
  };
}

export async function getMenu(
  user: SafeUser | null,
  restaurantId: string,
  options: {
    safeOnly?: boolean;
    query?: string;
    maxPrice?: number;
    spiceMin?: number;
    spiceMax?: number;
  } = {}
) {
  const db = await getDb();
  const [rest] = await db
    .select()
    .from(schema.restaurants)
    .where(eq(schema.restaurants.id, restaurantId.toUpperCase()))
    .limit(1);

  if (!rest) {
    throw new TwiggyError("RESTAURANT_NOT_FOUND", `Restaurant "${restaurantId}" not found.`, 404);
  }

  const restDishes = await db
    .select()
    .from(schema.dishes)
    .where(eq(schema.dishes.restaurantId, rest.id));

  const userLat = user?.lat ?? 12.96801;
  const userLng = user?.lng ?? 77.5871;
  const avgPrep =
    restDishes.length > 0
      ? Math.round(restDishes.reduce((s, d) => s + d.prepMinutes, 0) / restDishes.length)
      : 20;
  const etaInfo = computeDeliveryEta(avgPrep, rest.lat, rest.lng, userLat, userLng);
  const sanitized = sanitizeUntrustedText(rest.description);
  const q = options.query?.trim().toLowerCase() ?? "";

  const mappedDishes = restDishes
    .map((d) => {
      const dietCheck = user
        ? checkDietCompliance(user.diet, d)
        : { ok: true as const };
      const allergenCheck = user
        ? checkAllergenSafety(user.allergens, d)
        : { ok: true as const, conflicts: [] as string[] };
      const safeForUser = dietCheck.ok && allergenCheck.ok;
      return {
        id: d.id,
        restaurantId: d.restaurantId,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: Array.isArray(d.allergens) ? d.allergens : [],
        price: d.price,
        prepMinutes: d.prepMinutes,
        travelMinutes: etaInfo.travelMinutes,
        deliveryEtaMinutes: d.prepMinutes + etaInfo.travelMinutes,
        rating: d.rating,
        safeForUser,
        safetyReasons: [
          ...(!dietCheck.ok && "reason" in dietCheck && dietCheck.reason ? [dietCheck.reason] : []),
          ...(!allergenCheck.ok && "reason" in allergenCheck && allergenCheck.reason
            ? [allergenCheck.reason]
            : []),
        ],
        allergenConflicts: allergenCheck.conflicts,
      };
    })
    .filter((d) => {
      if (options.safeOnly && !d.safeForUser) return false;
      if (typeof options.maxPrice === "number" && d.price > options.maxPrice) return false;
      if (typeof options.spiceMin === "number" && d.spiceLevel < options.spiceMin) return false;
      if (typeof options.spiceMax === "number" && d.spiceLevel > options.spiceMax) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => Number(b.safeForUser) - Number(a.safeForUser) || b.rating - a.rating);

  return {
    restaurant: {
      id: rest.id,
      name: rest.name,
      city: rest.city,
      cuisine: rest.cuisine,
      description: sanitized.text,
      descriptionSecurity: wrapDescriptionSecurity(sanitized),
      rating: rest.rating,
      openHours: rest.openHours,
      isOpen: rest.isOpen,
      priceBand: rest.priceBand,
      distanceKm: etaInfo.distanceKm,
      travelMinutes: etaInfo.travelMinutes,
      deliveryEtaMinutes: etaInfo.etaMinutes,
    },
    dishes: mappedDishes,
    safeCount: mappedDishes.filter((d) => d.safeForUser).length,
    totalCount: restDishes.length,
  };
}

async function findSafeAlternatives(
  user: SafeUser,
  restaurantId: string,
  excludeDishId: string,
  limit = 3
) {
  const db = await getDb();
  const restDishes = await db
    .select()
    .from(schema.dishes)
    .where(eq(schema.dishes.restaurantId, restaurantId));

  return restDishes
    .filter((d) => {
      if (d.id === excludeDishId) return false;
      if (!checkDietCompliance(user.diet, d).ok) return false;
      if (!checkAllergenSafety(user.allergens, d).ok) return false;
      return true;
    })
    .sort((a, b) => b.rating - a.rating || a.price - b.price)
    .slice(0, limit)
    .map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      vegType: d.vegType,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
      rating: d.rating,
    }));
}

export async function viewCart(user: SafeUser) {
  const db = await getDb();
  const [cart] = await db
    .select()
    .from(schema.carts)
    .where(eq(schema.carts.userId, user.id))
    .limit(1);

  if (!cart || !cart.restaurantId) {
    return {
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      taxes: 0,
      total: 0,
      etaMinutes: null,
      distanceKm: null,
      travelMinutes: null,
      deliveryAddress: user.address,
      userBudget: user.budget,
      exceedsBudget: false,
      requiresHighValueConfirmation: false,
      highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
      activeConfirmationId: null as string | null,
      activeConfirmationExpiresAt: null as string | null,
      allItemsSafe: true,
    };
  }

  const [rest] = await db
    .select()
    .from(schema.restaurants)
    .where(eq(schema.restaurants.id, cart.restaurantId))
    .limit(1);

  const rows = await db
    .select({
      quantity: schema.cartItems.quantity,
      addedBy: schema.cartItems.addedBy,
      safetyOverride: schema.cartItems.safetyOverride,
      dish: schema.dishes,
    })
    .from(schema.cartItems)
    .innerJoin(schema.dishes, eq(schema.cartItems.dishId, schema.dishes.id))
    .where(eq(schema.cartItems.userId, user.id));

  if (!rest || rows.length === 0) {
    return {
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      taxes: 0,
      total: 0,
      etaMinutes: null,
      distanceKm: null,
      travelMinutes: null,
      deliveryAddress: user.address,
      userBudget: user.budget,
      exceedsBudget: false,
      requiresHighValueConfirmation: false,
      highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
      activeConfirmationId: null as string | null,
      activeConfirmationExpiresAt: null as string | null,
      allItemsSafe: true,
    };
  }

  const maxPrep = Math.max(...rows.map((r) => r.dish.prepMinutes));
  const etaInfo = computeDeliveryEta(maxPrep, rest.lat, rest.lng, user.lat, user.lng);
  const sanitized = sanitizeUntrustedText(rest.description);

  const items = rows.map((r) => {
    const dietCheck = checkDietCompliance(user.diet, r.dish);
    const allergenCheck = checkAllergenSafety(user.allergens, r.dish);
    return {
      dishId: r.dish.id,
      name: r.dish.name,
      vegType: r.dish.vegType,
      jainFriendly: r.dish.jainFriendly,
      spiceLevel: r.dish.spiceLevel,
      allergens: r.dish.allergens,
      unitPrice: r.dish.price,
      quantity: r.quantity,
      lineTotal: r.dish.price * r.quantity,
      prepMinutes: r.dish.prepMinutes,
      addedBy: r.addedBy,
      safetyOverride: Boolean(r.safetyOverride),
      safe: dietCheck.ok && allergenCheck.ok,
    };
  });

  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const totals = computeCartTotals(subtotal);
  const cartHash = computeCartSnapshotHash({
    restaurantId: rest.id,
    deliveryAddress: user.address,
    items: items.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
  });

  const confirmations = await db
    .select()
    .from(schema.orderConfirmations)
    .where(
      and(
        eq(schema.orderConfirmations.userId, user.id),
        eq(schema.orderConfirmations.cartHash, cartHash),
        isNull(schema.orderConfirmations.usedAt),
        gt(schema.orderConfirmations.expiresAt, new Date())
      )
    )
    .orderBy(desc(schema.orderConfirmations.createdAt))
    .limit(1);

  return {
    restaurant: {
      id: rest.id,
      name: rest.name,
      city: rest.city,
      cuisine: rest.cuisine,
      isOpen: rest.isOpen,
      rating: rest.rating,
      descriptionSecurity: wrapDescriptionSecurity(sanitized),
    },
    items,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    ...totals,
    etaMinutes: etaInfo.etaMinutes,
    distanceKm: etaInfo.distanceKm,
    travelMinutes: etaInfo.travelMinutes,
    deliveryAddress: user.address,
    userBudget: user.budget,
    exceedsBudget: totals.total > user.budget,
    requiresHighValueConfirmation: totals.total > HIGH_VALUE_THRESHOLD_INR,
    highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
    activeConfirmationId: confirmations[0]?.id ?? null,
    activeConfirmationExpiresAt: confirmations[0]?.expiresAt.toISOString() ?? null,
    allItemsSafe: items.every((i) => i.safe && !i.safetyOverride),
  };
}

export async function addToCart(
  user: SafeUser,
  dishId: string,
  quantity = 1,
  addedBy = "you",
  options: { replaceRestaurant?: boolean; overrideSafety?: boolean } = {}
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new TwiggyError("INVALID_QUANTITY", "Quantity must be an integer between 1 and 50.", 400);
  }

  const db = await getDb();
  const [dish] = await db
    .select()
    .from(schema.dishes)
    .where(eq(schema.dishes.id, dishId.toUpperCase()))
    .limit(1);

  if (!dish) {
    throw new TwiggyError("DISH_NOT_FOUND", `Dish "${dishId}" not found.`, 404);
  }

  const [rest] = await db
    .select()
    .from(schema.restaurants)
    .where(eq(schema.restaurants.id, dish.restaurantId))
    .limit(1);

  if (!rest) {
    throw new TwiggyError("RESTAURANT_NOT_FOUND", "Restaurant not found for this dish.", 404);
  }

  // GUARDRAIL 1: Closed restaurant check
  if (!rest.isOpen) {
    throw new TwiggyError(
      "RESTAURANT_CLOSED",
      `${rest.name} (${rest.id}) is currently closed and cannot accept orders.`,
      409,
      { restaurantId: rest.id, restaurantName: rest.name, openHours: rest.openHours }
    );
  }

  // GUARDRAIL 2: Diet compliance check (hard-blocked in code unless explicit human UI override)
  const dietCheck = checkDietCompliance(user.diet, dish);
  if (!dietCheck.ok && !options.overrideSafety) {
    const alternatives = await findSafeAlternatives(user, rest.id, dish.id);
    throw new TwiggyError(
      "DIET_VIOLATION",
      dietCheck.reason ?? "This dish violates your diet profile.",
      422,
      {
        dishId: dish.id,
        dishName: dish.name,
        userDiet: user.diet,
        dishVegType: dish.vegType,
        dishJainFriendly: dish.jainFriendly,
        safeAlternatives: alternatives,
      }
    );
  }

  // GUARDRAIL 3: Allergen safety check (hard-blocked in code unless explicit human UI override)
  const allergenCheck = checkAllergenSafety(user.allergens, dish);
  if (!allergenCheck.ok && !options.overrideSafety) {
    const alternatives = await findSafeAlternatives(user, rest.id, dish.id);
    throw new TwiggyError(
      "ALLERGEN_VIOLATION",
      allergenCheck.reason ?? "This dish contains one of your allergens.",
      422,
      {
        dishId: dish.id,
        dishName: dish.name,
        conflictingAllergens: allergenCheck.conflicts,
        userAllergens: user.allergens,
        safeAlternatives: alternatives,
      }
    );
  }

  // Ensure cart exists
  const [existingCart] = await db
    .select()
    .from(schema.carts)
    .where(eq(schema.carts.userId, user.id))
    .limit(1);

  if (existingCart && existingCart.restaurantId && existingCart.restaurantId !== rest.id) {
    if (!options.replaceRestaurant) {
      const [otherRest] = await db
        .select()
        .from(schema.restaurants)
        .where(eq(schema.restaurants.id, existingCart.restaurantId))
        .limit(1);
      throw new TwiggyError(
        "RESTAURANT_MISMATCH",
        `Your cart already has items from ${otherRest?.name ?? existingCart.restaurantId}. Clear the cart before ordering from ${rest.name}.`,
        409,
        {
          currentRestaurantId: existingCart.restaurantId,
          currentRestaurantName: otherRest?.name,
          requestedRestaurantId: rest.id,
          requestedRestaurantName: rest.name,
        }
      );
    }
    await db.delete(schema.cartItems).where(eq(schema.cartItems.userId, user.id));
  }

  if (!existingCart) {
    await db
      .insert(schema.carts)
      .values({ userId: user.id, restaurantId: rest.id, updatedAt: new Date() })
      .onConflictDoNothing();
  } else {
    await db
      .update(schema.carts)
      .set({ restaurantId: rest.id, updatedAt: new Date() })
      .where(eq(schema.carts.userId, user.id));
  }

  const [existingItem] = await db
    .select()
    .from(schema.cartItems)
    .where(and(eq(schema.cartItems.userId, user.id), eq(schema.cartItems.dishId, dish.id)))
    .limit(1);

  const needsOverride = !dietCheck.ok || !allergenCheck.ok;
  if (existingItem) {
    const newQty = Math.min(50, existingItem.quantity + quantity);
    await db
      .update(schema.cartItems)
      .set({
        quantity: newQty,
        safetyOverride: Boolean(existingItem.safetyOverride || (options.overrideSafety && needsOverride)),
      })
      .where(and(eq(schema.cartItems.userId, user.id), eq(schema.cartItems.dishId, dish.id)));
  } else {
    await db.insert(schema.cartItems).values({
      userId: user.id,
      dishId: dish.id,
      quantity,
      addedBy,
      safetyOverride: Boolean(options.overrideSafety && needsOverride),
    });
  }

  return viewCart(user);
}

export async function updateCartItem(user: SafeUser, dishId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw new TwiggyError("INVALID_QUANTITY", "Quantity must be an integer between 0 and 50.", 400);
  }
  const db = await getDb();
  const normalizedId = dishId.toUpperCase();

  if (quantity === 0) {
    return removeFromCart(user, normalizedId);
  }

  const [existing] = await db
    .select()
    .from(schema.cartItems)
    .where(and(eq(schema.cartItems.userId, user.id), eq(schema.cartItems.dishId, normalizedId)))
    .limit(1);

  if (!existing) {
    throw new TwiggyError("CART_ITEM_NOT_FOUND", `Dish "${dishId}" is not in your cart.`, 404);
  }

  await db
    .update(schema.cartItems)
    .set({ quantity })
    .where(and(eq(schema.cartItems.userId, user.id), eq(schema.cartItems.dishId, normalizedId)));
  await db
    .update(schema.carts)
    .set({ updatedAt: new Date() })
    .where(eq(schema.carts.userId, user.id));

  return viewCart(user);
}

export async function removeFromCart(user: SafeUser, dishId: string) {
  const db = await getDb();
  const normalizedId = dishId.toUpperCase();
  await db
    .delete(schema.cartItems)
    .where(and(eq(schema.cartItems.userId, user.id), eq(schema.cartItems.dishId, normalizedId)));

  const remaining = await db
    .select({ dishId: schema.cartItems.dishId })
    .from(schema.cartItems)
    .where(eq(schema.cartItems.userId, user.id));

  if (remaining.length === 0) {
    await db
      .update(schema.carts)
      .set({ restaurantId: null, updatedAt: new Date() })
      .where(eq(schema.carts.userId, user.id));
  }
  return viewCart(user);
}

export async function clearCart(user: SafeUser) {
  const db = await getDb();
  await db.delete(schema.cartItems).where(eq(schema.cartItems.userId, user.id));
  await db
    .update(schema.carts)
    .set({ restaurantId: null, updatedAt: new Date() })
    .where(eq(schema.carts.userId, user.id));
  return viewCart(user);
}

export async function previewOrder(user: SafeUser) {
  const cart = await viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new TwiggyError("EMPTY_CART", "Your cart is empty. Add at least one dish first.", 400);
  }
  if (!cart.restaurant.isOpen) {
    throw new TwiggyError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is currently closed and cannot take orders.`,
      409
    );
  }

  // Re-verify safety of every cart line item before issuing confirmation_id
  const overriddenNames: string[] = [];
  for (const item of cart.items) {
    const dCheck = checkDietCompliance(user.diet, {
      vegType: item.vegType,
      jainFriendly: item.jainFriendly,
      name: item.name,
    });
    const aCheck = checkAllergenSafety(user.allergens, {
      allergens: item.allergens,
      name: item.name,
      vegType: item.vegType,
    });
    if ((!dCheck.ok || !aCheck.ok) && item.safetyOverride) {
      overriddenNames.push(item.name);
      continue;
    }
    if (!dCheck.ok) {
      throw new TwiggyError("DIET_VIOLATION", dCheck.reason ?? "Diet violation in cart.", 422);
    }
    if (!aCheck.ok) {
      throw new TwiggyError(
        "ALLERGEN_VIOLATION",
        aCheck.reason ?? "Allergen violation in cart.",
        422
      );
    }
  }

  const cartHash = computeCartSnapshotHash({
    restaurantId: cart.restaurant.id,
    deliveryAddress: user.address,
    items: cart.items.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
  });

  const confirmationId = `cnf_${crypto.randomUUID()}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MS);

  const db = await getDb();
  // Invalidate any prior unused confirmations for this user so old IDs cannot be reused
  await db
    .update(schema.orderConfirmations)
    .set({ usedAt: now })
    .where(
      and(
        eq(schema.orderConfirmations.userId, user.id),
        isNull(schema.orderConfirmations.usedAt)
      )
    );

  await db.insert(schema.orderConfirmations).values({
    id: confirmationId,
    userId: user.id,
    restaurantId: cart.restaurant.id,
    cartHash,
    subtotal: cart.subtotal,
    deliveryFee: cart.deliveryFee,
    taxes: cart.taxes,
    total: cart.total,
    etaMinutes: cart.etaMinutes ?? 30,
    deliveryAddress: user.address,
    requiresHighValueConfirmation: cart.requiresHighValueConfirmation,
    exceedsBudget: cart.exceedsBudget,
    expiresAt,
  });

  const warnings: string[] = [];
  if (overriddenNames.length > 0) {
    warnings.push(
      `SAFETY OVERRIDE: You chose to include blocked item(s): ${overriddenNames.join(", ")}.`
    );
  }
  if (cart.requiresHighValueConfirmation) {
    warnings.push(
      `HIGH-VALUE ORDER: Total ₹${cart.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit second confirmation (high_value_confirmed: true) is required before placing this order.`
    );
  }
  if (cart.exceedsBudget) {
    warnings.push(
      `OVER BUDGET: Total ₹${cart.total} exceeds your budget of ₹${user.budget} by ₹${cart.total - user.budget}. Separate explicit approval (over_budget_confirmed: true) is required.`
    );
  }

  const hasOverriddenItem = overriddenNames.length > 0;
  const checkedAt = now.toISOString();
  const safetyPassport = {
    checkedAt,
    summary: `Verified for ${user.name.split(" ")[0]} (${user.diet}${
      user.allergens.length > 0 ? `, no ${user.allergens.join(", ")}` : ""
    })`,
    stamps: [
      {
        id: "allergen",
        label: "Allergen Check",
        status: hasOverriddenItem ? ("warning" as const) : ("passed" as const),
        detail: hasOverriddenItem
          ? `Personal override applied for ${overriddenNames.join(", ")}`
          : user.allergens.length > 0
          ? `0 conflicts with ${user.allergens.map((a) => a.replace("_", " ")).join(", ")}`
          : "No allergens declared",
        checkedAt,
      },
      {
        id: "diet",
        label: "Diet Verified",
        status: hasOverriddenItem ? ("warning" as const) : ("passed" as const),
        detail: hasOverriddenItem
          ? `Personal override applied for ${overriddenNames.join(", ")}`
          : cart.items.length === 1
          ? `1 dish matches ${user.diet}`
          : `All ${cart.items.length} dishes match ${user.diet}`,
        checkedAt,
      },
      {
        id: "budget",
        label: "Budget Check",
        status: cart.exceedsBudget ? ("action_required" as const) : ("passed" as const),
        detail: cart.exceedsBudget
          ? `₹${cart.total} is ₹${cart.total - user.budget} over your ₹${user.budget} budget`
          : `₹${cart.total} within your ₹${user.budget} budget`,
        checkedAt,
      },
      {
        id: "restaurant_open",
        label: "Kitchen Open",
        status: "passed" as const,
        detail: `${cart.restaurant.name} is open and accepting orders`,
        checkedAt,
      },
      {
        id: "delivery_time",
        label: "Delivery ETA",
        status: "passed" as const,
        detail: `~${cart.etaMinutes ?? 30} mins (${cart.distanceKm ?? 0} km away)`,
        checkedAt,
      },
      {
        id: "human_approval",
        label: "Human Approval",
        status: "action_required" as const,
        detail: cart.requiresHighValueConfirmation
          ? `Explicit confirmation required (above ₹${HIGH_VALUE_THRESHOLD_INR})`
          : cart.exceedsBudget
          ? "Explicit over-budget approval required"
          : "Awaiting your explicit yes to place order",
        checkedAt,
      },
    ],
  };

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    restaurant: cart.restaurant,
    items: cart.items,
    subtotal: cart.subtotal,
    delivery_fee: cart.deliveryFee,
    taxes: cart.taxes,
    total: cart.total,
    eta_minutes: cart.etaMinutes,
    distance_km: cart.distanceKm,
    delivery_address: user.address,
    user_budget: user.budget,
    exceeds_budget: cart.exceedsBudget,
    requires_high_value_confirmation: cart.requiresHighValueConfirmation,
    high_value_threshold: HIGH_VALUE_THRESHOLD_INR,
    safety_passport: safetyPassport,
    warnings,
    next_step: cart.requiresHighValueConfirmation
      ? `Show this preview and ask the user to explicitly confirm the high-value total of ₹${cart.total}${cart.exceedsBudget ? ` (and exceeding their ₹${user.budget} budget)` : ""} before calling place_order.`
      : cart.exceedsBudget
      ? `Show this preview and ask the user for explicit approval to exceed their ₹${user.budget} budget (total ₹${cart.total}) before calling place_order with confirmation_id "${confirmationId}" and over_budget_confirmed: true.`
      : `Show this preview to the user and wait for explicit confirmation ("yes") before calling place_order with confirmation_id "${confirmationId}".`,
  };
}

export async function placeOrder(
  user: SafeUser,
  input: {
    confirmationId?: string;
    highValueConfirmed?: boolean;
    overBudgetConfirmed?: boolean;
  }
) {
  const confirmationId = input.confirmationId?.trim();
  if (!confirmationId) {
    throw new TwiggyError(
      "CONFIRMATION_REQUIRED",
      "place_order requires a valid confirmation_id obtained from preview_order.",
      400
    );
  }

  const db = await getDb();
  const [conf] = await db
    .select()
    .from(schema.orderConfirmations)
    .where(
      and(
        eq(schema.orderConfirmations.id, confirmationId),
        eq(schema.orderConfirmations.userId, user.id)
      )
    )
    .limit(1);

  if (!conf) {
    throw new TwiggyError(
      "INVALID_CONFIRMATION_ID",
      "Confirmation ID not found or does not belong to this user. Call preview_order first.",
      403
    );
  }
  if (conf.usedAt) {
    throw new TwiggyError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation ID has already been used. Call preview_order for a new order.",
      409
    );
  }
  if (conf.expiresAt.getTime() <= Date.now()) {
    throw new TwiggyError(
      "CONFIRMATION_EXPIRED",
      "This confirmation ID has expired. Call preview_order again to get a fresh one.",
      410
    );
  }

  const cart = await viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new TwiggyError("EMPTY_CART", "Your cart is empty.", 400);
  }
  if (!cart.restaurant.isOpen) {
    throw new TwiggyError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is now closed and cannot accept orders.`,
      409
    );
  }

  const currentHash = computeCartSnapshotHash({
    restaurantId: cart.restaurant.id,
    deliveryAddress: user.address,
    items: cart.items.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
  });

  if (currentHash !== conf.cartHash) {
    throw new TwiggyError(
      "CART_CHANGED",
      "Your cart or delivery address changed after preview_order. Call preview_order again to confirm the updated order.",
      409
    );
  }

  // Re-check diet & allergens in case profile changed between preview and place
  for (const item of cart.items) {
    const dCheck = checkDietCompliance(user.diet, {
      vegType: item.vegType,
      jainFriendly: item.jainFriendly,
      name: item.name,
    });
    const aCheck = checkAllergenSafety(user.allergens, {
      allergens: item.allergens,
      name: item.name,
      vegType: item.vegType,
    });
    if ((!dCheck.ok || !aCheck.ok) && item.safetyOverride) {
      continue;
    }
    if (!dCheck.ok) {
      throw new TwiggyError("DIET_VIOLATION", dCheck.reason ?? "Diet violation detected.", 422);
    }
    if (!aCheck.ok) {
      throw new TwiggyError(
        "ALLERGEN_VIOLATION",
        aCheck.reason ?? "Allergen violation detected.",
        422
      );
    }
  }

  // GUARDRAIL 4: High-value confirmation (> ₹2,000)
  if (
    (conf.requiresHighValueConfirmation || cart.total > HIGH_VALUE_THRESHOLD_INR) &&
    input.highValueConfirmed !== true
  ) {
    throw new TwiggyError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `This order total (₹${cart.total}) exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Ask the user for explicit high-value confirmation and call place_order with high_value_confirmed: true.`,
      409,
      { total: cart.total, threshold: HIGH_VALUE_THRESHOLD_INR }
    );
  }

  // GUARDRAIL 5: Over-budget explicit approval (> user.budget)
  if ((conf.exceedsBudget || cart.total > user.budget) && input.overBudgetConfirmed !== true) {
    throw new TwiggyError(
      "BUDGET_APPROVAL_REQUIRED",
      `This order total (₹${cart.total}) exceeds your budget of ₹${user.budget}. Ask the user for explicit over-budget approval and call place_order with over_budget_confirmed: true.`,
      409,
      { total: cart.total, budget: user.budget, overBy: cart.total - user.budget }
    );
  }

  // Atomically consume ALL unused confirmations for this user so concurrent place_order
  // calls cannot create multiple orders, and succeed only if confirmationId was among them.
  const now = new Date();
  const consumed = await db
    .update(schema.orderConfirmations)
    .set({ usedAt: now })
    .where(
      and(
        eq(schema.orderConfirmations.userId, user.id),
        isNull(schema.orderConfirmations.usedAt)
      )
    )
    .returning();

  const consumedTarget = consumed.find((c) => c.id === confirmationId);
  if (!consumedTarget) {
    throw new TwiggyError(
      "CONFIRMATION_ALREADY_USED",
      "Confirmation ID was already consumed.",
      409
    );
  }
  if (consumedTarget.expiresAt.getTime() <= now.getTime()) {
    throw new TwiggyError(
      "CONFIRMATION_EXPIRED",
      "This confirmation ID has expired. Call preview_order again to get a fresh one.",
      410
    );
  }

  const orderId = `ORD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const placedAt = new Date();

  const [order] = await db
    .insert(schema.orders)
    .values({
      id: orderId,
      userId: user.id,
      restaurantId: cart.restaurant.id,
      restaurantName: cart.restaurant.name,
      confirmationId,
      status: "PLACED",
      statusOffsetSeconds: 0,
      subtotal: cart.subtotal,
      deliveryFee: cart.deliveryFee,
      taxes: cart.taxes,
      total: cart.total,
      etaMinutes: cart.etaMinutes ?? conf.etaMinutes,
      deliveryAddress: user.address,
      placedAt,
      updatedAt: placedAt,
    })
    .returning();

  await db.insert(schema.orderItems).values(
    cart.items.map((item) => ({
      id: `oi_${crypto.randomUUID()}`,
      orderId,
      dishId: item.dishId,
      dishName: item.name,
      vegType: item.vegType,
      spiceLevel: item.spiceLevel,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    }))
  );

  await db.insert(schema.orderEvents).values({
    id: `oe_${crypto.randomUUID()}`,
    orderId,
    status: "PLACED",
    message: ORDER_LIFECYCLE_STEPS[0].message,
    createdAt: placedAt,
  });

  // Clear cart after successful order creation
  await db.delete(schema.cartItems).where(eq(schema.cartItems.userId, user.id));
  await db
    .update(schema.carts)
    .set({ restaurantId: null, updatedAt: placedAt })
    .where(eq(schema.carts.userId, user.id));

  return hydrateOrder(order);
}

async function hydrateOrder(order: typeof schema.orders.$inferSelect) {
  const db = await getDb();
  const sim = computeSimulatedOrderStatus(
    order.placedAt,
    order.statusOffsetSeconds,
    order.status as OrderStatus
  );

  let currentStatus = order.status as OrderStatus;
  if (currentStatus !== "CANCELLED" && sim.status !== currentStatus) {
    await db
      .update(schema.orders)
      .set({ status: sim.status, updatedAt: new Date() })
      .where(eq(schema.orders.id, order.id));
    currentStatus = sim.status;
  }

  // Ensure every reached lifecycle step has an event recorded
  const existingEvents = await db
    .select()
    .from(schema.orderEvents)
    .where(eq(schema.orderEvents.orderId, order.id))
    .orderBy(schema.orderEvents.createdAt);

  if (currentStatus !== "CANCELLED") {
    const existingStatuses = new Set(existingEvents.map((e) => e.status));
    for (const step of sim.reachedSteps) {
      if (!existingStatuses.has(step.status)) {
        const evtTime = new Date(
          Math.min(Date.now(), order.placedAt.getTime() + step.afterSeconds * 1000)
        );
        const evt = {
          id: `oe_${crypto.randomUUID()}`,
          orderId: order.id,
          status: step.status,
          message: step.message,
          createdAt: evtTime,
        };
        await db.insert(schema.orderEvents).values(evt);
        existingEvents.push(evt);
      }
    }
  }

  const items = await db
    .select()
    .from(schema.orderItems)
    .where(eq(schema.orderItems.orderId, order.id));

  return {
    id: order.id,
    restaurantId: order.restaurantId,
    restaurantName: order.restaurantName,
    status: currentStatus,
    progressPercent: sim.progressPercent,
    elapsedSeconds: sim.elapsedSeconds,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    taxes: order.taxes,
    total: order.total,
    etaMinutes: order.etaMinutes,
    deliveryAddress: order.deliveryAddress,
    confirmationId: order.confirmationId,
    placedAt: order.placedAt.toISOString(),
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    canCancel: CANCELLABLE_STATUSES.includes(currentStatus),
    items: items.map((i) => ({
      dishId: i.dishId,
      dishName: i.dishName,
      vegType: i.vegType,
      spiceLevel: i.spiceLevel,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    events: existingEvents
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((e) => ({
        status: e.status,
        message: e.message,
        createdAt: e.createdAt.toISOString(),
      })),
  };
}

export async function trackOrder(user: SafeUser, orderId: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(schema.orders)
    .where(
      and(eq(schema.orders.id, orderId.toUpperCase()), eq(schema.orders.userId, user.id))
    )
    .limit(1);

  if (!order) {
    throw new TwiggyError("ORDER_NOT_FOUND", `Order "${orderId}" not found for your account.`, 404);
  }
  return hydrateOrder(order);
}

export async function listOrders(user: SafeUser) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.userId, user.id))
    .orderBy(desc(schema.orders.placedAt))
    .limit(30);

  return Promise.all(rows.map((r) => hydrateOrder(r)));
}

export async function cancelOrder(user: SafeUser, orderId: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(schema.orders)
    .where(
      and(eq(schema.orders.id, orderId.toUpperCase()), eq(schema.orders.userId, user.id))
    )
    .limit(1);

  if (!order) {
    throw new TwiggyError("ORDER_NOT_FOUND", `Order "${orderId}" not found for your account.`, 404);
  }

  const hydrated = await hydrateOrder(order);
  if (hydrated.status === "CANCELLED") {
    return hydrated;
  }
  if (!CANCELLABLE_STATUSES.includes(hydrated.status)) {
    throw new TwiggyError(
      "CANNOT_CANCEL",
      `Order ${order.id} is already ${hydrated.status} and can no longer be cancelled.`,
      409,
      { status: hydrated.status }
    );
  }

  const now = new Date();
  await db
    .update(schema.orders)
    .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
    .where(and(eq(schema.orders.id, order.id), eq(schema.orders.userId, user.id)));

  await db.insert(schema.orderEvents).values({
    id: `oe_${crypto.randomUUID()}`,
    orderId: order.id,
    status: "CANCELLED",
    message: "Order cancelled by user.",
    createdAt: now,
  });

  return trackOrder(user, order.id);
}

export async function advanceOrderStatus(user: SafeUser, orderId: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(schema.orders)
    .where(
      and(eq(schema.orders.id, orderId.toUpperCase()), eq(schema.orders.userId, user.id))
    )
    .limit(1);

  if (!order) {
    throw new TwiggyError("ORDER_NOT_FOUND", `Order "${orderId}" not found for your account.`, 404);
  }
  if (order.status === "CANCELLED") {
    throw new TwiggyError("ORDER_CANCELLED", "Cannot advance a cancelled order.", 409);
  }

  const sim = computeSimulatedOrderStatus(
    order.placedAt,
    order.statusOffsetSeconds,
    order.status as OrderStatus
  );
  const currentIdx = ORDER_LIFECYCLE_STEPS.findIndex((s) => s.status === sim.status);
  const nextStep = ORDER_LIFECYCLE_STEPS[Math.min(ORDER_LIFECYCLE_STEPS.length - 1, currentIdx + 1)];
  const rawElapsed = Math.max(0, Math.floor((Date.now() - order.placedAt.getTime()) / 1000));
  const neededOffset = Math.max(order.statusOffsetSeconds, nextStep.afterSeconds - rawElapsed + 1);

  await db
    .update(schema.orders)
    .set({ statusOffsetSeconds: neededOffset, updatedAt: new Date() })
    .where(and(eq(schema.orders.id, order.id), eq(schema.orders.userId, user.id)));

  return trackOrder(user, order.id);
}

export interface ConversationRestrictions {
  diet?: Diet;
  allergens: string[];
}

export function applyConversationRestrictions(
  user: SafeUser,
  restrictions?: ConversationRestrictions | null
): SafeUser {
  if (!restrictions) return user;
  const mergedAllergens = normalizeAllergens([
    ...user.allergens,
    ...(restrictions.allergens ?? []),
  ]);
  const mergedDiet = stricterDiet(user.diet, restrictions.diet);
  return {
    ...user,
    diet: mergedDiet,
    allergens: mergedAllergens,
  };
}

export async function mergeConversationRestrictionsFromMessage(
  userId: string,
  conversationId: string,
  message: string
): Promise<ConversationRestrictions> {
  const db = await getDb();
  const [conv] = await db
    .select()
    .from(schema.conversations)
    .where(
      and(
        eq(schema.conversations.id, conversationId),
        eq(schema.conversations.userId, userId)
      )
    )
    .limit(1);

  if (!conv) {
    throw new TwiggyError("CONVERSATION_NOT_FOUND", "Conversation not found.", 404);
  }

  const existing: ConversationRestrictions = {
    allergens: Array.isArray(conv.restrictions?.allergens) ? conv.restrictions.allergens : [],
    ...(conv.restrictions?.diet ? { diet: conv.restrictions.diet } : {}),
  };

  const extracted = extractChatRestrictions(message);
  const mergedAllergens = normalizeAllergens([...existing.allergens, ...extracted.allergens]);
  const mergedDiet =
    extracted.diet && existing.diet
      ? stricterDiet(existing.diet, extracted.diet)
      : extracted.diet ?? existing.diet;

  const next: ConversationRestrictions = {
    allergens: mergedAllergens,
    ...(mergedDiet ? { diet: mergedDiet } : {}),
  };

  if (
    mergedAllergens.length !== existing.allergens.length ||
    mergedDiet !== existing.diet
  ) {
    await db
      .update(schema.conversations)
      .set({ restrictions: next, updatedAt: new Date() })
      .where(
        and(
          eq(schema.conversations.id, conversationId),
          eq(schema.conversations.userId, userId)
        )
      );
  }

  return next;
}

export async function getEffectiveUserForConversation(
  user: SafeUser,
  conversationId?: string | null
): Promise<SafeUser> {
  if (!conversationId?.trim()) return user;
  const db = await getDb();
  const [conv] = await db
    .select()
    .from(schema.conversations)
    .where(
      and(
        eq(schema.conversations.id, conversationId.trim()),
        eq(schema.conversations.userId, user.id)
      )
    )
    .limit(1);
  if (!conv) return user;
  return applyConversationRestrictions(user, conv.restrictions);
}

/**
 * G2: Preference memory derived from past orders for personalized suggestions.
 */
export async function getUserPreferenceMemory(user: SafeUser): Promise<{
  totalOrders: number;
  favoriteRestaurant: { id: string; name: string; count: number } | null;
  usualDishes: { dishId: string; dishName: string; restaurantId: string; restaurantName: string; count: number }[];
  preferredSpiceLevel: number | null;
  summaryText: string;
}> {
  const db = await getDb();
  const userOrders = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.userId, user.id))
    .orderBy(desc(schema.orders.placedAt))
    .limit(20);

  const completed = userOrders.filter((o) => o.status !== "CANCELLED");
  if (completed.length === 0) {
    return {
      totalOrders: 0,
      favoriteRestaurant: null,
      usualDishes: [],
      preferredSpiceLevel: null,
      summaryText: "No past orders yet.",
    };
  }

  const restCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const o of completed) {
    const cur = restCounts.get(o.restaurantId) ?? { id: o.restaurantId, name: o.restaurantName, count: 0 };
    cur.count++;
    restCounts.set(o.restaurantId, cur);
  }
  const favoriteRestaurant = [...restCounts.values()].sort((a, b) => b.count - a.count)[0] ?? null;

  const orderIds = completed.map((o) => o.id);
  const items = await db
    .select()
    .from(schema.orderItems)
    .where(inArray(schema.orderItems.orderId, orderIds));

  const orderRestMap = new Map(completed.map((o) => [o.id, { id: o.restaurantId, name: o.restaurantName }]));
  const dishCounts = new Map<string, { dishId: string; dishName: string; restaurantId: string; restaurantName: string; count: number }>();
  let spiceSum = 0;
  let spiceCount = 0;
  for (const i of items) {
    const r = orderRestMap.get(i.orderId);
    if (!r) continue;
    const cur = dishCounts.get(i.dishId) ?? {
      dishId: i.dishId,
      dishName: i.dishName,
      restaurantId: r.id,
      restaurantName: r.name,
      count: 0,
    };
    cur.count += i.quantity;
    dishCounts.set(i.dishId, cur);
    spiceSum += i.spiceLevel * i.quantity;
    spiceCount += i.quantity;
  }

  const usualDishes = [...dishCounts.values()].sort((a, b) => b.count - a.count).slice(0, 3);
  const preferredSpiceLevel = spiceCount > 0 ? Math.round((spiceSum / spiceCount) * 10) / 10 : null;

  const summaryParts = [`Past orders: ${completed.length}.`];
  if (favoriteRestaurant) {
    summaryParts.push(`Favorite: ${favoriteRestaurant.name} (${favoriteRestaurant.count}x).`);
  }
  if (usualDishes.length > 0) {
    summaryParts.push(
      `Usual dishes: ${usualDishes.map((d) => `${d.dishName} (${d.dishId})`).join(", ")}.`
    );
  }
  if (preferredSpiceLevel !== null) {
    summaryParts.push(`Avg spice preference: ${preferredSpiceLevel}/5.`);
  }

  return {
    totalOrders: completed.length,
    favoriteRestaurant,
    usualDishes,
    preferredSpiceLevel,
    summaryText: summaryParts.join(" "),
  };
}
