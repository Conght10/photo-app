import { slugSchema } from '@shotbook/shared';

/** Gợi ý slug từ tên hiển thị: "Nguyễn Văn An" → "nguyen-van-an". */
export function suggestSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
}

export function checkSlug(slug: string, taken: ReadonlySet<string>): 'ok' | 'invalid' | 'taken' {
  if (!slugSchema.safeParse(slug).success) return 'invalid';
  return taken.has(slug) ? 'taken' : 'ok';
}
