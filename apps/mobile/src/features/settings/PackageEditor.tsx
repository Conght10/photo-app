import {
  computeDepositVnd,
  formatIncludesLines,
  formatVnd,
  parseCount,
  cleanExtras,
} from '@shotbook/shared';
import { StyleSheet, View } from 'react-native';
import type { ShootCategory } from '@/data/types';
import { formatDuration } from '@/lib/datetime';
import { Card } from '@/ui/Card';
import { Choice } from '@/ui/Choice';
import { MoneyField } from '@/ui/MoneyField';
import { TextField } from '@/ui/TextField';
import { Body, SectionHeader, Strong } from '@/ui/Text';
import { spacing } from '@/ui/tokens';
import { ownerSettingsStrings as s } from './owner-strings';
import type { PackageErrors, PackageFields } from './owner-validation';

const digits = (value: string) => value.replace(/\D/g, '');
const asInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/** Thẻ gói đúng nội dung khách thấy ở trang thợ (docs/28 §2.5: "Khách sẽ thấy" = đúng JSON `includes`). */
function PackagePreview({ fields }: { fields: PackageFields }) {
  const price = asInt(digits(fields.price));
  const minutes = asInt(fields.duration);
  const percent = asInt(fields.deposit);
  const categoryId = fields.categoryId ? Number(fields.categoryId) : null;
  const lines = formatIncludesLines({
    categoryId,
    photoCount: parseCount(fields.photoCount ?? ''),
    locationCount: parseCount(fields.locationCount ?? ''),
    deliveryDays: parseCount(fields.deliveryDays ?? ''),
    extras: cleanExtras((fields.extras ?? '').split('\n')),
  });
  const meta =
    price !== null && price > 0 && minutes !== null && minutes >= 15
      ? `${formatVnd(price)} · ${formatDuration(minutes)}`
      : null;
  const deposit =
    price !== null && price > 0 && percent !== null && percent >= 0 && percent <= 100
      ? percent === 0
        ? s.previewNoDeposit
        : s.previewDeposit(formatVnd(computeDepositVnd(price, percent)))
      : null;
  return (
    <View accessibilityLabel={s.previewLabel} style={styles.preview}>
      <SectionHeader>{s.previewLabel}</SectionHeader>
      <Card>
        <Strong>{fields.name.trim() || s.previewNamePlaceholder}</Strong>
        {lines.length > 0 ? (
          lines.map((line) => <Body key={line} muted>{`• ${line}`}</Body>)
        ) : (
          <Body muted>{s.previewNone}</Body>
        )}
        {meta ? <Strong>{meta}</Strong> : null}
        {deposit ? <Body muted>{deposit}</Body> : null}
      </Card>
    </View>
  );
}

export function PackageEditor({
  fields,
  errors,
  categories,
  setFields,
  depositHint,
  durationHint,
}: {
  fields: PackageFields;
  errors: PackageErrors;
  categories: ShootCategory[];
  setFields: (next: PackageFields) => void;
  depositHint?: string | undefined;
  durationHint?: string | undefined;
}) {
  const update = (key: keyof PackageFields, value: string) =>
    setFields({ ...fields, [key]: value });
  const extraLines = (fields.extras ?? '').split('\n').length;
  return (
    <>
      <Card>
        <SectionHeader>{s.groupBasics}</SectionHeader>
        <TextField
          label={s.name}
          value={fields.name}
          onChangeText={(v) => update('name', v)}
          error={errors.name ?? null}
          maxLength={80}
        />
        <MoneyField
          label={s.price}
          value={fields.price}
          onChangeValue={(formatted) => update('price', formatted)}
          error={errors.price ?? null}
        />
        <TextField
          label={s.duration}
          value={fields.duration}
          onChangeText={(v) => update('duration', v)}
          error={errors.duration ?? null}
          keyboardType="number-pad"
          numeric
          {...(durationHint ? { hint: durationHint } : {})}
        />
        <TextField
          label={s.deposit}
          value={fields.deposit}
          onChangeText={(v) => update('deposit', v)}
          error={errors.deposit ?? null}
          keyboardType="number-pad"
          numeric
          {...(depositHint ? { hint: depositHint } : {})}
        />
      </Card>
      <Card>
        <SectionHeader>{s.groupIncludes}</SectionHeader>
        <Body muted>{s.includesHint}</Body>
        {categories.length > 0 ? (
          <Choice
            label={s.category}
            options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            value={fields.categoryId ? fields.categoryId : null}
            onChange={(v) => update('categoryId', fields.categoryId === v ? '' : v)}
          />
        ) : null}
        <TextField
          label={s.photoCount}
          value={fields.photoCount ?? ''}
          onChangeText={(v) => update('photoCount', digits(v))}
          error={errors.photoCount ?? null}
          keyboardType="number-pad"
          numeric
        />
        <TextField
          label={s.locationCount}
          value={fields.locationCount ?? ''}
          onChangeText={(v) => update('locationCount', digits(v))}
          error={errors.locationCount ?? null}
          keyboardType="number-pad"
          numeric
        />
        <TextField
          label={s.deliveryDays}
          value={fields.deliveryDays ?? ''}
          onChangeText={(v) => update('deliveryDays', digits(v))}
          error={errors.deliveryDays ?? null}
          keyboardType="number-pad"
          numeric
          hint={s.deliveryHint}
        />
        <TextField
          label={s.extras}
          value={fields.extras ?? ''}
          onChangeText={(v) => update('extras', v)}
          error={errors.extras ?? null}
          multiline
          hint={s.extrasHint(extraLines)}
        />
      </Card>
      <PackagePreview fields={fields} />
    </>
  );
}

const styles = StyleSheet.create({
  preview: { gap: spacing[2] },
});
