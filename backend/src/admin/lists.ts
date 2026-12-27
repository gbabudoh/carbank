import type { Request, Response } from 'express';
import { z } from 'zod';

export const PAGE_SIZE = 25;
export const DAY = 86_400_000;
/** Nigeria is always UTC+1. */
const LAGOS = 3_600_000;

export const paging = (req: Request) => {
  const page = Math.max(1, Math.min(10_000, parseInt(String(req.query.page)) || 1));
  return { page, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE };
};

export const searchText = (req: Request) =>
  typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';

export const contains = (text: string) => ({ contains: text, mode: 'insensitive' as const });

/** Only the names listed, never built-in ones such as `constructor`. */
export const pick = <T>(options: Record<string, T>, name: unknown): T | undefined =>
  typeof name === 'string' && Object.hasOwn(options, name) ? options[name] : undefined;

export const reasonOf = (req: Request) =>
  z.object({
    reason: z.string().trim().min(5, 'Please give a reason (at least 5 characters).').max(300),
  }).parse(req.body).reason;

/** Midnight in Nigeria at the start of the day `daysAgo` days back. */
export function lagosMidnight(daysAgo = 0): Date {
  const local = Date.now() + LAGOS;
  return new Date(local - (local % DAY) - LAGOS - daysAgo * DAY);
}

export function lagosMonthStart(): Date {
  const local = new Date(Date.now() + LAGOS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - LAGOS);
}

/** A YYYY-MM-DD day in Nigeria, as the moment it starts. */
export function dayStart(text: unknown): Date | null {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const at = new Date(`${text}T00:00:00+01:00`);
  return Number.isNaN(at.getTime()) ? null : at;
}

export const lagosDay = (date: Date) => new Date(date.getTime() + LAGOS).toISOString().slice(0, 10);
const lagosTime = (date: Date) =>
  new Date(date.getTime() + LAGOS).toISOString().slice(0, 16).replace('T', ' ');

export const EXPORT_LIMIT = 20_000;

type Cell = string | number | Date | null | undefined;

function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = value instanceof Date ? lagosTime(value) : value;
  // People choose their own names. One starting like this would otherwise run
  // as a formula when staff open the file in Excel
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Spaced out, or Excel reads it as a number and drops the first zero. */
export const phoneText = (phone: string) => {
  const local = phone.replace(/^\+?234/, '0');
  return /^\d{10,}$/.test(local) ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : phone;
};

export function sendCsv(res: Response, name: string, headings: string[], rows: Cell[][]) {
  res.attachment(`carbank-${name}-${lagosDay(new Date())}.csv`);
  res.type('text/csv; charset=utf-8');
  // The first character tells Excel the file is UTF-8
  res.send('\uFEFF' + [headings, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'));
}
