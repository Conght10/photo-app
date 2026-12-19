import { ListGroup, ListRow } from '@/ui/ListRow';
import { customerScreenStrings } from './strings';
import { useModeSwitch } from './use-mode-switch';

const s = customerScreenStrings.mode;

/** M9 nhóm CHẾ ĐỘ: hàng "Chuyển sang chế độ khách" → M17. Chỉ render khi bật `EXPO_PUBLIC_CUSTOMER_MODE`. */
export function ModeRow() {
  const mode = useModeSwitch();
  return (
    <ListGroup title={s.group}>
      <ListRow label={s.rowToCustomer} onPress={() => mode.request('customer')} />
      {mode.dialog}
    </ListGroup>
  );
}
