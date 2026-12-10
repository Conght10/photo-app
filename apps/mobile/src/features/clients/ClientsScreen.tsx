// UI: M8 — danh sách khách
import { formatPhoneVn } from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { mockClients } from '@/mocks/data';
import { useBookings } from '@/mocks/store';
import { ListRow } from '@/ui/ListRow';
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
  const clients = useMemo(() => mockClients.filter((c) => matchClient(c, term)), [term]);

  return (
    <Screen inTabs>
      <Title>{commonStrings.tabs.clients}</Title>
      <TextField label={s.search} value={term} onChangeText={setTerm} autoCorrect={false} />
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) =>
          clients.length === 0 ? (
            <EmptyState text={term ? s.noMatch : s.empty} />
          ) : (
            <View>
              {clients.map((c) => (
                <ListRow
                  key={c.id}
                  label={c.name}
                  value={`${formatPhoneVn(c.phone)} · ${s.sessions(bookings.filter((b) => b.clientId === c.id).length)}`}
                  onPress={() => router.push(`/client/${c.id}`)}
                />
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
