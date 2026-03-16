import { Context, MiddlewareHandler, Next } from "hono";
import { Redis } from "@upstash/redis/cloudflare";
import { Env } from "../index";

// ─── Security Headers ────────────────────────────────────────────────────────
export const securityHeaders = (): MiddlewareHandler => async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("X-XSS-Protection", "1; mode=block");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // Never leak internal error details
  c.header("X-Powered-By", "");
};

// ─── CORS ────────────────────────────────────────────────────────────────────
// Only allow known origins — tighten this list as you onboard customers
const ALLOWED_ORIGINS = [
  "https://yourdashboard.com", // your own frontend
];

export const corsMiddleware = (): MiddlewareHandler => async (c, next) => {
  const origin = c.req.header("Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Methods", "GET, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    c.header("Vary", "Origin");
  }
  if (c.req.method === "OPTIONS") {
    return c.text("", 204);
  }
  await next();
};

// ─── API Key Auth ────────────────────────────────────────────────────────────
// Keys are stored in KV or env as comma-separated list: API_KEYS="key1,key2"
// Format: Bearer <key>
export const apiKeyAuth = (): MiddlewareHandler<{ Bindings: Env }> =>
  async (c, next) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return c.json({ error: "Unauthorized", message: "Missing API key" }, 401);
    }

    const key = authHeader.slice(7).trim();
    if (!key || key.length < 32) {
      return c.json({ error: "Unauthorized", message: "Invalid API key format" }, 401);
    }

    const validKeys = (c.env.API_KEYS ?? "").split(",").map((k) => k.trim()).filter(Boolean);
    if (!validKeys.includes(key)) {
      // Log suspicious attempts (CF Workers logs)
      console.warn(`[auth] rejected invalid key attempt: ${key.slice(0, 8)}...`);
      return c.json({ error: "Unauthorized", message: "Invalid API key" }, 401);
    }

    // Attach key identity to context for rate limiting
    c.set("apiKey" as never, key);
    await next();
  };

// ─── Rate Limiting ───────────────────────────────────────────────────────────
// Per-key sliding window: free tier = 100 req/day, pro = 10k req/day
const RATE_LIMITS: Record<string, { requests: number; windowSeconds: number }> = {
  free: { requests: 100, windowSeconds: 86400 },     // 100/day
  pro:  { requests: 10000, windowSeconds: 86400 },   // 10k/day
  // Per-minute burst protection (all tiers)
  burst: { requests: 20, windowSeconds: 60 },
};

export const rateLimiter = (): MiddlewareHandler<{ Bindings: Env }> =>
  async (c, next) => {
    const key = (c.get("apiKey" as never) as string) ?? c.req.header("CF-Connecting-IP") ?? "anon";
    const redis = new Redis({
      url: c.env.UPSTASH_REDIS_REST_URL,
      token: c.env.UPSTASH_REDIS_REST_TOKEN,
    });

    // Burst check (per minute)
    const burstKey = `rl:burst:${key}`;
    const burstCount = await redis.incr(burstKey);
    if (burstCount === 1) await redis.expire(burstKey, RATE_LIMITS.burst.windowSeconds);
    if (burstCount > RATE_LIMITS.burst.requests) {
      return c.json(
        { error: "Too Many Requests", message: "Burst limit exceeded. Slow down." },
        429,
        { "Retry-After": "60" }
      );
    }

    // Daily quota check
    // In prod: look up tier from DB based on api key; default to free
    const tier = "free"; // TODO: replace with DB lookup
    const dailyKey = `rl:daily:${key}`;
    const dailyCount = await redis.incr(dailyKey);
    if (dailyCount === 1) await redis.expire(dailyKey, RATE_LIMITS[tier].windowSeconds);

    const limit = RATE_LIMITS[tier].requests;
    const remaining = Math.max(0, limit - dailyCount);

    c.header("X-RateLimit-Limit", String(limit));
    c.header("X-RateLimit-Remaining", String(remaining));
    c.header("X-RateLimit-Reset", String(Math.floor(Date.now() / 1000) + RATE_LIMITS[tier].windowSeconds));

    if (dailyCount > limit) {
      return c.json(
        { error: "Too Many Requests", message: "Daily quota exceeded. Upgrade to Pro for more." },
        429,
        { "Retry-After": "86400" }
      );
    }

    await next();
  };

// ─── Request Size Guard ──────────────────────────────────────────────────────
export const requestSizeLimit = (maxBytes = 8192): MiddlewareHandler =>
  async (c, next) => {
    const contentLength = c.req.header("Content-Length");
    if (contentLength && parseInt(contentLength) > maxBytes) {
      return c.json({ error: "Payload Too Large" }, 413);
    }
    await next();
  };

// ─── Cron Secret Guard ───────────────────────────────────────────────────────
// Protect manual cron trigger endpoint (if you expose one)
export const cronAuth = (): MiddlewareHandler<{ Bindings: Env }> =>
  async (c, next) => {
    const secret = c.req.header("X-Cron-Secret");
    if (!secret || secret !== c.env.CRON_SECRET) {
      return c.json({ error: "Forbidden" }, 403);
    }
    await next();
  };
