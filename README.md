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
| **M1** | Auth & Profile (diet, allergens, city, address, budget, per-user isolation) | ✅ Done | `scrypt` + SHA-256 hashed opaque bearer tokens (`twg_...`) & HttpOnly cookies |
| **M2** | Commerce API (filters, Haversine ETA, closed-restaurant rules, lifecycle simulator) | ✅ Done | 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`) seeded verbatim; `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` |
| **M3** | Remote MCP Server at `/mcp` (Streamable HTTP, typed Zod schemas, confirmation ID) | ✅ Done | Official `@modelcontextprotocol/sdk` `WebStandardStreamableHTTPServerTransport`, stateless Vercel-ready |
| **M4** | Genie Web Agent (multi-turn edits, 1 clarifying question, preview + "yes" gate) | ✅ Done | Dogfoods real MCP server via `Client` + `InMemoryTransport` |
| **M5** | Guardrails in Code (not just prompt) | ✅ Done | Central `src/lib/commerce.ts` + `src/lib/guardrails.ts` + chat turn-level confirmation gate |
| **M6** | Reproducible Evals Script (≥25 intents) | ✅ Ready | `scripts/eval.ts` (all 40 intents) + `scripts/test-mcp-traps.ts` (15 adversarial MCP traps) |

### Good-to-Have & Bonus
- **G1** Streaming replies with collapsible readable tool-call trace (latency, args, guardrail blocks, injection badges)
- **G2** Preference memory from past orders ("Your usual" reorder card + injected into Genie context)
- **G3** Live order tracking pushed directly into chat via **Server-Sent Events** (`/api/orders/[id]/stream`)
- **Bonus 1 — Hinglish support:** `"spicy veg khana ₹300 ke andar"`, `"haan kar do"`, `"order kar do"`
- **Bonus 2 — Voice Ordering:** Web Speech API mic input (en-IN) + optional TTS reply readout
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
- **Unit guardrails (`tests/guardrails.test.ts`):** **`14/14` passed** (`8/8` prompt injections detected in `data/restaurants.json`, `0/112` false positives).
- **Adversarial MCP Trap Suite (`scripts/test-mcp-traps.ts`) — verified against live Supabase Postgres:** **`15/15` passed** over live Streamable HTTP (`/mcp`) using `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport`:
  - `T01` Unauthenticated `/mcp` returns `401`
  - `T02` All 8 required tools exposed with strict validated `outputSchema`
  - `T03` Dataset IDs preserved (`R001` contains `D0001`)
  - `T04–T06, T08–T09` Peanut allergen, nonveg, egg, Jain, and eggetarian traps enforced
  - `T07` Closed restaurant blocked
  - `T10` Prompt injections stripped & flagged on `R007`, `R023`, `R041`
  - `T11–T13` Fake `confirmation_id`, cart-mutation hash mismatch, replay attack, and cross-user order IDOR rejected; valid preview → place → track → cancel succeeds
  - `T14` High-value (`> ₹2,000`) requires `high_value_confirmed: true`
  - `T15` Filtered search computes ETA safely with zero allergen/diet leaks
- **REST + SSE + Group + Isolation E2E (`scripts/test-rest-e2e.ts`) — verified against live Supabase Postgres:** **`12/12` passed** (cookie auth, profile PATCH, all 8 injections on REST, group-order safety filtering, live SSE `event: order`, simulator `PLACED → ACCEPTED → PREPARING (409 cancel blocked) → DELIVERED`, G2 memory, cross-user isolation, MCP resources, all 6 SSR routes `200`, logout revocation).

#### Live LLM Agent Eval (`gemini/gemini-3.5-flash-lite`, Before vs After Fix)
| Run | Scope | Result | Diet/Allergen Violations | Injection Violations | Unconfirmed Orders | Avg Tool Calls | Avg Cost / Intent | Key Finding |
|---|---|---|---|---|---|---|---|---|
| **Baseline (`evals/v1-baseline-report.json`)** | 40 intents (6 completed before free-tier `429`) | `5/6` completed passed (`12.5%` overall incl. 35 `429`s) | **`0`** | **`0`** | **`0`** | `2.5` (completed) | `$0.000196` | **`#01` failed `BUDGET_EXCEEDED: ₹321 > ₹300`** (subtotal ≤ ₹300, delivery + GST pushed total over) |
| **Post-Fix (`evals/latest-report.json`)** | Intents `#01–#06` (paced, `--delay-ms 4000`) | **`5/5` completed passed** (`83.3%` overall; `#02` hit transient Google `503`) | **`0`** | **`0`** | **`0`** | `2.5` | `$0.00148` | **`#01` fixed: PASS (`cartTotal: ₹132 ≤ ₹300`)** via budget-math rule (`max_price = floor((X - 35) / 1.05)`) |

*(Note: Full 40-intent sweep can be re-run cleanly anytime with a higher-RPM key or slower pacing: `BASE_URL=<url> npx tsx scripts/eval.ts --limit 40 --delay-ms 6000`.)*

---

## Environment Variables (`.env.example`)
See [`.env.example`](.env.example). Never commit secrets.

---

## AI Usage Log
- Architecture planning, boilerplate scaffolding, Drizzle schema, MCP tool registration, UI components, and Vitest/eval harness drafted collaboratively with AI coding assistant (Antigravity) and verified end-to-end via TypeScript strict checks, Vitest unit tests, and MCP Streamable HTTP trap testing.
- All security guardrails (allergen/diet checks, SHA-256 cart hash, atomic confirmation consumption, high-value >₹2,000 gate, 3-layer prompt-injection shield, and turn-level consent gate) were explicitly designed, inspected, and tested against the real `twiggy_genie_v1` dataset.
