import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomerFailure, CustomerResult } from '@/data/customer-types';

export type CustomerQuery<T> =
  { status: 'loading' } | ({ status: 'error' } & CustomerFailure) | { status: 'success'; data: T };

/**
 * Tải một lần theo `deps` + làm mới tay/định kỳ (`everyMs`). Không giữ dữ liệu của lần gọi cũ khi `deps` đổi.
 * Làm mới nền không nháy về "đang tải". Bỏ kết quả về muộn của lần gọi đã bị thay thế.
 */
export function useCustomerQuery<T>(
  load: () => Promise<CustomerResult<T>>,
  deps: readonly unknown[],
  opts: { enabled?: boolean; everyMs?: number } = {},
): CustomerQuery<T> & { reload: () => void } {
  const { enabled = true, everyMs } = opts;
  const [state, setState] = useState<CustomerQuery<T>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const hasData = useRef(false);

  useEffect(() => {
    hasData.current = false;
    setState({ status: 'loading' });
  }, deps);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    void loadRef.current().then((r) => {
      if (!alive) return;
      if (r.ok) {
        hasData.current = true;
        setState({ status: 'success', data: r.value });
      } else if (!hasData.current) {
        const { ok, ...failure } = r;
        void ok;
        setState({ status: 'error', ...failure });
      }
    });
    return () => {
      alive = false;
    };
  }, [...deps, enabled, tick]);

  useEffect(() => {
    if (!enabled || !everyMs) return undefined;
    const t = setInterval(() => setTick((n) => n + 1), everyMs);
    return () => clearInterval(t);
  }, [enabled, everyMs]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload } as CustomerQuery<T> & { reload: () => void };
}
