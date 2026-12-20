import { addDays, type LocalDate } from '@shotbook/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { Catalog } from '@/data/customer-discovery-types';
import { formatMoneyInput } from '@/lib/money-input';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { DayStrip } from '@/ui/DayStrip';
import { FilterChips } from '@/ui/FilterChips';
import { MoneyField } from '@/ui/MoneyField';
import { MonthCalendar } from '@/ui/MonthCalendar';
import { SearchField } from '@/ui/SearchField';
import { Sheet } from '@/ui/Sheet';
import { color, spacing, text } from '@/ui/tokens';
import {
  MAX_CATEGORIES,
  MAX_DATE_AHEAD_DAYS,
  budgetError,
  buildRequest,
  clearFilters,
  toggleCategory,
  type DiscoverFilters,
} from './discover-filters';
import { discoveryStrings } from './discovery-strings';

const s = discoveryStrings.filter;
const STRIP_DAYS = 14;

type Count = { n: number; capped: boolean } | null;

/** K1b — Bộ lọc (Sheet). Sửa trên bản nháp; đóng sheet thì bỏ thay đổi, chỉ "Xem …" mới áp dụng. */
export function FilterSheet({
  visible,
  filters,
  catalog,
  catalogFailed,
  onRetryCatalog,
  today,
  onApply,
  onClose,
}: {
  visible: boolean;
  filters: DiscoverFilters;
  catalog: Catalog | null;
  catalogFailed: boolean;
  onRetryCatalog: () => void;
  today: LocalDate;
  onApply: (next: DiscoverFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [regionQuery, setRegionQuery] = useState('');
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [calendar, setCalendar] = useState(false);
  const [month, setMonth] = useState<LocalDate>(today);
  const [count, setCount] = useState<Count>(null);
  const [capNote, setCapNote] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDraft(filters);
    setRegionQuery('');
    setMinText(filters.budgetMin !== null ? formatMoneyInput(String(filters.budgetMin)) : '');
    setMaxText(filters.budgetMax !== null ? formatMoneyInput(String(filters.budgetMax)) : '');
    setCalendar(false);
    setCapNote(false);
  }, [visible, filters]);

  const err = budgetError(draft.budgetMin, draft.budgetMax);
  useEffect(() => {
    if (!visible) return undefined;
    const req = err ? null : buildRequest(draft, { limit: 1, withCount: true });
    setCount(null);
    if (!req) return undefined;
    let alive = true;
    void customerRepo()
      .searchPhotographers(req)
      .then((r) => {
        if (alive && r.ok && r.value.totalCount !== undefined)
          setCount({ n: r.value.totalCount, capped: r.value.totalCapped === true });
      });
    return () => {
      alive = false;
    };
  }, [visible, draft, err]);

  const days = Array.from({ length: STRIP_DAYS }, (_, i) => addDays(today, i));
  const maxDate = addDays(today, MAX_DATE_AHEAD_DAYS);
  const q = regionQuery.trim().toLowerCase();
  const regions = (catalog?.regions ?? []).filter((r) => !q || r.name.toLowerCase().includes(q));
  const set = (patch: Partial<DiscoverFilters>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <Sheet visible={visible} title={s.title} onClose={onClose}>
      <View style={styles.body}>
        {catalogFailed ? (
          <>
            <Banner tone="danger" text={s.catalogError} />
            <Button variant="secondary" label={s.retry} onPress={onRetryCatalog} />
          </>
        ) : null}

        <Text style={text.cardTitle}>{s.region}</Text>
        <SearchField label={s.regionSearch} value={regionQuery} onChangeText={setRegionQuery} />
        {regions.length === 0 ? (
          <Text style={[text.secondary, styles.muted]}>{s.regionNone}</Text>
        ) : (
          <Choice<string>
            label={s.region}
            value={draft.regionId === null ? null : String(draft.regionId)}
            onChange={(v) => set({ regionId: Number(v) })}
            options={regions.map((r) => ({ value: String(r.id), label: r.name }))}
          />
        )}

        <Text style={text.cardTitle}>{s.date}</Text>
        <DayStrip
          days={days}
          selected={draft.date ?? ('' as LocalDate)}
          onSelect={(d) => set({ date: d })}
          a11yLabel={(label) => `${s.dayStripA11y}: ${label}`}
        />
        <View style={styles.row}>
          <Button variant="ghost" compact label={s.otherDate} onPress={() => setCalendar((v) => !v)} />
          <Button
            variant="ghost"
            compact
            label={s.anyDate}
            onPress={() => set({ date: null })}
            disabled={draft.date === null}
          />
        </View>
        {calendar ? (
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            today={today}
            selected={draft.date ?? undefined}
            onSelect={(d) => {
              set({ date: d });
              setCalendar(false);
            }}
            minDate={today}
            maxDate={maxDate}
          />
        ) : null}

        <Text style={text.cardTitle}>{s.budget}</Text>
        <MoneyField
          label={s.budgetMin}
          value={minText}
          onChangeValue={(f, v) => {
            setMinText(f);
            set({ budgetMin: v });
          }}
        />
        <MoneyField
          label={s.budgetMax}
          value={maxText}
          onChangeValue={(f, v) => {
            setMaxText(f);
            set({ budgetMax: v });
          }}
          error={err}
        />

        <Text style={text.cardTitle}>{s.categories}</Text>
        <Text style={[text.secondary, styles.muted]}>
          {capNote ? s.categoriesMax : s.categoriesHint}
        </Text>
        <FilterChips<string>
          mode="multiple"
          accessibilityLabel={s.categories}
          options={(catalog?.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
          value={draft.categoryIds.map(String)}
          onChange={(next) => {
            const added = next.find((v) => !draft.categoryIds.includes(Number(v)));
            if (added !== undefined) {
              const ids = toggleCategory(draft.categoryIds, Number(added));
              setCapNote(ids.length === draft.categoryIds.length);
              set({ categoryIds: ids });
            } else {
              setCapNote(false);
              set({ categoryIds: next.map(Number) });
            }
          }}
        />

        <Button
          label={s.apply(count?.n ?? null, count?.capped ?? false)}
          disabled={err !== null || draft.categoryIds.length > MAX_CATEGORIES}
          onPress={() => onApply(draft)}
        />
        <Button
          variant="ghost"
          label={s.clear}
          onPress={() => {
            setDraft(clearFilters(draft));
            setMinText('');
            setMaxText('');
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing[3], paddingBottom: spacing[2] },
  row: { flexDirection: 'row', gap: spacing[2], flexWrap: 'wrap' },
  muted: { color: color.neutral[600] },
});
