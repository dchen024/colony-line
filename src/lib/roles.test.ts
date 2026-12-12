import { describe, expect, it } from "vitest";
import {
  type Actor,
  bookingKindsFor,
  canSeePlace,
  canUseDashboard,
  canUseTool,
  toolsFor,
  TOOL_NAMES,
} from "./roles";

const trapper: Actor = { role: "trapper", phone: "+17075550101", personId: 1, name: "Maria", placeIds: [3, 7] };
const caretaker: Actor = { role: "caretaker", phone: "+17075550102", personId: 2, name: "Lou", placeIds: [9] };
const coordinator: Actor = {
  role: "trapping_coordinator",
  phone: "+17075550103",
  personId: 3,
  name: "Sam",
  placeIds: [],
};
const stranger: Actor = { role: "public", phone: "+17075550199" };

describe("tool permissions", () => {
  it("public can only ask, report, check availability and book", () => {
    expect(toolsFor("public").sort()).toEqual(
      ["answer_faq", "book_slot", "clinic_availability", "find_other_clinic", "report_cats"].sort(),
    );
  });

  it("public never gets record-reading or write tools beyond reports", () => {
    for (const t of ["site_briefing", "my_next_site", "site_lookup", "list_pending", "assign_trapper", "block_day"] as const) {
      expect(canUseTool("public", t)).toBe(false);
    }
  });

  it("trappers get field tools but not coordinator tools", () => {
    expect(canUseTool("trapper", "site_briefing")).toBe(true);
    expect(canUseTool("trapper", "log_trap_night")).toBe(true);
    expect(canUseTool("trapper", "assign_trapper")).toBe(false);
    expect(canUseTool("trapper", "block_day")).toBe(false);
  });

  it("only the clinic coordinator and admin can block days or cancel bookings", () => {
    expect(canUseTool("clinic_coordinator", "block_day")).toBe(true);
    expect(canUseTool("trapping_coordinator", "block_day")).toBe(false);
    expect(canUseTool("admin", "cancel_booking")).toBe(true);
  });

  it("admin has every tool", () => {
    expect(toolsFor("admin").sort()).toEqual([...TOOL_NAMES].sort());
  });
});

describe("place scope", () => {
  it("trappers only see their assigned places", () => {
    expect(canSeePlace(trapper, 3)).toBe(true);
    expect(canSeePlace(trapper, 4)).toBe(false);
  });

  it("caretakers only see their colony", () => {
    expect(canSeePlace(caretaker, 9)).toBe(true);
    expect(canSeePlace(caretaker, 3)).toBe(false);
  });

  it("coordinators see every place", () => {
    expect(canSeePlace(coordinator, 123)).toBe(true);
  });

  it("the public sees no place records", () => {
    expect(canSeePlace(stranger, 3)).toBe(false);
  });
});

describe("booking kinds and dashboard", () => {
  it("public and caretakers book community-cat slots; trappers book trapper slots", () => {
    expect(bookingKindsFor("public")).toEqual(["public_community"]);
    expect(bookingKindsFor("caretaker")).toEqual(["public_community"]);
    expect(bookingKindsFor("trapper")).toEqual(["trapper"]);
    expect(bookingKindsFor("trapping_coordinator")).toEqual([]);
  });

  it("only coordinators and admins get the dashboard", () => {
    expect(canUseDashboard("admin")).toBe(true);
    expect(canUseDashboard("clinic_coordinator")).toBe(true);
    expect(canUseDashboard("trapper")).toBe(false);
    expect(canUseDashboard("public")).toBe(false);
  });
});
