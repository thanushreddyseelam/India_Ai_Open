import path from "path";
import fs from "fs";
import crypto from "crypto";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";
import { sql } from "drizzle-orm";
import { CITIES, DEMO_PERSONAS } from "@/lib/constants";

type PostgresJsDb = ReturnType<typeof drizzlePg<typeof schema>>;
type PgliteDb = ReturnType<typeof drizzlePglite<typeof schema>>;
export type TwiggyDb = PostgresJsDb | PgliteDb;

const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    diet TEXT NOT NULL DEFAULT 'veg',
    allergens JSONB NOT NULL DEFAULT '[]'::jsonb,
    city TEXT NOT NULL DEFAULT 'Bengaluru',
    address TEXT NOT NULL DEFAULT 'Indiranagar 100ft Rd, Bengaluru',
    lat DOUBLE PRECISION NOT NULL DEFAULT 12.96801,
    lng DOUBLE PRECISION NOT NULL DEFAULT 77.5871,
    budget INTEGER NOT NULL DEFAULT 500,
    is_eval BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL DEFAULT 'web',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);`,
  `CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    cuisine TEXT NOT NULL,
    description TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    rating DOUBLE PRECISION NOT NULL,
    open_hours TEXT NOT NULL,
    is_open BOOLEAN NOT NULL DEFAULT TRUE,
    price_band INTEGER NOT NULL DEFAULT 2
  );`,
  `CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);`,
  `CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine);`,
  `CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    veg_type TEXT NOT NULL,
    jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,
    spice_level INTEGER NOT NULL DEFAULT 1,
    allergens JSONB NOT NULL DEFAULT '[]'::jsonb,
    price INTEGER NOT NULL,
    prep_minutes INTEGER NOT NULL,
    rating DOUBLE PRECISION NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_dishes_restaurant_id ON dishes(restaurant_id);`,
  `CREATE INDEX IF NOT EXISTS idx_dishes_veg_type ON dishes(veg_type);`,
  `CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price);`,
  `CREATE TABLE IF NOT EXISTS carts (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT REFERENCES restaurants(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS cart_items (
    user_id TEXT NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
    dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    added_by TEXT NOT NULL DEFAULT 'you',
    safety_override BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, dish_id)
  );`,
  `ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS safety_override BOOLEAN NOT NULL DEFAULT FALSE;`,
  `CREATE TABLE IF NOT EXISTS order_confirmations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
    cart_hash TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    taxes INTEGER NOT NULL,
    total INTEGER NOT NULL,
    eta_minutes INTEGER NOT NULL,
    delivery_address TEXT NOT NULL,
    requires_high_value_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
    exceeds_budget BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_confirmations_user_id ON order_confirmations(user_id);`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
    restaurant_name TEXT NOT NULL,
    confirmation_id TEXT NOT NULL UNIQUE REFERENCES order_confirmations(id),
    status TEXT NOT NULL DEFAULT 'PLACED',
    status_offset_seconds INTEGER NOT NULL DEFAULT 0,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    taxes INTEGER NOT NULL,
    total INTEGER NOT NULL,
    eta_minutes INTEGER NOT NULL,
    delivery_address TEXT NOT NULL,
    placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id TEXT NOT NULL,
    dish_name TEXT NOT NULL,
    veg_type TEXT NOT NULL,
    spice_level INTEGER NOT NULL DEFAULT 1,
    unit_price INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    line_total INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_events(order_id);`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New order chat',
    restrictions JSONB NOT NULL DEFAULT '{"allergens":[]}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE conversations ADD COLUMN IF NOT EXISTS restrictions JSONB NOT NULL DEFAULT '{"allergens":[]}'::jsonb;`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);`,
  `CREATE TABLE IF NOT EXISTS group_orders (
    code TEXT PRIMARY KEY,
    host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
    title TEXT NOT NULL,
    is_open BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS group_order_items (
    id TEXT PRIMARY KEY,
    group_code TEXT NOT NULL REFERENCES group_orders(code) ON DELETE CASCADE,
    member_name TEXT NOT NULL,
    dish_id TEXT NOT NULL REFERENCES dishes(id),
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_group_order_items_code ON group_order_items(group_code);`,
];

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

