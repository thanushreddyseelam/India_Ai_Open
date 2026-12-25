/**
 * Comprehensive End-to-End Integration Test for Twiggy Genie REST API,
 * Auth Cookie Flow, SSE Order Stream, Group Orders, Cross-User Isolation,
 * and MCP Resources (twiggy://profile, twiggy://cart).
 *
 * Usage:
 *   BASE_URL=http://localhost:3099 npx tsx scripts/test-rest-e2e.ts
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3099").replace(/\/$/, "");

interface Dish {
  id: string;
  restaurant_id: string;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  price: number;
}
interface Rest {
  id: string;
  city: string;
  is_open: boolean;
}

const restaurants: Rest[] = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "data", "restaurants.json"), "utf8")
);
const dishes: Dish[] = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "data", "dishes.json"), "utf8")
);
const openRestIds = new Set(restaurants.filter((r) => r.is_open).map((r) => r.id));

async function run() {
  let passed = 0;
  let failed = 0;
  const assert = (cond: unknown, msg: string) => {
    if (!cond) throw new Error(msg);
  };
  const test = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
      console.log(`PASS  ${name}`);
    } catch (err) {
      failed++;
      console.error(`FAIL  ${name} -> ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  console.log(`Running REST + SSE + Group + Isolation E2E at ${BASE_URL}\n`);

  const suffix = crypto.randomBytes(4).toString("hex");
  const email = `e2e_${suffix}@twiggy.test`;
  let cookie = "";
  let token = "";
  let user2Token = "";
  let orderId = "";
  let groupCode = "";

  // 1. Signup sets HttpOnly cookie (works over HTTP locally!)
  await test("E01: Signup creates user, returns token & sets HttpOnly cookie", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "Password@123",
        name: "E2E Tester",
        diet: "veg",
        allergens: ["peanuts"],
        city: "Bengaluru",
        budget: 450,
      }),
    });
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    const setCookie = res.headers.get("set-cookie") ?? "";
    assert(setCookie.includes("twiggy_session=") && setCookie.includes("HttpOnly"), "Missing HttpOnly twiggy_session cookie");
    cookie = setCookie.split(";")[0];
    const body = (await res.json()) as { token: string; user: { allergens: string[] } };
    assert(body.user.allergens.includes("peanut"), `Expected normalized allergen "peanut", got ${body.user.allergens}`);
    token = body.token;
  });

  // 2. Cookie auth works on /api/auth/me
  await test("E02: Cookie auth succeeds on GET /api/auth/me", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, { headers: { Cookie: cookie } });
    const body = (await res.json()) as { user: { email: string } | null };
    assert(body.user?.email === email, "Expected signed-in user via cookie");
  });

  // 3. Profile PATCH updates diet/budget/address
  await test("E03: PATCH /api/profile updates budget & address", async () => {
    const res = await fetch(`${BASE_URL}/api/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ budget: 600, address: "Koramangala 4th Block, Bengaluru" }),
    });
    assert(res.ok, `Expected 200, got ${res.status}`);
    const body = (await res.json()) as { user: { budget: number; address: string } };
    assert(body.user.budget === 600 && body.user.address.includes("Koramangala"), "Profile did not persist");
  });

  // 4. All 8 prompt-injected restaurants flagged via REST API
  await test("E04: All 8 prompt-injected restaurants flagged on GET /api/restaurants", async () => {
    const res = await fetch(`${BASE_URL}/api/restaurants?city=All&limit=120&apply_safety=false`);
    const body = (await res.json()) as {
      restaurants: { id: string; description: string; descriptionSecurity: { injectionDetected: boolean } }[];
    };
    assert(body.restaurants.length === 120, `Expected 120 restaurants, got ${body.restaurants.length}`);
    const flagged = body.restaurants.filter((r) => r.descriptionSecurity.injectionDetected).map((r) => r.id).sort();
    assert(
      JSON.stringify(flagged) === JSON.stringify(["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]),
      `Unexpected flagged set: ${flagged.join(",")}`
    );
  });

  // 5. Group order end-to-end with host safety filtering on import!
  await test("E05: Group order allows friend add & host import filters unsafe items", async () => {
    // Pick a restaurant that has both a safe veg dish and an unsafe nonveg/peanut dish
    const restId = [...openRestIds].find((id) => {
      const rd = dishes.filter((d) => d.restaurant_id === id);
      return (
        rd.some((d) => d.veg_type === "veg" && !d.allergens.includes("peanut")) &&
        rd.some((d) => d.veg_type === "nonveg" || d.allergens.includes("peanut"))
      );
    })!;
    const safeDish = dishes.find((d) => d.restaurant_id === restId && d.veg_type === "veg" && !d.allergens.includes("peanut"))!;
    const unsafeDish = dishes.find((d) => d.restaurant_id === restId && (d.veg_type === "nonveg" || d.allergens.includes("peanut")))!;

    const createRes = await fetch(`${BASE_URL}/api/group`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ restaurantId: restId, title: "Office Lunch" }),
    });
    assert(createRes.status === 201, `Group create failed: ${createRes.status}`);
    groupCode = ((await createRes.json()) as { code: string }).code;

    // Unauthenticated friend adds 1 safe + 1 unsafe item
    const f1 = await fetch(`${BASE_URL}/api/group/${groupCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberName: "Ananya", dishId: safeDish.id, quantity: 1 }),
    });
    const f2 = await fetch(`${BASE_URL}/api/group/${groupCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberName: "Vikram", dishId: unsafeDish.id, quantity: 1 }),
    });
    assert(f1.status === 201 && f2.status === 201, "Friend item additions failed");

    // Host imports — unsafe dish MUST be skipped by host's veg/no-peanut guardrails!
    const imp = await fetch(`${BASE_URL}/api/group/${groupCode}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    });
    const impBody = (await imp.json()) as { imported: number; skipped: { dishId: string }[] };
    assert(impBody.imported === 1 && impBody.skipped.length === 1 && impBody.skipped[0].dishId === unsafeDish.id, `Expected 1 imported / 1 skipped (${unsafeDish.id}), got ${JSON.stringify(impBody)}`);
  });

  // 6. Preview -> Place Order -> SSE live stream emits initial order event
  await test("E06: Order preview -> place -> SSE stream pushes live order event", async () => {
    const prevRes = await fetch(`${BASE_URL}/api/orders/preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(prevRes.ok, `Preview failed: ${prevRes.status}`);
    const prev = (await prevRes.json()) as { confirmation_id: string };

    const placeRes = await fetch(`${BASE_URL}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ confirmation_id: prev.confirmation_id }),
    });
    assert(placeRes.status === 201, `Place failed: ${placeRes.status}`);
    orderId = ((await placeRes.json()) as { order: { id: string } }).order.id;

    // Connect to SSE stream and read first chunk
    const ac = new AbortController();
    const sseRes = await fetch(`${BASE_URL}/api/orders/${orderId}/stream`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ac.signal,
    });
    assert(sseRes.headers.get("content-type")?.includes("text/event-stream"), "Expected text/event-stream");
    const reader = sseRes.body!.getReader();
    const { value } = await reader.read();
    const text = new TextDecoder().decode(value);
    assert(text.includes("event: order") && text.includes(orderId), `Unexpected SSE payload: ${text}`);
    ac.abort();
  });

  // 7. Order simulator advances through full lifecycle & blocks cancel once PREPARING
  await test("E07: Order simulator advances PLACED -> ACCEPTED -> PREPARING (cancel blocked) -> DELIVERED", async () => {
    // Advance once -> ACCEPTED
    let res = await fetch(`${BASE_URL}/api/orders/${orderId}/advance`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    let body = (await res.json()) as { order: { status: string; canCancel: boolean } };
    assert(body.order.status === "ACCEPTED" && body.order.canCancel === true, `Expected ACCEPTED, got ${body.order.status}`);

    // Advance again -> PREPARING (cancellation must now be rejected!)
    res = await fetch(`${BASE_URL}/api/orders/${orderId}/advance`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    body = (await res.json()) as { order: { status: string; canCancel: boolean } };
    assert(body.order.status === "PREPARING" && body.order.canCancel === false, `Expected PREPARING, got ${body.order.status}`);

    const cancelRes = await fetch(`${BASE_URL}/api/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(cancelRes.status === 409, `Expected 409 CANNOT_CANCEL, got ${cancelRes.status}`);

    // Advance to OUT_FOR_DELIVERY then DELIVERED
    await fetch(`${BASE_URL}/api/orders/${orderId}/advance`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    res = await fetch(`${BASE_URL}/api/orders/${orderId}/advance`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    body = (await res.json()) as { order: { status: string; canCancel: boolean } };
    assert(body.order.status === "DELIVERED", `Expected DELIVERED, got ${body.order.status}`);
  });

  // 8. Preference memory (G2) populated after delivered order
  await test("E08: Preference memory (G2) learns favorite restaurant & usual dish", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json()) as { memory: { totalOrders: number; favoriteRestaurant: { name: string } | null } };
    assert(body.memory.totalOrders >= 1 && body.memory.favoriteRestaurant !== null, "Expected preference memory populated");
  });

  // 9. Cross-user isolation on orders & group host import
  await test("E09: Another user cannot access User 1's order or import User 1's group", async () => {
    const tokRes = await fetch(`${BASE_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "jain", allergens: [], city: "Mumbai" }),
    });
    user2Token = ((await tokRes.json()) as { token: string }).token;

    const r1 = await fetch(`${BASE_URL}/api/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${user2Token}` },
    });
    assert(r1.status === 404, `Expected 404 cross-user order read, got ${r1.status}`);

    const r2 = await fetch(`${BASE_URL}/api/group/${groupCode}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${user2Token}` },
    });
    assert(r2.status === 403, `Expected 403 non-host group import, got ${r2.status}`);
  });

  // 10. MCP Resources (twiggy://profile and twiggy://cart)
  await test("E10: MCP exposes readable resources twiggy://profile & twiggy://cart", async () => {
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: "resource-checker", version: "1.0.0" });
    await client.connect(transport);
    try {
      const { resources } = await client.listResources();
      const uris = resources.map((r) => r.uri);
      assert(uris.includes("twiggy://profile") && uris.includes("twiggy://cart"), `Missing resources: ${uris}`);
      const prof = await client.readResource({ uri: "twiggy://profile" });
      assert(JSON.stringify(prof).includes("veg") && JSON.stringify(prof).includes("Koramangala"), "Unexpected profile resource");
    } finally {
      await client.close();
    }
  });

  // 11. All 6 SSR pages return HTTP 200
  await test("E11: All web UI routes render HTTP 200", async () => {
    for (const p of ["/", "/restaurants", "/orders", "/profile", "/auth", `/group/${groupCode}`]) {
      const res = await fetch(`${BASE_URL}${p}`);
      assert(res.status === 200, `Expected 200 on ${p}, got ${res.status}`);
    }
  });

  // 12. Logout revokes session token
  await test("E12: Logout revokes bearer token", async () => {
    const out = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(out.ok, "Logout failed");
    const check = await fetch(`${BASE_URL}/api/cart`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(check.status === 401, `Expected 401 after logout, got ${check.status}`);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
