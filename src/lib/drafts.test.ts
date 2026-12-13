import { describe, expect, it } from "vitest";
import { applyEdits, editableFields, locateIntake } from "./drafts";

describe("applyEdits", () => {
  const payload = { site: "Elm", caught: 2, traps_set: 3, still_seen: null, urgent: false, notes: "dog" };

  it("keeps original types", () => {
    expect(applyEdits(payload, { caught: "4", notes: "big dog", urgent: "on" })).toMatchObject({ caught: 4, notes: "big dog", urgent: true });
  });

  it("ignores unknown keys and bad numbers", () => {
    const out = applyEdits(payload, { caught: "lots", injected: "x" });
    expect(out.caught).toBe(2);
    expect("injected" in out).toBe(false);
  });

  it("turns empty strings into null", () => {
    expect(applyEdits(payload, { notes: "  " }).notes).toBeNull();
  });
});

describe("editableFields", () => {
  it("hides internal keys and objects", () => {
    const keys = editableFields({ location: "x", pin: { lat: 1, lng: 2 }, urgent: true, count: 3 }).map(([k]) => k);
    expect(keys).toEqual(["location", "count"]);
  });
});

describe("locateIntake", () => {
  it("prefers the shared pin", () => {
    expect(locateIntake({ pin: { lat: 38.1, lng: -122.1 }, town: "Petaluma" })).toEqual({ lat: 38.1, lng: -122.1, town: "Petaluma" });
  });

  it("falls back to the town center, then Santa Rosa", () => {
    expect(locateIntake({ town: "petaluma" }).town).toBe("Petaluma");
    expect(locateIntake({}).town).toBe("Santa Rosa");
  });
});
