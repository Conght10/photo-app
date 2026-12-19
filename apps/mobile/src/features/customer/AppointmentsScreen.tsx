// UI: K7 — danh sách lịch hẹn (T1). Tự làm mới mỗi 30 giây khi đang mở.
import { router } from 'expo-router';
import { useState } from 'react';
import { customerRepo } from '@/data/customer-repository';
import type { CustomerBookingPage, CustomerBookingScope } from '@/data/customer-types';
import type { QueryState } from '@/lib/query-state';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { CalendarCheckIcon } from '@/ui/icons';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { color } from '@/ui/tokens';
import { AppointmentCard } from './AppointmentCard';
import { SignedOutState } from './SignedOutState';
import { customerScreenStrings } from './strings';
import { useCustomerAccess } from './use-customer-access';
import { useCustomerQuery } from './use-customer-query';

const s = customerScreenStrings.appointments;
const REFRESH_MS = 30_000;

export function AppointmentsScreen() {
  const { out, me } = useCustomerAccess();
  const signedIn = !out && me !== null;
  const [scope, setScope] = useState<CustomerBookingScope>('upcoming');
  const query = useCustomerQuery(() => customerRepo().listBookings({ scope }), [scope, signedIn], {
    enabled: signedIn,
    everyMs: REFRESH_MS,
  });
  const state: QueryState<CustomerBookingPage> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };

  return (
    <Screen
      inTabs
      eyebrow={s.eyebrow}
      title={s.title}
      {...(signedIn ? { onRefresh: async () => query.reload() } : {})}
    >
      {signedIn ? (
        <>
          <SegmentedControl
            accessibilityLabel={s.segmentA11y}
            value={scope}
            onChange={setScope}
            options={[
              { value: 'upcoming', label: s.upcoming },
              { value: 'past', label: s.past },
            ]}
          />
          <QueryView
            state={state}
            onRetry={query.reload}
            isEmpty={(p) => p.items.length === 0}
            empty={
              scope === 'upcoming' ? (
                <EmptyState
                  icon={<CalendarCheckIcon size={32} color={color.neutral[600]} />}
                  text={s.emptyUpcoming}
                  action={<Button label={s.explore} onPress={() => router.navigate('/discover')} />}
                />
              ) : (
                <EmptyState
                  icon={<CalendarCheckIcon size={32} color={color.neutral[600]} />}
                  text={s.emptyPast}
                />
              )
            }
          >
            {(page) => (
              <>
                {page.items.map((item) => (
                  <AppointmentCard
                    key={item.bookingId}
                    item={item}
                    onPress={() => router.push(`/appointments/${item.bookingId}`)}
                  />
                ))}
              </>
            )}
          </QueryView>
        </>
      ) : (
        <SignedOutState
          text={s.signedOut}
          reason="appointments"
          returnTo="/appointments"
          icon={<CalendarCheckIcon size={32} color={color.neutral[600]} />}
        />
      )}
    </Screen>
  );
}
