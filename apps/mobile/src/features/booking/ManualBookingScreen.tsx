// UI: M7
import { addDays, epochToLocalDate, formatPhoneVn, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { DEFAULT_TZ, formatDayShort } from '@/lib/datetime';
import { mockAvailability, mockClients, mockPackages } from '@/mocks/data';
import { mockStore } from '@/mocks/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { ErrorText, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, spacing } from '@/ui/tokens';
import {
  isWithinAvailability,
  validateManualBooking,
  type FieldErrors,
  type ManualBookingValues,
} from './manual-booking-form';
import { bookingStrings as s } from './strings';

const DAYS_AHEAD = 30;

function clientIdOf(c: { kind: 'existing'; id: string } | { kind: 'new' }): string | null {
  return c.kind === 'existing' ? c.id : null;
}

export function ManualBookingScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const [values, setValues] = useState<ManualBookingValues>({
    client: null,
    packageId: mockPackages[0]?.id ?? null,
    customName: '',
    customPrice: '',
    date: today,
    time: '09:00',
    depositState: 'none',
    depositReceived: '',
  });
  const [query, setQuery] = useState('');
  const [newClient, setNewClient] = useState({ name: '', phone: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (patch: Partial<ManualBookingValues>) => setValues((v) => ({ ...v, ...patch }));

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mockClients.slice(0, 4);
    const digits = q.replace(/\D/g, '');
    return mockClients.filter(
      (c) => c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.includes(digits)),
    );
  }, [query]);

  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
  const selectedPkg = mockPackages.find((p) => p.id === values.packageId);
  const outsideHours =
    selectedPkg !== undefined &&
    !isWithinAvailability(values.date, values.time, selectedPkg.durationMin, mockAvailability);

  const save = () => {
    const effective: ManualBookingValues =
      values.client?.kind === 'new' ? { ...values, client: { kind: 'new', ...newClient } } : values;
    const result = validateManualBooking(effective, mockPackages);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const d = result.draft;
    const id = `m${Date.now().toString(36)}`.slice(0, 8);
    const client =
      d.client.kind === 'new'
        ? { id, name: d.client.name, phone: d.client.phone }
        : mockClients.find((c) => c.id === clientIdOf(d.client));
    if (!client) return;
    mockStore.addBooking({
      id,
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      packageName: d.packageName,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      location: null,
      note: null,
      totalVnd: d.totalVnd,
      depositVnd: d.depositVnd,
      paidVnd: d.paidVnd,
      depositCode: 'SBMANUAL',
      publicToken: `manual${id}`.padEnd(32, '0'),
      status: d.paidVnd > 0 ? 'confirmed' : 'awaiting_deposit',
      holdExpiresAt: null,
      claimedPaidAt: null,
    });
    router.back();
  };

  return (
    <Screen footer={<Button label={s.saveBooking} onPress={save} />}>
      <SectionHeader>{s.client}</SectionHeader>
      <TextField label={s.clientSearch} value={query} onChangeText={setQuery} autoCorrect={false} />
      <Choice
        label={s.client}
        value={
          values.client?.kind === 'existing'
            ? values.client.id
            : values.client?.kind === 'new'
              ? 'new'
              : null
        }
        options={[
          ...matches.map((c) => ({ value: c.id, label: `${c.name} · ${formatPhoneVn(c.phone)}` })),
          { value: 'new', label: `＋ ${s.clientNew}` },
        ]}
        onChange={(id) =>
          set({
            client: id === 'new' ? { kind: 'new', name: '', phone: '' } : { kind: 'existing', id },
          })
        }
      />
      {values.client?.kind === 'new' ? (
        <>
          <TextField
            label={s.clientName}
            value={newClient.name}
            onChangeText={(name) => setNewClient((c) => ({ ...c, name }))}
          />
          <TextField
            label={s.clientPhone}
            value={newClient.phone}
            onChangeText={(phone) => setNewClient((c) => ({ ...c, phone }))}
            keyboardType="phone-pad"
          />
        </>
      ) : null}
      {errors.client ? <ErrorText>{errors.client}</ErrorText> : null}

      <SectionHeader>{s.package}</SectionHeader>
      <Choice
        label={s.package}
        value={values.packageId}
        options={[
          ...mockPackages.map((p) => ({
            value: p.id,
            label: `${p.name} · ${formatVnd(p.priceVnd)}`,
          })),
          { value: 'custom', label: s.customPackage },
        ]}
        onChange={(packageId) => set({ packageId })}
      />
      {values.packageId === 'custom' ? (
        <>
          <TextField
            label={s.customName}
            value={values.customName}
            onChangeText={(customName) => set({ customName })}
          />
          <TextField
            label={s.customPrice}
            value={values.customPrice}
            onChangeText={(customPrice) => set({ customPrice })}
            keyboardType="number-pad"
            error={errors.customPrice ?? null}
          />
        </>
      ) : null}
      {errors.package ? <ErrorText>{errors.package}</ErrorText> : null}

      <SectionHeader>{s.date}</SectionHeader>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.days}
      >
        <Choice
          label={s.date}
          value={values.date}
          options={days.map((d) => ({ value: d, label: formatDayShort(d) }))}
          onChange={(date) => set({ date })}
        />
      </ScrollView>
      <TextField
        label={s.time}
        value={values.time}
        onChangeText={(time) => set({ time })}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={errors.time ?? null}
      />
      {outsideHours ? <Banner text={s.outsideHours} /> : null}

      <SectionHeader>{s.depositState}</SectionHeader>
      <Choice
        label={s.depositState}
        value={values.depositState}
        options={[
          { value: 'none', label: s.depositNone },
          { value: 'paid', label: s.depositPaid },
        ]}
        onChange={(depositState) => set({ depositState })}
      />
      {values.depositState === 'paid' ? (
        <TextField
          label={s.depositReceived}
          value={values.depositReceived}
          onChangeText={(depositReceived) => set({ depositReceived })}
          keyboardType="number-pad"
          error={errors.depositReceived ?? null}
        />
      ) : null}
      <View style={styles.spacer} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  days: { paddingVertical: spacing[1] },
  spacer: { height: spacing[4], backgroundColor: color.neutral[50] },
});
