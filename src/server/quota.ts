import { createHash, randomUUID } from "node:crypto";

/** Per visitor per day: requests to the AI (opening a song, or writing its next 2 to 4 bars), and links to tapes. */
export const LIMITS = { request: 50, tape: 30 } as const;
export type QuotaKind = keyof typeof LIMITS;

const COOKIE = "sc_vid";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const TTL_SECONDS = 60 * 60 * 24 * 2;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The Redis commands the quota and the shared tapes need (Upstash's client satisfies this). */
export interface QuotaRedis {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts: { ex: number }): Promise<unknown>;
  incr(key: string): Promise<number>;
  decr(key: string): Promise<number>;
  incrbyfloat(key: string, by: number): Promise<number | string>;
  expire(key: string, seconds: number): Promise<unknown>;
}

export interface VisitorKeys {
  cookieId: string;
  ipHash: string;
  /** Set-Cookie value when the visitor had no id yet. */
  setCookie?: string;
}

export function visitorKeys(req: Request): VisitorKeys {
  const cookies = req.headers.get("cookie") ?? "";
  const existing = cookies
    .split(";")
    .map((c) => c.trim().split("="))
    .find(([name]) => name === COOKIE)?.[1];
  const cookieId = existing && UUID_RE.test(existing) ? existing : randomUUID();
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const ipHash = createHash("sha256").update(ip).digest("hex");
  const setCookie =
    cookieId === existing ? undefined : `${COOKIE}=${cookieId}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
  return { cookieId, ipHash, setCookie };
}

/** UTC date, the quota's "day". */
export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const quotaKey = (today: string, id: string, kind: QuotaKind) => `quota:${today}:${id}:${kind}`;

/**
 * Count one free request against both the cookie and the IP. Denied (without
 * counting) when either is already at the day's limit. Requests sent all at once
 * all see room before any of them is counted, so the count itself has the last word.
 */
export async function checkAndConsume(
  redis: QuotaRedis,
  keys: Pick<VisitorKeys, "cookieId" | "ipHash">,
  kind: QuotaKind,
  today: string,
): Promise<{ ok: boolean; remaining: number }> {
  const limit = LIMITS[kind];
  const ids = [`c:${keys.cookieId}`, `ip:${keys.ipHash}`];
  const counts = await Promise.all(ids.map((id) => redis.get<number | string>(quotaKey(today, id, kind))));
  if (counts.some((c) => Number(c ?? 0) >= limit)) return { ok: false, remaining: 0 };
  const next = await Promise.all(
    ids.map(async (id) => {
      const key = quotaKey(today, id, kind);
      const n = await redis.incr(key);
      await redis.expire(key, TTL_SECONDS);
      return n;
    }),
  );
  if (next.some((n) => n > limit)) {
    await Promise.all(ids.map((id) => redis.decr(quotaKey(today, id, kind))));
    return { ok: false, remaining: 0 };
  }
  return { ok: true, remaining: limit - Math.max(...next) };
}

export function dailyCapUsd(): number {
  const cap = Number(process.env.FREE_TIER_DAILY_USD ?? 5);
  return Number.isFinite(cap) && cap >= 0 ? cap : 5;
}

/**
 * What a request usually costs (docs/model-benchmark.md measured $0.0012). The
 * real cost comes with the last chunk, so a cancelled request never reports it.
 */
export const TYPICAL_COST_USD = 0.0015;

/** Correct today's spend, up or down. Returns the new total. */
export async function addSpend(redis: QuotaRedis, today: string, usd: number): Promise<number> {
  const total = Number(await redis.incrbyfloat(`spend:${today}`, usd));
  await redis.expire(`spend:${today}`, TTL_SECONDS);
  return total;
}

/** Set a request's usual cost aside before it is made. False, with nothing set aside, when the day's cap is reached. */
export async function reserveSpend(redis: QuotaRedis, today: string, capUsd = dailyCapUsd()): Promise<boolean> {
  const before = (await addSpend(redis, today, TYPICAL_COST_USD)) - TYPICAL_COST_USD;
  if (before < capUsd) return true;
  await addSpend(redis, today, -TYPICAL_COST_USD);
  return false;
}

let client: QuotaRedis | null = null;

/** Upstash Redis from env, or null when it is not configured. */
export async function getRedis(): Promise<QuotaRedis | null> {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  if (!client) {
    const { Redis } = await import("@upstash/redis");
    client = Redis.fromEnv() as unknown as QuotaRedis;
  }
  return client;
}
