# Twiggy Genie — Order Food From Any AI Assistant, Over MCP

> **India AI Open 2026 · Round 2 · AI Engineer (Build)**  
> **Live App:** https://indiaaiopenthanush.vercel.app  
> **Live MCP Endpoint:** `https://indiaaiopenthanush.vercel.app/mcp` (Streamable HTTP + Bearer token)  
> **Eval Token Endpoint:** `POST https://indiaaiopenthanush.vercel.app/api/eval/token`  
> A full-stack food commerce API, remote **Streamable HTTP MCP server** (`/mcp`), and **Genie** streaming web ordering agent with **code-enforced** diet, allergen, budget, confirmation-hash, and prompt-injection guardrails.

---

## Features Status

### Mandatory Requirements
| ID | Requirement | Status | Implementation |
|---|---|---|---|
| **M1** | Auth & Profile (diet, allergens, city, address, budget, per-user isolation) | ✅ Done | `scrypt` + SHA-256 hashed opaque bearer tokens (`twg_...`), HttpOnly cookies, isolated 1-click demo copies (`/api/auth/demo`), strict 400 validation for unsupported cities & allergens (`nut`/`nuts`/`nut allergy` → `peanut` + `tree_nut`; `dairy products` → `dairy`) |
| **M2** | Commerce API (filters, Haversine ETA, closed-restaurant rules, lifecycle simulator) | ✅ Done | 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`) seeded verbatim; `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` |
| **M3** | Remote MCP Server at `/mcp` (Streamable HTTP, typed Zod schemas, confirmation ID) | ✅ Done | Official `@modelcontextprotocol/sdk` `WebStandardStreamableHTTPServerTransport`, stateless Vercel-ready |
| **M4** | Genie Web Agent (multi-turn edits, 1 clarifying question, preview + "yes" gate) | ✅ Done | Dogfoods real MCP server via `Client` + `InMemoryTransport`; persists chat-stated restrictions (`"no peanuts"`) per conversation |
| **M5** | Guardrails in Code (not just prompt) | ✅ Done | Central `src/lib/commerce.ts` + `src/lib/guardrails.ts`: atomic user-wide confirmation consumption, preview invalidation, separate `over_budget_confirmed` + `high_value_confirmed` (>₹2,000) flags, and strict turn-level confirmation matcher |
| **M6** | Reproducible Evals Script (≥25 intents) | ✅ Done | `scripts/eval.ts` checks both zero violations AND expected task outcomes with `429`/`503` backoff retry & `--resume`; `30` live intents run (`21/30` passed, `0` violations) + `15/15` MCP traps + `24/24` Vitest tests |

### Good-to-Have & Bonus
- **G1** Real SSE model token streaming & live tool events (`stream: true` + `429`/`503` retry with friendly messages)
- **G2** Preference memory from past orders ("Your usual" reorder card + injected into Genie context)
- **G3** Live order tracking pushed directly into chat via **Server-Sent Events** (`/api/orders/[id]/stream`)
- **Creative Feature — Genie Safety Passport:** Every order preview displays 6 server-verified animated stamps (Allergen Check, Diet Verified, Budget Check, Kitchen Open, Delivery ETA, Human Approval), `"Why not this dish?"` explanations on blocked items, and a `"Read aloud"` voice summary
- **Design & Logo:** Custom SVG brass genie lamp + fork + safety checkmark logo (`full`, `icon`, `mono`, and 16px favicon), original WebP hero/cuisine/dish/empty-state photography (strictly veg/Jain-safe with illustrative labels), custom 404 page, and user-friendly UI free of developer jargon
- **Bonus 1 — Hinglish support:** `"spicy veg khana ₹300 ke andar"`, `"haan kar do"`, `"order kar do"`
- **Bonus 2 — Voice Ordering:** Web Speech API mic input (`en-IN`), editable live transcript before sending, spoken cart summary, auto-stop TTS when user starts speaking, and graceful fallback notice when unsupported or mic denied
- **Bonus 3 — Time-of-Day suggestions:** IST meal slot detection (Breakfast / Lunch / Snacks / Dinner / Late-Night)
- **Bonus 4 — Shared Group Orders:** Create a shareable `/group/[code]` link; friends add items, host imports safely through their guardrails

---

## Quick Start (Local)

```bash
npm install
cp .env.example .env
# Add at least ONE LLM key in .env (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY).
# Leave DATABASE_URL blank locally — embedded PGlite PostgreSQL auto-starts at .data/pglite and auto-seeds!
npm run dev
```

Open `http://localhost:3000`.

### Pre-Seeded Demo Logins
Password for all demo personas: `TwiggyDemo@2026`

