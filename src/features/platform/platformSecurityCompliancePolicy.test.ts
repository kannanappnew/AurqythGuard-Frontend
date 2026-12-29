import { describe, expect, it } from "vitest";
import {
  isGuid,
  validateComplianceControlDraft,
  validateSecurityEventDateRange,
  type ComplianceControlDraft,
} from "./platformSecurityCompliancePolicy";

const validControl: ComplianceControlDraft = {
  code: "AG-SEC-042",
  framework: "AurqythGuard Internal",
  title: "Review privileged access",
  description: "Review, approve and record privileged access on a scheduled basis.",
  owner: "Security",
};

describe("platform compliance control catalogue inputs", () => {
  it("accepts a complete bounded control", () => {
    expect(validateComplianceControlDraft(validControl)).toBeNull();
  });

  it("requires every field and enforces server-side length limits", () => {
    expect(validateComplianceControlDraft({ ...validControl, code: " " })).toContain("Code is required");
    expect(validateComplianceControlDraft({ ...validControl, framework: "x".repeat(81) })).toContain("80 characters");
    expect(validateComplianceControlDraft({ ...validControl, title: "x".repeat(201) })).toContain("200 characters");
    expect(validateComplianceControlDraft({ ...validControl, description: "x".repeat(2001) })).toContain("2,000 characters");
    expect(validateComplianceControlDraft({ ...validControl, owner: "x".repeat(81) })).toContain("80 characters");
  });
});

describe("platform security event filters", () => {
  it("accepts valid ranges at or below the API limit", () => {
    expect(validateSecurityEventDateRange("2026-10-01", "2026-12-29")).toBeNull();
    expect(validateSecurityEventDateRange("2026-12-29", "2026-12-29")).toBeNull();
  });

  it("rejects invalid, reversed or over-90-day ranges", () => {
    expect(validateSecurityEventDateRange("", "2026-12-29")).toContain("valid");
    expect(validateSecurityEventDateRange("2026-12-30", "2026-12-29")).toContain("on or after");
    expect(validateSecurityEventDateRange("2026-09-01", "2026-12-29")).toContain("90 days");
  });

  it("accepts only complete GUIDs for tenant filters", () => {
    expect(isGuid("00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isGuid("not-a-tenant-id")).toBe(false);
    expect(isGuid("00000000-0000-0000-0000-000000000000")).toBe(false);
  });
});
