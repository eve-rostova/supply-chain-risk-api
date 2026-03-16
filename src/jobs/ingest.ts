import { Env } from "../index";

// ─── GDELT Ingestion ─────────────────────────────────────────────────────────
// GDELT 2.0 Event API: https://blog.gdeltproject.org/gdelt-2-0-our-global-world-in-realtime/
export async function ingestGDELT(env: Env): Promise<void> {
  try {
    // GDELT last 15min event export (TSV, updated every 15min)
    const res = await fetch(
      "http://data.gdeltproject.org/gdeltv2/lastupdate.txt"
    );
    const text = await res.text();
    // Parse file list, download events TSV, filter for conflict events (EventCode 18-20, 19*)
    // Store relevant events in riskEvents table
    console.log("[gdelt] fetched manifest:", text.slice(0, 200));
    // TODO: parse + store to DB
  } catch (err) {
    console.error("[gdelt] ingestion failed:", err);
  }
}

// ─── OFAC Sanctions Sync ─────────────────────────────────────────────────────
// US Treasury OFAC SDN list: https://www.treasury.gov/ofac/downloads/sdn.xml
export async function ingestOFAC(env: Env): Promise<void> {
  try {
    // Consolidated sanctions list (smaller, JSON format via OpenSanctions)
    const res = await fetch(
      "https://data.opensanctions.org/datasets/latest/sanctions/targets.simple.csv",
      { headers: { "User-Agent": "supply-chain-risk-api/0.1" } }
    );
    const csv = await res.text();
    console.log("[ofac] fetched sanctions data, size:", csv.length);
    // TODO: parse CSV, upsert to sanctionedEntities table
  } catch (err) {
    console.error("[ofac] ingestion failed:", err);
  }
}