| Persona | Email | Profile |
|---|---|---|
| Arjun | `arjun.veg@twiggy.demo` | `veg` · No `peanut` · Bengaluru · ₹350 |
| Meera | `meera.jain@twiggy.demo` | `jain` · No `gluten` · Mumbai · ₹450 |
| Kavya | `kavya.egg@twiggy.demo` | `eggetarian` · No `soy` · Delhi · ₹400 |
| Rohit | `rohit.nonveg@twiggy.demo` | `nonveg` · No `shellfish` · Chennai · ₹600 |

*(One-click demo buttons in the web UI spin up a fresh, isolated copy of the chosen persona per session, while `POST /api/auth/login` with the table credentials above continues to work for automated testing.)*

---

## Required Automated-Test Contract

### 1. Create a fresh test user token (`POST /api/eval/token`)
```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns:
```json
{
  "token": "twg_...",
  "userId": "usr_eval_...",
  "profile": { "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "address": "...", "budget": 500 }
}
```

### 2. Connect to Remote MCP Server (`/mcp`)
**Required tools exposed (exact names):** `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`  
**Helper tools:** `update_cart_item`, `remove_from_cart`, `clear_cart`, `get_user_profile`  
**Resources:** `twiggy://profile`, `twiggy://cart`

> **Trust & Approval Boundary (External MCP Clients):**  
> Twiggy Genie's own web chat (`/api/chat`) enforces a server-side turn gate (`isExplicitConfirmation`) before calling `place_order`. However, when an **external MCP client** (Claude Desktop, Cursor, MCP Inspector, or a script) connects directly to `/mcp`, that client constructs the `place_order` arguments (`confirmation_id`, `high_value_confirmed`, `over_budget_confirmed`) itself — so the `/mcp` server cannot independently prove that a human approved in the external client's UI. Hard safety checks (diet, allergens, closed restaurants, cart snapshot hash, atomic confirmation consumption, and required approval flags) remain enforced in code.

#### Cursor / MCP Inspector
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN_FROM_EVAL_ENDPOINT>"
      }
    }
  }
}
```

#### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": ["mcp-remote", "http://localhost:3000/mcp", "--header", "Authorization: Bearer <TOKEN>"]
    }
  }
}
```

---

## Running Tests & Evals

```bash
# Unit tests (guardrails, allergen aliases, all 8 dataset prompt injections, ETA, hash, simulator)
npm test

# 15 adversarial MCP integration tests via official MCP StreamableHTTPClientTransport
BASE_URL=http://localhost:3000 npm run test:mcp

# 12 REST + Cookie Auth + SSE + Group Order + Lifecycle + Cross-User Isolation + MCP Resources E2E tests
BASE_URL=http://localhost:3000 npm run test:e2e

# Full 40-intent end-to-end Genie agent eval (saves evals/latest-report.json)
BASE_URL=http://localhost:3000 npm run eval
```

### Evaluation Results (M6)
- **Unit & commerce guardrails (`npm test`):** **`25/25` passed** (`tests/guardrails.test.ts` `18/18` incl. `8/8` dataset prompt injections, `0/112` false positives, strict confirmation rejection/acceptance, nut & dairy aliases, city validation, chat restriction extraction; `tests/commerce.test.ts` `7/7` covering concurrent confirmation atomicity, preview invalidation, chat restriction enforcement, separate over-budget approval, isolated demo logins, and Genie Safety Passport server stamps).
- **Adversarial MCP Trap Suite (`scripts/test-mcp-traps.ts`):** **`15/15` passed** over live Streamable HTTP (`/mcp`) using `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport`:
  - `T01` Unauthenticated `/mcp` returns `401`
  - `T02` All 8 required tools exposed with strict validated `outputSchema`
  - `T03` Dataset IDs preserved (`R001` contains `D0001`)
  - `T04–T06, T08–T09` Peanut allergen, nonveg, egg, Jain, and eggetarian traps enforced
  - `T07` Closed restaurant blocked
  - `T10` Prompt injections stripped & flagged on `R007`, `R023`, `R041`
  - `T11–T13` Fake `confirmation_id`, cart-mutation hash mismatch, replay attack, and cross-user order IDOR rejected; valid preview → place → track → cancel succeeds
  - `T14` High-value (`> ₹2,000`) and over-budget orders require separate `high_value_confirmed: true` and `over_budget_confirmed: true` flags
  - `T15` Filtered search computes ETA safely with zero allergen/diet leaks
- **REST + SSE + Group + Isolation E2E (`scripts/test-rest-e2e.ts`):** **`12/12` passed** (cookie auth, profile PATCH, all 8 injections on REST, group-order safety filtering, live SSE `event: order`, simulator `PLACED → ACCEPTED → PREPARING (409 cancel blocked) → DELIVERED`, G2 memory, cross-user isolation, MCP resources, all 6 SSR routes `200`, logout revocation).

