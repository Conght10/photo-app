import { useMemo, useState } from 'react';
import type { ProfileCatalog } from '@/data/public-profile-types';
import { Card } from '@/ui/Card';
import { FilterChips } from '@/ui/FilterChips';
import { SearchField } from '@/ui/SearchField';
import { Body, ErrorText, SectionHeader, Strong } from '@/ui/Text';
import { toggleRegion, type ProfileForm, type ProfileFormErrors } from './profile-form';
import { publicProfileStrings as s } from './strings';

type Props = {
  catalog: ProfileCatalog;
  form: ProfileForm;
  errors: ProfileFormErrors;
  onChange: (next: ProfileForm) => void;
};

const toggle = <T,>(list: readonly T[], v: T): T[] =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

/** Ba thẻ chọn từ danh mục: Thể loại (≤4), Khu vực (≤5 + chính), Phong cách (≤3). Không có ô nhập tự do (D3). */
export function ProfileChoicesCards({ catalog, form, errors, onChange }: Props) {
  const [query, setQuery] = useState('');
  const regionOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.regions
      .filter((r) => form.regionIds.includes(r.id) || q === '' || r.name.toLowerCase().includes(q))
      .map((r) => ({ value: String(r.id), label: r.name }));
  }, [catalog.regions, form.regionIds, query]);
  const selectedRegions = catalog.regions.filter((r) => form.regionIds.includes(r.id));
  return (
    <>
      <Card>
        <SectionHeader>{s.categoriesTitle}</SectionHeader>
        <Body muted>{s.categoriesHint}</Body>
        <FilterChips
          mode="multiple"
          accessibilityLabel={s.categoriesTitle}
          options={catalog.categories.map((c) => ({ value: String(c.id), label: c.name }))}
          value={form.categoryIds.map(String)}
          onChange={(next) => onChange({ ...form, categoryIds: next.map(Number) })}
        />
        {errors.categories ? <ErrorText>{errors.categories}</ErrorText> : null}
      </Card>
      <Card>
        <SectionHeader>{s.regionsTitle}</SectionHeader>
        <Body muted>{s.regionsHint}</Body>
        <SearchField label={s.regionSearch} value={query} onChangeText={setQuery} />
        <FilterChips
          mode="multiple"
          accessibilityLabel={s.regionsTitle}
          options={regionOptions}
          value={form.regionIds.map(String)}
          onChange={(next) => {
            const added = next.map(Number).find((id) => !form.regionIds.includes(id));
            const removed = form.regionIds.find((id) => !next.map(Number).includes(id));
            const id = added ?? removed;
            if (id !== undefined) onChange(toggleRegion(form, id));
          }}
        />
        {selectedRegions.length > 1 ? (
          <>
            <Strong>{s.regionPrimary}</Strong>
            <FilterChips
              accessibilityLabel={s.regionPrimary}
              options={selectedRegions.map((r) => ({ value: String(r.id), label: r.name }))}
              value={form.primaryRegionId === null ? [] : [String(form.primaryRegionId)]}
              onChange={([next]) => next && onChange({ ...form, primaryRegionId: Number(next) })}
            />
          </>
        ) : null}
        {errors.regions ? <ErrorText>{errors.regions}</ErrorText> : null}
      </Card>
      <Card>
        <SectionHeader>{s.stylesTitle}</SectionHeader>
        <Body muted>{s.stylesHint}</Body>
        <FilterChips
          mode="multiple"
          accessibilityLabel={s.stylesTitle}
          options={catalog.styles.map((t) => ({ value: t.slug, label: t.name }))}
          value={form.styleSlugs}
          onChange={(next) => {
            const changed = [...next, ...form.styleSlugs].find(
              (v) => next.includes(v) !== form.styleSlugs.includes(v),
            );
            if (changed) onChange({ ...form, styleSlugs: toggle(form.styleSlugs, changed) });
          }}
        />
        {errors.styles ? <ErrorText>{errors.styles}</ErrorText> : null}
      </Card>
    </>
  );
}
