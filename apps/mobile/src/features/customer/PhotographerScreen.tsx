// UI: K2 — trang thợ (T9). Chỉ đọc; vào đặt lịch (K3) qua PriceBar.
import { router } from 'expo-router';
import { useContext, useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { PhotographerPage } from '@/data/customer-types';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { appUrl } from '@/lib/env';
import type { QueryState } from '@/lib/query-state';
import { formatHoldTime } from '@/lib/datetime';
import { Avatar } from '@/ui/Avatar';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { CoverHero } from '@/ui/CoverHero';
import { OverlaySheet } from '@/ui/OverlaySheet';
import { PhotoButton } from '@/ui/PhotoButton';
import { PriceBar } from '@/ui/PriceBar';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { RatingSummary } from '@/ui/RatingSummary';
import { BOTTOM_BAR_SUMMARY_CLEARANCE } from '@/ui/BottomBar';
import { Tag } from '@/ui/Tag';
import { VerifiedBadge } from '@/ui/VerifiedBadge';
import { backdrop, color, spacing, text } from '@/ui/tokens';
import { Collapse } from './Collapse';
import { PackagesSection } from './PackagesSection';
import { ReviewsSection } from './ReviewsSection';
import { useReportSheet } from './ReportSheet';
import { socialStrings } from './social-strings';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';
import { useSaveToggle } from './use-save-toggle';

const s = customerScreenStrings.profile;

/** Khu vực hiện tối đa 2, thêm "+n" (K2 #3). */
export function areaLabel(regions: PhotographerPage['regions']): string | null {
  if (regions.length === 0) return null;
  const names = regions
    .slice(0, 2)
    .map((r) => r.name)
    .join(' · ');
  return regions.length > 2 ? `${names} ${s.moreAreas(regions.length - 2)}` : names;
}

export function PhotographerScreen({ slug }: { slug: string }) {
  const query = useCustomerQuery(() => customerRepo().getPhotographerPage(slug), [slug]);
  const state: QueryState<PhotographerPage> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/discover'));

  if (query.status === 'error' && query.error === 'NOT_FOUND') {
    return (
      <View style={styles.root}>
        <View style={styles.center}>
          <EmptyState
            text={s.gone}
            action={<Button label={s.goDiscover} onPress={() => router.replace('/discover')} />}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.root}>
      <QueryView state={state} onRetry={query.reload}>
        {(page) => <PageBody page={page} onBack={leave} />}
      </QueryView>
    </View>
  );
}

function PageBody({ page, onBack }: { page: PhotographerPage; onBack: () => void }) {
  const only = page.packages.length === 1 ? page.packages[0] : undefined;
  const [selectedId, setSelectedId] = useState<string | null>(only?.id ?? null);
  const [bioOpen, setBioOpen] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const packagesY = useRef(0);
  // Context (không phải hook) để không vỡ khi chưa có SafeAreaProvider (test).
  const topInset = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const selected = page.packages.find((p) => p.id === selectedId);
  const { saved, toggle } = useSaveToggle(page.slug, page.saved ?? false);
  const report = useReportSheet(`/p/${page.slug}`, page.displayName);
  const area = areaLabel(page.regions);
  const cheapest = page.packages.reduce<number | null>(
    (min, p) => (min === null || p.priceVnd < min ? p.priceVnd : min),
    null,
  );
  const share = () =>
    void Share.share({ message: `${appUrl()}/${page.slug}` }).catch(() => undefined);
  const showBar = !page.isSelf && page.packages.length > 0;
  const book = () =>
    router.push(`/book/${page.slug}?package=${encodeURIComponent(selected?.id ?? '')}`);

  return (
    <>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingBottom: showBar ? BOTTOM_BAR_SUMMARY_CLEARANCE : spacing[8],
        }}
      >
        <CoverHero
          {...(page.coverUrl ? { source: { uri: page.coverUrl } } : {})}
          accessibilityLabel={s.coverA11y(page.displayName)}
          topInset={topInset}
        >
          <PhotoButton action="back" accessibilityLabel={s.back} onPress={onBack} />
          <View style={styles.heroActions}>
            {page.isSelf ? null : (
              <PhotoButton
                action="favorite"
                selected={saved}
                accessibilityLabel={saved ? socialStrings.save.unsave : socialStrings.save.save}
                onPress={toggle}
              />
            )}
            <PhotoButton action="share" accessibilityLabel={s.shareA11y} onPress={share} />
          </View>
        </CoverHero>
        <OverlaySheet>
          {page.isSelf ? <Banner tone="info" text={s.selfBanner} /> : null}
          <View style={styles.identity}>
            <Avatar name={page.displayName} size={56} />
            <View style={styles.identityText}>
              <Text style={text.eyebrow}>{area ? s.eyebrowArea(area) : s.eyebrow}</Text>
              <Text accessibilityRole="header" style={text.titlePushed}>
                {page.displayName}
              </Text>
            </View>
          </View>
          <View style={styles.trust}>
            <RatingSummary score={page.rating.score} count={page.rating.count} />
            {page.verified ? <VerifiedBadge /> : null}
          </View>
          {page.tagline ? <Text style={text.body}>{page.tagline}</Text> : null}
          {page.bio ? (
            <View style={styles.bio}>
              <Text numberOfLines={bioOpen ? undefined : 4} style={[text.body, styles.muted]}>
                {page.bio}
              </Text>
              <Button
                variant="ghost"
                compact
                label={bioOpen ? s.lessBio : s.moreBio}
                onPress={() => setBioOpen((v) => !v)}
              />
            </View>
          ) : null}
          {page.styles.length > 0 ? (
            <View style={styles.tags}>
              {page.styles.map((t) => (
                <Tag key={t.slug} label={t.name} />
              ))}
            </View>
          ) : null}
          <View style={styles.how}>
            {page.minNoticeHours !== null ? <Tag label={s.notice(page.minNoticeHours)} /> : null}
            {page.holdHours !== null ? (
              <Tag label={s.hold(formatHoldTime(page.holdHours))} />
            ) : null}
            {page.packages.some((p) => p.depositVnd > 0) ? <Tag label={s.vietqr} /> : null}
          </View>
          {page.sampleCount > 0 ? (
            <Button
              variant="secondary"
              label={s.viewMedia(page.sampleCount)}
              onPress={() => router.push(`/media/${page.slug}`)}
            />
          ) : null}
          <View
            onLayout={(e) => (packagesY.current = e.nativeEvent.layout.y)}
            style={styles.section}
          >
            <Text style={text.cardTitle}>{s.packagesTitle}</Text>
            {page.packages.length === 0 ? (
              <EmptyState text={s.noPackages} icon={null} />
            ) : (
              <PackagesSection
                packages={page.packages}
                selectedId={selectedId}
                onSelect={setSelectedId}
                selectable={!page.isSelf}
              />
            )}
          </View>
          <View style={styles.section}>
            <ReviewsSection slug={page.slug} name={page.displayName} />
          </View>
          <Collapse title={s.cancelTitle}>
            <Text style={[text.body, styles.muted]}>
              {page.cancelPolicy ?? s.cancelFallback(page.displayName)}
            </Text>
          </Collapse>
          {page.isSelf ? null : (
            <Button
              variant="ghost"
              compact
              label={customerScreenStrings.detail.reportProfile}
              onPress={() => report.ask({ type: 'photographer', slug: page.slug })}
            />
          )}
        </OverlaySheet>
      </ScrollView>
      {report.element}
      {showBar ? (
        selected ? (
          <PriceBar amountVnd={selected.priceVnd} actionLabel={s.book} onAction={book} />
        ) : (
          <PriceBar
            amountVnd={cheapest}
            actionLabel={s.pickPackage}
            onAction={() =>
              scroll.current?.scrollTo({ y: Math.max(0, packagesY.current - 80), animated: true })
            }
          />
        )
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: backdrop.cream.solid },
  center: { flex: 1, justifyContent: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  heroActions: { flexDirection: 'row', gap: spacing[2] },
  identityText: { flex: 1, gap: 4 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' },
  bio: { gap: spacing[1] },
  muted: { color: color.neutral[600] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  how: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  section: { gap: spacing[3] },
});
