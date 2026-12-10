import {
  BANKS,
  bankAccountSchema,
  normalizeAccountName,
  type BankAccountInput,
} from '@shotbook/shared';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { settingsStrings as s } from './strings';

type Errors = Partial<Record<keyof BankAccountInput, string>>;

export function validateBankForm(input: {
  bin: string | null;
  accountNo: string;
  accountName: string;
}): { ok: true; value: BankAccountInput } | { ok: false; errors: Errors } {
  const parsed = bankAccountSchema.safeParse({
    bin: input.bin ?? '',
    accountNo: input.accountNo.replace(/\s/g, ''),
    accountName: normalizeAccountName(input.accountName),
  });
  if (parsed.success) return { ok: true, value: parsed.data };
  const errors: Errors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (key === 'bin') errors.bin = s.bankRequired;
    if (key === 'accountNo') errors.accountNo = s.accountNoInvalid;
    if (key === 'accountName') errors.accountName = s.accountNameInvalid;
  }
  return { ok: false, errors };
}

/** Trạng thái + ô nhập của form tài khoản nhận cọc; nút gửi do màn hình đặt (vd. ở chân màn M2). */
export function useBankForm(onSubmit: (v: BankAccountInput) => void): {
  fields: ReactNode;
  submit: () => void;
} {
  const [search, setSearch] = useState('');
  const [bin, setBin] = useState<string | null>(null);
  const [accountNo, setAccountNo] = useState('');
  const [accountName, setAccountName] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  const banks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? BANKS.filter((b) => `${b.shortName} ${b.name}`.toLowerCase().includes(q))
      : BANKS;
    return list.slice(0, 8);
  }, [search]);

  const submit = () => {
    const r = validateBankForm({ bin, accountNo, accountName });
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors({});
    onSubmit(r.value);
  };

  const fields = (
    <>
      <TextField label={s.bankSearch} value={search} onChangeText={setSearch} autoCorrect={false} />
      <Choice
        label={s.bank}
        value={bin}
        options={banks.map((b) => ({ value: b.bin, label: b.shortName }))}
        onChange={setBin}
      />
      {errors.bin ? <ErrorText>{errors.bin}</ErrorText> : null}
      <TextField
        label={s.accountNo}
        value={accountNo}
        onChangeText={(t) => setAccountNo(t.replace(/[^\d]/g, '').slice(0, 19))}
        keyboardType="number-pad"
        error={errors.accountNo ?? null}
      />
      <TextField
        label={s.accountName}
        value={accountName}
        onChangeText={setAccountName}
        onBlur={() => setAccountName(normalizeAccountName(accountName))}
        autoCapitalize="characters"
        hint={s.accountNameHint}
        error={errors.accountName ?? null}
      />
    </>
  );
  return { fields, submit };
}

/** Form tài khoản nhận cọc kèm nút gửi — dùng ở M9 (sau khi xác thực lại). */
export function BankForm({
  submitLabel,
  onSubmit,
}: {
  submitLabel: string;
  onSubmit: (v: BankAccountInput) => void;
}) {
  const { fields, submit } = useBankForm(onSubmit);
  return (
    <>
      {fields}
      <Button label={submitLabel} onPress={submit} />
    </>
  );
}
