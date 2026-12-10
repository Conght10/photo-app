import { useEffect, useState } from 'react';
import { ownerStore } from '@/data/store';
import { checkSlug } from './slug';

export type SlugStatus = 'ok' | 'invalid' | 'taken' | 'checking';

const NONE = new Set<string>();
const DEBOUNCE_MS = 300;

/**
 * BF-01: kiểm tra slug trực tiếp khi gõ. Định dạng kiểm ngay ở máy; còn trống hay không hỏi server
 * (owner_check_slug) sau 300 ms ngừng gõ. Lỗi mạng → không kết luận ("ok"), server kiểm lại khi lưu.
 */
export function useSlugStatus(slug: string): SlugStatus | null {
  const format = slug ? checkSlug(slug, NONE) : null;
  const [remote, setRemote] = useState<{ slug: string; taken: boolean } | null>(null);

  useEffect(() => {
    if (format !== 'ok') return;
    let alive = true;
    const t = setTimeout(() => {
      void ownerStore.checkSlug(slug).then((r) => {
        if (alive) setRemote({ slug, taken: r.ok && !r.value });
      });
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [slug, format]);

  if (format !== 'ok') return format;
  if (remote?.slug !== slug) return 'checking';
  return remote.taken ? 'taken' : 'ok';
}
