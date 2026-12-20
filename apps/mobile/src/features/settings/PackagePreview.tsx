import {
  cleanExtras,
  computeDepositVnd,
  formatVnd,
  parseCount,
  type PackageIncludes,
} from '@shotbook/shared';
import { formatDuration } from '@/lib/datetime';
import { LivePreview } from '@/ui/LivePreview';
import { PackageCard } from '@/ui/PackageCard';
import { Body } from '@/ui/Text';
import { ownerSettingsStrings as s } from './owner-strings';
import type { PackageFields } from './owner-validation';

const digits = (value: string) => value.replace(/\D/g, '');
const asInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/** Ô nhập (chuỗi) → `PackageIncludes` đúng như `validatePackage` sẽ lưu (ô sai/trống = chưa ghi). */
export function fieldsToIncludes(fields: PackageFields): PackageIncludes {
  const category = fields.categoryId?.trim() ?? '';
  return {
    categoryId: /^\d+$/.test(category) ? Number(category) : null,
    photoCount: parseCount(fields.photoCount ?? ''),
    locationCount: parseCount(fields.locationCount ?? ''),
    deliveryDays: parseCount(fields.deliveryDays ?? ''),
    extras: cleanExtras((fields.extras ?? '').split('\n')),
  };
}

/** "Khách sẽ thấy" (docs/25 M13): đúng `PackageCard` phía khách với dữ liệu đang nhập. */
export function PackagePreview({ fields }: { fields: PackageFields }) {
  const price = asInt(digits(fields.price));
  const minutes = asInt(fields.duration);
  const percent = asInt(fields.deposit);
  const validPrice = price !== null && price > 0;
  const deposit =
    validPrice && percent !== null && percent >= 0 && percent <= 100
      ? percent === 0
        ? s.previewNoDeposit
        : s.previewDeposit(formatVnd(computeDepositVnd(price, percent)))
      : null;
  return (
    <LivePreview label={s.previewLabel}>
      <PackageCard
        name={fields.name.trim() || s.previewNamePlaceholder}
        {...(fields.description?.trim() ? { description: fields.description.trim() } : {})}
        includes={fieldsToIncludes(fields)}
        durationLabel={minutes !== null && minutes >= 15 ? formatDuration(minutes) : null}
        priceLabel={validPrice ? formatVnd(price) : s.previewNoPrice}
        depositLabel={deposit}
        selectLabel={s.previewSelect}
      />
      {fields.requiresApproval && percent !== 0 ? <Body muted>{s.approvalPreview}</Body> : null}
    </LivePreview>
  );
}
