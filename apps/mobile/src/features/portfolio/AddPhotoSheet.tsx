import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { CatalogItem } from '@/data/public-profile-types';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { FilterChips } from '@/ui/FilterChips';
import { Sheet } from '@/ui/Sheet';
import { Switch } from '@/ui/Switch';
import { Body } from '@/ui/Text';
import { spacing } from '@/ui/tokens';
import { portfolioStrings as s } from './strings';

export type AddPhotoChoice = {
  categoryId: number | null;
  hasPeople: boolean;
  subjectsConsent: boolean;
};

/**
 * Bước chọn trước khi mở thư viện (UC-T03 bước 4): thể loại tuỳ chọn + câu hỏi "Ảnh có người" kèm cam kết đồng ý (BR-61).
 * Một lựa chọn áp cho cả đợt: ảnh khác tính chất thì thêm theo đợt riêng. Bật "có người" mà chưa tích cam kết thì chưa chọn ảnh được.
 */
export function AddPhotoSheet({
  visible,
  categories,
  onClose,
  onPick,
}: {
  visible: boolean;
  categories: CatalogItem[];
  onClose: () => void;
  onPick: (choice: AddPhotoChoice) => void;
}) {
  const [category, setCategory] = useState<string>('none');
  const [hasPeople, setHasPeople] = useState(false);
  const [consent, setConsent] = useState(false);
  const options = [
    { value: 'none', label: s.addNoCategory },
    ...categories.map((c) => ({ value: String(c.id), label: c.name })),
  ];
  const canPick = !hasPeople || consent;
  return (
    <Sheet visible={visible} title={s.addTitle} onClose={onClose}>
      <View style={styles.body}>
        <Body muted>{s.addCategoryLabel}</Body>
        <FilterChips
          accessibilityLabel={s.addCategoryLabel}
          options={options}
          value={[category]}
          onChange={([next]) => setCategory(next ?? 'none')}
        />
        <Switch
          label={s.hasPeople}
          description={s.hasPeopleHint}
          value={hasPeople}
          onValueChange={(v) => {
            setHasPeople(v);
            if (!v) setConsent(false);
          }}
        />
        {hasPeople ? <Checkbox label={s.consent} checked={consent} onChange={setConsent} /> : null}
        <Button
          label={s.pick}
          disabled={!canPick}
          onPress={() =>
            onPick({
              categoryId: category === 'none' ? null : Number(category),
              hasPeople,
              subjectsConsent: hasPeople && consent,
            })
          }
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing[3] } });
