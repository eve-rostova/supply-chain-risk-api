import { pgTable, text, integer, timestamp, real, jsonb } from "drizzle-orm/pg-core";

// Trade routes between countries
export const routes = pgTable("routes", {
  id: text("id").primaryKey(), // e.g. "IR-DE"
  originCountry: text("origin_country").notNull(),   // ISO 3166-1 alpha-2
  destCountry: text("dest_country").notNull(),
  waypoints: text("waypoints").array(),              // e.g. ["Strait of Hormuz", "Suez Canal"]
  commodities: text("commodities").array(),          // e.g. ["oil", "gas", "electronics"]
  createdAt: timestamp("created_at").defaultNow(),
});

// Raw conflict/sanction events from data sources
export const riskEvents = pgTable("risk_events", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),                  // "gdelt" | "ofac" | "manual"
  eventType: text("event_type").notNull(),           // "conflict" | "sanction" | "port_closure" | "insurance_surcharge"
  country: text("country"),
  region: text("region"),
  description: text("description"),
  severity: integer("severity").notNull().default(1), // 1-5
  metadata: jsonb("metadata"),
  occurredAt: timestamp("occurred_at").notNull(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Computed risk scores per route (cached/persisted)
export const routeRiskScores = pgTable("route_risk_scores", {
  id: text("id").primaryKey(),          // same as route id
  riskScore: real("risk_score").notNull(), // 0-100
  flags: jsonb("flags").notNull(),       // array of active flags
  breakdown: jsonb("breakdown"),         // component scores
  updatedAt: timestamp("updated_at").defaultNow(),
});

// OFAC/sanctions entities
export const sanctionedEntities = pgTable("sanctioned_entities", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  country: text("country"),
  entityType: text("entity_type"),       // "individual" | "vessel" | "company"
  programs: text("programs").array(),    // sanction programs
  source: text("source").notNull(),      // "ofac" | "eu" | "un"
  listedAt: timestamp("listed_at"),
  updatedAt: timestamp("updated_at").defaultNow(),
});
