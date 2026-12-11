// UI: M8 — danh sách khách
import { formatPhoneVn } from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ownerStore, useBookings, useClients } from '@/data/store';
import { Avatar } from '@/ui/Avatar';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { matchClient } from './match-client';
import { clientsStrings as s } from './strings';

import { Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
export function ClientsScreen() {
  const query = useBookings();
  const [term, setTerm] = useState('');
  const all = useClients();
  const clients = useMemo(() => all.filter((c) => matchClient(c, term)), [all, term]);

  return (
    <Screen inTabs onRefresh={ownerStore.poll}>
      <Title>{commonStrings.tabs.clients}</Title>
      <TextField label={s.search} value={term} onChangeText={setTerm} autoCorrect={false} />
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) =>
          clients.length === 0 ? (
            <EmptyState text={term ? s.noMatch : s.empty} />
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
