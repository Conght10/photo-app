import { useCallback, useEffect, useRef, useState } from 'react';

export type QueryState<T> =
  { status: 'loading' } | { status: 'error' } | { status: 'success'; data: T };

/**
 * Giả lập tải dữ liệu (độ trễ ngắn) để mọi màn hình có đủ 4 trạng thái (docs/05 §1.5).
 * Thay bằng truy vấn Supabase khi nối API; giữ nguyên hình dạng QueryState.
 */
export function useMockQuery<T>(
  load: () => T,
  delayMs = 250,
): QueryState<T> & { retry: () => void } {
  const [state, setState] = useState<QueryState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    setState({ status: 'loading' });
    const timer = setTimeout(() => {
      try {
        setState({ status: 'success', data: loadRef.current() });
      } catch {
        setState({ status: 'error' });
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [attempt, delayMs]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
