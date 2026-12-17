import { formatPhoneVn } from '@shotbook/shared';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { Body, ErrorText } from '@/ui/Text';
import { SearchField } from '@/ui/SearchField';
import { TextField } from '@/ui/TextField';
import { PlusIcon } from '@/ui/icons';
import { color, spacing, text } from '@/ui/tokens';
import type { ManualBookingValues } from './manual-booking-form';
import { bookingStrings as s } from './strings';

type ClientOption = { id: string; name: string; phone: string };
type Value = ManualBookingValues['client'];

/** Không đổ cả danh sách: vài khách đầu khi chưa gõ, nhiều hơn một chút khi đang tìm. */
const MAX_SUGGESTED = 3;
const MAX_MATCHES = 5;

/** M7 — chọn khách: đã chọn → một hàng gọn + "Đổi"; chưa chọn → ô tìm + vài gợi ý; hoặc tạo khách mới. */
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
    if (!q) return clients.slice(0, MAX_SUGGESTED);
    return clients
      .filter(
        (c) => c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.includes(digits)),
      )
      .slice(0, MAX_MATCHES);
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
      <SearchField label={s.clientSearch} value={query} onChangeText={setQuery} autoCorrect={false} />
      {matches.length === 0 ? <Body muted>{s.noMatch}</Body> : null}
      <ListGroup plain>
        {[
          ...matches.map((c) => (
            <ListRow
              key={c.id}
              label={c.name}
              value={formatPhoneVn(c.phone)}
              onPress={() => onChange({ kind: 'existing', id: c.id })}
            />
          )),
          <ListRow
            key="new"
            label={s.clientNew}
            leading={<PlusIcon size={20} color={color.ink} />}
            onPress={() => onChange({ kind: 'new', name: query.trim(), phone: '' })}
          />,
        ]}
      </ListGroup>
      {!query.trim() && clients.length > MAX_SUGGESTED ? <Text style={styles.more}>{s.clientMore}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </>
  );
}

const styles = StyleSheet.create({
  selected: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  texts: { flex: 1, gap: spacing[1] },
  name: text.rowPrimary,
  phone: { ...text.caption, ...text.numeric, fontWeight: text.caption.fontWeight },
  more: text.caption,
});
