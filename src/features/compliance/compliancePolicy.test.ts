import { describe, expect, it } from "vitest";
import { validateComplianceEvidenceFile, validateComplianceReviewRationale } from "./compliancePolicy";

describe("compliance evidence upload policy", () => {
  it("accepts supported non-empty files up to 25 MB", () => {
    expect(validateComplianceEvidenceFile({ name: "review.pdf", type: "application/pdf", size: 1024 })).toBeNull();
    expect(validateComplianceEvidenceFile({ name: "scan.png", type: "image/png", size: 25 * 1024 * 1024 })).toBeNull();
  });

  it("requires a file and rejects unsupported media", () => {
    expect(validateComplianceEvidenceFile(null)).toContain("Choose");
    expect(validateComplianceEvidenceFile({ name: "payload.exe", type: "application/octet-stream", size: 12 })).toContain("Only PDF");
  });

  it("rejects empty, negative, oversized and non-finite files", () => {
    expect(validateComplianceEvidenceFile({ name: "empty.pdf", type: "application/pdf", size: 0 })).toContain("larger than zero");
    expect(validateComplianceEvidenceFile({ name: "large.pdf", type: "application/pdf", size: 25 * 1024 * 1024 + 1 })).toContain("25 MB");
    expect(validateComplianceEvidenceFile({ name: "invalid.pdf", type: "application/pdf", size: Number.NaN })).toContain("25 MB");
  });
});

describe("compliance review rationale policy", () => {
  it("requires a trimmed rationale within the server limit", () => {
    expect(validateComplianceReviewRationale("  ")).toContain("required");
    expect(validateComplianceReviewRationale("Verified against the source control.")).toBeNull();
    expect(validateComplianceReviewRationale("x".repeat(2001))).toContain("2,000");
  });
});
