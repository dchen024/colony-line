/**
 * Reset and seed the database with FAKE FFSC-shaped data.
 * Used by the protected POST /api/admin/seed route (production) and `npm run db:seed` (local).
 * Real team phones come from BOOTSTRAP_ADMIN_PHONES (comma-separated) and become active admins.
 */
import { sql } from "drizzle-orm";
import { db, schema } from "./client";
import { toE164 } from "../lib/phone";
import {
  PRICES,
  SEED_APPROVED_REFERRALS,
  SEED_PEOPLE,
  SEED_SERVICES,
  buildCats,
  buildClinicDays,
  buildColonies,
  buildPlaces,
  mulberry32,
} from "./seed-data";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export async function runSeed(): Promise<string> {
  const d = db();
  const rng = mulberry32(20261212);

    await d.execute(sql`TRUNCATE
    events_seen, drafts, conversations, messages, referrals, services, bookings, clinic_days,
    traps, trap_nights, assignments, cats, colonies, person_places, places,
    audit_log, sessions, auth_links, agent_runs, telegram_links, people
    RESTART IDENTITY CASCADE`);

  // People: fictional seed people + real bootstrap admins
  const admins = (process.env.BOOTSTRAP_ADMIN_PHONES ?? "")
    .split(",")
    .map((p) => toE164(p))
    .filter((p): p is string => !!p);
  if (admins.length === 0) console.warn("No BOOTSTRAP_ADMIN_PHONES set: no real admin will exist yet.");

  const peopleRows = await d
    .insert(schema.people)
    .values([
      ...admins.map((phone, i) => ({
        phone,
        name: (process.env.BOOTSTRAP_ADMIN_NAMES ?? "").split(",")[i]?.trim() || `Admin ${i + 1}`,
        role: "admin" as const,
        status: "active" as const,
        optedInAt: new Date(),
      })),
      ...SEED_PEOPLE.map((p) => ({
        phone: p.phone,
        name: p.name,
        role: p.role,
        status: p.status,
        optedInAt: p.status === "active" ? daysAgo(30) : null,
      })),
    ])
    .returning();
  const byKey = new Map(SEED_PEOPLE.map((p) => [p.key, peopleRows.find((r) => r.phone === p.phone)!]));

  // Places, colonies, cats
  const placeSeeds = buildPlaces(rng, 30);
  const placeRows = await d.insert(schema.places).values(placeSeeds).returning();

  const colonySeeds = buildColonies(rng, placeSeeds);
  const caretakers = ["care_lou", "care_ana", "care_tom"].map((k) => byKey.get(k)!);
  const colonyRows = await d
    .insert(schema.colonies)
    .values(
      colonySeeds.map((c, i) => ({
        placeId: placeRows[c.placeIndex].id,
        estCats: c.estCats,
        fixedCount: c.fixedCount,
        kittensSeen: c.kittensSeen,
        lastCountAt: daysAgo(c.daysSinceCount),
        caretakerId: i < caretakers.length ? caretakers[i].id : null,
      })),
    )
    .returning();

  const catSeeds = buildCats(rng, colonySeeds);
  await d.insert(schema.cats).values(
    catSeeds.map((c) => ({
      colonyId: colonyRows[c.colonyIndex].id,
      tag: c.tag,
      sex: c.sex,
      coat: c.coat,
      earTipped: c.earTipped,
      chip: c.chip,
      alteredOn: c.alteredDaysAgo === null ? null : isoDate(daysAgo(c.alteredDaysAgo)),
    })),
  );

  // Caretakers see their colony's place
  await d.insert(schema.personPlaces).values(
    caretakers.map((p, i) => ({ personId: p.id, placeId: placeRows[colonySeeds[i].placeIndex].id })),
  );

  // Assignments: active trappers get 2-3 sites each (places 3..), plus 2 unassigned "new" ones
  const trappers = ["trapper_maria", "trapper_dev", "trapper_june"].map((k) => byKey.get(k)!);
  const assignmentValues: (typeof schema.assignments.$inferInsert)[] = [];
  const scope: { personId: number; placeId: number }[] = [];
  let next = 3;
  for (const t of trappers) {
    const n = 2 + (t.id % 2);
    for (let i = 0; i < n; i++) {
      const place = placeRows[next++];
      const nights = Math.floor(rng() * 4);
      assignmentValues.push({
        placeId: place.id,
        trapperId: t.id,
        stage: nights === 0 ? "new" : "active",
        nights,
        caught: nights * Math.floor(rng() * 3),
      });
      scope.push({ personId: t.id, placeId: place.id });
    }
  }
  assignmentValues.push({ placeId: placeRows[next++].id, stage: "new" }, { placeId: placeRows[next++].id, stage: "new" });
  await d.insert(schema.assignments).values(assignmentValues);
  await d.insert(schema.personPlaces).values(scope);

  // Traps: 15, some out with trappers, one late
  await d.insert(schema.traps).values(
    Array.from({ length: 15 }, (_, i) => {
      const holder = i < 6 ? trappers[i % trappers.length] : null;
      return {
        code: `T-${String(i + 1).padStart(3, "0")}`,
        kind: i % 5 === 4 ? "drop" : "standard",
        holderId: holder?.id ?? null,
        dueDate: holder ? isoDate(daysAgo(i === 0 ? 3 : -7)) : null,
        status: holder ? (i === 0 ? ("late" as const) : ("out" as const)) : ("in" as const),
      };
    }),
  );

  // Clinic days + pre-booked (confirmed) bookings so some days are nearly full
  const today = new Date();
  const daySeeds = buildClinicDays(today, rng);
  const dayRows = await d
    .insert(schema.clinicDays)
    .values(
      daySeeds.map((s) => {
        const date = new Date(today);
        date.setDate(today.getDate() + s.daysFromToday);
        return { date: isoDate(date), kind: s.kind, spayCap: s.spayCap, neuterCap: s.neuterCap };
      }),
    )
    .returning();
  const bookingValues: (typeof schema.bookings.$inferInsert)[] = [];
  daySeeds.forEach((s, i) => {
    let left = s.preBooked;
    let n = 0;
    while (left > 0) {
      const cats = Math.min(left, 1 + Math.floor(rng() * 4));
      left -= cats;
      bookingValues.push({
        clinicDayId: dayRows[i].id,
        kind: s.kind === "trapper" ? "trapper" : "public_community",
        phone: `+1707555019${n++ % 10}`,
        cats,
        status: "confirmed",
        priceCents: cats * (s.kind === "trapper" ? PRICES.trapperDepositPerCat : PRICES.publicCommunityPerCat),
      });
    }
  });
  if (bookingValues.length) await d.insert(schema.bookings).values(bookingValues);

  // Services + approved referrals
  await d.insert(schema.services).values([...SEED_SERVICES]);
  await d.insert(schema.referrals).values(SEED_APPROVED_REFERRALS.map((r) => ({ ...r, source: "approved" as const })));

  await d.insert(schema.auditLog).values({ action: "seed", details: { admins: admins.length } });

  return (
    `Seeded: ${peopleRows.length} people, ${placeRows.length} places, ${colonyRows.length} colonies, ` +
      `${catSeeds.length} cats, ${assignmentValues.length} assignments, ${dayRows.length} clinic days, ` +
      `${bookingValues.length} bookings.`
  );
}
