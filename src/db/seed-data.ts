/**
 * FAKE data shaped like FFSC's world. No real FFSC records, people or addresses.
 * Phone numbers use the fictional 555-01xx range. Pure functions so it can be tested.
 */

type Rng = () => number;

/** Small deterministic PRNG so every seed run produces the same data. */
export function mulberry32(seed: number): Rng {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
const between = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

const TOWNS = [
  { town: "Santa Rosa", lat: 38.4404, lng: -122.7141, weight: 10 },
  { town: "Petaluma", lat: 38.2324, lng: -122.6367, weight: 5 },
  { town: "Rohnert Park", lat: 38.3396, lng: -122.7011, weight: 4 },
  { town: "Sebastopol", lat: 38.4021, lng: -122.8239, weight: 3 },
  { town: "Windsor", lat: 38.5471, lng: -122.8164, weight: 3 },
  { town: "Cotati", lat: 38.3266, lng: -122.7092, weight: 2 },
  { town: "Healdsburg", lat: 38.6105, lng: -122.8692, weight: 3 },
] as const;

/** Town centers, for placing reports that have a town but no pin. Santa Rosa first (the default). */
export const TOWN_CENTERS = TOWNS.map(({ town, lat, lng }) => ({ town, lat, lng }));

const STREETS = [
  "Elm St", "Oak Ave", "Willow Way", "Juniper Ct", "Harvest Ln", "Quarry Rd", "Fennel Dr",
  "Larkspur St", "Granary Ave", "Orchard View Rd", "Cedar Loop", "Mill Creek Rd", "Poppy Pl",
  "Railroad Ave", "Vineyard Ct", "Meadowlark Dr",
] as const;

const SPOTS = [
  "behind the bakery", "back lot of the auto shop", "mobile home park, space 12", "creek path by the bridge",
  "warehouse loading dock", "church parking lot", "apartment carport", "barn on the hill",
  "behind the laundromat", "community garden", "school maintenance yard", "feed store back fence",
] as const;

const WARNINGS = [
  "Big dog next door, stay on the sidewalk side",
  "Owner of the shop is not on board, ask for Dee at the counter",
  "Neighbor sets out food all day, ask them to hold it for 24 h",
  "Raccoons hit traps after 10 PM, check traps early",
  "Gate locks at 8 PM",
] as const;

const ACCESS = [
  "Gate code at the office",
  "Park on the street, walk up the gravel drive",
  "Ask for the manager at the front",
  "Enter through the side alley",
  "Feeder meets you at the corner",
] as const;

const COATS = ["orange tabby", "brown tabby", "black", "tuxedo", "calico", "gray", "tortie", "white with gray patches", "siamese mix"];
const FEED_TIMES = ["6 AM", "7 AM", "5 PM", "6 PM", "7 PM", "8 PM"];

export type SeedPerson = {
  key: string;
  phone: string;
  name: string;
  role: "admin" | "trapping_coordinator" | "clinic_coordinator" | "trapper" | "caretaker";
  status: "invited" | "active";
};

/** Fictional staff and volunteers. Real team phones are added from BOOTSTRAP_ADMIN_PHONES. */
export const SEED_PEOPLE: SeedPerson[] = [
  { key: "coord_trap", phone: "+17075550110", name: "Sam Ortega", role: "trapping_coordinator", status: "active" },
  { key: "coord_clinic", phone: "+17075550111", name: "Priya Nand", role: "clinic_coordinator", status: "active" },
  { key: "trapper_maria", phone: "+17075550120", name: "Maria Lopez", role: "trapper", status: "active" },
  { key: "trapper_dev", phone: "+17075550121", name: "Dev Patel", role: "trapper", status: "active" },
  { key: "trapper_june", phone: "+17075550122", name: "June Park", role: "trapper", status: "active" },
  { key: "trapper_ray", phone: "+17075550123", name: "Ray Moss", role: "trapper", status: "invited" },
  { key: "care_lou", phone: "+17075550130", name: "Lou Bennett", role: "caretaker", status: "active" },
  { key: "care_ana", phone: "+17075550131", name: "Ana Ruiz", role: "caretaker", status: "active" },
  { key: "care_tom", phone: "+17075550132", name: "Tom Hale", role: "caretaker", status: "active" },
];

export type SeedPlace = {
  label: string;
  address: string;
  town: string;
  lat: number;
  lng: number;
  accessNotes: string | null;
  feedingTime: string | null;
  warnings: string[];
};

export type SeedColony = { placeIndex: number; estCats: number; fixedCount: number; kittensSeen: boolean; daysSinceCount: number };
export type SeedCat = { colonyIndex: number; tag: string; sex: "M" | "F" | null; coat: string; earTipped: boolean; chip: string | null; alteredDaysAgo: number | null };

export function buildPlaces(rng: Rng, count = 30): SeedPlace[] {
  const weighted = TOWNS.flatMap((t) => Array.from({ length: t.weight }, () => t));
  const used = new Set<string>();
  const out: SeedPlace[] = [];
  while (out.length < count) {
    const t = pick(rng, weighted);
    const street = pick(rng, STREETS);
    const number = between(rng, 100, 2999);
    const address = `${number} ${street}`;
    if (used.has(`${address}|${t.town}`)) continue;
    used.add(`${address}|${t.town}`);
    const warnings = rng() < 0.3 ? [pick(rng, WARNINGS)] : [];
    out.push({
      label: `${street.replace(/ (St|Ave|Way|Ct|Ln|Rd|Dr|Pl|Loop)$/, "")}, ${pick(rng, SPOTS)}`,
      address,
      town: t.town,
      lat: +(t.lat + (rng() - 0.5) * 0.05).toFixed(5),
      lng: +(t.lng + (rng() - 0.5) * 0.05).toFixed(5),
      accessNotes: rng() < 0.6 ? pick(rng, ACCESS) : null,
      feedingTime: rng() < 0.8 ? pick(rng, FEED_TIMES) : null,
      warnings,
    });
  }
  return out;
}

export function buildColonies(rng: Rng, places: SeedPlace[]): SeedColony[] {
  return places.map((_, placeIndex) => {
    const estCats = between(rng, 3, 18);
    return {
      placeIndex,
      estCats,
      fixedCount: between(rng, 0, Math.floor(estCats * 0.8)),
      kittensSeen: rng() < 0.3,
      daysSinceCount: between(rng, 1, 60),
    };
  });
}

/** A few known cats per colony; fixed ones are ear-tipped. */
export function buildCats(rng: Rng, colonies: SeedColony[]): SeedCat[] {
  const out: SeedCat[] = [];
  colonies.forEach((c, colonyIndex) => {
    const known = Math.min(c.estCats, between(rng, 2, 6));
    for (let i = 0; i < known; i++) {
      const fixed = i < c.fixedCount;
      const coat = pick(rng, COATS);
      const sex = rng() < 0.15 ? null : rng() < 0.5 ? "M" : "F";
      out.push({
        colonyIndex,
        tag: `${coat}${sex ? (sex === "M" ? ", male" : ", female") : ""}`,
        sex,
        coat,
        earTipped: fixed,
        chip: fixed && rng() < 0.7 ? `9851${String(between(rng, 10000000, 99999999))}` : null,
        alteredDaysAgo: fixed ? between(rng, 10, 900) : null,
      });
    }
  });
  return out;
}

export type SeedClinicDay = { daysFromToday: number; kind: "public" | "trapper"; spayCap: number; neuterCap: number; preBooked: number };

/** Next 3 weeks: trapper clinics Mon + Thu, public community-cat clinic Sat. Some nearly full. */
export function buildClinicDays(today: Date, rng: Rng): SeedClinicDay[] {
  const out: SeedClinicDay[] = [];
  for (let d = 1; d <= 21; d++) {
    const day = new Date(today);
    day.setDate(today.getDate() + d);
    const dow = day.getDay(); // 0 Sun .. 6 Sat
    if (dow === 1 || dow === 4) {
      out.push({ daysFromToday: d, kind: "trapper", spayCap: 20, neuterCap: 20, preBooked: between(rng, 8, 34) });
    } else if (dow === 6) {
      out.push({ daysFromToday: d, kind: "public", spayCap: 12, neuterCap: 12, preBooked: between(rng, 6, 22) });
    }
  }
  return out;
}

export const SEED_SERVICES = [
  { name: "community cat spay/neuter", ffscOffers: true, notes: "$50 contribution per cat (approved fact)" },
  { name: "owned pet spay/neuter", ffscOffers: false, notes: "Refer: Humane Society line or Animal Services Love Me, Fix Me" },
  { name: "emergency care", ffscOffers: false, notes: "Refer: VCA PetCare East (24 h)" },
  { name: "dental cleaning", ffscOffers: false, notes: "Not confirmed with FFSC yet, ask Ben" },
  { name: "vaccines only visit", ffscOffers: false, notes: "Not confirmed with FFSC yet, ask Ben" },
  { name: "cat pickup or removal", ffscOffers: false, notes: "FFSC is not animal control or a shelter" },
] as const;

export const SEED_APPROVED_REFERRALS = [
  { service: "emergency care", town: "Santa Rosa", name: "VCA PetCare East", phone: "+17075793900", address: "2425 Mendocino Ave, Santa Rosa", hours: "Open 24 hours" },
  { service: "owned pet spay/neuter", town: null, name: "Humane Society of Sonoma County (spay/neuter line)", phone: "+17075420882", address: null, hours: null },
  { service: "owned pet spay/neuter", town: null, name: "Sonoma County Animal Services (Love Me, Fix Me vouchers)", phone: "+17075657100", address: null, hours: null },
] as const;

/** Booking prices in cents. $50/cat is FFSC's approved contribution; the trapper deposit is a placeholder. */
export const PRICES = { publicCommunityPerCat: 5000, trapperDepositPerCat: 1000 } as const;
