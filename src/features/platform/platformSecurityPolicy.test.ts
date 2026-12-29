import { describe, expect, it } from "vitest";
import { createSecurityDateParams, isValidSecurityDateRange } from "./platformSecurityPolicy";

describe("platform security date filters", () => {
  const now = new Date("2026-12-29T12:30:00.000Z");

  it("allows a same-day range and caps its end at the current time", () => {
    expect(isValidSecurityDateRange("2026-12-29", "2026-12-29", now)).toBe(true);
    expect(createSecurityDateParams("2026-12-29", "2026-12-29", now)).toEqual({
      from: "2026-12-29T00:00:00.000Z",
      to: "2026-12-29T12:30:00.000Z",
    });
  });

  it("allows a complete historical day", () => {
    expect(createSecurityDateParams("2026-12-28", "2026-12-28", now).to).toBe("2026-12-28T23:59:59.999Z");
  });

  it("rejects reversed date ranges", () => {
    expect(isValidSecurityDateRange("2026-12-28", "2026-12-27", now)).toBe(false);
  });

  it("rejects ranges longer than 90 days", () => {
    expect(isValidSecurityDateRange("2026-09-01", "2026-12-29", now)).toBe(false);
  });

  it("rejects future dates", () => {
    expect(isValidSecurityDateRange("2026-12-29", "2026-12-30", now)).toBe(false);
  });

  it("throws instead of producing future API timestamps", () => {
    expect(() => createSecurityDateParams("2026-12-29", "2026-12-30", now)).toThrow(RangeError);
  });
});
