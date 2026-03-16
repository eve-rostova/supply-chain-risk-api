import { Hono } from "hono";
import { logger } from "hono/logger";
import { riskRoute } from "./routes/risk";
import { ingestGDELT, ingestOFAC } from "./jobs/ingest";
import {
  securityHeaders,
  corsMiddleware,
  apiKeyAuth,
  rateLimiter,
  requestSizeLimit,
} from "./lib/security";

export type Env = {
  DATABASE_URL: string;
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
  API_KEYS: string;       // comma-separated valid API keys
  CRON_SECRET: string;    // secret for manual cron trigger
};

const app = new Hono<{ Bindings: Env }>();

// ─── Global Middleware (runs on every request) ───────────────────────────────
app.use("*", logger());                 // request logging
app.use("*", securityHeaders());        // security headers
app.use("*", corsMiddleware());         // CORS lockdown
app.use("*", requestSizeLimit(8192));   // reject oversized payloads

// ─── Public Routes ───────────────────────────────────────────────────────────
app.get("/", (c) =>
  c.json({
    name: "Supply Chain Risk API",
    version: "0.1.0",
    docs: "https://your-docs-site.com",
  })
);

app.get("/health", (c) => c.json({ status: "ok", ts: Date.now() }));

// ─── Protected Routes (API key + rate limiting) ──────────────────────────────
const api = new Hono<{ Bindings: Env }>();
api.use("*", apiKeyAuth());
api.use("*", rateLimiter());
api.route("/risk", riskRoute);

app.route("/v1", api);

// ─── 404 fallback ────────────────────────────────────────────────────────────
app.notFound((c) => c.json({ error: "Not Found" }, 404));

// ─── Error handler — never leak stack traces ─────────────────────────────────
app.onError((err, c) => {
  console.error("[error]", err.message);
  return c.json({ error: "Internal Server Error" }, 500);
});

// ─── Cloudflare Workers export ───────────────────────────────────────────────
export default {
  fetch: app.fetch,

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    console.log(`[cron] triggered: ${event.cron} at ${new Date().toISOString()}`);
    ctx.waitUntil(
      (async () => {
        if (event.cron === "0 */4 * * *") {
          console.log("[cron] running GDELT ingestion...");
          await ingestGDELT(env);
        }
        if (event.cron === "0 6 * * *") {
          console.log("[cron] running OFAC sync...");
          await ingestOFAC(env);
        }
      })()
    );
  },
};
