import type { CleaningCycle, IsoDate } from "@/lib/types";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function todayIso(now = new Date()): IsoDate {
  return formatIsoDate(now);
}

export function formatIsoDate(date: Date): IsoDate {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isIsoDate(value: string): value is IsoDate {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function parseIsoDate(iso: IsoDate): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function diffDays(from: IsoDate, to: IsoDate): number {
  const ms = parseIsoDate(to).getTime() - parseIsoDate(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return formatIsoDate(date);
}

/** 月末は切り詰める。1月31日の1ヵ月後は2月28日（うるう年は29日）。 */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const date = parseIsoDate(iso);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return formatIsoDate(date);
}

export function addYears(iso: IsoDate, years: number): IsoDate {
  return addMonths(iso, years * 12);
}

export function addCycle(iso: IsoDate, cycle: CleaningCycle): IsoDate {
  switch (cycle.unit) {
    case "day":
      return addDays(iso, cycle.interval);
    case "week":
      return addDays(iso, cycle.interval * 7);
    case "month":
      return addMonths(iso, cycle.interval);
    case "year":
      return addYears(iso, cycle.interval);
  }
}

export function formatDisplayDate(iso: IsoDate): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${year}/${month}/${day}`;
}
