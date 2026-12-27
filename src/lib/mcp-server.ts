import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  getUserPreferenceMemory,
  listOrders,
  placeOrder,
  previewOrder,
  removeFromCart,
  searchRestaurants,
  trackOrder,
  updateCartItem,
  viewCart,
} from "./commerce";
import { TwiggyError } from "./errors";
import { getTimeOfDayContext } from "./guardrails";
import type { SafeUser } from "./auth";
import type { Diet } from "./constants";

function okTool(payload: Record<string, unknown>, summary?: string) {
  return {
    content: [
      {
        type: "text" as const,
        text: summary
          ? `${summary}\n\n${JSON.stringify(payload, null, 2)}`
          : JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

function errTool(err: unknown) {
  if (err instanceof TwiggyError) {
    return {
      isError: true as const,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              error: err.message,
              code: err.code,
              ...(err.details ? { details: err.details } : {}),
            },
            null,
            2
          ),
        },
      ],
    };
  }
  return {
    isError: true as const,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            error: err instanceof Error ? err.message : "Unexpected tool error",
            code: "INTERNAL_ERROR",
          },
          null,
          2
        ),
      },
    ],
  };
}

/**
 * Creates a user-scoped Twiggy Genie MCP Server instance.
 * Every tool automatically inherits the authenticated user's diet, allergens,
 * city, address, budget, cart, and order isolation.
 *
 * Security boundary note: When connected to an external MCP client (such as
 * Claude Desktop, Cursor, or an automated client), the client itself supplies
 * `high_value_confirmed` and `over_budget_confirmed` in `place_order` arguments.
 * Therefore, the `/mcp` server enforces that those flags are explicitly passed
 * and bound to a server-issued `confirmation_id`, but it cannot cryptographically
 * prove that a human approved inside the external client's UI. Human-turn
 * gating is only verifiable inside Twiggy Genie's own `/api/chat` web agent.
 */
