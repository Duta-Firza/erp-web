import { formatLocale } from '@/lib/format'

/*
 * Calendar dates (`YYYY-MM-DD`) and local times for attendance. Holidays and attendance days are
 * calendar dates: they are formatted in UTC so no timezone shifts them by a day.
 */

function utcDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

/** Items grouped by calendar month, in the order they came. */
export interface MonthGroup<T> {
  /** `YYYY-MM`. */
  month: string
  items: T[]
}

/**
 * Groups items by the month of their `date` (`YYYY-MM-DD`), keeping the input order inside each
 * month and ordering the months by their first appearance. The API sorts holidays by date, so the
 * months come out in calendar order.
 */
export function groupByMonth<T extends { date: string }>(items: readonly T[]): MonthGroup<T>[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const month = item.date.slice(0, 7)
    const list = groups.get(month)
    if (list) list.push(item)
    else groups.set(month, [item])
  }
  return [...groups].map(([month, list]) => ({ month, items: list }))
}

/** "Januari 2027" / "January 2027" for a `YYYY-MM` month. */
export function formatMonth(month: string, language: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate(`${month}-01`))
}

/** "Jumat, 1 Jan 2027" for a calendar date. */
export function formatLongDay(day: string, language: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate(day))
}

/** The days from `start` to `end` inclusive (`YYYY-MM-DD`), or `[start]` without an end. */
export function daysBetween(start: string, end?: string): string[] {
  if (!end || end <= start) return [start]
  const days: string[] = []
  for (let date = utcDate(start); date <= utcDate(end); date.setUTCDate(date.getUTCDate() + 1)) {
    days.push(date.toISOString().slice(0, 10))
  }
  return days
}

/** The number of days from `start` to `end` inclusive (1 for a single date). */
export function rangeLength(start: string, end?: string): number {
  if (!end || end <= start) return 1
  return Math.round((utcDate(end).getTime() - utcDate(start).getTime()) / 86_400_000) + 1
}

/** The calendar year (`YYYY`) of a date in an IANA timezone. */
export function yearIn(timeZone: string, now = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric' }).format(now))
}

/** "08.02" / "08:02": a time of day in a timezone, in the UI language's format. */
export function formatTime(iso: string | Date, language: string, timeZone: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(typeof iso === 'string' ? new Date(iso) : iso)
}

/** "Kamis, 3 Desember 2026": today's date in a timezone, for the Today card. */
export function formatToday(now: Date, language: string, timeZone: string): string {
  return new Intl.DateTimeFormat(formatLocale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(now)
}

/** The device's IANA timezone (for "show the zone when it differs from the device"). */
export function deviceTimeZone(): string | undefined {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** "08:00" from "08:00" or "08:00:00" (the API's `HH:mm`), unchanged otherwise. */
export function shortTime(time: string): string {
  return /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : time
}
