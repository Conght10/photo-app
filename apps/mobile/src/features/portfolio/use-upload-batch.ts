import { useCallback, useRef, useState } from 'react';
import type { MediaKind } from '@shotbook/shared';
import { portfolioRepo } from '@/data/media-services';
import { cancelUpload, runUpload, type UploadJob, type UploadStep } from '@/data/portfolio-upload';
import { describeMediaError, isFeatureDisabled, mediaErrorStrings } from './error-messages';
import { preparePhoto, type PickedAsset } from './prepare-photo';

export type UploadEntry = {
  key: string;
  asset: PickedAsset;
  job: UploadJob | null;
  state: 'preparing' | 'uploading' | 'failed';
  /** 0..100 */
  progress: number;
  error?: string;
};

export type BatchOptions = {
  kind: MediaKind;
  categoryId: number | null;
  hasPeople: boolean;
  subjectsConsent: boolean;
};

const PROGRESS: Record<UploadStep, number> = {
  creating: 15,
  uploading: 45,
  finalizing: 85,
  done: 100,
};
let seq = 0;

/**
 * Đợt tải ảnh (UC-T03 bước 1–5), tuần tự từng ảnh để mạng yếu không nghẽn. Lỗi một ảnh không chặn ảnh khác;
 * riêng FEATURE_DISABLED (cờ server tắt) dừng cả đợt và báo `disabled` thay vì lặp lại cùng một lỗi.
 */
export function useUploadBatch(onSettled: () => void) {
  const [entries, setEntries] = useState<UploadEntry[]>([]);
  const [disabled, setDisabled] = useState(false);
  const [lastFailure, setLastFailure] = useState<string | null>(null);
  const opts = useRef<BatchOptions | null>(null);

  const patch = useCallback((key: string, p: Partial<UploadEntry>) => {
    setEntries((all) => all.map((e) => (e.key === key ? { ...e, ...p } : e)));
  }, []);
  const drop = useCallback(
    (key: string) => setEntries((all) => all.filter((e) => e.key !== key)),
    [],
  );

  /** Trả false nếu cần dừng cả đợt (cờ tắt). */
  const runOne = useCallback(
    async (entry: UploadEntry, o: BatchOptions): Promise<boolean> => {
      const repo = portfolioRepo();
      try {
        let job = entry.job;
        if (!job) {
          patch(entry.key, { state: 'preparing', progress: 5 });
          const photo = await preparePhoto(entry.asset);
          job = {
            photo,
            kind: o.kind,
            categoryId: o.categoryId,
            hasPeople: o.hasPeople,
            subjectsConsent: o.subjectsConsent,
          };
          patch(entry.key, { job });
        }
        patch(entry.key, { state: 'uploading', progress: 10 });
        const res = await runUpload(repo, job, (step) =>
          patch(entry.key, { progress: PROGRESS[step] }),
        );
        if (res.ok) {
          drop(entry.key);
          return true;
        }
        if (isFeatureDisabled(res)) {
          drop(entry.key);
          setDisabled(true);
          return false;
        }
        patch(entry.key, { state: 'failed', error: describeMediaError(res) });
        setLastFailure(describeMediaError(res));
      } catch {
        patch(entry.key, { state: 'failed', error: mediaErrorStrings.generic });
      }
      return true;
    },
    [drop, patch],
  );

  const start = useCallback(
    async (assets: PickedAsset[], o: BatchOptions) => {
      if (assets.length === 0) return;
      opts.current = o;
      setDisabled(false);
      setLastFailure(null);
      const fresh: UploadEntry[] = assets.map((asset) => ({
        key: `u${seq++}`,
        asset,
        job: null,
        state: 'preparing',
        progress: 0,
      }));
      setEntries((all) => [...all, ...fresh]);
      for (const entry of fresh) {
        const goOn = await runOne(entry, o);
        if (!goOn) {
          setEntries((all) =>
            all.filter((e) => !fresh.some((f) => f.key === e.key && e.state !== 'failed')),
          );
          break;
        }
      }
      onSettled();
    },
    [onSettled, runOne],
  );

  const retry = useCallback(
    async (key: string) => {
      const entry = entries.find((e) => e.key === key);
      const o = opts.current;
      if (!entry || !o) return;
      await runOne(entry, o);
      onSettled();
    },
    [entries, onSettled, patch, runOne],
  );

  const discard = useCallback(
    async (key: string) => {
      const entry = entries.find((e) => e.key === key);
      drop(key);
      if (entry?.job) await cancelUpload(portfolioRepo(), entry.job);
      onSettled();
    },
    [drop, entries, onSettled],
  );

  return {
    entries,
    disabled,
    lastFailure,
    start,
    retry,
    discard,
    dismissDisabled: () => setDisabled(false),
  };
}
