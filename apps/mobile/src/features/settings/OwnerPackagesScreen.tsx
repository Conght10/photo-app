import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { ownerStore, usePackages, useStoreStatus } from '@/data/store';
import type { OwnerPackage } from '@/data/types';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Strong } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { commonStrings } from '@/ui/strings';
import { spacing, text } from '@/ui/tokens';
import { ownerSettingsStrings as s } from './owner-strings';
import { validatePackage, type PackageErrors, type PackageFields } from './owner-validation';

const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const blank: PackageFields = { name: '', price: '', duration: '60', deposit: '30' };
/** Thanh nổi có hai nút (chính + phụ) → chừa thêm chỗ. */

const header = { back: true, eyebrow: commonStrings.tabs.settings, title: s.packagesTitle } as const;

export function OwnerPackagesScreen() {
  const status = useStoreStatus();
  const packages = usePackages();
  const [editing, setEditing] = useState<OwnerPackage | null | false>(false);
  const [fields, setFields] = useState<PackageFields>(blank);
  const [errors, setErrors] = useState<PackageErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const begin = (item?: OwnerPackage) => {
    setEditing(item ?? null);
    setFields(
      item
        ? {
            name: item.name,
            price: String(item.priceVnd),
            duration: String(item.durationMin),
            deposit: String(item.depositPercent),
          }
        : blank,
    );
    setErrors({});
    setNotice(null);
  };
  const save = async () => {
    const result = validatePackage(fields);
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
      setNotice(s.saved);
    } else setFailed(true);
  };
  const archive = (item: OwnerPackage) =>
    Alert.alert(s.archiveTitle, s.archiveBody, [
      { text: s.cancel, style: 'cancel' },
      {
        text: s.confirmArchive,
        style: 'destructive',
        onPress: () =>
          void ownerStore.archivePackage(item.id).then((r) => {
            if (r.ok) setNotice(s.archived);
            else setFailed(true);
          }),
      },
    ]);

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
      // Đang sửa: nút quay lại (icon) đóng trình sửa thay vì rời màn — không có nút "Huỷ" ở đáy.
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
      {notice ? <Banner tone="info" text={notice} /> : null}
      {failed ? <Banner tone="danger" text={s.saveError} /> : null}
      {editor ? (
        <PackageEditor
          isEditing={!!editing}
          fields={fields}
          errors={errors}
          setFields={setFields}
        />
      ) : packages.length === 0 ? (
        <EmptyState text={s.emptyPackages} />
      ) : (
        packages.map((item) => (
          <PackageCard
            key={item.id}
            item={item}
            onEdit={() => begin(item)}
            onArchive={() => archive(item)}
          />
        ))
      )}
    </Screen>
  );
}

function PackageEditor({
  isEditing,
  fields,
  errors,
  setFields,
}: {
  isEditing: boolean;
  fields: PackageFields;
  errors: PackageErrors;
  setFields: (next: PackageFields) => void;
}) {
  const update = (key: keyof PackageFields, value: string) =>
    setFields({ ...fields, [key]: value });
  return (
    <Card>
      <Strong>{isEditing ? s.editPackage : s.addPackage}</Strong>
      <TextField
        label={s.name}
        value={fields.name}
        onChangeText={(v) => update('name', v)}
        error={errors.name ?? null}
        maxLength={80}
      />
      <TextField
        label={s.price}
        value={fields.price}
        onChangeText={(v) => update('price', v)}
        error={errors.price ?? null}
        keyboardType="number-pad"
      />
      <TextField
        label={s.duration}
        value={fields.duration}
        onChangeText={(v) => update('duration', v)}
        error={errors.duration ?? null}
        keyboardType="number-pad"
      />
      <TextField
        label={s.deposit}
        value={fields.deposit}
        onChangeText={(v) => update('deposit', v)}
        error={errors.deposit ?? null}
        keyboardType="number-pad"
      />
    </Card>
  );
}

function PackageCard({
  item,
  onEdit,
  onArchive,
}: {
  item: OwnerPackage;
  onEdit: () => void;
  onArchive: () => void;
}) {
  return (
    <Card>
      <Strong>{item.name}</Strong>
      <Text style={styles.meta}>
        {`${money.format(item.priceVnd)} ₫ · ${item.durationMin} phút · cọc ${item.depositPercent}%`}
      </Text>
      <View style={styles.actions}>
        <Button label={s.editPackage} variant="secondary" compact onPress={onEdit} />
        <Button label={s.archive} variant="dangerText" compact onPress={onArchive} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  meta: { ...text.body, ...text.numeric },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
});
