import { computeDepositVnd, formatVnd } from '@shotbook/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ownerStore, usePackages, useStoreStatus } from '@/data/store';
import type { OwnerPackage } from '@/data/types';
import { formatDuration, formatPackageMeta } from '@/lib/datetime';
import { formatMoneyInput } from '@/lib/money-input';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { MoneyField } from '@/ui/MoneyField';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { spacing } from '@/ui/tokens';
import { ownerSettingsStrings as s } from './owner-strings';
import { validatePackage, type PackageErrors, type PackageFields } from './owner-validation';

const blank: PackageFields = { name: '', price: '', duration: '60', deposit: '30' };
const digits = (value: string) => value.replace(/\D/g, '');
const asInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

const header = { back: true, eyebrow: commonStrings.tabs.settings, title: s.packagesTitle } as const;

export function OwnerPackagesScreen() {
  const status = useStoreStatus();
  const packages = usePackages();
  const toast = useToast();
  const [editing, setEditing] = useState<OwnerPackage | null | false>(false);
  const [fields, setFields] = useState<PackageFields>(blank);
  const [errors, setErrors] = useState<PackageErrors>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const begin = (item?: OwnerPackage) => {
    setEditing(item ?? null);
    setFields(
      item
        ? {
            name: item.name,
            price: formatMoneyInput(String(item.priceVnd)),
            duration: String(item.durationMin),
            deposit: String(item.depositPercent),
          }
        : blank,
    );
    setErrors({});
    setFailed(false);
  };
  const save = async () => {
    // Ô giá có dấu chấm nhóm nghìn → chỉ lấy chữ số trước khi kiểm tra; luật kiểm tra giữ nguyên.
    const result = validatePackage({ ...fields, price: digits(fields.price) });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    setFailed(false);
    const response = await ownerStore.savePackage({
      ...result.value,
      ...(editing ? { id: editing.id } : {}),
    });
    setSaving(false);
    if (response.ok) {
      setEditing(false);
      toast.show(s.saved);
    } else setFailed(true);
  };
  const archive = async () => {
    if (!editing) return;
    setArchiving(true);
    const r = await ownerStore.archivePackage(editing.id);
    setArchiving(false);
    setConfirmArchive(false);
    if (r.ok) {
      setEditing(false);
      toast.show(s.archived);
    } else setFailed(true);
  };

  if (status === 'loading' || status === 'idle') {
    return (
      <Screen {...header}>
        <Skeleton />
      </Screen>
    );
  }
  if (status === 'error' || status === 'noProfile') {
    return (
      <Screen {...header}>
        <ErrorState onRetry={() => void ownerStore.refresh()} />
      </Screen>
    );
  }

  const editor = editing !== false;
  return (
    <Screen
      {...header}
      title={editor ? (editing ? s.editPackage : s.addPackage) : s.packagesTitle}
      // Đang sửa: nút quay lại (icon) đóng trình sửa thay vì rời màn.
      back={editor ? () => setEditing(false) : true}
      {...(editor ? { backLabel: s.cancel } : {})}
      bottomBar={
        editor ? (
          <BottomBar>
            <Button size="lg" label={s.save} onPress={() => void save()} loading={saving} />
          </BottomBar>
        ) : (
          <BottomBar>
            <Button size="lg" label={s.addPackage} onPress={() => begin()} />
          </BottomBar>
        )
      }
    >
      {failed ? <Banner tone="danger" text={s.saveError} /> : null}
      {editor ? (
        <>
          <PackageEditor fields={fields} errors={errors} setFields={setFields} />
          {editing ? (
            <View style={styles.archive}>
              <Button
                label={s.archive}
                variant="dangerText"
                compact
                onPress={() => setConfirmArchive(true)}
              />
            </View>
          ) : null}
        </>
      ) : packages.length === 0 ? (
        <EmptyState text={s.emptyPackages} />
      ) : (
        <ListGroup>
          {packages.map((item) => (
            <ListRow
              key={item.id}
              label={item.name}
              value={formatPackageMeta(item)}
              onPress={() => begin(item)}
            />
          ))}
        </ListGroup>
      )}
      <ConfirmDialog
        visible={confirmArchive}
        title={s.archiveTitle}
        body={s.archiveBody}
        confirmLabel={s.confirmArchive}
        cancelLabel={s.cancel}
        tone="danger"
        loading={archiving}
        onConfirm={() => void archive()}
        onCancel={() => setConfirmArchive(false)}
      />
    </Screen>
  );
}

function PackageEditor({
  fields,
  errors,
  setFields,
}: {
  fields: PackageFields;
  errors: PackageErrors;
  setFields: (next: PackageFields) => void;
}) {
  const update = (key: keyof PackageFields, value: string) =>
    setFields({ ...fields, [key]: value });
  const price = asInt(digits(fields.price));
  const minutes = asInt(fields.duration);
  const percent = asInt(fields.deposit);
  const durationHint =
    minutes !== null && minutes >= 15 && minutes <= 960 ? formatDuration(minutes) : undefined;
  const depositHint =
    price !== null && price > 0 && percent !== null && percent >= 1 && percent <= 100
      ? s.depositHint(formatVnd(computeDepositVnd(price, percent)))
      : undefined;
  return (
    <Card>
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
  );
}

const styles = StyleSheet.create({
  archive: { alignItems: 'center', paddingTop: spacing[2] },
});
