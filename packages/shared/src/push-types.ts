// Tách từ push.ts (giữ nguyên hành vi). Import có đuôi `.ts` vì Edge Function (Deno) dùng trực tiếp theo đường dẫn tương đối.

export type PushKind =
  | 'booking_created'
  | 'claimed_paid'
  | 'hold_expiring'
  | 'hold_limit'
  | 'tomorrow_reminder'
  | 'bank_changed'
  | 'pending_reminder'
  | 'plan_changed'
  | 'profile_suspended'
  | 'media_decision'
  | 'appeal_decided'
  | 'verification_decided'
  | 'review_received'
  | 'review_hidden'
  | 'moderation_notice'
  | 'report_resolved'
  // Khách (docs/28 §7.1, bước F/I)
  | 'review_replied'
  | 'review_prompt'
  | 'account_suspended'
  // Khách (docs/28 §7.1)
  | 'booking_held'
  | 'hold_expired'
  | 'deposit_confirmed'
  | 'booking_cancelled'
  | 'booking_approved_pay'
  | 'booking_rescheduled';

export type PushAudience = 'owner' | 'customer';

export type PushContent = {
  title: string;
  body: string;
  // `audience` chỉ có khi là tin cho khách; vắng = tin cho thợ (app mở đúng màn nhờ trường này).
  data: { kind: PushKind; audience?: 'customer'; bookingId?: string };
};
