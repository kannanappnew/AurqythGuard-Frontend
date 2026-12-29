export const MAX_COMPLIANCE_EVIDENCE_BYTES = 25 * 1024 * 1024;
export const COMPLIANCE_EVIDENCE_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;

export type ComplianceEvidenceFile = {
  name: string;
  type: string;
  size: number;
};

export function validateComplianceEvidenceFile(file: ComplianceEvidenceFile | null): string | null {
  if (!file) return "Choose a PDF, PNG or JPEG evidence file.";
  if (!file.name.trim()) return "The evidence file must have a name.";
  if (!COMPLIANCE_EVIDENCE_TYPES.includes(file.type as (typeof COMPLIANCE_EVIDENCE_TYPES)[number]))
    return "Only PDF, PNG and JPEG evidence is supported.";
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_COMPLIANCE_EVIDENCE_BYTES)
    return "Evidence must be larger than zero and no more than 25 MB.";
  return null;
}

export function validateComplianceReviewRationale(note: string): string | null {
  const normalized = note.trim();
  if (!normalized) return "A review rationale is required.";
  if (normalized.length > 2000) return "The review rationale must not exceed 2,000 characters.";
  return null;
}
