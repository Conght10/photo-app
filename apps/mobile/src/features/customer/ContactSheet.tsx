import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Switch } from '@/ui/Switch';
import { TextField } from '@/ui/TextField';
import { spacing } from '@/ui/tokens';
import { checkContact } from './booking-form';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.booking;

export type ContactValue = { name: string; phone: string; zalo: string };

/** Sheet 3 ô liên hệ của K3 (#5): lỗi dưới ô, giữ dữ liệu đã nhập; không xác minh SĐT bằng SMS (D17). */
export function ContactSheet({
  visible,
  initial,
  canSaveToAccount,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: ContactValue;
  /** Chỉ hiện công tắc khi tài khoản chưa có SĐT. */
  canSaveToAccount: boolean;
  onClose: () => void;
  onSave: (value: ContactValue, saveToAccount: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const [saveToAccount, setSaveToAccount] = useState(true);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; zalo?: string }>({});
  const set = (key: keyof ContactValue) => (v: string) => setValue((c) => ({ ...c, [key]: v }));

  const submit = () => {
    const r = checkContact(value);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    onSave({ name: r.value.name, phone: r.value.phone, zalo: r.value.zalo ?? '' }, saveToAccount);
  };

  return (
    <Sheet visible={visible} title={s.contactSheet} onClose={onClose}>
      <View style={{ gap: spacing[3], paddingBottom: spacing[2] }}>
        <TextField
          label={s.name}
          value={value.name}
          onChangeText={set('name')}
          error={errors.name ?? null}
          autoComplete="name"
        />
        <TextField
          label={s.phone}
          value={value.phone}
          onChangeText={set('phone')}
          keyboardType="phone-pad"
          autoComplete="tel"
          error={errors.phone ?? null}
        />
        <TextField
          label={s.zalo}
          value={value.zalo}
          onChangeText={set('zalo')}
          keyboardType="phone-pad"
          error={errors.zalo ?? null}
        />
        {canSaveToAccount ? (
          <Switch label={s.saveToAccount} value={saveToAccount} onValueChange={setSaveToAccount} />
        ) : null}
        <Button label={s.saveContact} onPress={submit} />
      </View>
    </Sheet>
  );
}
