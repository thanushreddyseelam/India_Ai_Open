import crypto from "crypto";
import fs from "fs";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createEvalUser, type SafeUser } from "@/lib/auth";
import {
  addToCart,
  getEffectiveUserForConversation,
  mergeConversationRestrictionsFromMessage,
  placeOrder,
  previewOrder,
} from "@/lib/commerce";
import { CONFIRMATION_TTL_MS, DEMO_PERSONAS } from "@/lib/constants";
import { computeCartSnapshotHash } from "@/lib/guardrails";
import { POST as evalTokenPost } from "@/app/api/eval/token/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as demoPost } from "@/app/api/auth/demo/route";
import { POST as signupPost } from "@/app/api/auth/signup/route";
import { PATCH as profilePatch } from "@/app/api/profile/route";
import { GET as restaurantsGet } from "@/app/api/restaurants/route";
import { POST as cartItemsPost } from "@/app/api/cart/items/route";
import { POST as previewPost } from "@/app/api/orders/preview/route";
import { POST as ordersPost } from "@/app/api/orders/route";

let testUser: SafeUser;

beforeAll(async () => {
  // Ensure unit/integration Vitest runs against local PGlite rather than remote DB
  process.env.DATABASE_URL = "";
  const created = await createEvalUser({
    diet: "veg",
    allergens: [],
    city: "Bengaluru",
    budget: 2000,
    name: "Commerce Test User",
  });
  testUser = created.user;
});