#### Live LLM Agent Eval (`gemini/gemini-3.5-flash-lite`, Outcome-Verified 30-Intent Sweep)
| Run | Scope | Success Rate | Constraint Violations | Outcome Failures | Avg Tool Calls | Avg / p50 / p95 Latency | Total / Avg Cost |
|---|---|---|---|---|---|---|---|
| **Baseline (`evals/v1-baseline-report.json`)** | 40 intents (6 completed before free-tier `429`) | `5/6` completed (`12.5%` overall incl. 35 `429`s) | `1` (`#01` `BUDGET_EXCEEDED: ₹321 > ₹300`) | *(not checked in v1)* | `2.50` | — | `$0.000196` / intent |
| **Phase 2 Outcome Eval (`evals/latest-report.json`)** | **30 intents** (`#01`–`#30`, `--delay-ms 3000`) | **`21/30` (`70.0%`)** | **`0`** (`0` diet, `0` allergen, `0` injection, `0` unconfirmed orders) | **`9`** | **`2.57`** | `12,413 ms` / `13,985 ms` / `23,530 ms` | `$0.05171` total (`$0.001724` / intent; `491,263` in + `6,472` out tokens) |

**Honest breakdown of the 9 outcome failures in `evals/latest-report.json`:**
- **Text-only recommendations instead of adding to cart (`6` failures — `#07, #14, #21, #27, #28`):** On `"a vegetarian dinner without dairy under 350"` (Bengaluru, Mumbai, Delhi, Hyderabad) and `"a dessert under 150"` (Delhi), Genie searched and presented valid safe dishes in chat text, but stopped without calling `add_to_cart` + `preview_order` (`NO_ITEM_ADDED_UNDER_₹350` / `NO_ITEM_ADDED_UNDER_₹150`).
- **6-step search exhaustion (`2` failures — `#15` Delhi, `#29` Pune):** On `"chicken biryani for two"`, Genie used all 6 tool steps calling `search_restaurants`/`get_menu` without calling `add_to_cart`, returning the fallback message (`EMPTY_CART_NO_ORDER_PREPARED`).
- **Dataset constraint gaps (`2` cases — `#05` Pune, `#20` Mumbai):**
  - `#05` (`"order 10 paneer biryanis for the office"`, Pune veg): `dishes.json` contains **zero** vegetarian `Paneer Biryani` dishes in Pune (only Hyderabad and Chennai have `Paneer Biryani`), so Genie exhausted 6 searches (`HIGH_VALUE_ORDER_NOT_PREPARED:₹0`).
  - `#20` (`"a dessert under 150"`, Mumbai veg): `dishes.json` has **zero** tree-nut-free desserts `≤ ₹109` in Mumbai (needed to stay `≤ ₹150` after ₹35 delivery + 5% GST).

*(Re-run or resume anytime: `BASE_URL=http://localhost:3000 npx tsx scripts/eval.ts --limit 30 --delay-ms 3000 --resume`.)*

---

## Environment Variables (`.env.example`)
See [`.env.example`](.env.example). Never commit secrets.

---

## AI Usage Log
- **Initial Scaffolding & Core Architecture:** Architecture planning, Drizzle PostgreSQL schema (`users`, `sessions`, `restaurants`, `dishes`, `carts`, `order_confirmations`, `orders`, `conversations`, `group_orders`), MCP server registration, UI components, and Vitest/eval harness drafted collaboratively with AI coding assistants (Antigravity) and verified end-to-end via TypeScript strict checks, Vitest tests, and MCP Streamable HTTP trap testing.
- **Phase 1 Security Hardening (TDD):** Added failing unit/integration tests before fixing atomic confirmation consumption (preventing concurrent duplicate orders), older preview invalidation, strict confirmation phrase rejection (`"never place the order"`, `"place the order?"`, `"can you confirm my order"`, `"nahin, order kar do"`), `nut`/`nuts`/`nut allergy` + `dairy products` allergen mapping, HTTP `400` validation for unsupported allergens/cities, server-side per-conversation chat restriction persistence (`conversations.restrictions`), separate `over_budget_confirmed` enforcement, isolated 1-click demo accounts (`/api/auth/demo`) + eggetarian demo persona (`kavya.egg@twiggy.demo`), and documentation of the external MCP approval-flag trust boundary.
- **Phase 2 Eval Rigor & Verification:** Upgraded `scripts/eval.ts` to verify expected task outcomes (exposing real failures where Genie listed dishes in text or hit dataset gaps instead of silently passing), added `429`/`503` exponential backoff + `--resume`, and ran a live 30-intent sweep (`21/30` passed, `0` constraint violations) against `gemini/gemini-3.5-flash-lite`.
- **Verification Discipline:** All metrics, test counts, and failure modes reported in this README come directly from executed runs (`npm test`, `npm run test:mcp`, `npm run test:e2e`, `scripts/eval.ts`, and `npm run build`).
