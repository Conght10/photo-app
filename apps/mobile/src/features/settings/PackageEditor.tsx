import { INCLUDES_LIMITS } from '@shotbook/shared';
import type { ShootCategory } from '@/data/types';
import { Card } from '@/ui/Card';
import { Choice } from '@/ui/Choice';
import { MoneyField } from '@/ui/MoneyField';
import { Stepper } from '@/ui/Stepper';
import { Switch } from '@/ui/Switch';
import { TextField } from '@/ui/TextField';
import { Body, SectionHeader } from '@/ui/Text';
import { ownerSettingsStrings as s } from './owner-strings';
import { PackagePreview } from './PackagePreview';
import type { PackageErrors, PackageFields } from './owner-validation';

const asInt = (value: string | undefined) =>
  value !== undefined && /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
const L = INCLUDES_LIMITS;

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
  /** `null` (chưa ghi) ↔ ô trống: cùng quy ước với `validatePackage`. */
  const count = (key: 'photoCount' | 'locationCount' | 'deliveryDays') => (n: number | null) =>
    update(key, n === null ? '' : String(n));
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
        {categories.length > 0 ? (
          <Choice
            label={s.category}
            options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            value={fields.categoryId ? fields.categoryId : null}
            onChange={(v) => update('categoryId', fields.categoryId === v ? '' : v)}
          />
        ) : null}
        <TextField
          label={s.description}
          value={fields.description ?? ''}
          onChangeText={(v) => update('description', v)}
          error={errors.description ?? null}
          multiline
          hint={s.descriptionHint((fields.description ?? '').length)}
        />
        <Switch
          label={s.activeLabel}
          description={fields.active === false ? s.activeOff : s.activeOn}
          value={fields.active !== false}
          onValueChange={(v) => setFields({ ...fields, active: v })}
        />
      </Card>
      <Card>
        <SectionHeader>{s.groupPrice}</SectionHeader>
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
        {Number(fields.deposit) > 0 ? (
          <Switch label={s.requiresApproval} description={s.requiresApprovalHint} value={fields.requiresApproval === true} onValueChange={(value) => setFields({ ...fields, requiresApproval: value })} />
        ) : null}
      </Card>
      <Card>
        <SectionHeader>{s.groupIncludes}</SectionHeader>
        <Body muted>{s.includesHint}</Body>
        <Stepper
          label={s.photoCount}
          value={asInt(fields.photoCount)}
          onChange={count('photoCount')}
          step={5}
          min={L.photoCount.min}
          max={L.photoCount.max}
          startAt={30}
          emptyText={s.notNotedShort}
          decreaseLabel={s.stepperDecrease(5)}
          increaseLabel={s.stepperIncrease(5)}
          clearLabel={s.stepperClear}
          error={errors.photoCount ?? null}
        />
        <Stepper
          label={s.locationCount}
          value={asInt(fields.locationCount)}
          onChange={count('locationCount')}
          step={1}
          min={L.locationCount.min}
          max={L.locationCount.max}
          emptyText={s.notNotedShort}
          decreaseLabel={s.stepperDecrease(1)}
          increaseLabel={s.stepperIncrease(1)}
          clearLabel={s.stepperClear}
          error={errors.locationCount ?? null}
        />
        <Stepper
          label={s.deliveryDays}
          value={asInt(fields.deliveryDays)}
          onChange={count('deliveryDays')}
          step={1}
          min={L.deliveryDays.min}
          max={L.deliveryDays.max}
          startAt={3}
          emptyText={s.notNotedShort}
          formatValue={(n) => (n === 0 ? s.sameDay : String(n))}
          decreaseLabel={s.stepperDecrease(1)}
          increaseLabel={s.stepperIncrease(1)}
          clearLabel={s.stepperClear}
          hint={s.deliveryHint}
          error={errors.deliveryDays ?? null}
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
