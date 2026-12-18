import {
  EMPTY_INCLUDES,
  computeDepositVnd,
  formatVnd,
  isInclusionsComplete,
} from '@shotbook/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ownerStore, usePackages, useStoreStatus } from '@/data/store';
import type { OwnerPackage, ShootCategory } from '@/data/types';
import { formatDuration, formatPackageMeta } from '@/lib/datetime';
import { formatMoneyInput } from '@/lib/money-input';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Tag } from '@/ui/Tag';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { spacing } from '@/ui/tokens';
import { ownerSettingsStrings as s } from './owner-strings';
import { PackageEditor } from './PackageEditor';
import { validatePackage, type PackageErrors, type PackageFields } from './owner-validation';

const blank: PackageFields = {
  name: '',
  price: '',
  duration: '60',
  deposit: '30',
  categoryId: '',
  photoCount: '',
  locationCount: '',
  deliveryDays: '',
  extras: '',
};
const digits = (value: string) => value.replace(/\D/g, '');
const asInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

const durationHint = (fields: PackageFields) => {
  const minutes = asInt(fields.duration);
  return minutes !== null && minutes >= 15 && minutes <= 960 ? formatDuration(minutes) : undefined;
};
const depositHint = (fields: PackageFields) => {
  const price = asInt(digits(fields.price));
  const percent = asInt(fields.deposit);
  return price !== null && price > 0 && percent !== null && percent >= 1 && percent <= 100
    ? s.depositHint(formatVnd(computeDepositVnd(price, percent)))
    : undefined;
};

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
  const [categories, setCategories] = useState<ShootCategory[]>([]);

  // Danh mục thể loại (RLS: chỉ hàng active). Lỗi tải → bỏ phần chọn thể loại, không chặn lưu gói.
  useEffect(() => {
    let alive = true;
    void ownerStore.listCategories().then((r) => {
      if (alive && r.ok) setCategories(r.value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const begin = (item?: OwnerPackage) => {
    setEditing(item ?? null);
    setFields(
      item
        ? {
            name: item.name,
            price: formatMoneyInput(String(item.priceVnd)),
            duration: String(item.durationMin),
            deposit: String(item.depositPercent),
            categoryId: item.includes?.categoryId == null ? '' : String(item.includes.categoryId),
            photoCount: item.includes?.photoCount == null ? '' : String(item.includes.photoCount),
            locationCount: item.includes?.locationCount == null ? '' : String(item.includes.locationCount),
            deliveryDays: item.includes?.deliveryDays == null ? '' : String(item.includes.deliveryDays),
            extras: (item.includes?.extras ?? []).join('\n'),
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
          <PackageEditor
            fields={fields}
            errors={errors}
            categories={categories}
            setFields={setFields}
            depositHint={depositHint(fields)}
            durationHint={durationHint(fields)}
          />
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
              {...(isInclusionsComplete(item.includes ?? EMPTY_INCLUDES)
                ? {}
                : { trailing: <Tag label={s.notNoted} /> })}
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

const styles = StyleSheet.create({
  archive: { alignItems: 'center', paddingTop: spacing[2] },
});
