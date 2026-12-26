import crypto from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, schema } from "@/db";
import { createEvalUser, type SafeUser } from "@/lib/auth";
import { addToCart, placeOrder, previewOrder } from "@/lib/commerce";
import { CONFIRMATION_TTL_MS } from "@/lib/constants";
import { computeCartSnapshotHash } from "@/lib/guardrails";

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
