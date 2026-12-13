import { describe, expect, it } from "vitest";
import { looksLikeClinic, siteFromDisplayUrl } from "./string";

describe("siteFromDisplayUrl", () => {
  it("keeps just the site", () => {
    expect(siteFromDisplayUrl("https://vcahospitals.com › Home › Services")).toBe("https://vcahospitals.com");
    expect(siteFromDisplayUrl("www.example.org › cats")).toBe("https://www.example.org");
  });

  it("handles missing values", () => {
    expect(siteFromDisplayUrl(undefined)).toBeNull();
    expect(siteFromDisplayUrl("")).toBeNull();
  });
});

describe("looksLikeClinic", () => {
  it("drops FFSC itself, copied docs and social posts", () => {
    expect(looksLikeClinic({ title: "Copy of Appointments 2025", url: "x" })).toBe(false);
    expect(looksLikeClinic({ title: "Forgotten Felines", url: "x", displayUrl: "https://forgottenfelines.com" })).toBe(false);
    expect(looksLikeClinic({ title: "Cats", url: "x", displayUrl: "https://www.facebook.com › group" })).toBe(false);
  });

  it("keeps real clinic pages", () => {
    expect(looksLikeClinic({ title: "Primary Care in Santa Rosa, CA | VCA PetCare East", url: "x", displayUrl: "https://vcahospitals.com › Home" })).toBe(true);
  });
});