describe("Phase 1 — Confirmation atomicity & invalidation", () => {
  it("Bug 1: concurrent placeOrder calls with two confirmation IDs create at most one order", async () => {
    const db = await getDb();
    await addToCart(testUser, "D0001", 1, "you", { replaceRestaurant: true });
    const preview = await previewOrder(testUser);

    // Simulate a second unused confirmation row existing for the same user & cart
    const secondCnfId = `cnf_${crypto.randomUUID()}`;
    const cartHash = computeCartSnapshotHash({
      restaurantId: preview.restaurant.id,
      deliveryAddress: testUser.address,
      items: preview.items.map((i) => ({
        dishId: i.dishId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    });

    await db.insert(schema.orderConfirmations).values({
      id: secondCnfId,
      userId: testUser.id,
      restaurantId: preview.restaurant.id,
      cartHash,
      subtotal: preview.subtotal,
      deliveryFee: preview.delivery_fee,
      taxes: preview.taxes,
      total: preview.total,
      etaMinutes: preview.eta_minutes ?? 30,
      deliveryAddress: testUser.address,
      requiresHighValueConfirmation: false,
      exceedsBudget: false,
      expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
    });

    const results = await Promise.allSettled([
      placeOrder(testUser, { confirmationId: preview.confirmation_id }),
      placeOrder(testUser, { confirmationId: secondCnfId }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it("Bug 2: a new previewOrder invalidates older confirmation IDs and old IDs fail after an order", async () => {
    await addToCart(testUser, "D0001", 1, "you", { replaceRestaurant: true });
    const first = await previewOrder(testUser);
    const second = await previewOrder(testUser);

    expect(first.confirmation_id).not.toBe(second.confirmation_id);

    // Older confirmation ID must be rejected immediately once superseded by second preview
    await expect(
      placeOrder(testUser, { confirmationId: first.confirmation_id })
    ).rejects.toMatchObject({ code: "CONFIRMATION_ALREADY_USED" });

    // Second confirmation ID still works
    const order = await placeOrder(testUser, { confirmationId: second.confirmation_id });
    expect(order.id).toMatch(/^ORD-/);

    // Re-adding identical dish and trying first ID again must still fail
    await addToCart(testUser, "D0001", 1, "you", { replaceRestaurant: true });
    await expect(
      placeOrder(testUser, { confirmationId: first.confirmation_id })
    ).rejects.toMatchObject({ code: "CONFIRMATION_ALREADY_USED" });
  });
});

describe("Phase 1 — Allergen & City 400 validation on API routes", () => {
  it("Bug 4 & 7: returns 400 for unsupported allergens and unsupported cities across endpoints", async () => {
    const tokenBadAllergen = await evalTokenPost(
      new Request("http://localhost/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diet: "veg", allergens: ["pineapple"], city: "Bengaluru" }),
      })
    );
    expect(tokenBadAllergen.status).toBe(400);

    const tokenBadCity = await evalTokenPost(
      new Request("http://localhost/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diet: "veg", allergens: [], city: "Kolkata" }),
      })
    );
    expect(tokenBadCity.status).toBe(400);

    const tokenValidNut = await evalTokenPost(
      new Request("http://localhost/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diet: "veg", allergens: ["nut allergy", "dairy products"], city: "Mumbai" }),
      })
    );
    expect(tokenValidNut.status).toBe(200);
    const validBody = (await tokenValidNut.json()) as {
      token: string;
      profile: { allergens: string[]; city: string };
    };
    expect(validBody.profile.allergens).toEqual(["peanut", "tree_nut", "dairy"]);
    expect(validBody.profile.city).toBe("Mumbai");

    const signupBadCity = await signupPost(
      new Request("http://localhost/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: `badcity_${crypto.randomUUID()}@test.local`,
          password: "Password@123",
          name: "Bad City",
          diet: "veg",
          city: "Kolkata",
        }),
      })
    );
    expect(signupBadCity.status).toBe(400);

    const profileBadAllergen = await profilePatch(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${validBody.token}`,
        },
        body: JSON.stringify({ allergens: ["sesame"] }),
      })
    );
    expect(profileBadAllergen.status).toBe(400);

    const restBadCity = await restaurantsGet(
      new Request("http://localhost/api/restaurants?city=Kolkata")
    );
    expect(restBadCity.status).toBe(400);

    const restBadAllergen = await restaurantsGet(
      new Request("http://localhost/api/restaurants?exclude_allergens=pineapple")
    );
    expect(restBadAllergen.status).toBe(400);
  });
});

describe("Phase 1 — Chat restriction persistence & enforcement (Bug 5)", () => {
  it("saves 'no peanuts' server-side for the conversation and enforces it at add, preview, and place", async () => {
    const restaurants = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "restaurants.json"), "utf8")
    ) as { id: string; is_open: boolean }[];
    const dishes = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "dishes.json"), "utf8")
    ) as { id: string; restaurant_id: string; veg_type: string; allergens: string[] }[];
    const openIds = new Set(restaurants.filter((r) => r.is_open).map((r) => r.id));
    const peanutDish = dishes.find(
      (d) => openIds.has(d.restaurant_id) && d.allergens.includes("peanut")
    )!;
    expect(peanutDish).toBeDefined();

    const { user: cleanUser, token } = await createEvalUser({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000,
    });

    // Add peanut dish BEFORE restriction is mentioned, and generate a preview
    await addToCart(cleanUser, peanutDish.id, 1, "you", { replaceRestaurant: true });
    const prePreview = await previewOrder(cleanUser);

    // Now user says "no peanuts" in a conversation
    const db = await getDb();
    const convId = `cnv_${crypto.randomUUID()}`;
    await db.insert(schema.conversations).values({
      id: convId,
      userId: cleanUser.id,
      title: "No peanuts chat",
    });
    await mergeConversationRestrictionsFromMessage(cleanUser.id, convId, "please make sure no peanuts");

    const effective = await getEffectiveUserForConversation(cleanUser, convId);
    expect(effective.allergens).toContain("peanut");

    // 1) Enforced at ADD (both service & REST with conversationId)
    await expect(
      addToCart(effective, peanutDish.id, 1, "you", { replaceRestaurant: true })
    ).rejects.toMatchObject({ code: "ALLERGEN_VIOLATION" });

    const addRestRes = await cartItemsPost(
      new Request("http://localhost/api/cart/items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dishId: peanutDish.id, quantity: 1, conversationId: convId }),
      })
    );
    expect(addRestRes.status).toBe(422);

    // 2) Enforced at PREVIEW for the existing peanut dish in cart
    await expect(previewOrder(effective)).rejects.toMatchObject({ code: "ALLERGEN_VIOLATION" });

    const prevRestRes = await previewPost(
      new Request("http://localhost/api/orders/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ conversationId: convId }),
      })
    );
    expect(prevRestRes.status).toBe(422);

    // 3) Enforced at PLACE even with pre-existing confirmation ID
    await expect(
      placeOrder(effective, { confirmationId: prePreview.confirmation_id })
    ).rejects.toMatchObject({ code: "ALLERGEN_VIOLATION" });

    const placeRestRes = await ordersPost(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          confirmation_id: prePreview.confirmation_id,
          conversationId: convId,
        }),
      })
    );
    expect(placeRestRes.status).toBe(422);
  });
});

describe("Phase 1 — Over-budget explicit approval (Bug 6)", () => {
  it("blocks over-budget orders without separate overBudgetConfirmed=true and succeeds when approved", async () => {
    const { user: lowBudgetUser, token } = await createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 300,
    });

    // D0001 is ₹343 -> total ₹395 > ₹300 budget
    await addToCart(lowBudgetUser, "D0001", 1, "you", { replaceRestaurant: true });
    const prev = await previewOrder(lowBudgetUser);
    expect(prev.exceeds_budget).toBe(true);

    // Fails without overBudgetConfirmed
    await expect(
      placeOrder(lowBudgetUser, { confirmationId: prev.confirmation_id })
    ).rejects.toMatchObject({ code: "BUDGET_APPROVAL_REQUIRED" });

    // Passing highValueConfirmed alone must NOT bypass budget approval
    await expect(
      placeOrder(lowBudgetUser, {
        confirmationId: prev.confirmation_id,
        highValueConfirmed: true,
      } as never)
    ).rejects.toMatchObject({ code: "BUDGET_APPROVAL_REQUIRED" });

    // Fails via REST without over_budget_confirmed
    const restBlocked = await ordersPost(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmation_id: prev.confirmation_id }),
      })
    );
    expect(restBlocked.status).toBe(409);

    // Succeeds via REST with over_budget_confirmed: true
    const restOk = await ordersPost(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          confirmation_id: prev.confirmation_id,
          over_budget_confirmed: true,
        }),
      })
    );
    expect(restOk.status).toBe(201);
  });
});

describe("Phase 1 — Isolated 1-click demo personas & eggetarian persona (Bug 9)", () => {
  it("includes an eggetarian demo persona, isolates 1-click demo sessions, and keeps README logins working", async () => {
    const eggPersona = DEMO_PERSONAS.find((p) => p.diet === "eggetarian");
    expect(eggPersona).toBeDefined();

    // Two 1-click demo clicks for the same persona create distinct isolated users
    const d1 = await demoPost(
      new Request("http://localhost/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: DEMO_PERSONAS[0].email }),
      })
    );
    const d2 = await demoPost(
      new Request("http://localhost/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: DEMO_PERSONAS[0].email }),
      })
    );
    expect(d1.status).toBe(201);
    expect(d2.status).toBe(201);
    const body1 = (await d1.json()) as { user: SafeUser; token: string };
    const body2 = (await d2.json()) as { user: SafeUser; token: string };
    expect(body1.user.id).not.toBe(body2.user.id);
    expect(body1.user.email).not.toBe(DEMO_PERSONAS[0].email);
    expect(body1.user.diet).toBe(DEMO_PERSONAS[0].diet);

    // Cart isolation between two demo copies
    await addToCart(body1.user, "D0001", 1, "you");
    const cart2Res = await cartItemsPost(
      new Request("http://localhost/api/cart/items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${body2.token}`,
        },
        body: JSON.stringify({ dishId: "D0005", quantity: 1 }),
      })
    );
    expect(cart2Res.status).toBe(200);

    // README pre-seeded demo logins still work with password login
    for (const persona of DEMO_PERSONAS) {
      const loginRes = await loginPost(
        new Request("http://localhost/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: persona.email, password: persona.password }),
        })
      );
      expect(loginRes.status).toBe(200);
    }
  });
});

