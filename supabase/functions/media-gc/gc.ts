// Lõi `media-gc` (docs/28 §3.7): hỏi DB danh sách tệp cần dọn → xoá qua Storage API (SQL không xoá trực tiếp storage.objects)
// → báo lại những mục đã xoá. Không log đường dẫn (chứa owner_id/media_id) — chỉ số lượng.
export type GcDeps = { fetch: typeof fetch; supabaseUrl: string; serviceKey: string };

type GcList = {
  originals: { id: string; path: string }[];
  folders: { id: string; prefix: string }[];
  evidence: { id: number; path: string }[];
};
export type GcResult = { originals: number; folders: number; evidence: number; verifications: number };

const INCOMING = 'portfolio-incoming';
const VERIFICATION = 'verification-private';
const hdr = (d: GcDeps, extra: Record<string, string> = {}): Record<string, string> => ({
  apikey: d.serviceKey,
  Authorization: `Bearer ${d.serviceKey}`,
  ...extra,
});
const enc = (p: string): string => p.split('/').map(encodeURIComponent).join('/');

async function rpc<T>(d: GcDeps, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await d.fetch(`${d.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: hdr(d, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`RPC_${fn}_${res.status}`);
  return (await res.json()) as T;
}

async function removePaths(d: GcDeps, paths: string[], bucket = INCOMING): Promise<boolean> {
  if (paths.length === 0) return true;
  const res = await d.fetch(`${d.supabaseUrl}/storage/v1/object/${bucket}`, {
    method: 'DELETE',
    headers: hdr(d, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: paths }),
  });
  return res.ok;
}

/** Liệt kê mọi tệp dưới một thư mục (Storage API `list`, phân trang) rồi xoá. Thư mục rỗng/không có = đã sạch. */
async function removePrefix(d: GcDeps, prefix: string, bucket = INCOMING): Promise<boolean> {
  const dir = prefix.replace(/\/+$/, '');
  for (let guard = 0; guard < 20; guard++) {
    const res = await d.fetch(`${d.supabaseUrl}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: hdr(d, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefix: dir, limit: 100, offset: 0 }),
    });
    if (!res.ok) return false;
    const items = (await res.json()) as { name: string; id: string | null }[];
    if (items.length === 0) return true;
    const files: string[] = [];
    for (const it of items) {
      if (it.id === null) {
        // thư mục con (vd. derived/) → đệ quy
        if (!(await removePrefix(d, `${dir}/${it.name}`, bucket))) return false;
      } else {
        files.push(`${dir}/${it.name}`);
      }
    }
    if (files.length > 0 && !(await removePaths(d, files, bucket))) return false;
    if (files.length === 0) return true;
  }
  return false;
}

/** Hồ sơ xác minh quá hạn giữ (reviewed_at + 30 ngày, docs/28 §2.12): xoá thư mục `<owner>/<verification>/` ở bucket riêng tư rồi báo lại. */
async function purgeVerifications(d: GcDeps): Promise<number> {
  const first = await rpc<{ folders: { id: string; prefix: string }[] }>(d, 'system_purge_verification_files', {});
  const done: string[] = [];
  for (const f of first.folders) if (await removePrefix(d, f.prefix, VERIFICATION).catch(() => false)) done.push(f.id);
  if (done.length > 0) await rpc(d, 'system_purge_verification_files', { p_done: done });
  return done.length;
}

export async function runMediaGc(d: GcDeps): Promise<GcResult> {
  const list = await rpc<GcList>(d, 'system_list_media_gc', { p_limit: 200 });
  const done = { originals: [] as string[], folders: [] as string[], evidence: [] as number[] };
  for (const o of list.originals) if (await removePaths(d, [o.path]).catch(() => false)) done.originals.push(o.id);
  for (const f of list.folders) if (await removePrefix(d, f.prefix).catch(() => false)) done.folders.push(f.id);
  for (const e of list.evidence) if (await removePaths(d, [e.path]).catch(() => false)) done.evidence.push(e.id);
  await rpc(d, 'system_complete_media_gc', { p_done: done });
  const verifications = await purgeVerifications(d);
  return { originals: done.originals.length, folders: done.folders.length, evidence: done.evidence.length, verifications };
}
