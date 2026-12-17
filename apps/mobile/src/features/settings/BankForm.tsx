import {
  BANKS,
  bankAccountSchema,
  normalizeAccountName,
  type BankAccountInput,
} from '@shotbook/shared';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckIcon, ChevronRightIcon } from '@/ui/icons';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { SearchField } from '@/ui/SearchField';
import { Sheet } from '@/ui/Sheet';
import { ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, minTouch, radius, spacing, text } from '@/ui/tokens';
import { bankStrings as s } from './bank-strings';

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

/** Trạng thái + ô nhập của form tài khoản nhận cọc; nút gửi do màn hình đặt (thanh nổi ở M2 và M9). */
export function useBankForm(onSubmit: (v: BankAccountInput) => void): {
  fields: ReactNode;
  submit: () => void;
} {
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bin, setBin] = useState<string | null>(null);
  const [accountNo, setAccountNo] = useState('');
  const [accountName, setAccountName] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  const banks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? BANKS.filter((b) => `${b.shortName} ${b.name}`.toLowerCase().includes(q))
      : BANKS;
    return list;
  }, [search]);
  const picked = BANKS.find((b) => b.bin === bin);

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
      <View style={styles.field}>
        <Text style={styles.label}>{s.bank}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.bank}
          accessibilityValue={{ text: picked?.shortName ?? s.bankPick }}
          onPress={() => setPickerOpen(true)}
          style={[styles.picker, errors.bin ? styles.pickerError : null]}
        >
          <Text style={[styles.pickerText, picked ? null : styles.placeholder]}>
            {picked?.shortName ?? s.bankPick}
          </Text>
          <ChevronRightIcon size={16} color={color.neutral[600]} />
        </Pressable>
        {errors.bin ? <ErrorText>{errors.bin}</ErrorText> : null}
      </View>
      <Sheet visible={pickerOpen} title={s.bankPick} onClose={() => setPickerOpen(false)}>
        <View style={styles.sheetBody}>
          <SearchField
            label={s.bankSearch}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
          {banks.length === 0 ? <Text style={styles.noMatch}>{s.bankNoMatch}</Text> : null}
          <ListGroup plain>
            {banks.map((b) => (
              <ListRow
                key={b.bin}
                label={b.shortName}
                value={b.name}
                {...(b.bin === bin ? { trailing: <CheckIcon size={16} color={color.ink} /> } : {})}
                onPress={() => {
                  setBin(b.bin);
                  setPickerOpen(false);
                  setSearch('');
                }}
              />
            ))}
          </ListGroup>
        </View>
      </Sheet>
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

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...text.chip, color: color.neutral[900] },
  picker: {
    minHeight: minTouch + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: color.border.input,
    borderRadius: radius.inner,
    paddingHorizontal: spacing[4],
    backgroundColor: color.secondary,
  },
  pickerError: { borderColor: color.border.inputError },
  pickerText: { ...text.body },
  placeholder: { color: color.disabledFg },
  sheetBody: { gap: spacing[3], paddingVertical: spacing[2] },
  noMatch: { ...text.secondary },
});