const globalForDb = globalThis as unknown as {
  __twiggyDb?: TwiggyDb;
  __twiggyInitPromise?: Promise<void>;
  __twiggyPglite?: PGlite;
};

function createDbInstance(): TwiggyDb {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    // Works with Supabase (Transaction Pooler port 6543 with prepare: false), Neon, Railway, RDS, etc.
    const needsSsl =
      !databaseUrl.includes("localhost") &&
      !databaseUrl.includes("127.0.0.1") &&
      !databaseUrl.includes("sslmode=disable");
    const client = postgres(databaseUrl, {
      prepare: false,
      max: 5,
      ...(needsSsl ? { ssl: "require" } : {}),
    });
    return drizzlePg(client, { schema });
  }
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const pg = globalForDb.__twiggyPglite ?? new PGlite(dataDir);
  globalForDb.__twiggyPglite = pg;
  return drizzlePglite(pg, { schema });
}

export function getDbRaw(): TwiggyDb {
  if (!globalForDb.__twiggyDb) {
    globalForDb.__twiggyDb = createDbInstance();
  }
  return globalForDb.__twiggyDb;
}

function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export async function seedCatalogIfEmpty(database: TwiggyDb): Promise<{
  restaurantsSeeded: number;
  dishesSeeded: number;
  demoUsersSeeded: number;
}> {
  const countRes = await database.execute(sql`SELECT COUNT(*)::int AS cnt FROM restaurants`);
  const rowsArr = Array.isArray(countRes)
    ? (countRes as unknown as { cnt: number | string }[])
    : ((countRes as unknown as { rows?: { cnt: number | string }[] }).rows ?? []);
  const existingCount = Number(rowsArr[0]?.cnt ?? 0);

  let restaurantsSeeded = 0;
  let dishesSeeded = 0;

  if (existingCount < 120) {
    const restPath = path.join(process.cwd(), "data", "restaurants.json");
    const dishPath = path.join(process.cwd(), "data", "dishes.json");
    const rawRestaurants = JSON.parse(fs.readFileSync(restPath, "utf8")) as RawRestaurant[];
    const rawDishes = JSON.parse(fs.readFileSync(dishPath, "utf8")) as RawDish[];

    const restRows = rawRestaurants.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours,
      isOpen: r.is_open,
      priceBand: r.price_band,
    }));

    for (let i = 0; i < restRows.length; i += 40) {
      await database
        .insert(schema.restaurants)
        .values(restRows.slice(i, i + 40))
        .onConflictDoNothing();
    }
    restaurantsSeeded = restRows.length;

    const dishRows = rawDishes.map((d) => ({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: d.allergens,
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    }));

    for (let i = 0; i < dishRows.length; i += 100) {
      await database
        .insert(schema.dishes)
        .values(dishRows.slice(i, i + 100))
        .onConflictDoNothing();
    }
    dishesSeeded = dishRows.length;
  }

  let demoUsersSeeded = 0;
  for (const p of DEMO_PERSONAS) {
    const cityInfo = CITIES[p.city.toLowerCase()] ?? CITIES.bengaluru;
    const id = `usr_demo_${p.diet}`;
    await database
      .insert(schema.users)
      .values({
        id,
        email: p.email,
        name: p.name,
        passwordHash: hashDemoPassword(p.password),
        diet: p.diet,
        allergens: p.allergens,
        city: cityInfo.name,
        address: cityInfo.defaultAddress,
        lat: cityInfo.lat,
        lng: cityInfo.lng,
        budget: p.budget,
        isEval: false,
      })
      .onConflictDoNothing();
    demoUsersSeeded++;
  }

  return { restaurantsSeeded, dishesSeeded, demoUsersSeeded };
}

export async function getDb(): Promise<TwiggyDb> {
  const database = getDbRaw();
  if (!globalForDb.__twiggyInitPromise) {
    globalForDb.__twiggyInitPromise = (async () => {
      for (const stmt of SCHEMA_DDL) {
        await database.execute(sql.raw(stmt));
      }
      await seedCatalogIfEmpty(database);
    })().catch((err) => {
      globalForDb.__twiggyInitPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__twiggyInitPromise;
  return database;
}

export { schema };
