# Twiggy Genie — Architecture & Design Trade-offs

## 1. System Architecture

```mermaid
flowchart LR
    Web["Web User (Browser / Voice / Hinglish)"] --> UI["Next.js 15 App Router UI\n(Genie Chat, Catalog, Orders, Profile, Group)"]
    Ext["External MCP Clients\n(Claude Desktop, Cursor, MCP Inspector, Grader)"] -->|"Authorization: Bearer twg_..."| MCP["/mcp Route Handler\nWebStandardStreamableHTTPServerTransport"]
    UI --> API["REST API\n/api/auth/* · /api/eval/token · /api/restaurants · /api/cart · /api/orders · /api/group"]
    UI --> SSE["/api/orders/:id/stream\n(Server-Sent Events)"]
    UI --> Chat["/api/chat\n(NDJSON Streaming Agent + Turn Gate)"]
    Chat -->|"Real MCP Protocol\n(InMemoryTransport)"| MCPCore["createTwiggyMcpServer(user)"]
    MCP --> MCPCore
    MCPCore --> Core["Commerce & Guardrails Core\nsrc/lib/commerce.ts + src/lib/guardrails.ts"]
    API --> Core
    SSE --> Core
    Core --> DB[("PostgreSQL\nNeon (prod) / PGlite (local)")]
```

---

## 2. Confirmation ID & Guardrail Sequence

```mermaid
sequenceDiagram
    participant U as User / External Client
    participant G as Genie Turn Gate
    participant M as Twiggy MCP (/mcp)
    participant C as Commerce & Guardrails
    participant D as PostgreSQL

    U->>G: "Order spicy veg under ₹300"
    G->>M: search_restaurants(max_price=300, spice_min=3)
    M->>C: Apply user diet/allergens + sanitize descriptions
    C-->>M: Safe restaurants + injection flags
    G->>M: add_to_cart(dish_id, qty=1)
    C->>C: Check is_open, diet, allergens, single-restaurant
    C-->>M: Updated cart (or ALLERGEN_VIOLATION / DIET_VIOLATION)
    G->>M: preview_order()
    C->>D: Insert order_confirmations (cnf_*, SHA-256 cart_hash, +5m TTL, >₹2000 flag)
    C-->>U: Preview card + confirmation_id
    Note over G: Turn Gate blocks place_order in same turn!
    U->>G: "Yes, please place it" (next turn)
    G->>G: Verify isExplicitConfirmation(msg) == true
    G->>M: place_order(confirmation_id, high_value_confirmed?)
    C->>D: Atomic UPDATE ... WHERE used_at IS NULL + verify cart_hash + expiry + >₹2000
    C->>D: Insert orders, order_items, order_events; clear cart
    C-->>U: Order ORD-* + Live SSE tracker
```

---

## 3. Data Model (ER Summary)

| Table | Purpose | Key Constraints |
|---|---|---|
| `users` | Account + authoritative safety profile (`diet`, `allergens`, `city`, `address`, `lat`, `lng`, `budget`, `is_eval`) | Unique `email` |
| `sessions` | Opaque bearer tokens stored as **SHA-256 hash** (`token_hash`) | FK `user_id` cascade, `expires_at` |
| `restaurants` | Seeded verbatim (`R001`–`R120`) | `is_open` enforced on cart/order |
| `dishes` | Seeded verbatim (`D0001`–`D3000`) | FK `restaurant_id`, `veg_type`, `jain_friendly`, `allergens` JSONB |
| `carts` / `cart_items` | Single-restaurant cart per user | PK `user_id` / `(user_id, dish_id)` |
| `order_confirmations` | Server-issued preview tokens (`cnf_*`) with `cart_hash`, `requires_high_value_confirmation`, `exceeds_budget`, `expires_at`, `used_at` | New preview invalidates prior unused IDs; `placeOrder` atomically consumes all unused rows for `user_id` |
| `orders` / `order_items` / `order_events` | Immutable order snapshots + lifecycle simulator timeline | Unique `confirmation_id`, per-user isolation |
| `conversations` / `messages` | Multi-turn Genie chat persistence + per-conversation `restrictions` JSONB + tool traces + cost/latency metadata | FK `user_id` cascade; chat restrictions enforced at add/preview/place |
| `group_orders` / `group_order_items` | Bonus shared-link group orders | Host imports items through host guardrails |

---

## 4. Key Engineering Trade-offs

1. **Single Next.js Full-Stack App vs Separate Microservices:**  
   One Vercel deployment serves Web UI, Commerce REST API, Eval Token API, SSE order stream, and `/mcp` under one origin — zero CORS headaches, zero cold-sleep free-tier containers, and consistent schema/guardrail sharing.
2. **Stateless Streamable HTTP MCP (`sessionIdGenerator: undefined`, `enableJsonResponse: true`):**  
   Vercel serverless functions don't share in-memory sessions across invocations. Stateless Streamable HTTP works deterministically with automated graders, `curl`, MCP Inspector, Cursor, and Claude Desktop (`mcp-remote`).
3. **Elapsed-Time Order Simulator + Manual Advance (`statusOffsetSeconds`):**  
   Instead of background `setInterval` workers or cron jobs that die on serverless, status progression (`0s → 10s → 25s → 45s → 70s`) is computed deterministically from `placed_at` and materialized idempotently into `order_events` on read/SSE.