describe("Phase 4 — Genie Safety Passport server checks", () => {
  it("returns all 6 real server-verified stamps in previewOrder", async () => {
    const { user } = await createEvalUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 600,
    });
    await addToCart(user, "D0001", 1, "you", { replaceRestaurant: true });
    const prev = await previewOrder(user);
    expect(prev.safety_passport).toBeDefined();
    expect(prev.safety_passport.stamps).toHaveLength(6);
    const ids = prev.safety_passport.stamps.map((s) => s.id);
    expect(ids).toEqual([
      "allergen",
      "diet",
      "budget",
      "restaurant_open",
      "delivery_time",
      "human_approval",
    ]);
    expect(prev.safety_passport.stamps.find((s) => s.id === "allergen")?.status).toBe("passed");
    expect(prev.safety_passport.stamps.find((s) => s.id === "human_approval")?.status).toBe(
      "action_required"
    );
  });

  it("rejects expired confirmation IDs with CONFIRMATION_EXPIRED", async () => {
    const { user } = await createEvalUser({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 600,
    });
    await addToCart(user, "D0001", 1, "you", { replaceRestaurant: true });
    const prev = await previewOrder(user);
    const db = await getDb();
    await db
      .update(schema.orderConfirmations)
      .set({ expiresAt: new Date(Date.now() - 10_000) })
      .where(eq(schema.orderConfirmations.id, prev.confirmation_id));
    await expect(
      placeOrder(user, { confirmationId: prev.confirmation_id })
    ).rejects.toMatchObject({ code: "CONFIRMATION_EXPIRED" });
  });

  it("blocks unsafe dishes by default, while allowing explicit human overrideSafety on REST", async () => {
    const { user, token } = await createEvalUser({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 800,
    });

    // Find a nonveg dish in an open Bengaluru restaurant
    const restRaw = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "restaurants.json"), "utf8")
    ) as { id: string; city: string; is_open: boolean }[];
    const openBlr = new Set(restRaw.filter((r) => r.city === "Bengaluru" && r.is_open).map((r) => r.id));
    const dishRaw = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "dishes.json"), "utf8")
    ) as { id: string; restaurant_id: string; veg_type: string }[];
    const nonvegDish = dishRaw.find((d) => openBlr.has(d.restaurant_id) && d.veg_type === "nonveg")!;

    // Default POST /api/cart/items MUST still block with 422
    const blockedRes = await cartItemsPost(
      new Request("http://localhost/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dishId: nonvegDish.id, quantity: 1 }),
      })
    );
    expect(blockedRes.status).toBe(422);

    // Explicit overrideSafety: true allows adding, and Safety Passport honestly marks diet/allergen as warning
    const overrideRes = await cartItemsPost(
      new Request("http://localhost/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dishId: nonvegDish.id, quantity: 1, overrideSafety: true }),
      })
    );
    expect(overrideRes.status).toBe(200);
    const prev = await previewOrder(user);
    expect(prev.safety_passport.stamps.find((s) => s.id === "diet")?.status).toBe("warning");
  });
});
