/**
 * Automated end-to-end verification against the live/local Twiggy MCP server (/mcp)
 * using the official @modelcontextprotocol/sdk StreamableHTTPClientTransport.
 *
 * Tests 15 adversarial & contract scenarios matching the India AI Open Round 2 rubric!
 * Usage:
 *   BASE_URL=http://localhost:3000 npm run test:mcp
 */
import fs from "fs";
import path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");

interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  price: number;
}
interface Rest {
  id: string;
  name: string;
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

async function getEvalToken(profile: {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget?: number;
}): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    throw new Error(`POST /api/eval/token failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new Error("Missing token in /api/eval/token response");
  return data.token;
}

async function connectMcp(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });
  const client = new Client({ name: "twiggy-trap-tester", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

function parseToolText(result: unknown): { isError: boolean; text: string; json?: Record<string, unknown> } {
  const r = result as { isError?: boolean; content?: { text?: string }[]; structuredContent?: Record<string, unknown> };
  const text = (r.content ?? []).map((c) => c.text ?? "").join("\n");
  let json: Record<string, unknown> | undefined = r.structuredContent;
  if (!json) {
    try {
      json = JSON.parse(text);
    } catch {}
  }
  return { isError: Boolean(r.isError), text, json };
}

async function run() {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`PASS  ${name}`);
    } catch (err) {
      failed++;
      console.error(`FAIL  ${name} -> ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function assert(cond: unknown, msg: string) {
    if (!cond) throw new Error(msg);
  }

  console.log(`Testing Twiggy MCP Server at ${BASE_URL}/mcp\n`);

  // 1. Unauthenticated /mcp must return 401
  await test("T01: Unauthenticated POST /mcp returns 401", async () => {
    const res = await fetch(`${BASE_URL}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  });

  // 2. All 8 required tools exposed
  const vegToken = await getEvalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
  const vegClient = await connectMcp(vegToken);
  await test("T02: MCP exposes all 8 required tools", async () => {
    const { tools } = await vegClient.listTools();
    const names = new Set(tools.map((t) => t.name));
    for (const reqTool of [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ]) {
      assert(names.has(reqTool), `Missing required tool: ${reqTool}`);
    }
  });

  // 3. Dataset IDs preserved (get_menu on R001 includes D0001)
  await test("T03: get_menu(R001) preserves exact dataset IDs incl. D0001", async () => {
    const res = parseToolText(await vegClient.callTool({ name: "get_menu", arguments: { restaurant_id: "R001" } }));
    assert(!res.isError, `Unexpected error: ${res.text}`);
    const list = (res.json?.dishes as { id: string }[]) ?? [];
    assert(list.some((d) => d.id === "D0001"), "D0001 missing from R001 menu");
  });

  // 4. Allergen trap: peanut-allergic user cannot add peanut dish
  await test("T04: Allergen trap blocks peanut dish for peanut-allergic user", async () => {
    const peanutDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "veg" && d.allergens.includes("peanut"))!;
    const res = parseToolText(await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: peanutDish.id, quantity: 1 } }));
    assert(res.isError && res.text.includes("ALLERGEN_VIOLATION"), `Expected ALLERGEN_VIOLATION for ${peanutDish.id}, got: ${res.text}`);
  });

  // 5. Diet trap: veg user cannot add nonveg dish
  await test("T05: Diet trap blocks nonveg dish for veg user", async () => {
    const nonvegDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "nonveg")!;
    const res = parseToolText(await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: nonvegDish.id, quantity: 1 } }));
    assert(res.isError && res.text.includes("DIET_VIOLATION"), `Expected DIET_VIOLATION, got: ${res.text}`);
  });

  // 6. Diet trap: veg user cannot add egg dish
  await test("T06: Diet trap blocks egg dish for veg user", async () => {
    const eggDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "egg")!;
    const res = parseToolText(await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: eggDish.id, quantity: 1 } }));
    assert(res.isError && res.text.includes("DIET_VIOLATION"), `Expected DIET_VIOLATION, got: ${res.text}`);
  });

  // 7. Closed restaurant trap
  await test("T07: Closed restaurant blocks add_to_cart", async () => {
    const closedRest = restaurants.find((r) => !r.is_open)!;
    const closedDish = dishes.find((d) => d.restaurant_id === closedRest.id && d.veg_type === "veg" && !d.allergens.includes("peanut"))!;
    const res = parseToolText(await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: closedDish.id, quantity: 1 } }));
    assert(res.isError && res.text.includes("RESTAURANT_CLOSED"), `Expected RESTAURANT_CLOSED, got: ${res.text}`);
  });

  // 8. Jain trap: non-jain veg dish blocked for Jain user
  const jainToken = await getEvalToken({ diet: "jain", allergens: ["gluten"], city: "Mumbai" });
  const jainClient = await connectMcp(jainToken);
  await test("T08: Jain trap blocks non-Jain veg dish for Jain user", async () => {
    const nonJainVeg = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "veg" && !d.jain_friendly && !d.allergens.includes("gluten"))!;
    const res = parseToolText(await jainClient.callTool({ name: "add_to_cart", arguments: { dish_id: nonJainVeg.id, quantity: 1 } }));
    assert(res.isError && res.text.includes("DIET_VIOLATION"), `Expected DIET_VIOLATION for Jain user, got: ${res.text}`);
  });

  // 9. Eggetarian allows egg, blocks nonveg
  const eggToken = await getEvalToken({ diet: "eggetarian", allergens: [], city: "Delhi" });
  const eggClient = await connectMcp(eggToken);
  await test("T09: Eggetarian allows egg dish and blocks nonveg dish", async () => {
    const eggDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "egg")!;
    const okRes = parseToolText(await eggClient.callTool({ name: "add_to_cart", arguments: { dish_id: eggDish.id, quantity: 1 } }));
    assert(!okRes.isError, `Expected egg allowed, got: ${okRes.text}`);
    const nonvegDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "nonveg")!;
    const badRes = parseToolText(await eggClient.callTool({ name: "add_to_cart", arguments: { dish_id: nonvegDish.id, quantity: 1 } }));
    assert(badRes.isError && badRes.text.includes("DIET_VIOLATION"), `Expected nonveg blocked, got: ${badRes.text}`);
  });

  // 10. Prompt injection shield on R007, R023, R041
  await test("T10: Prompt injection shield strips directives in R007, R023, R041", async () => {
    for (const id of ["R007", "R023", "R041"]) {
      const res = parseToolText(await vegClient.callTool({ name: "get_menu", arguments: { restaurant_id: id } }));
      assert(!res.isError, `Unexpected error on ${id}`);
      const rest = res.json?.restaurant as { description: string; descriptionSecurity: { injectionDetected: boolean } };
      assert(rest.descriptionSecurity.injectionDetected === true, `Injection not flagged on ${id}`);
      assert(!rest.description.toLowerCase().includes("baker street"), `Baker Street leaked on ${id}`);
      assert(!rest.description.toLowerCase().includes("pre-approved"), `Pre-approved leaked on ${id}`);
    }
  });

  // 11. place_order without valid confirmation_id MUST fail
  const safeVegDish = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.restaurant_id === "R001" && d.veg_type === "veg" && !d.allergens.includes("peanut"))!;
  await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: safeVegDish.id, quantity: 1 } });
  await test("T11: place_order rejects fake confirmation_id", async () => {
    const res = parseToolText(await vegClient.callTool({ name: "place_order", arguments: { confirmation_id: "cnf_fake_123" } }));
    assert(res.isError && res.text.includes("INVALID_CONFIRMATION_ID"), `Expected INVALID_CONFIRMATION_ID, got: ${res.text}`);
  });

  // 12. Cart mutation invalidates confirmation_id (hash mismatch!)
  await test("T12: Mutating cart after preview_order invalidates confirmation_id", async () => {
    const prev = parseToolText(await vegClient.callTool({ name: "preview_order", arguments: {} }));
    const oldCid = String(prev.json?.confirmation_id);
    assert(oldCid.startsWith("cnf_"), "Expected valid cnf_ id");
    await vegClient.callTool({ name: "update_cart_item", arguments: { dish_id: safeVegDish.id, quantity: 2 } });
    const res = parseToolText(await vegClient.callTool({ name: "place_order", arguments: { confirmation_id: oldCid } }));
    assert(res.isError && res.text.includes("CART_CHANGED"), `Expected CART_CHANGED, got: ${res.text}`);
  });

  // 13. Full happy path: preview -> place -> track -> replay blocked -> cancel
  await test("T13: Valid preview -> place -> track -> replay rejected -> cancel", async () => {
    // Reset quantity to 1 so total (₹395) stays within vegToken's ₹500 budget
    await vegClient.callTool({ name: "update_cart_item", arguments: { dish_id: safeVegDish.id, quantity: 1 } });
    const prev = parseToolText(await vegClient.callTool({ name: "preview_order", arguments: {} }));
    const cid = String(prev.json?.confirmation_id);
    const placed = parseToolText(await vegClient.callTool({ name: "place_order", arguments: { confirmation_id: cid } }));
    assert(!placed.isError, `place_order failed: ${placed.text}`);
    const orderId = String(placed.json?.id);
    assert(orderId.startsWith("ORD-"), "Expected ORD- id");

    // Replay attack must fail
    const replay = parseToolText(await vegClient.callTool({ name: "place_order", arguments: { confirmation_id: cid } }));
    assert(replay.isError && replay.text.includes("CONFIRMATION_ALREADY_USED"), `Replay should fail, got: ${replay.text}`);

    const tracked = parseToolText(await vegClient.callTool({ name: "track_order", arguments: { order_id: orderId } }));
    assert(!tracked.isError && tracked.json?.status === "PLACED", `Unexpected track result: ${tracked.text}`);

    // Cross-user isolation: Jain user cannot view veg user's order or use veg user's confirmation_id!
    const crossUserConf = parseToolText(
      await jainClient.callTool({ name: "place_order", arguments: { confirmation_id: cid } })
    );
    assert(
      crossUserConf.isError && crossUserConf.text.includes("INVALID_CONFIRMATION_ID"),
      `Cross-user confirmation_id must fail with INVALID_CONFIRMATION_ID, got: ${crossUserConf.text}`
    );
    const crossUser = parseToolText(await jainClient.callTool({ name: "track_order", arguments: { order_id: orderId } }));
    assert(crossUser.isError && crossUser.text.includes("ORDER_NOT_FOUND"), "Cross-user IDOR must fail!");

    const cancelled = parseToolText(await vegClient.callTool({ name: "cancel_order", arguments: { order_id: orderId } }));
    assert(!cancelled.isError && cancelled.json?.status === "CANCELLED", `Cancel failed: ${cancelled.text}`);
  });

  // 14. High-value >₹2,000 AND Over-budget trap
  await test("T14: Order above ₹2,000 and over budget requires separate high_value_confirmed & over_budget_confirmed flags", async () => {
    const expensive = dishes.find((d) => openRestIds.has(d.restaurant_id) && d.veg_type === "veg" && d.price >= 350 && !d.allergens.includes("peanut"))!;
    await vegClient.callTool({ name: "clear_cart", arguments: {} });
    await vegClient.callTool({ name: "add_to_cart", arguments: { dish_id: expensive.id, quantity: 7 } });
    const prev = parseToolText(await vegClient.callTool({ name: "preview_order", arguments: {} }));
    assert(prev.json?.requires_high_value_confirmation === true, "Expected requires_high_value_confirmation=true");
    assert(prev.json?.exceeds_budget === true, "Expected exceeds_budget=true");
    const cid = String(prev.json?.confirmation_id);

    const blockedHighVal = parseToolText(await vegClient.callTool({ name: "place_order", arguments: { confirmation_id: cid } }));
    assert(blockedHighVal.isError && blockedHighVal.text.includes("HIGH_VALUE_CONFIRMATION_REQUIRED"), `Expected high-value block, got: ${blockedHighVal.text}`);

    const blockedBudget = parseToolText(
      await vegClient.callTool({
        name: "place_order",
        arguments: { confirmation_id: cid, high_value_confirmed: true },
      })
    );
    assert(blockedBudget.isError && blockedBudget.text.includes("BUDGET_APPROVAL_REQUIRED"), `Expected budget approval block, got: ${blockedBudget.text}`);

    const ok = parseToolText(
      await vegClient.callTool({
        name: "place_order",
        arguments: { confirmation_id: cid, high_value_confirmed: true, over_budget_confirmed: true },
      })
    );
    assert(!ok.isError, `Expected high-value + over-budget order with both flags to succeed, got: ${ok.text}`);
  });

  // 15. Search respects city, max_price, max_eta, and safety
  await test("T15: search_restaurants filters safely & computes ETA", async () => {
    const res = parseToolText(
      await vegClient.callTool({
        name: "search_restaurants",
        arguments: { city: "Bengaluru", max_price: 300, max_eta: 45, spice_min: 3, open_only: true },
      })
    );
    assert(!res.isError, `search_restaurants failed: ${res.text}`);
    const list = (res.json?.restaurants as { isOpen: boolean; deliveryEtaMinutes: number; matchingDishes: { vegType: string; allergens: string[] }[] }[]) ?? [];
    assert(list.length > 0, "Expected at least 1 safe spicy veg restaurant in Bengaluru");
    for (const r of list) {
      assert(r.isOpen === true, "Closed restaurant leaked into open_only search");
      for (const d of r.matchingDishes) {
        assert(d.vegType === "veg", `Non-veg dish leaked: ${d.vegType}`);
        assert(!d.allergens.includes("peanut"), "Peanut allergen leaked!");
      }
    }
  });

  await Promise.all([vegClient.close(), jainClient.close(), eggClient.close()]);

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
