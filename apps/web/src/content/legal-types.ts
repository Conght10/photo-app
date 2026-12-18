export type LegalSection = {
  id: string;
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly string[];
};

export type LegalDoc = {
  title: string;
  intro: readonly string[];
  sections: readonly LegalSection[];
};

export const legalChrome = {
  draftBanner: 'Bản nháp — đang chờ rà soát pháp lý',
  draftBannerDetail:
    'Nội dung dưới đây chưa được luật sư rà soát và có thể thay đổi trước khi ra mắt chính thức.',
  versionLabel: 'Phiên bản',
  effectiveLabel: 'Có hiệu lực từ',
  tocLabel: 'Mục lục',
  backHome: 'Về trang chủ',
} as const;
