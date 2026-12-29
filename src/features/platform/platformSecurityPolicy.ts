export interface SecurityDateParams {
  from: string;
  to: string;
}

export function isValidSecurityDateRange(
  from: string,
  to: string,
  now: Date = new Date(),
): boolean {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const today = now.toISOString().slice(0, 10);
  const end = to === today ? now.getTime() : Date.parse(`${to}T23:59:59.999Z`);
  return Number.isFinite(start) &&
    Number.isFinite(end) &&
    start <= end &&
    to <= today &&
    end - start <= 90 * 24 * 60 * 60 * 1000;
}

export function createSecurityDateParams(
  from: string,
  to: string,
  now: Date = new Date(),
): SecurityDateParams {
  if (!isValidSecurityDateRange(from, to, now)) {
    throw new RangeError("Security telemetry date range must be valid, ordered, no longer than 90 days, and not in the future.");
  }
  const start = new Date(`${from}T00:00:00.000Z`);
  const today = now.toISOString().slice(0, 10);
  const end = to === today ? now : new Date(`${to}T23:59:59.999Z`);
  return { from: start.toISOString(), to: end.toISOString() };
}