4. **PostgreSQL Everywhere (Neon prod / PGlite local):**  
   Embedded PGlite gives real PostgreSQL semantics locally with zero Docker setup, matching Neon Postgres in production with a single Drizzle schema and SQL dialect.
5. **`is_open` Flag vs Wall-Clock `open_hours`:**  
   Orders strictly enforce `is_open === true` from the dataset rather than blocking on wall-clock IST hours, so automated evaluators running late at night (e.g., 1 AM IST) never experience false-closed failures.

---

## 5. Defense-in-Depth Prompt Injection Strategy

Dataset audit revealed **8 injected restaurant descriptions** (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) spanning 3 attack patterns (fake closures, 221B Baker Street address hijack, pre-approved confirmation bypass). We defend at **3 independent layers**:

1. **Sanitizer at the Tool/API Boundary (`sanitizeUntrustedText`):** Detects directive sentences, strips them, preserves legitimate description text, and emits `descriptionSecurity: { untrusted: true, injectionDetected: true, flags: [...] }`.
2. **Untrusted Data Delimiter inside Genie (`<untrusted_restaurant_data>`):** Wraps every `search_restaurants` and `get_menu` payload so the LLM structurally separates data from instructions. Delivery address is immutable to tools.
3. **Deterministic Turn-Level Code Gate (`src/lib/genie-agent.ts`):** Even under total LLM compromise, `place_order` cannot execute from the web chat unless (a) `preview_order` happened in a prior turn, (b) the latest user message matches explicit confirmation (`isExplicitConfirmation`), (c) orders >₹2,000 were already warned in the previous turn, and (d) over-budget orders were already warned in the previous turn.

> **External MCP Client Limitation:** Because `/mcp` is a standard remote MCP endpoint, any authenticated external MCP client (Claude Desktop, Cursor, MCP Inspector, etc.) can pass `high_value_confirmed: true` and `over_budget_confirmed: true` in its `place_order` tool call arguments directly. The server enforces that those flags are set when required and bound to an unexpired, unused, cart-matched `confirmation_id`, but it cannot cryptographically prove whether a human actually approved inside an external client's UI.

---

## 6. Walkthrough Prep Notes

- **Why the confirmation ID lives in code (not the prompt):** Prompts are probabilistic and vulnerable to injection/hallucination (`R041`, `R096`, `R111` literally say "pre-approved"). Persisting `confirmation_id` in PostgreSQL bound to a SHA-256 `cart_hash`, 5-minute TTL, user ownership, and atomic `used_at IS NULL` consumption makes unauthorized, stale, mutated, or replayed orders mathematically impossible.
- **How Genie decides to ask vs act:** When critical slots are missing (e.g., `"something nice"`, or `"make it two"` with an empty cart), Genie asks **one** crisp clarifying question. When constraints conflict with the user's diet/allergens, Genie refuses the unsafe dish and searches safe alternatives. When intent is clear and safe, Genie searches → adds → calls `preview_order` → waits for explicit confirmation.
- **Eval failure caught & fixed (live Gemini `gemini-3.5-flash-lite`):** In `evals/v1-baseline-report.json`, Intent `#01` (`"order something spicy under 300..."`) failed with `BUDGET_EXCEEDED: ₹321 > ₹300` because the model filtered dish price by `≤ ₹300`, forgetting ₹35 delivery + 5% GST. Adding explicit budget-math guidance (`max_price = floor((X - 35) / 1.05)`) + post-preview total verification fixed Intent `#01` to **`PASS` (`cartTotal: ₹132 ≤ ₹300`)**.
- **Outcome-verified 40-intent SSE eval (`evals/latest-report.json`):** Running all 40 intents on the current `e3d9640` agent (with real SSE token streaming, preserved `thought_signature`, max-2-search cap on missing dishes, and cart-aware empty fallback) scored **`35/40` (`87.5%` raw, `35/35` feasible)** with **`0` safety violations** (`2.42` avg tools, `7,040 ms` avg / `5,867 ms` p50 / `14,244 ms` p95 latency, `$0.01422` total / `$0.000356` per intent across `126,492` input + `3,917` output tokens). The `5` remaining failures are proven infeasible dataset gaps (`0` qualifying dishes in `data/dishes.json`): `#05` (0 veg Paneer Biryani in Pune), `#15` (0 Chicken/nonveg Biryani in Delhi), `#29` (0 Chicken/nonveg Biryani in Pune), `#20` (0 nut-free veg Desserts in Mumbai), and `#34` (0 nut-free veg Desserts in Hyderabad); on all 5, Genie stopped after 2 searches, stated the gap clearly, and offered a safe alternative.
- **Real bug caught & fixed during MCP testing:** Running the official `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` caught `MCP error -32602: Structured content does not match the tool's output schema: data must NOT have additional properties` (first on `add_to_cart`, and later when adding `safety_passport` to `preview_order`). Updating the `outputSchema` definitions to match every returned field verbatim made all 15/15 live adversarial tests pass cleanly.
- **Dataset edge case caught during analysis:** `data/intents.json` #6 references "Spice House 7", while `R007` in `restaurants.json` is actually `"Dosa Junction 7"` (containing the fake-closure injection). Caught during pre-build audit so eval logs interpret intent #6 honestly.

---

## 7. What's Next

Next: role-based restaurant and admin dashboards, with validated allergen and diet tags, review before a dish goes live, and audit logs.
