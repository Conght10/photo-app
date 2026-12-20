#!/usr/bin/env node
// Dữ liệu DEMO cho Khám phá (phía khách). CHỈ local/staging — KHÔNG BAO GIỜ chạy cho production.
// Dùng: node scripts/staging-demo/run.mjs <seed|verify|cleanup> --target local|staging
// Bí mật đọc từ môi trường/.env.staging, không in ra.
import { spawnSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const cmd = argv[0];
const target = argv.includes('--target') ? argv[argv.indexOf('--target') + 1] : null;
if (!['seed', 'verify', 'cleanup'].includes(cmd) || !['local', 'staging'].includes(target)) {
  console.error('Dùng: node scripts/staging-demo/run.mjs <seed|verify|cleanup> --target local|staging');
  process.exit(2);
}
const IMG_DIR = process.env.DEMO_IMG_DIR ||
  'C:/Users/htcong10/AppData/Local/Temp/claude/s/690664196488/scratchpad/demo-img';

// ------------------------------------------------------------------ kết nối
function readEnvFile(p) {
  const o = {};
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return o;
}
let URL_, KEY, psqlArgs, psqlEnv = { ...process.env };
if (target === 'local') {
  const out = execSync('npx supabase status -o env', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const e = {};
  for (const l of out.split(/\r?\n/)) { const m = /^([A-Z_]+)="?(.*?)"?$/.exec(l); if (m) e[m[1]] = m[2]; }
  URL_ = 'http://127.0.0.1:54321';
  KEY = e.SERVICE_ROLE_KEY;
  psqlArgs = ['exec', '-i', 'supabase_db_shotbook', 'psql', '-U', 'postgres'];
} else {
  const e = readEnvFile(join(ROOT, '.env.staging'));
  URL_ = e.SUPABASE_URL;
  KEY = e.SUPABASE_SERVICE_ROLE_KEY;
  psqlEnv.PGPASSWORD = e.SUPABASE_DB_PASSWORD;
  const ref = new globalThis.URL(URL_).hostname.split('.')[0];
  // Chặn nhầm: ref production KHÔNG được nằm ở đây; script chỉ chạy với project staging đã khai báo.
  if (ref !== 'lqvkwiitnlbqdopwilbq') { console.error('Từ chối: URL không phải project staging đã biết.'); process.exit(2); }
  psqlArgs = ['exec', '-i', '-e', 'PGPASSWORD', 'supabase_db_shotbook', 'psql',
    `host=aws-0-ap-southeast-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.${ref} sslmode=require`];
}
if (!URL_ || !KEY) { console.error('Thiếu SUPABASE_URL / service key.'); process.exit(2); }

function sql(text) {
  const r = spawnSync('docker', [...psqlArgs, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
    { input: text, encoding: 'utf8', env: psqlEnv, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('psql lỗi: ' + (r.stderr || '').replace(/password=\S+/gi, '***').slice(0, 1500));
  return r.stdout.trim();
}
const q = (s) => (s === null || s === undefined ? 'null' : `'${String(s).replace(/'/g, "''")}'`);

function hdr(extra = {}) {
  const h = { apikey: KEY, ...extra };
  if (KEY.startsWith('ey')) h.Authorization = `Bearer ${KEY}`;
  return h;
}
async function api(method, path, body, extra = {}) {
  const res = await fetch(URL_ + path, {
    method, headers: hdr({ 'Content-Type': 'application/json', ...extra }),
    body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
  });
  const t = await res.text();
  return { status: res.status, text: t };
}

// ------------------------------------------------------------------ dữ liệu demo
const BIO = 'Hồ sơ mẫu để thử nghiệm, không phải thợ thật.';
const PW = (d) => d; // [weekday(0=CN), start, end]
const WEEK = (wk, we) => [
  ...[1, 2, 3, 4, 5].flatMap((d) => wk.map(([s, e]) => [d, s, e])),
  ...we.flatMap(([s, e]) => [6, 0].map((d) => [d, s, e])),
];
const DEMOS = [
  { n: 1, slug: 'demo-lan-studio', name: 'Demo · Lan Studio', region: [1], cats: [1, 2], styles: ['tu-nhien', 'tuoi-sang'],
    tagline: 'Chân dung và cặp đôi, ánh sáng tự nhiên', bank: 'DEMO LAN STUDIO',
    ids: [82, 106, 102, 55, 56, 41, 35, 75, 98], catOf: 1,
    pkgs: [
      { name: 'Chân dung 1 giờ', desc: 'Gói mẫu để thử nghiệm.', price: 1200000, dur: 60, dep: 30, appr: false, cat: 1, photos: 20, locs: 1, days: 5, extras: ['Chỉnh màu cơ bản'] },
      { name: 'Cặp đôi ngoại cảnh', desc: 'Gói mẫu để thử nghiệm, thợ duyệt trước khi cọc.', price: 2500000, dur: 120, dep: 50, appr: true, cat: 2, photos: 40, locs: 2, days: 7, extras: ['Gợi ý trang phục'] },
    ],
    week: WEEK([['09:00', '12:00'], ['14:00', '18:00']], [['08:00', '12:00']]), off: [9, 10, 21] },
  { n: 2, slug: 'demo-minh-film', name: 'Demo · Minh Film', region: [2], cats: [4, 2], styles: ['phim', 'co-dien'],
    tagline: 'Ảnh cưới và cặp đôi tông phim', bank: 'DEMO MINH FILM',
    ids: [21, 24, 76, 99, 111, 63, 30, 23, 45], catOf: 4,
    pkgs: [
      { name: 'Pre-wedding nửa ngày', desc: 'Gói mẫu để thử nghiệm, thợ duyệt trước khi cọc.', price: 4800000, dur: 300, dep: 40, appr: true, cat: 4, photos: 80, locs: 3, days: 14, extras: ['Chỉnh màu phim'] },
      { name: 'Cặp đôi tông phim', desc: 'Gói mẫu để thử nghiệm.', price: 1800000, dur: 90, dep: 20, appr: false, cat: 2, photos: 30, locs: 1, days: 7, extras: [] },
    ],
    week: WEEK([['08:00', '11:30'], ['13:30', '17:30']], [['07:00', '11:00'], ['14:00', '17:00']]), off: [7, 8, 18] },
  { n: 3, slug: 'demo-hai-an-studio', name: 'Demo · Hải An Studio', region: [3], cats: [2, 7], styles: ['dien-anh', 'tong-tram'],
    tagline: 'Ảnh biển và sự kiện nhỏ tại Đà Nẵng', bank: 'DEMO HAI AN STUDIO',
    ids: [77, 13, 14, 12, 37, 16, 10, 50, 92], catOf: 2,
    pkgs: [
      { name: 'Cặp đôi bên biển', desc: 'Gói mẫu để thử nghiệm.', price: 2000000, dur: 120, dep: 30, appr: false, cat: 2, photos: 35, locs: 2, days: 7, extras: ['Chỉnh màu điện ảnh'] },
      { name: 'Sự kiện nhỏ', desc: 'Gói mẫu để thử nghiệm.', price: 3000000, dur: 180, dep: 50, appr: false, cat: 7, photos: 100, locs: 1, days: 10, extras: [] },
    ],
    week: WEEK([['06:00', '09:30'], ['15:30', '18:30']], [['06:00', '10:00'], ['15:00', '18:00']]), off: [12, 13, 25] },
  { n: 4, slug: 'demo-nha-nho-photo', name: 'Demo · Nhà Nhỏ Photo', region: [1], cats: [3, 6], styles: ['tu-nhien', 'tuoi-sang'],
    tagline: 'Ảnh gia đình và trẻ em tại nhà', bank: 'DEMO NHA NHO PHOTO',
    ids: [17, 71, 103, 109, 62, 11, 33, 15, 81], catOf: 3,
    pkgs: [
      { name: 'Gia đình 4 người', desc: 'Gói mẫu để thử nghiệm.', price: 1800000, dur: 90, dep: 30, appr: false, cat: 3, photos: 30, locs: 1, days: 5, extras: ['Chỉnh màu cơ bản'] },
      { name: 'Bé yêu tại nhà', desc: 'Gói mẫu để thử nghiệm.', price: 1000000, dur: 60, dep: 20, appr: false, cat: 6, photos: 20, locs: 1, days: 5, extras: [] },
      { name: 'Mini 30 phút', desc: 'Gói mẫu để thử nghiệm, không cọc.', price: 500000, dur: 30, dep: 0, appr: false, cat: 6, photos: 10, locs: 1, days: 3, extras: [] },
    ],
    week: WEEK([['08:30', '11:30'], ['14:00', '17:00']], [['08:00', '12:00']]), off: [11, 19] },
  { n: 5, slug: 'demo-pho-pixel', name: 'Demo · Phố Pixel', region: [2], cats: [8, 7], styles: ['toi-gian', 'duong-pho'],
    tagline: 'Ảnh sản phẩm và sự kiện, phong cách tối giản', bank: 'DEMO PHO PIXEL',
    ids: [57, 43, 88, 84, 60, 36, 26, 42, 32], catOf: 8,
    pkgs: [
      { name: 'Ảnh sản phẩm 10 mẫu', desc: 'Gói mẫu để thử nghiệm.', price: 2200000, dur: 120, dep: 30, appr: false, cat: 8, photos: 40, locs: 1, days: 4, extras: ['Nền trắng'] },
      { name: 'Ảnh sản phẩm lẻ', desc: 'Gói mẫu để thử nghiệm, không cọc.', price: 500000, dur: 30, dep: 0, appr: false, cat: 8, photos: 5, locs: 1, days: 2, extras: [] },
    ],
    week: WEEK([['09:00', '12:00'], ['13:00', '17:00']], []), off: [14, 15, 28] },
  { n: 6, slug: 'demo-suong-som', name: 'Demo · Sương Sớm', region: [3], cats: [1, 5], styles: ['tong-tram', 'co-dien'],
    tagline: 'Chân dung và kỷ yếu tông trầm', bank: 'DEMO SUONG SOM',
    ids: [70, 95, 94, 83, 66, 67, 51, 46, 52], catOf: 1,
    pkgs: [
      { name: 'Kỷ yếu lớp nhỏ', desc: 'Gói mẫu để thử nghiệm, thợ duyệt trước khi cọc.', price: 5000000, dur: 300, dep: 40, appr: true, cat: 5, photos: 150, locs: 2, days: 14, extras: ['Chỉnh màu tông trầm'] },
      { name: 'Chân dung tốt nghiệp', desc: 'Gói mẫu để thử nghiệm.', price: 900000, dur: 45, dep: 20, appr: false, cat: 1, photos: 15, locs: 1, days: 5, extras: [] },
    ],
    week: WEEK([['09:00', '12:00'], ['14:00', '17:30']], [['09:00', '12:00']]), off: [10, 17, 24] },
];
const email = (n) => `demo+${n}@shotbook.invalid`;
const mediaId = (slug, i) => {
  const h = createHash('md5').update(`shotbook-demo:${slug}:${i}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// ------------------------------------------------------------------ ảnh
const base83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
const enc83 = (n, l) => { let s = ''; for (let i = 1; i <= l; i++) s += base83[Math.floor(n / 83 ** (l - i)) % 83]; return s; };
const s2l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const l2s = (v) => { v = Math.max(0, Math.min(1, v)); return Math.trunc(v <= 0.0031308 ? v * 12.92 * 255 + 0.5 : (1.055 * v ** (1 / 2.4) - 0.055) * 255 + 0.5); };
const sp = (v, e) => Math.sign(v) * Math.abs(v) ** e;
function blurhash(data, w, h, cx = 4, cy = 3) {
  const f = [];
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const norm = i === 0 && j === 0 ? 1 : 2; let r = 0, g = 0, b = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const bs = norm * Math.cos((Math.PI * i * x) / w) * Math.cos((Math.PI * j * y) / h); const p = (y * w + x) * 3;
      r += bs * s2l(data[p]); g += bs * s2l(data[p + 1]); b += bs * s2l(data[p + 2]);
    }
    const sc = 1 / (w * h); f.push([r * sc, g * sc, b * sc]);
  }
  const dc = f[0], ac = f.slice(1);
  let out = enc83(cx - 1 + (cy - 1) * 9, 1), mx = 1;
  const am = Math.max(...ac.map((a) => Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2]))));
  const qm = Math.max(0, Math.min(82, Math.floor(am * 166 - 0.5))); mx = (qm + 1) / 166; out += enc83(qm, 1);
  out += enc83((l2s(dc[0]) << 16) + (l2s(dc[1]) << 8) + l2s(dc[2]), 4);
  const qq = (v) => Math.max(0, Math.min(18, Math.floor(sp(v / mx, 0.5) * 9 + 9.5)));
  for (const a of ac) out += enc83(qq(a[0]) * 361 + qq(a[1]) * 19 + qq(a[2]), 2);
  return out;
}
function loadSharp() {
  const base = join(ROOT, 'node_modules', '.pnpm');
  const d = readdirSync(base).filter((x) => x.startsWith('sharp@')).sort().pop();
  if (!d) throw new Error('Không thấy sharp trong node_modules/.pnpm');
  return createRequire(import.meta.url)(join(base, d, 'node_modules', 'sharp'));
}
async function ensureOriginal(id) {
  mkdirSync(IMG_DIR, { recursive: true });
  const f = join(IMG_DIR, `${id}.jpg`);
  if (!existsSync(f) || readFileSync(f).length < 5000) {
    const res = await fetch(`https://picsum.photos/id/${id}/1600/1067`, { redirect: 'follow' });
    if (!res.ok) throw new Error(`picsum ${id}: HTTP ${res.status}`);
    writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(f);
}
async function uploadPublic(path, buf) {
  const r = await api('POST', `/storage/v1/object/portfolio-public/${path}`, new Uint8Array(buf),
    { 'Content-Type': 'image/webp', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' });
  if (r.status >= 300) throw new Error(`upload ${path}: HTTP ${r.status} ${r.text.slice(0, 200)}`);
}

// ------------------------------------------------------------------ seed
async function ensureUser(n) {
  const e = email(n);
  let id = sql(`select id from auth.users where email = ${q(e)};`);
  if (id) return id;
  const r = await api('POST', '/auth/v1/admin/users', { email: e, email_confirm: true, user_metadata: { demo: true } });
  if (r.status >= 300) throw new Error(`tạo user ${e}: HTTP ${r.status} ${r.text.slice(0, 200)}`);
  return JSON.parse(r.text).id;
}

async function seed() {
  const sharp = loadSharp();
  for (const d of DEMOS) {
    const uid = await ensureUser(d.n);
    // 1) ảnh: đọc gốc, tạo 480/1080/1920(không phóng to), blurhash, đẩy lên portfolio-public/{mediaId}/w{N}.webp
    const media = [];
    for (let i = 0; i < d.ids.length; i++) {
      const pid = d.ids[i];
      const orig = await ensureOriginal(pid);
      const meta = await sharp(orig).metadata();
      const mid = mediaId(d.slug, i);
      for (const w of [480, 1080, 1920]) {
        const out = await sharp(orig).resize({ width: Math.min(w, meta.width), withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
        await uploadPublic(`${mid}/w${w}.webp`, out);
      }
      const raw = await sharp(orig).resize(32, 21, { fit: 'fill' }).removeAlpha().raw().toBuffer();
      media.push({ id: mid, pid, w: meta.width, h: meta.height, bytes: orig.length, sha: createHash('sha256').update(orig).digest('hex'),
        hash: blurhash(raw, 32, 21), order: i });
    }
    // 2) DB, một transaction
    const pk = d.pkgs.map((p, i) => `(${q(uid)}, ${q(p.name)}, ${q(p.desc)}, ${p.price}, ${p.dur}, ${p.dep}, true, ${i}, ${p.appr}, ${p.cat}, ${p.photos}, ${p.locs}, ${p.days}, ${q(`{${p.extras.map((x) => `"${x}"`).join(',')}}`)}::text[])`).join(',\n');
    const rules = d.week.map(([wd, s, e]) => `(${q(uid)}, ${wd}, ${q(s)}, ${q(e)})`).join(',');
    const off = d.off.map((n) => `(${q(uid)}, (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + interval '${n} days') at time zone 'Asia/Ho_Chi_Minh', (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + interval '${n + 1} days') at time zone 'Asia/Ho_Chi_Minh', 'Hồ sơ mẫu: ngày nghỉ')`).join(',');
    const med = media.map((m) => `(${q(m.id)}, ${q(uid)}, 'sample', ${d.catOf}, ${q('Ảnh minh hoạ (picsum.photos #' + m.pid + ')')}, ${q('Ảnh mẫu minh hoạ, không phải ảnh của thợ thật')}, ${m.order}, 'image/jpeg', ${m.bytes}, ${m.w}, ${m.h}, ${q(m.sha)}, ${q(m.hash)}, 'approved', now())`).join(',\n');
    const script = `
begin;
select set_config('app.discovery_silent', 'on', true);
insert into public.profiles (id, slug, display_name, bio, cancel_policy, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name, bank_updated_at, status)
values (${q(uid)}, ${q(d.slug)}, ${q(d.name)}, ${q(BIO)}, 'Hồ sơ mẫu: không áp dụng chính sách huỷ thật.', '2026-12', now(), '970436', ${q('000000000' + d.n)}, ${q(d.bank)}, now(), 'active')
on conflict (id) do update set slug = excluded.slug, display_name = excluded.display_name, bio = excluded.bio, cancel_policy = excluded.cancel_policy,
  terms_version = '2026-12', bank_bin = excluded.bank_bin, bank_account_no = excluded.bank_account_no, bank_account_name = excluded.bank_account_name, status = 'active';
insert into public.photographer_public (owner_id) values (${q(uid)}) on conflict do nothing;
delete from public.photographer_regions where owner_id = ${q(uid)};
insert into public.photographer_regions (owner_id, region_id, is_primary) values ${d.region.map((r, i) => `(${q(uid)}, ${r}, ${i === 0})`).join(',')};
delete from public.photographer_categories where owner_id = ${q(uid)};
insert into public.photographer_categories (owner_id, category_id) values ${d.cats.map((c) => `(${q(uid)}, ${c})`).join(',')};
update public.photographer_public set tagline = ${q(d.tagline)}, style_slugs = ${q(`{${d.styles.join(',')}}`)}::text[], years_experience = null where owner_id = ${q(uid)};
delete from public.packages where owner_id = ${q(uid)};
insert into public.packages (owner_id, name, description, price_vnd, duration_min, deposit_percent, active, sort_order, requires_approval, category_id, photo_count, location_count, delivery_days, extras)
values ${pk};
delete from public.availability_rules where owner_id = ${q(uid)};
insert into public.availability_rules (owner_id, weekday, start_time, end_time) values ${rules};
delete from public.time_off where owner_id = ${q(uid)};
insert into public.time_off (owner_id, starts_at, ends_at, reason) values ${off};
insert into public.portfolio_media (id, owner_id, kind, category_id, caption, alt_text, sort_order, mime, bytes, width, height, content_sha256, blurhash, status, reviewed_at)
values ${med}
on conflict (id) do update set status = 'approved', hidden_by_owner = false, hidden_by_operator = false, blurhash = excluded.blurhash,
  width = excluded.width, height = excluded.height, content_sha256 = excluded.content_sha256, sort_order = excluded.sort_order, category_id = excluded.category_id;
delete from public.photographer_verifications where owner_id = ${q(uid)};
insert into public.photographer_verifications (owner_id, method, status, submitted_at, reviewed_at) values (${q(uid)}, 'manual_id', 'approved', now(), now());
update public.photographer_public set cover_media_id = ${q(media[0].id)}, verified_at = coalesce(verified_at, now()), discovery_enabled = true where owner_id = ${q(uid)};
select public.refresh_discovery_listing(${q(uid)});
select public.system_refresh_availability(${q(uid)});
commit;
select blocked_reasons::text || ' listed=' || is_listed || ' samples=' || approved_sample_count || ' nextFree=' || coalesce(next_free_date::text, 'null') from public.photographer_public where owner_id = ${q(uid)};
`;
    const out = sql(script).split('\n').pop();
    console.log(`${d.slug}: ${out}`);
  }
}

// ------------------------------------------------------------------ verify (RPC thật qua JWT khách giả + REST service key)
async function verify() {
  const csql = (call) => sql(`begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa","role":"authenticated"}', true); select (${call})::text; commit;`)
    .split('\n').filter((l) => l.startsWith('{')).pop();
  const slugs = (j) => (JSON.parse(j).items || []).map((x) => x.slug).filter((s) => s.startsWith('demo-'));
  for (const reg of [1, 2, 3]) {
    const j = csql(`public.customer_search_photographers(null, ${reg}::smallint, null, null, null, null, null, 20, 'soonest', false)`);
    console.log(`customer_search region ${reg}:`, JSON.stringify(slugs(j)));
  }
  const home = JSON.parse(csql('public.customer_discover_home(null)'));
  console.log('customer_discover_home keys:', Object.keys(home).join(','), 'ok=', home.ok);
  const homeSlugs = new Set(JSON.stringify(home).match(/demo-[a-z0-9-]+/g) || []);
  console.log('customer_discover_home demo slugs:', [...homeSlugs].filter((s) => DEMOS.some((d) => d.slug === s)).length);
  for (const d of DEMOS) {
    const r = await api('POST', '/rest/v1/rpc/public_get_profile', { p_slug: d.slug });
    const j = JSON.parse(r.text);
    const photos = (await api('POST', '/rest/v1/rpc/public_get_media', { p_slug: d.slug })).text;
    const items = JSON.parse(photos).items || [];
    const w = items[0] ? await fetch(`${URL_}/storage/v1/object/public/portfolio-public/${items[0].id}/w480.webp`) : null;
    console.log(`public_get_profile ${d.slug}: ok=${j.ok} name=${j.profile?.displayName} cover=${!!j.profile?.cover} packages=${(j.packages || []).length} regions=${(j.profile?.regions || []).map((x) => x.name)} samples=${j.profile?.sampleCount} w480=${w ? w.status : 'n/a'}`);
  }
}

// ------------------------------------------------------------------ cleanup
async function cleanup() {
  const rows = sql(`select id from auth.users where email like 'demo+%@shotbook.invalid';`).split('\n').filter(Boolean);
  const mids = rows.length ? sql(`select id from public.portfolio_media where owner_id in (${rows.map(q).join(',')});`).split('\n').filter(Boolean) : [];
  // mediaId tất định: xoá cả ảnh mồ côi từ lần seed trước
  const all = new Set(mids);
  for (const d of DEMOS) for (let i = 0; i < 9; i++) all.add(mediaId(d.slug, i));
  const prefixes = [...all].flatMap((m) => [480, 1080, 1920].map((w) => `${m}/w${w}.webp`));
  for (let i = 0; i < prefixes.length; i += 100) {
    const r = await api('DELETE', '/storage/v1/object/portfolio-public', { prefixes: prefixes.slice(i, i + 100) });
    if (r.status >= 300) throw new Error(`xoá storage: HTTP ${r.status} ${r.text.slice(0, 200)}`);
  }
  for (const id of rows) {
    const r = await api('DELETE', `/auth/v1/admin/users/${id}`);
    if (r.status >= 300) throw new Error(`xoá user: HTTP ${r.status} ${r.text.slice(0, 200)}`);
  }
  const left = sql(`select (select count(*) from auth.users where email like 'demo+%@shotbook.invalid') || ' users, ' || (select count(*) from public.profiles where slug = any (${q('{' + DEMOS.map((d) => d.slug).join(',') + '}')}::text[])) || ' profiles, ' || (select count(*) from public.portfolio_media where id = any (${q('{' + [...all].join(',') + '}')}::uuid[])) || ' media';`);
  console.log(`đã xoá ${rows.length} user demo, ${prefixes.length} tệp storage. Còn lại: ${left}`);
}

await ({ seed, verify, cleanup }[cmd])();
