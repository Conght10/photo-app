import { formatPhoneVn, normalizePhone } from '@shotbook/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { CustomerMe } from '@/data/customer-types';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';
import { spacing } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const a = customerScreenStrings.account;
const b = customerScreenStrings.booking;

export type ProfileEdit = { displayName: string; phone: string | null };

/**
 * Kiểm K10 "Thông tin": tên bắt buộc; SĐT VN chuẩn hoá E.164, không được để trống khi đã có (D17).
 * Trả `null` + lỗi theo ô nếu sai.
 */
export function checkProfileEdit(
  input: { name: string; phone: string },
  hadPhone: boolean,
): { ok: true; value: ProfileEdit } | { ok: false; errors: { name?: string; phone?: string } } {
  const errors: { name?: string; phone?: string } = {};
  const name = input.name.trim();
  if (name.length === 0 || name.length > 80) errors.name = b.nameRequired;
  const raw = input.phone.trim();
  let phone: string | null = null;
  if (raw === '') {
    if (hadPhone) errors.phone = b.phoneInvalid;
  } else {
    phone = normalizePhone(raw);
    if (!phone) errors.phone = b.phoneInvalid;
  }
  return errors.name || errors.phone
    ? { ok: false, errors }
    : { ok: true, value: { displayName: name, phone } };
}

export function ProfileEditSheet({
  visible,
  me,
  busy,
  onClose,
  onSave,
}: {
  visible: boolean;
  me: CustomerMe;
  busy: boolean;
  onClose: () => void;
  onSave: (value: ProfileEdit) => void;
}) {
  const [name, setName] = useState(me.displayName);
  const [phone, setPhone] = useState(me.phone ? formatPhoneVn(me.phone) : '');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const submit = () => {
    const r = checkProfileEdit({ name, phone }, me.phone !== null);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    onSave(r.value);
  };
  return (
    <Sheet visible={visible} title={a.editSheet} onClose={onClose}>
      <View style={{ gap: spacing[3], paddingBottom: spacing[2] }}>
        <TextField label={a.name} value={name} onChangeText={setName} error={errors.name ?? null} />
        <TextField
          label={a.phone}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          error={errors.phone ?? null}
        />
        <Button label={a.save} onPress={submit} loading={busy} />
      </View>
    </Sheet>
  );
}
