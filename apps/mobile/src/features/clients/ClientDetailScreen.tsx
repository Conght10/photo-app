// UI: M8 — chi tiết khách
import { formatPhoneVn, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { BookingCard } from '@/features/booking/BookingCard';
import { formatDayShort, toLocalDate } from '@/lib/datetime';
import { mockClients } from '@/mocks/data';
import { useBookings } from '@/mocks/store';
import { Card } from '@/ui/Card';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader, Strong, Title } from '@/ui/Text';
import { clientsStrings as s } from './strings';

export function ClientDetailScreen({ id }: { id: string }) {
  const query = useBookings();
  const client = mockClients.find((c) => c.id === id);
  if (!client) {
    return (
      <Screen>
        <EmptyState text={s.notFound} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{client.name}</Title>
      <Body muted>{formatPhoneVn(client.phone)}</Body>
      {client.privateNote ? (
        <Card>
          <Body muted>{s.privateNote}</Body>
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
                <Strong>{formatVnd(collected)}</Strong>
              </Card>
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
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
