// UI: K3 — đặt lịch (T10). Giữ lịch qua customerRepo().createBooking; chưa đăng nhập → K4 rồi quay lại đây.
import {
  addDays,
  epochToLocalDate,
  formatPhoneVn,
  formatVnd,
  type LocalDate,
} from '@shotbook/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/data/auth';
import { useCustomerMe } from '@/data/customer-me-store';
import { customerRepo } from '@/data/customer-repository';
import type { PhotographerPage } from '@/data/customer-types';
import { formatDuration, formatWhen } from '@/lib/datetime';
import { persistedBookingDraft } from '@/lib/booking-draft-storage';
import { bookingDraftStore } from '@/lib/sign-in-gate';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { PriceBar } from '@/ui/PriceBar';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SummaryRow } from '@/ui/SummaryRow';
import { SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { BOTTOM_BAR_SUMMARY_CLEARANCE } from '@/ui/BottomBar';
import { customerStrings } from '@/ui/customer-strings';
import type { QueryState } from '@/lib/query-state';
import { BookingMoney } from './BookingMoney';
import { BookingSchedule, DAYS_SHOWN } from './BookingSchedule';
import { PackagePicker } from './PackagePicker';
import { ContactSheet, type ContactValue } from './ContactSheet';
import {
  checkContact,
  emptyDraft,
  missingStep,
  needsApproval,
  type BookingDraft,
} from './booking-form';
import { customerScreenStrings } from './strings';
import { useBookingHold } from './use-booking-hold';
import { useCustomerQuery } from './use-customer-query';

const s = customerScreenStrings.booking;

export function BookingScreen({ slug, packageId }: { slug: string; packageId: string | null }) {
  const page = useCustomerQuery(() => customerRepo().getPhotographerPage(slug), [slug]);
  const leave = () => router.replace(`/p/${slug}`);
  if (page.status === 'error' && page.error === 'NOT_FOUND') {
    return (
      <Screen back>
        <EmptyState text={s.unavailable} action={<Button label={s.toProfile} onPress={leave} />} />
      </Screen>
    );
  }
  const state: QueryState<PhotographerPage> =
    page.status === 'success' ? { status: 'success', data: page.data } : { status: page.status };
  return (
    <QueryView state={state} onRetry={page.reload}>
      {(data) =>
        data.isSelf ? (
          <Screen back>
            <EmptyState
              text={s.selfBooking}
              action={<Button label={s.toProfile} onPress={leave} />}
            />
          </Screen>
        ) : (
          <BookingForm page={data} initialPackageId={packageId} />
        )
      }
    </QueryView>
  );
}

function BookingForm({
  page,
  initialPackageId,
}: {
  page: PhotographerPage;
  initialPackageId: string | null;
}) {
  const toast = useToast();
  const session = useAuth();
  const signedIn = session.status === 'signedIn';
  const meState = useCustomerMe(signedIn);
  const me = meState.me;
  const [draft, setDraft] = useState<BookingDraft>(() => {
    const saved = bookingDraftStore.get();
    if (saved && saved.slug === page.slug) return saved;
    const first = page.packages.find((p) => p.id === initialPackageId) ?? page.packages[0];
    return emptyDraft(page.slug, first?.id ?? null);
  });
  // Nháp giữ qua lần tắt app (chỉ gói + giờ): nạp một lần nếu khách chưa chạm gì.
  const touched = useRef(false);
  useEffect(() => {
    if (bookingDraftStore.get()?.slug === page.slug) return;
    let live = true;
    void bookingDraftStore.restore(page.slug).then((saved) => {
      if (!live || !saved || touched.current) return;
      if (saved.packageId && !page.packages.some((p) => p.id === saved.packageId)) return;
      setDraft((d) => ({ ...d, packageId: saved.packageId ?? d.packageId, date: saved.date, startsAt: saved.startsAt }));
    });
    return () => {
      live = false;
    };
  }, [page.slug, page.packages]);
  const [rangeOffset, setRangeOffset] = useState(0);
  const [contactOpen, setContactOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(draft.note !== '');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [pickPackage, setPickPackage] = useState(false);
  const update = (patch: Partial<BookingDraft>) => {
    touched.current = true;
    resetRequest(); // đổi lựa chọn → lần bấm mới là một yêu cầu mới
    setDraft((d) => ({ ...d, ...patch }));
  };

  const pkg = page.packages.find((p) => p.id === draft.packageId);
  const { slug: draftSlug, packageId: draftPackage, date: draftDate, startsAt: draftStart } = draft;
  useEffect(() => {
    // Chỉ gói + giờ (không liên hệ) → giữ qua lần tắt app; chọn giờ xong mới ghi.
    if (draftStart)
      void persistedBookingDraft.save({ ...emptyDraft(draftSlug, draftPackage), date: draftDate, startsAt: draftStart });
  }, [draftSlug, draftPackage, draftDate, draftStart]);
  const tz = page.timezone;
  const from: LocalDate = addDays(epochToLocalDate(Date.now(), tz), rangeOffset);
  const slots = useCustomerQuery(
    () =>
      customerRepo().getSlots({
        slug: page.slug,
        packageId: draft.packageId ?? '',
        from,
        to: addDays(from, DAYS_SHOWN - 1),
      }),
    [page.slug, draft.packageId, from],
    { enabled: pkg !== undefined },
  );

  const contact: ContactValue = {
    name: draft.name || me?.displayName || '',
    phone: draft.phone || me?.phone || '',
    zalo: draft.zalo,
  };
  const contactCheck = checkContact(contact);
  const missing = missingStep(draft, contactCheck.ok);
  const trust = me?.trust.level ?? null;
  const dirty = draft.startsAt !== null || draft.note !== '' || draft.location !== '';

  const back = () => (dirty ? setLeaveOpen(true) : router.back());
  const changePackage = (id: string) => {
    const next = page.packages.find((p) => p.id === id);
    const sameLength = next && pkg && next.durationMin === pkg.durationMin;
    update({ packageId: id, ...(sameLength ? {} : { startsAt: null }) });
    setPickPackage(false);
    if (!sameLength && draft.startsAt) toast.show(s.packageChanged);
  };

  const { busy, failure, hold, resetRequest } = useBookingHold({
    page,
    pkg,
    draft,
    contact,
    contactCheck,
    signedIn,
    meStatus: meState.status,
    me,
    trust,
    clearSlot: () => update({ startsAt: null }),
  });

  if (!pkg) {
    return (
      <Screen back>
        <EmptyState text={s.unavailable} action={<Button label={s.toProfile} onPress={back} />} />
      </Screen>
    );
  }
  const slotsData = slots.status === 'success' ? slots.data : null;
  const end = draft.startsAt
    ? new Date(Date.parse(draft.startsAt) + pkg.durationMin * 60_000).toISOString()
    : null;
  const summary = missing
    ? missing === 'time'
      ? s.needTime
      : s.needPhone
    : s.summary(formatWhen(draft.startsAt ?? '', end), pkg.name);
  const free = pkg.depositVnd === 0;

  return (
    <Screen
      back={back}
      eyebrow={page.displayName.toUpperCase()}
      title={s.title}
      bottomBarClearance={BOTTOM_BAR_SUMMARY_CLEARANCE}
      bottomBar={
        <PriceBar
          label={customerStrings.priceBar.deposit}
          amountVnd={free ? null : pkg.depositVnd}
          summary={summary}
          actionLabel={free ? s.sendRequest : s.hold}
          onAction={() => void hold()}
          loading={busy}
          disabled={missing !== null && signedIn}
        />
      }
    >
      <SummaryRow
        label={pkg.name}
        value={`${formatDuration(pkg.durationMin)} · ${formatVnd(pkg.priceVnd)}`}
        numeric
        {...(page.packages.length > 1
          ? { actionLabel: s.change, onAction: () => setPickPackage(true) }
          : {})}
      />
      {slots.status === 'error' ? (
        <Banner
          tone="danger"
          text={customerScreenStrings.generic.loadError}
          onPress={slots.reload}
        />
      ) : slotsData ? (
        <BookingSchedule
          from={from}
          slots={slotsData}
          date={draft.date}
          startsAt={draft.startsAt}
          timeZone={tz}
          onDate={(d) => update({ date: d, startsAt: null })}
          onTime={(iso) => update({ startsAt: iso })}
          onNextRange={() => setRangeOffset((n) => n + DAYS_SHOWN)}
        />
      ) : null}
      {failure ? (
        <Banner
          tone="danger"
          text={failure.message}
          {...(failure.action?.kind === 'existing'
            ? {
                onPress: () =>
                  router.push(
                    `/appointments/${(failure.action as { bookingId: string }).bookingId}`,
                  ),
              }
            : {})}
        />
      ) : null}
      <SectionHeader>{s.contactTitle}</SectionHeader>
      <SummaryRow
        label={contactCheck.ok ? contactCheck.value.name : s.contactEmpty}
        value={contactCheck.ok ? formatPhoneVn(contactCheck.value.phone) : ''}
        numeric
        actionLabel={s.contactEdit}
        onAction={() => setContactOpen(true)}
      />
      <TextField
        label={s.location}
        value={draft.location}
        onChangeText={(v) => update({ location: v })}
        hint={s.locationHint}
      />
      {noteOpen ? (
        <TextField
          label={s.note}
          value={draft.note}
          onChangeText={(v) => update({ note: v })}
          multiline
        />
      ) : (
        <Button variant="ghost" compact label={s.addNote} onPress={() => setNoteOpen(true)} />
      )}
      <BookingMoney
        pkg={pkg}
        holdHours={page.holdHours}
        needsApproval={needsApproval(trust)}
        photographerName={page.displayName}
      />
      <ContactSheet
        key={String(contactOpen)}
        visible={contactOpen}
        initial={contact}
        canSaveToAccount={signedIn && me !== null && !me.phone}
        onClose={() => setContactOpen(false)}
        onSave={(v) => {
          update({ name: v.name, phone: v.phone, zalo: v.zalo });
          setContactOpen(false);
        }}
      />
      <PackagePicker
        visible={pickPackage}
        page={page}
        selectedId={pkg.id}
        onPick={changePackage}
        onClose={() => setPickPackage(false)}
      />
      <ConfirmDialog
        visible={leaveOpen}
        title={s.leaveTitle}
        body={s.leaveBody}
        confirmLabel={s.leaveYes}
        cancelLabel={s.leaveStay}
        tone="danger"
        onConfirm={() => {
          bookingDraftStore.clear();
          setLeaveOpen(false);
          router.back();
        }}
        onCancel={() => setLeaveOpen(false)}
      />
    </Screen>
  );
}
