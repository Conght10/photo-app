import { formatPhoneVn } from '@shotbook/shared';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { Body, ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
import type { ManualBookingValues } from './manual-booking-form';
import { bookingStrings as s } from './strings';

type ClientOption = { id: string; name: string; phone: string };
type Value = ManualBookingValues['client'];

const MAX_MATCHES = 4;

/** M7 — chọn khách: đã chọn → một hàng gọn + "Đổi"; chưa chọn → tìm + danh sách; hoặc tạo khách mới. */
export function ClientPicker({
  clients,
  value,
  onChange,
  error,
}: {
  clients: readonly ClientOption[];
  value: Value;
  onChange: (value: Value) => void;
  error?: string | undefined;
}) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const list = q
      ? clients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.includes(digits)),
        )
      : clients;
    return list.slice(0, MAX_MATCHES);
  }, [clients, query]);

  if (value?.kind === 'existing') {
    const c = clients.find((x) => x.id === value.id);
    if (c)
      return (
        <View style={styles.selected}>
          <Avatar name={c.name} />
          <View style={styles.texts}>
            <Text style={styles.name}>{c.name}</Text>
            <Text style={styles.phone}>{formatPhoneVn(c.phone)}</Text>
          </View>
          <Button compact variant="ghost" label={s.change} onPress={() => onChange(null)} />
        </View>
      );
  }

  if (value?.kind === 'new')
    return (
      <>
        <TextField
          label={s.clientName}
          value={value.name}
          onChangeText={(name) => onChange({ ...value, name })}
          autoFocus
        />
        <TextField
          label={s.clientPhone}
          value={value.phone}
          onChangeText={(phone) => onChange({ ...value, phone })}
          keyboardType="phone-pad"
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button compact variant="ghost" label={s.pickExisting} onPress={() => onChange(null)} />
      </>
    );

  return (
    <>
      <TextField label={s.clientSearch} value={query} onChangeText={setQuery} autoCorrect={false} />
      {matches.length === 0 ? <Body muted>{s.noMatch}</Body> : null}
      <ListGroup>
        {[
          ...matches.map((c) => (
            <ListRow
              key={c.id}
              label={c.name}
              value={formatPhoneVn(c.phone)}
              leading={<Avatar name={c.name} size={32} />}
              onPress={() => onChange({ kind: 'existing', id: c.id })}
            />
          )),
          <ListRow
            key="new"
            label={`＋ ${s.clientNew}`}
            onPress={() => onChange({ kind: 'new', name: query.trim(), phone: '' })}
          />,
        ]}
      </ListGroup>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </>
  );
}

const styles = StyleSheet.create({
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    paddingRight: spacing[1],
    borderRadius: radius.card,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  texts: { flex: 1, gap: 2 },
  name: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  phone: {
    ...fonts.regular,
    fontSize: fontSize.sm,
    color: color.neutral[600],
    fontVariant: ['tabular-nums'],
  },
});
