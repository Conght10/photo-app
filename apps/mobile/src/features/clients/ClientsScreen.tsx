// UI: M8 — danh sách khách
import { formatPhoneVn } from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ownerStore, useBookings, useClients } from '@/data/store';
import { Avatar } from '@/ui/Avatar';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SearchField } from '@/ui/SearchField';
import { Button } from '@/ui/Button';
import { commonStrings } from '@/ui/strings';
import { matchClient } from './match-client';
import { clientsStrings as s } from './strings';

export function ClientsScreen() {
  const query = useBookings();
  const [term, setTerm] = useState('');
  const all = useClients();
  const clients = useMemo(() => all.filter((c) => matchClient(c, term)), [all, term]);

  return (
    <Screen
      inTabs
      onRefresh={ownerStore.poll}
      {...(all.length > 0 ? { eyebrow: s.count(all.length) } : {})}
      title={commonStrings.tabs.clients}
    >
      <SearchField label={s.search} value={term} onChangeText={setTerm} autoCorrect={false} />
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) =>
          clients.length === 0 ? (
            <EmptyState
              text={term ? s.noMatch : s.empty}
              action={!term ? <Button compact label={s.createBooking} onPress={() => router.push('/booking/new')} /> : undefined}
            />
          ) : (
            <ListGroup>
              {clients.map((c) => (
                <ListRow
                  key={c.id}
                  leading={<Avatar name={c.name} />}
                  label={c.name}
                  value={`${formatPhoneVn(c.phone)} · ${s.sessions(bookings.filter((b) => b.clientId === c.id).length)}`}
                  onPress={() => router.push(`/client/${c.id}`)}
                />
              ))}
            </ListGroup>
          )
        }
      </QueryView>
    </Screen>
  );
}