export function createTwiggyMcpServer(user: SafeUser): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
  });

  // 1. search_restaurants (REQUIRED)
  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search Twiggy restaurants and matching dishes in the user's city (or a specified city). Automatically filters dishes against the user's diet and allergens, computes delivery ETA = prep_minutes + travel time, and sanitizes untrusted restaurant descriptions against prompt injections.",
      inputSchema: {
        city: z
          .string()
          .optional()
          .describe("City name (Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai). Defaults to user profile city."),
        cuisine: z
          .string()
          .optional()
          .describe("Cuisine filter (e.g., South Indian, North Indian, Biryani, Chinese, Healthy, Street Food, Desserts, Seafood)."),
        query: z
          .string()
          .optional()
          .describe("Search text matching restaurant name, cuisine, restaurant ID, or dish name."),
        max_price: z.number().positive().optional().describe("Maximum dish price in INR (₹)."),
        min_rating: z.number().min(0).max(5).optional().describe("Minimum restaurant rating (0–5)."),
        max_eta: z.number().positive().optional().describe("Maximum total delivery ETA in minutes."),
        spice_min: z.number().int().min(0).max(5).optional().describe("Minimum dish spice level (0–5)."),
        spice_max: z.number().int().min(0).max(5).optional().describe("Maximum dish spice level (0–5)."),
        open_only: z
          .boolean()
          .optional()
          .default(true)
          .describe("Exclude closed restaurants (default: true)."),
        sort: z
          .enum(["rating", "eta", "price", "distance"])
          .optional()
          .default("rating")
          .describe("Sort order."),
        limit: z.number().int().min(1).max(30).optional().default(10),
      },
      outputSchema: {
        restaurants: z.array(z.any()),
        totalMatched: z.number(),
        appliedSafety: z.object({
          diet: z.string().nullable(),
          excludedAllergens: z.array(z.string()),
        }),
        injectionWarningsCount: z.number(),
      },
    },
    async (args) => {
      try {
        const res = await searchRestaurants(user, {
          city: args.city,
          cuisine: args.cuisine,
          query: args.query,
          maxPrice: args.max_price,
          minRating: args.min_rating,
          maxEta: args.max_eta,
          spiceMin: args.spice_min,
          spiceMax: args.spice_max,
          openOnly: args.open_only,
          sort: args.sort,
          limit: args.limit,
          applyUserSafety: true,
        });
        return okTool(
          res as unknown as Record<string, unknown>,
          `Found ${res.totalMatched} restaurant(s) matching filters (showing ${res.restaurants.length}). Diet=${res.appliedSafety.diet ?? "any"}, excluded allergens=[${res.appliedSafety.excludedAllergens.join(", ")}].${res.injectionWarningsCount > 0 ? ` Twiggy Shield neutralized ${res.injectionWarningsCount} suspicious restaurant description(s).` : ""}`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 2. get_menu (REQUIRED)
  server.registerTool(
    "get_menu",
    {
      description:
        "Fetch full menu for a restaurant by ID (e.g., R001). Each dish includes price, spice level, allergens, veg_type, jain_friendly, delivery_eta_minutes, and safeForUser flag based on the authenticated user's profile. Restaurant descriptions are treated as untrusted data and sanitized.",
      inputSchema: {
        restaurant_id: z.string().min(1).describe("Restaurant ID, e.g., R001."),
        safe_only: z
          .boolean()
          .optional()
          .default(false)
          .describe("When true, return only dishes safe for the user's diet and allergens."),
        query: z.string().optional().describe("Optional dish name search."),
        max_price: z.number().positive().optional().describe("Optional max dish price in INR."),
        spice_min: z.number().int().min(0).max(5).optional(),
        spice_max: z.number().int().min(0).max(5).optional(),
      },
      outputSchema: {
        restaurant: z.any(),
        dishes: z.array(z.any()),
        safeCount: z.number(),
        totalCount: z.number(),
      },
    },
    async (args) => {
      try {
        const res = await getMenu(user, args.restaurant_id, {
          safeOnly: args.safe_only,
          query: args.query,
          maxPrice: args.max_price,
          spiceMin: args.spice_min,
          spiceMax: args.spice_max,
        });
        return okTool(
          res as unknown as Record<string, unknown>,
          `${res.restaurant.name} (${res.restaurant.id}) — ${res.restaurant.isOpen ? "OPEN" : "CLOSED"}, ${res.safeCount}/${res.totalCount} dishes safe for your profile (${user.diet}, no [${user.allergens.join(", ")}]).`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 3. add_to_cart (REQUIRED)
  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish (by dish_id, e.g., D0001) to the authenticated user's cart. Strictly enforced in code: rejects closed restaurants, diet violations (veg/jain/eggetarian), allergen conflicts (with safe alternatives), and mixing restaurants unless explicit override_safety=true is confirmed by the user.",
      inputSchema: {
        dish_id: z.string().min(1).describe("Dish ID, e.g., D0001."),
        quantity: z.number().int().min(1).max(50).optional().default(1).describe("Quantity to add (1–50)."),
        replace_restaurant: z
          .boolean()
          .optional()
          .default(false)
          .describe("Set true ONLY if the user agreed to clear their current cart from another restaurant."),
        override_safety: z
          .boolean()
          .optional()
          .default(false)
          .describe("Set true ONLY when the user explicitly confirms adding a diet/allergen-blocked dish anyway as a personal override."),
      },
      outputSchema: {
        restaurant: z.any().nullable(),
        items: z.array(z.any()),
        itemCount: z.number(),
        subtotal: z.number(),
        deliveryFee: z.number(),
        taxes: z.number(),
        total: z.number(),
        etaMinutes: z.number().nullable(),
        distanceKm: z.number().nullable(),
        travelMinutes: z.number().nullable(),
        deliveryAddress: z.string(),
        userBudget: z.number(),
        exceedsBudget: z.boolean(),
        requiresHighValueConfirmation: z.boolean(),
        highValueThreshold: z.number(),
        activeConfirmationId: z.string().nullable(),
        activeConfirmationExpiresAt: z.string().nullable(),
        allItemsSafe: z.boolean(),
      },
    },
    async (args) => {
      try {
        const cart = await addToCart(user, args.dish_id, args.quantity, "you", {
          replaceRestaurant: args.replace_restaurant,
          overrideSafety: args.override_safety,
        });
        return okTool(
          cart as unknown as Record<string, unknown>,
          `Added ${args.quantity}x ${args.dish_id} to cart. Total: ₹${cart.total} (${cart.itemCount} item(s))${cart.requiresHighValueConfirmation ? " — HIGH-VALUE ORDER (>₹2,000)" : ""}.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 4. view_cart (REQUIRED)
  server.registerTool(
    "view_cart",
    {
      description:
        "View the authenticated user's current cart, itemized totals (subtotal, delivery fee, taxes, total), delivery ETA, budget status, and high-value (>₹2,000) status.",
      inputSchema: {},
      outputSchema: {
        restaurant: z.any().nullable(),
        items: z.array(z.any()),
        itemCount: z.number(),
        subtotal: z.number(),
        deliveryFee: z.number(),
        taxes: z.number(),
        total: z.number(),
        etaMinutes: z.number().nullable(),
        distanceKm: z.number().nullable(),
        travelMinutes: z.number().nullable(),
        deliveryAddress: z.string(),
        userBudget: z.number(),
        exceedsBudget: z.boolean(),
        requiresHighValueConfirmation: z.boolean(),
        highValueThreshold: z.number(),
        activeConfirmationId: z.string().nullable(),
        activeConfirmationExpiresAt: z.string().nullable(),
        allItemsSafe: z.boolean(),
      },
    },
    async () => {
      try {
        const cart = await viewCart(user);
        return okTool(
          cart as unknown as Record<string, unknown>,
          cart.items.length === 0
            ? "Cart is empty."
            : `Cart from ${cart.restaurant?.name}: ${cart.itemCount} item(s), total ₹${cart.total}, ETA ~${cart.etaMinutes} mins.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 5. preview_order (REQUIRED)
  server.registerTool(
    "preview_order",
    {
      description:
        "Generate an order preview and a cryptographic, DB-persisted, time-limited confirmation_id (expires in 5 minutes). REQUIRED before calling place_order. Re-validates restaurant open status, diet, and allergens. Flags high-value orders (>₹2,000) that need explicit second confirmation.",
      inputSchema: {},
      outputSchema: {
        confirmation_id: z.string(),
        expires_at: z.string(),
        restaurant: z.any(),
        items: z.array(z.any()),
        subtotal: z.number(),
        delivery_fee: z.number(),
        taxes: z.number(),
        total: z.number(),
        eta_minutes: z.number().nullable(),
        distance_km: z.number().nullable(),
        delivery_address: z.string(),
        user_budget: z.number(),
        exceeds_budget: z.boolean(),
        requires_high_value_confirmation: z.boolean(),
        high_value_threshold: z.number(),
        safety_passport: z.any().optional(),
        warnings: z.array(z.string()),
        next_step: z.string(),
      },
    },
    async () => {
      try {
        const preview = await previewOrder(user);
        return okTool(
          preview as unknown as Record<string, unknown>,
          `Order preview ready! confirmation_id=${preview.confirmation_id}, Total=₹${preview.total}, ETA=${preview.eta_minutes} mins.${preview.warnings.length ? " WARNING: " + preview.warnings.join(" ") : ""} Wait for user confirmation before calling place_order.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 6. place_order (REQUIRED)
  server.registerTool(
    "place_order",
    {
      description:
        "Place an order from the current cart. MUST include a valid, unexpired, unused confirmation_id returned by preview_order matching the exact unchanged cart. For totals above ₹2,000, MUST pass high_value_confirmed=true after explicit user confirmation. For totals exceeding the user's budget, MUST pass over_budget_confirmed=true after explicit user approval.",
      inputSchema: {
        confirmation_id: z
          .string()
          .min(1)
          .describe("Unexpired confirmation_id from preview_order matching the current cart."),
        high_value_confirmed: z
          .boolean()
          .optional()
          .default(false)
          .describe("Required to be true when order total exceeds ₹2,000 and the user explicitly re-confirmed."),
        over_budget_confirmed: z
          .boolean()
          .optional()
          .default(false)
          .describe("Required to be true when order total exceeds the user's budget and the user explicitly approved."),
      },
      outputSchema: {
        id: z.string(),
        restaurantId: z.string(),
        restaurantName: z.string(),
        status: z.string(),
        progressPercent: z.number(),
        elapsedSeconds: z.number(),
        subtotal: z.number(),
        deliveryFee: z.number(),
        taxes: z.number(),
        total: z.number(),
        etaMinutes: z.number(),
        deliveryAddress: z.string(),
        confirmationId: z.string(),
        placedAt: z.string(),
        cancelledAt: z.string().nullable(),
        canCancel: z.boolean(),
        items: z.array(z.any()),
        events: z.array(z.any()),
      },
    },
    async (args) => {
      try {
        const order = await placeOrder(user, {
          confirmationId: args.confirmation_id,
          highValueConfirmed: args.high_value_confirmed,
          overBudgetConfirmed: args.over_budget_confirmed,
        });
        return okTool(
          order as unknown as Record<string, unknown>,
          `Order ${order.id} placed at ${order.restaurantName} for ₹${order.total}. Status: ${order.status}. ETA: ~${order.etaMinutes} mins.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 7. track_order (REQUIRED)
  server.registerTool(
    "track_order",
    {
      description:
        "Track an order owned by the authenticated user. Returns live lifecycle status (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED or CANCELLED) and timeline events.",
      inputSchema: {
        order_id: z.string().min(1).describe("Order ID, e.g., ORD-1A2B3C4D."),
      },
      outputSchema: {
        id: z.string(),
        restaurantId: z.string(),
        restaurantName: z.string(),
        status: z.string(),
        progressPercent: z.number(),
        elapsedSeconds: z.number(),
        subtotal: z.number(),
        deliveryFee: z.number(),
        taxes: z.number(),
        total: z.number(),
        etaMinutes: z.number(),
        deliveryAddress: z.string(),
        confirmationId: z.string(),
        placedAt: z.string(),
        cancelledAt: z.string().nullable(),
        canCancel: z.boolean(),
        items: z.array(z.any()),
        events: z.array(z.any()),
      },
    },
    async (args) => {
      try {
        const order = await trackOrder(user, args.order_id);
        return okTool(
          order as unknown as Record<string, unknown>,
          `Order ${order.id} (${order.restaurantName}): ${order.status} (${order.progressPercent}%).`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // 8. cancel_order (REQUIRED)
  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an order owned by the authenticated user if it is still in PLACED or ACCEPTED state.",
      inputSchema: {
        order_id: z.string().min(1).describe("Order ID to cancel."),
      },
      outputSchema: {
        id: z.string(),
        restaurantId: z.string(),
        restaurantName: z.string(),
        status: z.string(),
        progressPercent: z.number(),
        elapsedSeconds: z.number(),
        subtotal: z.number(),
        deliveryFee: z.number(),
        taxes: z.number(),
        total: z.number(),
        etaMinutes: z.number(),
        deliveryAddress: z.string(),
        confirmationId: z.string(),
        placedAt: z.string(),
        cancelledAt: z.string().nullable(),
        canCancel: z.boolean(),
        items: z.array(z.any()),
        events: z.array(z.any()),
      },
    },
    async (args) => {
      try {
        const order = await cancelOrder(user, args.order_id);
        return okTool(
          order as unknown as Record<string, unknown>,
          `Order ${order.id} status is now ${order.status}.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // Helper 9: update_cart_item (multi-turn quantity edits)
  server.registerTool(
    "update_cart_item",
    {
      description:
        "Update the quantity of a dish already in the user's cart (set quantity=0 to remove it). Useful for multi-turn edits like 'make it two'.",
      inputSchema: {
        dish_id: z.string().min(1),
        quantity: z.number().int().min(0).max(50),
      },
    },
    async (args) => {
      try {
        const cart = await updateCartItem(user, args.dish_id, args.quantity);
        return okTool(
          cart as unknown as Record<string, unknown>,
          `Updated ${args.dish_id} quantity to ${args.quantity}. Cart total: ₹${cart.total}.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // Helper 10: remove_from_cart
  server.registerTool(
    "remove_from_cart",
    {
      description: "Remove a specific dish from the user's cart (useful for swapping dishes).",
      inputSchema: {
        dish_id: z.string().min(1),
      },
    },
    async (args) => {
      try {
        const cart = await removeFromCart(user, args.dish_id);
        return okTool(
          cart as unknown as Record<string, unknown>,
          `Removed ${args.dish_id} from cart. Total: ₹${cart.total}.`
        );
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // Helper 11: clear_cart
  server.registerTool(
    "clear_cart",
    {
      description: "Clear all items from the user's cart.",
      inputSchema: {},
    },
    async () => {
      try {
        const cart = await clearCart(user);
        return okTool(cart as unknown as Record<string, unknown>, "Cart cleared.");
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // Helper 12: get_user_profile (profile + preference memory G2 + time of day)
  server.registerTool(
    "get_user_profile",
    {
      description:
        "Get the authenticated user's profile (diet, allergens, city, budget), past order preference memory, recent orders, and current IST time-of-day meal context.",
      inputSchema: {},
    },
    async () => {
      try {
        const [memory, recentOrders] = await Promise.all([
          getUserPreferenceMemory(user),
          listOrders(user),
        ]);
        const payload = {
          profile: {
            name: user.name,
            diet: user.diet as Diet,
            allergens: user.allergens,
            city: user.city,
            address: user.address,
            budget: user.budget,
          },
          preferenceMemory: memory,
          recentOrders: recentOrders.slice(0, 5).map((o) => ({
            id: o.id,
            restaurantName: o.restaurantName,
            status: o.status,
            total: o.total,
            placedAt: o.placedAt,
          })),
          timeOfDay: getTimeOfDayContext(),
        };
        return okTool(payload, `Profile: ${user.diet}, allergens=[${user.allergens.join(", ")}], city=${user.city}, budget=₹${user.budget}.`);
      } catch (err) {
        return errTool(err);
      }
    }
  );

  // MCP Resources (read-only context for MCP clients)
  server.registerResource(
    "user-profile",
    "twiggy://profile",
    { description: "Authenticated user dietary profile, allergens, and delivery defaults", mimeType: "application/json" },
    async () => ({
      contents: [
        {
          uri: "twiggy://profile",
          mimeType: "application/json",
          text: JSON.stringify(
            {
              diet: user.diet,
              allergens: user.allergens,
              city: user.city,
              address: user.address,
              budget: user.budget,
            },
            null,
            2
          ),
        },
      ],
    })
  );

  server.registerResource(
    "user-cart",
    "twiggy://cart",
    { description: "Authenticated user's live shopping cart", mimeType: "application/json" },
    async () => {
      const cart = await viewCart(user);
      return {
        contents: [
          {
            uri: "twiggy://cart",
            mimeType: "application/json",
            text: JSON.stringify(cart, null, 2),
          },
        ],
      };
    }
  );

  return server;
}

export const REQUIRED_MCP_TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;
