// UI: K8 — chi tiết lịch hẹn (T2). Không có nút huỷ (A4): khách liên hệ thợ. Không nói "đã thanh toán" (ADR-006).
import { formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { Text } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { CustomerBooking } from '@/data/customer-types';
import { callPhone, openZalo } from '@/features/booking/contact';
import { formatMoment, formatWhen } from '@/lib/datetime';
import type { QueryState } from '@/lib/query-state';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ContactButton, contactRowStyle } from '@/ui/ContactButton';
import { EmptyState } from '@/ui/EmptyState';
import { ChatIcon, PhoneIcon } from '@/ui/icons';
import { InclusionGrid } from '@/ui/InclusionGrid';
import { MoneyRow } from '@/ui/MoneyRow';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { StatusChip } from '@/ui/StatusChip';
import { SectionHeader } from '@/ui/Text';
import { color, text } from '@/ui/tokens';
import { View } from 'react-native';
import { Collapse } from './Collapse';
import { eventText, hasContact, todoFor } from './detail-view';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';

const s = customerScreenStrings.detail;
const REFRESH_MS = 30_000;

export function AppointmentDetailScreen({ id }: { id: string }) {
  const query = useCustomerQuery(() => customerRepo().getBooking(id), [id], {
    everyMs: REFRESH_MS,
  });
  if (query.status === 'error' && query.error === 'NOT_FOUND') {
    return (
      <Screen back={() => router.replace('/appointments')}>
        <EmptyState
          text={s.notFound}
          action={<Button label={s.toList} onPress={() => router.replace('/appointments')} />}
        />
      </Screen>
    );
  }
  const state: QueryState<CustomerBooking> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  return (
    <QueryView state={state} onRetry={query.reload}>
      {(b) => <Detail b={b} />}
    </QueryView>
  );
}

function Detail({ b }: { b: CustomerBooking }) {
  const todo = todoFor(b);
  const name = b.photographer.displayName;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/appointments'));
  return (
    <Screen
      back={back}
      eyebrow={s.eyebrow(b.code)}
      title={name}
      headerExtra={
        <StatusChip status={b.status} claimed={b.clientClaimedPaid} audience="customer" />
      }
      {...(todo.action === 'pay'
        ? {
            bottomBar: (
              <BottomBar>
                <Button
                  size="lg"
                  label={s.pay}
                  onPress={() => router.push(`/pay/${b.bookingId}`)}
                />
              </BottomBar>
            ),
          }
        : {})}
    >
      <Card variant={todo.warm ? 'claimed' : 'default'}>
        <SectionHeader>{s.todoTitle}</SectionHeader>
        <Text style={text.body}>{todo.text}</Text>
      </Card>
      <Card>
        <SectionHeader>{s.shootTitle}</SectionHeader>
        <Text style={[text.rowPrimary, text.numeric]}>{formatWhen(b.startsAt, b.endsAt)}</Text>
        <Text style={text.body}>{b.packageName}</Text>
        <InclusionGrid includes={b.includes} />
        {b.location ? <Text style={text.secondary}>{`${s.location}: ${b.location}`}</Text> : null}
        {b.note ? <Text style={text.secondary}>{`${s.note}: ${b.note}`}</Text> : null}
      </Card>
      {hasContact(b) ? (
        <Card>
          <SectionHeader>{s.contactTitle}</SectionHeader>
          <View style={contactRowStyle}>
            {b.photographer.phone ? (
              <ContactButton
                icon={PhoneIcon}
                label={s.call}
                accessibilityLabel={s.callA11y(name)}
                onPress={() => callPhone(b.photographer.phone ?? '')}
              />
            ) : null}
            {b.photographer.zalo ? (
              <ContactButton
                icon={ChatIcon}
                label={s.zalo}
                accessibilityLabel={s.zaloA11y(name)}
                onPress={() => openZalo(b.photographer.zalo ?? '')}
              />
            ) : null}
          </View>
        </Card>
      ) : null}
      <Card>
        <SectionHeader>{s.moneyTitle}</SectionHeader>
        <MoneyRow label={s.price} value={formatVnd(b.totalVnd)} />
        {b.depositVnd > 0 ? <MoneyRow label={s.deposit} value={formatVnd(b.depositVnd)} /> : null}
        <MoneyRow label={s.remaining} value={formatVnd(b.remainingVnd)} strong />
        {b.refundSummary && b.refundSummary.kind !== 'none' ? (
          <Text style={[text.secondary, { color: color.neutral[600] }]}>
            {s.refund(formatVnd(b.refundSummary.amountVnd))}
          </Text>
        ) : null}
      </Card>
      <Collapse title={s.historyTitle}>
        {b.events.map((e, i) => (
          <MoneyRow key={`${e.kind}-${i}`} label={eventText(e)} value={formatMoment(e.at)} />
        ))}
      </Collapse>
      <Collapse title={s.policyTitle}>
        {b.cancelPolicy ? <Text style={text.body}>{b.cancelPolicy}</Text> : null}
        <Text style={text.body}>{s.policyBody}</Text>
      </Collapse>
    </Screen>
  );
}
