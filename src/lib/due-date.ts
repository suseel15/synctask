// Smart Due Date formatter (Part A, Section 5)
// Today → "Today", Tomorrow → "Tomorrow", Day After Tomorrow → "Day After Tomorrow",
// any other date → "15 Aug 2026" format.
// Applies even if the user manually picks today's date from a calendar.

import { format, isToday, isTomorrow, differenceInCalendarDays, parseISO } from "date-fns";

export function formatSmartDueDate(dueDate: string | null): string {
  if (!dueDate) return "No due date";
  const date = parseISO(dueDate);
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (differenceInCalendarDays(date, new Date()) === 2) return "Day After Tomorrow";
  return format(date, "d MMM yyyy");
}

export function isOverdue(dueDate: string | null, status: string): boolean {
  if (!dueDate || status === "completed") return false;
  const date = parseISO(dueDate);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return date < endOfToday;
}

export function formatTimeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (isNaN(parsed.getTime())) return "";
  const diff = Date.now() - parsed.getTime();
  if (diff < 0) return "just now";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return format(parsed, "d MMM");
}

export function formatMinutes(mins: number): string {
  if (mins < 60) return `${Math.round(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
