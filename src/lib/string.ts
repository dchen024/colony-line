import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db/client";

/**
 * String (usestring.ai): live web search through String's stealth browser infrastructure.
 * Used to find other clinics for services FFSC doesn't offer. Results are cached for 7 days.
 */

const SEARCH_URL = "https://request.usestring.ai/v1/search";
const CACHE_MS = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 25_000;

type StringResult = { title: string; url: string; snippet?: string; displayUrl?: string };

export type WebClinic = { name: string; site: string | null; snippet: string | null };

/** "https://www.vcahospitals.com › Home › Services" → "https://www.vcahospitals.com" */
export function siteFromDisplayUrl(displayUrl: string | undefined): string | null {
  const head = displayUrl?.split("›")[0]?.trim();
  if (!head) return null;
  try {
    const u = new URL(head.startsWith("http") ? head : `https://${head}`);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return null;
  }
}

/** Drop results that aren't clinic pages: FFSC itself, docs, social and review aggregators. */
export function looksLikeClinic(r: StringResult): boolean {
  const t = `${r.title} ${r.displayUrl ?? ""}`.toLowerCase();
  return !/(forgottenfelines|copy of|facebook\.com|instagram\.com|reddit\.com|yelp\.com\/search|\.pdf)/.test(t);
}

export async function stringSearch(query: string): Promise<StringResult[]> {
  const key = process.env.STRING_API_KEY;
  if (!key) throw new Error("STRING_API_KEY is not set");
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, country: "US", language: "en" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`String search failed: ${res.status}`);
  const data = (await res.json()) as { results?: StringResult[] };
  return data.results ?? [];
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Clinics on the web for a service near a town. Cached per (service, town) for a week. */
export async function findClinicsOnWeb(service: string, town: string): Promise<{ clinics: WebClinic[]; cached: boolean }> {
  const d = db();
  const key = norm(service);
  const place = norm(town);
  const fresh = await d
    .select()
    .from(schema.referrals)
    .where(
      and(
        eq(schema.referrals.source, "string"),
        eq(schema.referrals.service, key),
        eq(schema.referrals.town, place),
        gt(schema.referrals.fetchedAt, new Date(Date.now() - CACHE_MS)),
      ),
    )
    .limit(5);
  if (fresh.length > 0) {
    return { clinics: fresh.map((r) => ({ name: r.name, site: r.url, snippet: r.snippet })), cached: true };
  }

  const results = (await stringSearch(`${service} for cats ${town} CA`)).filter(looksLikeClinic).slice(0, 4);
  const clinics = results.map((r) => ({
    name: r.title.replace(/\s*[|·–-]\s*[^|·–-]*$/, "").slice(0, 80) || r.title,
    site: siteFromDisplayUrl(r.displayUrl),
    snippet: r.snippet?.slice(0, 200) ?? null,
  }));
  if (clinics.length) {
    await d.insert(schema.referrals).values(
      clinics.map((c) => ({ service: key, town: place, name: c.name, url: c.site, snippet: c.snippet, source: "string" as const })),
    );
  }
  return { clinics, cached: false };
}
