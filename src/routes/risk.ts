import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { Env } from "../index";

export const riskRoute = new Hono<{ Bindings: Env }>();

const querySchema = z.object({
  origin: z.string().length(2).toUpperCase(),        // ISO country code e.g. "IR"
  destination: z.string().length(2).toUpperCase(),   // e.g. "DE"
  commodity: z.string().min(1).max(64).optional(),   // e.g. "oil"
});

// GET /v1/risk?origin=IR&destination=DE&commodity=oil
riskRoute.get(
  "/",
  zValidator("query", querySchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "Bad Request", issues: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const { origin, destination, commodity } = c.req.valid("query");

    // TODO: pull from DB + compute risk score
    // Placeholder response for scaffolding
    return c.json({
      route: { origin, destination, commodity: commodity ?? null },
      riskScore: 72,
      riskLevel: "HIGH",
      flags: [
        { type: "conflict", description: "Active conflict near origin country", severity: 5 },
        { type: "sanction", description: "OFAC sanctions active on origin", severity: 4 },
        { type: "strait", description: "Strait of Hormuz disruption risk", severity: 3 },
      ],
      updatedAt: new Date().toISOString(),
    });
  }
);
