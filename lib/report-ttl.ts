export const REPORT_TTL_MS = 24 * 60 * 60 * 1000;

export function reportCutoff(now: number = Date.now()): Date {
  return new Date(now - REPORT_TTL_MS);
}

export function isReportExpired(
  createdAt: string | Date,
  now: number = Date.now()
): boolean {
  const time =
    createdAt instanceof Date
      ? createdAt.getTime()
      : new Date(createdAt).getTime();
  if (Number.isNaN(time)) return true;
  return time < now - REPORT_TTL_MS;
}
