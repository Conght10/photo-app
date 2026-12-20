import { useCallback, useEffect, useRef, useState } from 'react';
import { customerRepo } from '@/data/customer-repository';
import type { DiscoveryCard, SearchCursor, SearchRequest } from '@/data/customer-discovery-types';
import { MAX_PAGES } from './discover-filters';

export type SearchView =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      items: DiscoveryCard[];
      hasMore: boolean;
      rankingVersion: string;
      loadingMore: boolean;
      moreFailed: boolean;
      /** Đã tải đủ 10 trang: không cho "Tải thêm" nữa (docs/25 K1a). */
      capped: boolean;
    };

/**
 * Tìm thợ theo con trỏ (K1/K1a): trang đầu tải lại khi `request` đổi (so theo nội dung); "Tải thêm" nối trang sau,
 * tối đa 10 trang. Bỏ kết quả về muộn của yêu cầu đã bị thay. `request = null` → rỗng (chưa đủ điều kiện tìm).
 */
export function useSearchPages(request: SearchRequest | null): {
  view: SearchView;
  more: () => void;
  reload: () => void;
} {
  const key = request ? JSON.stringify(request) : '';
  const [view, setView] = useState<SearchView>({ status: 'idle' });
  const [tick, setTick] = useState(0);
  const run = useRef(0);
  const cursor = useRef<SearchCursor | null>(null);
  const pages = useRef(0);
  const reqRef = useRef(request);
  reqRef.current = request;

  useEffect(() => {
    const req = reqRef.current;
    run.current += 1;
    const mine = run.current;
    cursor.current = null;
    pages.current = 0;
    if (!req) {
      setView({ status: 'idle' });
      return undefined;
    }
    setView({ status: 'loading' });
    void customerRepo()
      .searchPhotographers(req)
      .then((r) => {
        if (run.current !== mine) return;
        if (!r.ok) return setView({ status: 'error' });
        cursor.current = r.value.nextCursor;
        pages.current = 1;
        setView({
          status: 'ready',
          items: r.value.items,
          hasMore: r.value.hasMore,
          rankingVersion: r.value.rankingVersion,
          loadingMore: false,
          moreFailed: false,
          capped: r.value.hasMore && pages.current >= MAX_PAGES,
        });
      });
    return () => {
      run.current += 1;
    };
  }, [key, tick]);

  const more = useCallback(() => {
    const req = reqRef.current;
    if (!req || !cursor.current || pages.current >= MAX_PAGES) return;
    const mine = run.current;
    const next = cursor.current;
    setView((v) => (v.status === 'ready' ? { ...v, loadingMore: true, moreFailed: false } : v));
    void customerRepo()
      .searchPhotographers({ ...req, cursor: next })
      .then((r) => {
        if (run.current !== mine) return;
        if (!r.ok) {
          setView((v) => (v.status === 'ready' ? { ...v, loadingMore: false, moreFailed: true } : v));
          return;
        }
        cursor.current = r.value.nextCursor;
        pages.current += 1;
        setView((v) =>
          v.status === 'ready'
            ? {
                ...v,
                items: [...v.items, ...r.value.items],
                hasMore: r.value.hasMore,
                rankingVersion: r.value.rankingVersion,
                loadingMore: false,
                capped: r.value.hasMore && pages.current >= MAX_PAGES,
              }
            : v,
        );
      });
  }, []);

  return { view, more, reload: () => setTick((n) => n + 1) };
}
