"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  isEval: boolean;
}

export interface PreferenceMemory {
  totalOrders: number;
  favoriteRestaurant: { id: string; name: string; count: number } | null;
  usualDishes: { dishId: string; dishName: string; restaurantId: string; restaurantName: string; count: number }[];
  preferredSpiceLevel: number | null;
  summaryText: string;
}

export interface CartItem {
  dishId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  prepMinutes: number;
  addedBy: string;
  safetyOverride?: boolean;
  safe: boolean;
}

export interface CartState {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    rating: number;
    descriptionSecurity?: { injectionDetected: boolean; flags: string[] };
  } | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  etaMinutes: number | null;
  distanceKm: number | null;
  travelMinutes: number | null;
  deliveryAddress: string;
  userBudget: number;
  exceedsBudget: boolean;
  requiresHighValueConfirmation: boolean;
  highValueThreshold: number;
  activeConfirmationId: string | null;
  activeConfirmationExpiresAt: string | null;
  allItemsSafe: boolean;
}

interface AppContextValue {
  user: UserProfile | null;
  memory: PreferenceMemory | null;
  cart: CartState | null;
  loadingAuth: boolean;
  refreshAuth: () => Promise<void>;
  refreshCart: () => Promise<void>;
  setCart: (cart: CartState | null) => void;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [memory, setMemory] = useState<PreferenceMemory | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.ok) {
        setCart((await res.json()) as CartState);
      } else if (res.status === 401) {
        setCart(null);
      }
    } catch {}
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          user: UserProfile | null;
          memory: PreferenceMemory | null;
        };
        setUser(data.user);
        setMemory(data.memory);
        if (data.user) {
          await refreshCart();
        } else {
          setCart(null);
        }
      }
    } finally {
      setLoadingAuth(false);
    }
  }, [refreshCart]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMemory(null);
    setCart(null);
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  return (
    <AppContext.Provider
      value={{
        user,
        memory,
        cart,
        loadingAuth,
        refreshAuth,
        refreshCart,
        setCart,
        setUser,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
