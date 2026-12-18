// UI: M8 › Sửa khách (T3). Ghi thẳng bảng clients nhờ RLS; xoá là xoá mềm (deleted_at).
import { countActiveBookings, validateClientEdit, type ClientEditErrors } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ownerStore, useBookings } from '@/data/store';
import type { OwnerClient } from '@/data/types';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { Body } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { clientEditStrings as s } from './detail-strings';

const ERROR_TEXT = {
  name: { REQUIRED: s.nameRequired, TOO_LONG: s.nameTooLong, INVALID: s.nameRequired },
  phone: { REQUIRED: s.phoneRequired, INVALID: s.phoneInvalid, TOO_LONG: s.phoneInvalid },
  note: { REQUIRED: s.noteTooLong, INVALID: s.noteTooLong, TOO_LONG: s.noteTooLong },
} as const;

export function ClientEditForm({
  client,
  phoneDisplay,
  onClose,
}: {
  client: OwnerClient;
  /** SĐT hiện sẵn theo cách người Việt đọc ("0912 345 678"). */
  phoneDisplay: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const bookings = useBookings();
  const active =
    bookings.status === 'success'
      ? countActiveBookings(bookings.data.filter((b) => b.clientId === client.id))
      : 0;
  const [name, setName] = useState(client.name);
  const [phone, setPhone] = useState(phoneDisplay);
  const [note, setNote] = useState(client.privateNote ?? '');
  const [errors, setErrors] = useState<ClientEditErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const dirty =
    name !== client.name || phone !== phoneDisplay || note !== (client.privateNote ?? '');
  const fieldError = (f: keyof ClientEditErrors) => {
    const code = errors[f];
    return code ? ERROR_TEXT[f][code] : null;
  };

  const save = async () => {
    const v = validateClientEdit({ name, phone, note });
    if (!v.ok) {
      setErrors(v.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    setSaveError(null);
    const r = await ownerStore.updateClient({ id: client.id, ...v.value });
    setBusy(false);
    if (!r.ok) {
      if (r.error === 'PHONE_TAKEN' || r.error === 'PHONE_OF_DELETED_CLIENT') setErrors({ phone: 'INVALID' });
      setSaveError(commonStrings.repoErrors[r.error]);
      return;
    }
    toast.show(s.saved);
    onClose();
  };

  const remove = async () => {
    setBusy(true);
    const r = await ownerStore.deleteClient(client.id);
    setBusy(false);
    setConfirmDelete(false);
    if (!r.ok) {
      setSaveError(commonStrings.repoErrors[r.error]);
      return;
    }
    toast.show(s.deleted);
    router.replace('/clients');
  };

  return (
    <Screen
      back={() => (dirty && !busy ? setLeaving(true) : onClose())}
      eyebrow={commonStrings.screens.client}
      title={s.title}
      bottomBar={
        <BottomBar>
          <Button size="lg" label={s.save} loading={busy && !confirmDelete} onPress={() => void save()} />
        </BottomBar>
      }
    >
      {saveError ? <Banner tone="danger" text={saveError} /> : null}
      <Card>
        <TextField
          label={s.name}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          error={fieldError('name')}
        />
        <TextField
          label={s.phone}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          numeric
          error={fieldError('phone')}
        />
        <TextField
          label={s.note}
          value={note}
          onChangeText={setNote}
          multiline
          hint={s.noteHint}
          error={fieldError('note')}
        />
      </Card>
      {active > 0 ? (
        <Body muted>{s.deleteBlocked(active)}</Body>
      ) : (
        <Button compact variant="dangerText" label={s.delete} onPress={() => setConfirmDelete(true)} />
      )}
      <ConfirmDialog
        visible={confirmDelete}
        title={s.deleteTitle}
        body={s.deleteBody}
        confirmLabel={s.deleteYes}
        cancelLabel={s.deleteKeep}
        tone="danger"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
      <ConfirmDialog
        visible={leaving}
        title={s.leaveTitle}
        body={s.leaveBody}
        confirmLabel={s.leaveYes}
        cancelLabel={s.leaveStay}
        tone="danger"
        onConfirm={() => {
          setLeaving(false);
          onClose();
        }}
        onCancel={() => setLeaving(false)}
      />
    </Screen>
  );
}
