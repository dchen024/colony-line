import { describe, expect, it } from "vitest";
import {
  SEED_PEOPLE,
  buildCats,
  buildClinicDays,
  buildColonies,
  buildPlaces,
  mulberry32,
} from "./seed-data";

describe("seed data", () => {
  it("is deterministic", () => {
    expect(buildPlaces(mulberry32(1))).toEqual(buildPlaces(mulberry32(1)));
  });

  it("uses only fictional 555-01xx phone numbers for seed people", () => {
    for (const p of SEED_PEOPLE) expect(p.phone).toMatch(/^\+170755501\d\d$/);
  });

  it("builds 30 unique places with coordinates in Sonoma County", () => {
    const places = buildPlaces(mulberry32(7));
    expect(places).toHaveLength(30);
    expect(new Set(places.map((p) => `${p.address}|${p.town}`)).size).toBe(30);
    for (const p of places) {
      expect(p.lat).toBeGreaterThan(38.1);
      expect(p.lat).toBeLessThan(38.7);
      expect(p.lng).toBeGreaterThan(-123);
      expect(p.lng).toBeLessThan(-122.5);
    }
  });

  it("never has more fixed cats than estimated, and only fixed cats are ear-tipped", () => {
    const rng = mulberry32(3);
    const colonies = buildColonies(rng, buildPlaces(rng));
    for (const c of colonies) expect(c.fixedCount).toBeLessThanOrEqual(c.estCats);
    const cats = buildCats(rng, colonies);
    for (const cat of cats) expect(cat.earTipped).toBe(cat.alteredDaysAgo !== null);
  });

  it("puts trapper clinics on Mon/Thu and public clinics on Sat", () => {
    const today = new Date("2026-12-12T12:00:00");
    for (const day of buildClinicDays(today, mulberry32(5))) {
      const d = new Date(today);
      d.setDate(today.getDate() + day.daysFromToday);
      expect(day.kind === "trapper" ? [1, 4] : [6]).toContain(d.getDay());
    }
  });
});
