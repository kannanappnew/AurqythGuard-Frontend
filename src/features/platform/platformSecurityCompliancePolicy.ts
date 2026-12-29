export type ComplianceControlDraft = {
  code: string;
  framework: string;
  title: string;
  description: string;
  owner: string;
};

const LIMITS: Record<keyof ComplianceControlDraft, number> = {
  code: 64,
  framework: 80,
  title: 200,
  description: 2000,
  owner: 80,
};

export function validateComplianceControlDraft(draft: ComplianceControlDraft): string | null {
  for (const key of Object.keys(LIMITS) as Array<keyof ComplianceControlDraft>) {
    const value = draft[key].trim();
    if (!value) return `${key[0].toUpperCase()}${key.slice(1)} is required.`;
    if (value.length > LIMITS[key]) return `${key[0].toUpperCase()}${key.slice(1)} must not exceed ${LIMITS[key]} characters.`;
  }
  return null;
}

export function validateSecurityEventDateRange(from: string, to: string, maxDays = 90): string | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T23:59:59Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Choose a valid start and end date.";
  if (end < start) return "The end date must be on or after the start date.";
  if (end - start > maxDays * 24 * 60 * 60 * 1000) return `Choose a date range of ${maxDays} days or less.`;
  return null;
}

export function isGuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
}
