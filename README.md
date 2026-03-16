# Supply Chain Risk API

A lightweight API that scores geopolitical risk for trade routes — built on Cloudflare Workers + Hono + Neon + Upstash.

## Stack

| Layer | Tech | Cost |
|---|---|---|
| API | Hono on Cloudflare Workers | Free (100k req/day) |
| DB | Neon Postgres | Free (500MB) |
| Cache + Rate Limit | Upstash Redis | Free (10k cmd/day) |
| Cron | Cloudflare Cron Triggers | Free (built-in) |

## Security

- ✅ Bearer token API key auth
- ✅ Per-key rate limiting (burst + daily quota)
- ✅ Security headers (HSTS, X-Frame-Options, etc.)
- ✅ CORS locked to known origins
- ✅ Request size limit
- ✅ No stack traces in error responses
- ✅ Cron endpoints protected with secret

## Quickstart

```bash
npm install

# Copy env and fill in values
cp .env.example .env

# Generate an API key
openssl rand -hex 32

# Local dev
npm run dev

# Deploy to Cloudflare
npm run deploy

# Set secrets in CF
wrangler secret put DATABASE_URL
wrangler secret put UPSTASH_REDIS_REST_URL
wrangler secret put UPSTASH_REDIS_REST_TOKEN
wrangler secret put API_KEYS
wrangler secret put CRON_SECRET
```

## API Usage

```bash
curl https://your-worker.workers.dev/v1/risk?origin=IR&destination=DE&commodity=oil \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Response

```json
{
  "route": { "origin": "IR", "destination": "DE", "commodity": "oil" },
  "riskScore": 72,
  "riskLevel": "HIGH",
  "flags": [
    { "type": "conflict", "description": "Active conflict near origin country", "severity": 5 },
    { "type": "sanction", "description": "OFAC sanctions active on origin", "severity": 4 },
    { "type": "strait", "description": "Strait of Hormuz disruption risk", "severity": 3 }
  ],
  "updatedAt": "2026-03-16T14:00:00.000Z"
}
```
