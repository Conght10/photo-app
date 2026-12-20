import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SearchSort } from '@/data/customer-discovery-types';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { Sheet } from '@/ui/Sheet';
import { color, spacing, text } from '@/ui/tokens';
import { discoveryStrings } from './discovery-strings';

const r = discoveryStrings.results;
const SORTS: SearchSort[] = ['soonest', 'price_asc', 'price_desc'];

/** Hàng "Sắp xếp: …" + sheet chọn. Khi sắp theo giá, sheet nói rõ cách xếp (`rankingVersion`). */
export function SortRow({
  sort,
  onChange,
  rankingVersion,
}: {
  sort: SearchSort;
  onChange: (next: SearchSort) => void;
  rankingVersion: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Button
        variant="ghost"
        compact
        label={r.sortLabel(r.sortNames[sort])}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} title={r.sortTitle} onClose={() => setOpen(false)}>
        <View style={styles.body}>
          <Choice<SearchSort>
            label={r.sortTitle}
            value={sort}
            onChange={(v) => {
              onChange(v);
              setOpen(false);
            }}
            options={SORTS.map((value) => ({ value, label: r.sortNames[value] }))}
          />
          {sort !== 'soonest' && rankingVersion ? (
            <Text style={[text.secondary, styles.muted]}>{r.priceNote(rankingVersion)}</Text>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing[3], paddingBottom: spacing[2] },
  muted: { color: color.neutral[600] },
});
