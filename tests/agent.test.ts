import { describe, expect, it, vi, afterEach } from "vitest";
import {
  buildEmptyReplyFallback,
  runGenieAgent,
  shouldBlockExtraSearch,
} from "@/lib/genie-agent";
import { createEvalUser } from "@/lib/auth";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Genie Agent search cap & cart-aware empty fallback", () => {
  it("shouldBlockExtraSearch allows at most 2 searches when a 0-match occurs", () => {
    expect(shouldBlockExtraSearch({ searchCount: 0, sawZeroMatch: false })).toBe(false);
    expect(shouldBlockExtraSearch({ searchCount: 1, sawZeroMatch: true })).toBe(false);
    expect(shouldBlockExtraSearch({ searchCount: 2, sawZeroMatch: false })).toBe(false);
    expect(shouldBlockExtraSearch({ searchCount: 2, sawZeroMatch: true })).toBe(true);
    expect(shouldBlockExtraSearch({ searchCount: 3, sawZeroMatch: true })).toBe(true);
  });

  it("buildEmptyReplyFallback reflects real cart items when cart is non-empty", () => {
    const reply = buildEmptyReplyFallback({
      user: { city: "Delhi", diet: "veg", allergens: ["peanut"] },
      orderCreated: null,
      preview: null,
      finalCart: {
        restaurant: { name: "Spice Hub 12" },
        items: [{ name: "Paneer Butter Masala", quantity: 2 }],
        total: 525,
      },
      toolCalls: [],
      sawZeroMatch: false,
    });
    expect(reply).toContain("2× Paneer Butter Masala");
    expect(reply).toContain("Spice Hub 12");
    expect(reply).toContain("₹525");
    expect(reply.toLowerCase()).not.toContain("couldn't find");
  });

  it("buildEmptyReplyFallback never claims items were added or not found when cart is empty and no 0-match occurred", () => {
    const reply = buildEmptyReplyFallback({
      user: { city: "Mumbai", diet: "jain", allergens: [] },
      orderCreated: null,
      preview: null,
      finalCart: { restaurant: null, items: [], total: 0 },
      toolCalls: [],
      sawZeroMatch: false,
    });
    expect(reply.toLowerCase()).toContain("cart is currently empty");
    expect(reply.toLowerCase()).not.toContain("couldn't find");
  });

  it("buildEmptyReplyFallback states not found and offers one safe alternative only after a 0-match search", () => {
    const reply = buildEmptyReplyFallback({
      user: { city: "Delhi", diet: "nonveg", allergens: [] },
      orderCreated: null,
      preview: null,
      finalCart: { restaurant: null, items: [], total: 0 },
      toolCalls: [],
      sawZeroMatch: true,
      broadSuggestion: {
        restaurantName: "Dragon Express 9",
        dishName: "Butter Chicken",
        price: 320,
      },
    });
    expect(reply).toContain("couldn't find an exact match");
    expect(reply).toContain("Butter Chicken");
    expect(reply).toContain("Dragon Express 9");
  });

  it("runGenieAgent stops after at most 2 searches when requested dish does not exist in city", async () => {
    process.env.DATABASE_URL = "";
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "test-key-mocked";
    const { user } = await createEvalUser({
      diet: "nonveg",
      allergens: [],
      city: "Delhi",
      budget: 500,
    });

    let callStep = 0;
    const mockFetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      callStep++;
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
        tool_choice?: string;
      };

      // Step 1: search specifically for missing dish ("chicken biryani" -> 0 matches in Delhi)
      if (callStep === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: "tc_1",
                      type: "function",
                      function: {
                        name: "search_restaurants",
                        arguments: JSON.stringify({ query: "chicken biryani" }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      // Step 2: 2nd broader search (without query -> returns safe Delhi restaurants)
      if (callStep === 2) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: "tc_2",
                      type: "function",
                      function: {
                        name: "search_restaurants",
                        arguments: JSON.stringify({ limit: 3 }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      // Step 3: tool_choice MUST now be forced to "none" after 2 searches!
      expect(parsedBody.tool_choice).toBe("none");
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const result = await runGenieAgent(user, [], "chicken biryani for two");
    expect(mockFetch).toHaveBeenCalledTimes(3);
    const executedSearches = result.toolCalls.filter(
      (t) => t.name === "search_restaurants" && t.status === "ok"
    );
    expect(executedSearches).toHaveLength(2);
    expect(result.reply).toContain("couldn't find an exact match");
    expect(result.reply).toContain("safe alternative");
    expect((result.cart as { items: unknown[] }).items).toHaveLength(0);
  });
});
