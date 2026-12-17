// UI: M8 — chi tiết khách (T2)
import { formatPhoneVn, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
import { callPhone, openZalo } from '@/features/booking/contact';
import { formatDayShort, formatTime, toLocalDate, weekdayShort } from '@/lib/datetime';
import { useBookings, useClients } from '@/data/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ContactButton, contactRowStyle } from '@/ui/ContactButton';
import { ChatIcon, PhoneIcon } from '@/ui/icons';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader } from '@/ui/Text';
import { spacing, text } from '@/ui/tokens';
import { clientDetailStrings as s } from './detail-strings';

export function ClientDetailScreen({ id }: { id: string }) {
  const query = useBookings();
  const client = useClients().find((c) => c.id === id);
  if (!client) {
    return (
      <Screen back>
        <EmptyState
          text={s.notFound}
          action={
            <Button
              compact
              variant="secondary"
              label={s.backToList}
              onPress={() => router.replace('/clients')}
            />
          }
        />
      </Screen>
    );
  }
  return (
    <Screen back eyebrow={s.eyebrow} title={client.name} subtitle={formatPhoneVn(client.phone)}>
      <View style={styles.contactRow}>
        <ContactButton
          icon={PhoneIcon}
          label={s.call}
          accessibilityLabel={s.callA11y(client.name)}
          onPress={() => callPhone(client.phone)}
        />
        <ContactButton
          icon={ChatIcon}
          label={s.zalo}
          accessibilityLabel={s.zaloA11y(client.name)}
          onPress={() => openZalo(client.phone)}
        />
      </View>
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) => {
          const mine = bookings
            .filter((b) => b.clientId === client.id)
            .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
          // Tiền đã thu = paidVnd (thợ đã xác nhận), không phải tổng giá gói.
          const collected = mine.reduce((sum, b) => sum + b.paidVnd, 0);
          return (
            <>
              <Card>
                <Body muted>{s.totalCollected}</Body>
                <Text style={text.keyNumber} numberOfLines={1} adjustsFontSizeToFit>
                  {formatVnd(collected)}
                </Text>
              </Card>
              <View style={styles.group}>
                <SectionHeader>{s.history}</SectionHeader>
                {mine.length === 0 ? (
                  <EmptyState text={s.noSessions} />
                ) : (
                  <Card style={styles.rows}>
                    {mine.map((b, i) => {
                      const day = toLocalDate(b.startsAt);
                      return (
                        <ScheduleRow
                          key={b.id}
                          booking={b}
                          last={i === mine.length - 1}
                          timeLabel={formatDayShort(day).split(' ')[1] ?? ''}
                          caption={`${weekdayShort(day)} ${formatTime(b.startsAt)} · ${b.packageName}`}
                          onPress={() => router.push(`/booking/${b.id}`)}
                        />
                      );
                    })}
                  </Card>
                )}
              </View>
            </>
          );
        }}
      </QueryView>
      {client.privateNote ? (
        <Card>
          <SectionHeader>{s.privateNote}</SectionHeader>
          <Body>{client.privateNote}</Body>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  contactRow: contactRowStyle,
  group: { gap: spacing[2] },
  rows: { gap: 0 },
});
