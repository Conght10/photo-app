/** Bỏ dấu để tìm "tran" ra "Trần". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Tìm khách theo tên (không dấu) hoặc ≥3 chữ số của SĐT (chấp nhận gõ 0912… hay +84912…). */
export function matchClient(client: { name: string; phone: string }, term: string): boolean {
  const t = term.trim();
  if (!t) return true;
  if (fold(client.name).includes(fold(t))) return true;
  const digits = t.replace(/\D/g, '');
  if (digits.length < 3) return false;
  const local = client.phone.replace(/^\+84/, '0');
  return local.includes(digits) || client.phone.replace('+', '').includes(digits);
}
