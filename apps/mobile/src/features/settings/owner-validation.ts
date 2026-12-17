import { isValidPackagePriceVnd } from '@shotbook/shared';
import type { AvailabilityRule } from '@/data/types';
import { ownerSettingsStrings as s } from './owner-strings';

export type PackageFields = { name: string; price: string; duration: string; deposit: string };
export type PackageErrors = Partial<Record<keyof PackageFields, string>>;
const integer = (value: string) => /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;

export function validatePackage(fields: PackageFields) {
  const errors: PackageErrors = {};
  const name = fields.name.trim();
  const priceVnd = integer(fields.price);
  const durationMin = integer(fields.duration);
  const depositPercent = integer(fields.deposit);
  if (name.length < 1 || name.length > 80) errors.name = s.formNameError;
  // Giá 0 ₫ bị chặn (cùng quy tắc với bước thiết lập 2 — isValidPackagePriceVnd).
  if (!isValidPackagePriceVnd(priceVnd)) errors.price = s.formPriceError;
  if (!Number.isSafeInteger(durationMin) || durationMin < 15 || durationMin > 960) errors.duration = s.formDurationError;
  if (!Number.isSafeInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) errors.deposit = s.formDepositError;
  return Object.keys(errors).length
    ? { ok: false as const, errors }
    : { ok: true as const, value: { name, priceVnd, durationMin, depositPercent } };
}

const toMinutes = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const parts = time.split(':').map(Number);
  const hour = parts[0];
  const minute = parts[1];
  return hour === undefined || minute === undefined ? null : hour * 60 + minute;
};

export function validateAvailability(rules: AvailabilityRule[]) {
  for (const rule of rules) {
    const start = toMinutes(rule.start);
    const end = toMinutes(rule.end);
    if (start === null || end === null) return s.invalidTime;
    if (end <= start) return s.endBeforeStart;
  }
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const sorted = rules.filter((r) => r.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i += 1) {
      const current = sorted[i];
      const previous = sorted[i - 1];
      if (current && previous && current.start < previous.end) return s.overlap;
    }
  }
  return null;
}
