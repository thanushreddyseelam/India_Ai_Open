import crypto from "crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { TwiggyError } from "./errors";
import { normalizeAllergens, normalizeCity } from "./guardrails";
import type { Diet } from "./constants";

export const SESSION_COOKIE_NAME = "twiggy_session";
const SESSION_TTL_DAYS = 30;

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  isEval: boolean;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function toSafeUser(row: typeof schema.users.$inferSelect): SafeUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    diet: row.diet as Diet,
    allergens: Array.isArray(row.allergens) ? row.allergens : [],
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    budget: row.budget,
    isEval: row.isEval,
  };
}

export async function createSession(userId: string, label = "web"): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const db = await getDb();
  const rawToken = `twg_${crypto.randomBytes(24).toString("hex")}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.sessions).values({
    id: `ses_${crypto.randomUUID()}`,
    userId,
    tokenHash,
    label,
    expiresAt,
  });
  return { token: rawToken, expiresAt };
}

export async function revokeSessionByToken(rawToken: string): Promise<void> {
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(rawToken)));
}

export async function getUserByToken(rawToken: string): Promise<SafeUser | null> {
  if (!rawToken || rawToken.length < 10) return null;
  const db = await getDb();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.tokenHash, tokenHash), gt(schema.sessions.expiresAt, now)))
    .limit(1);
  if (rows.length === 0) return null;
  return toSafeUser(rows[0].user);
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function parseCookieFromHeader(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export async function authenticateRequest(req: Request): Promise<SafeUser | null> {
  const bearer = extractBearerToken(req);
  if (bearer) {
    return getUserByToken(bearer);
  }
  let cookieToken: string | undefined;
  try {
    const cookieStore = await cookies();
    cookieToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    cookieToken = parseCookieFromHeader(req, SESSION_COOKIE_NAME) ?? undefined;
  }
  if (cookieToken) {
    return getUserByToken(cookieToken);
  }
  return null;
}

export async function requireUser(req: Request): Promise<SafeUser> {
  const user = await authenticateRequest(req);
  if (!user) {
    throw new TwiggyError(
      "UNAUTHORIZED",
      "Authentication required. Pass Authorization: Bearer <token> or sign in.",
      401
    );
  }
  return user;
}

export async function requireBearerUser(req: Request): Promise<SafeUser> {
  const bearer = extractBearerToken(req);
  if (!bearer) {
    throw new TwiggyError(
      "UNAUTHORIZED",
      "Missing Authorization: Bearer <token> header. Obtain a token via POST /api/eval/token.",
      401
    );
  }
  const user = await getUserByToken(bearer);
  if (!user) {
    throw new TwiggyError("INVALID_TOKEN", "Invalid or expired bearer token.", 401);
  }
  return user;
}

export async function createEvalUser(profile: {
  diet: Diet;
  allergens?: string[];
  city?: string;
  budget?: number;
  address?: string;
  name?: string;
  lat?: number;
  lng?: number;
}): Promise<{ user: SafeUser; token: string }> {
  const db = await getDb();
  const cityInfo = normalizeCity(profile.city);
  const id = `usr_eval_${crypto.randomUUID()}`;
  const email = `${id}@eval.twiggy.local`;
  const allergens = normalizeAllergens(profile.allergens, { strict: true });
  const budget = Math.max(50, Math.min(100000, Math.round(profile.budget ?? 500)));

  const [inserted] = await db
    .insert(schema.users)
    .values({
      id,
      email,
      name: profile.name?.trim() || `Eval User (${cityInfo.name}, ${profile.diet})`,
      passwordHash: hashPassword(crypto.randomBytes(16).toString("hex")),
      diet: profile.diet,
      allergens,
      city: cityInfo.name,
      address: profile.address?.trim() || cityInfo.defaultAddress,
      lat: typeof profile.lat === "number" ? profile.lat : cityInfo.lat,
      lng: typeof profile.lng === "number" ? profile.lng : cityInfo.lng,
      budget,
      isEval: true,
    })
    .returning();

  const { token } = await createSession(id, "eval-mcp");
  return { user: toSafeUser(inserted), token };
}

export function setSessionCookie(
  res: Response,
  token: string,
  expiresAt: Date,
  req?: Request
): void {
  const isHttps = req
    ? req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
      req.url.startsWith("https://")
    : process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (isHttps) parts.push("Secure");
  res.headers.append("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res: Response): void {
  res.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}
