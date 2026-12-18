import { useCallback, useEffect, useRef, useState } from 'react';
import { portfolioRepo } from '@/data/media-services';
import type { ModerationNotice, PortfolioSnapshot } from '@/data/portfolio-types';

export type PortfolioState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      snapshot: PortfolioSnapshot;
      notices: ModerationNotice[];
      previews: Record<string, string>;
    };

/** Tải danh sách ảnh (RLS), thông báo kiểm duyệt (để biết khiếu nại) và URL xem trước. `refresh` giữ dữ liệu cũ khi đang tải lại. */
export function usePortfolio() {
  const [state, setState] = useState<PortfolioState>({ status: 'loading' });
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const repo = portfolioRepo();
    const list = await repo.list();
    if (!alive.current) return;
    if (!list.ok) {
      setState((prev) => (prev.status === 'ready' ? prev : { status: 'error' }));
      return;
    }
    const [notices, previews] = await Promise.all([
      repo.listNotices(),
      repo.previewUrls(list.value.items),
    ]);
    if (!alive.current) return;
    setState({
      status: 'ready',
      snapshot: list.value,
      notices: notices.ok ? notices.value : [],
      previews,
    });
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  return { state, refresh };
}
