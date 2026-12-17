// UI: M8 — chi tiết khách
import { formatPhoneVn, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { BookingCard } from '@/features/booking/BookingCard';
import { formatDayShort, toLocalDate } from '@/lib/datetime';
import { useBookings, useClients } from '@/data/store';
import { Card } from '@/ui/Card';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader } from '@/ui/Text';
import { spacing, text } from '@/ui/tokens';
import { clientsStrings as s } from './strings';

export function ClientDetailScreen({ id }: { id: string }) {
  const query = useBookings();
  const client = useClients().find((c) => c.id === id);
  if (!client) {
    return (
      <Screen back>
        <EmptyState text={s.notFound} />
      </Screen>
    );
  }
  return (
    <Screen
      back
      eyebrow={s.clientEyebrow}
      title={client.name}
      subtitle={formatPhoneVn(client.phone)}
    >
      {client.privateNote ? (
        <Card>
          <SectionHeader>{s.privateNote}</SectionHeader>
          <Body>{client.privateNote}</Body>
        </Card>
      ) : null}
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) => {
          const mine = bookings
            .filter((b) => b.clientId === client.id)
            .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
          const collected = mine.reduce((sum, b) => sum + b.paidVnd, 0);
          return (
            <>
              <Card>
                <Body muted>{s.totalCollected}</Body>
                <Text style={text.bigNumber} numberOfLines={1} adjustsFontSizeToFit>
                  {formatVnd(collected)}
                </Text>
              </Card>
              <View style={styles.section}>
                <SectionHeader>{s.history}</SectionHeader>
                {mine.length === 0 ? (
                  <EmptyState text={s.noSessions} />
                ) : (
                  mine.map((b) => (
                    <BookingCard
                      key={b.id}
                      booking={b}
                      caption={`${formatDayShort(toLocalDate(b.startsAt))} · ${b.packageName}`}
                      onPress={() => router.push(`/booking/${b.id}`)}
                    />
                  ))
                )}
              </View>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[3] },
});
