/** Cọc mặc định của gói đầu tiên; thợ sửa sau trong Cài đặt › Gói chụp. */
export const DEFAULT_DEPOSIT_PERCENT = 30;

export const onboardingStrings = {
  progress: (step: number) => `Bước ${step}/3`,
  step1Title: 'Tên & link đặt lịch',
  step1Intro: 'Khách sẽ thấy tên này và đặt lịch qua link bên dưới.',
  displayName: 'Tên hiển thị',
  displayNamePlaceholder: 'Vd. Nguyễn An Photography',
  displayNameRequired: 'Nhập tên hiển thị.',
  linkPreview: 'Link đặt lịch của bạn',
  editSlug: 'Sửa link',
  slug: 'Link đặt lịch',
  slugAvailable: 'Link còn trống',
  slugChecking: 'Đang kiểm tra…',
  slugInvalid: 'Chỉ dùng chữ thường không dấu, số và dấu gạch ngang (3–30 ký tự).',
  slugTaken: 'Link này đã có người dùng. Thử thêm số hoặc tên vùng.',
  terms: 'Tôi đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư',
  termsRequired: 'Bạn cần đồng ý điều khoản để tiếp tục.',
  step2Title: 'Gói chụp đầu tiên',
  step2Intro: 'Một gói là đủ để khách đặt được ngay. Thêm gói khác sau.',
  packageName: 'Tên gói',
  packageNamePlaceholder: 'Vd. Chân dung ngoài trời',
  packageNameRequired: 'Nhập tên gói.',
  price: 'Giá (₫)',
  pricePlaceholder: '1.500.000',
  pricePreview: (price: string, deposit: string) =>
    `Khách thấy ${price} · cọc ${DEFAULT_DEPOSIT_PERCENT}% = ${deposit}`,
  priceInvalid: 'Giá phải là số nguyên dương.',
  duration: 'Thời lượng',
  /** BF-01: giờ rảnh mặc định T2–T7 09:00–18:00 (data/types.ts DEFAULT_AVAILABILITY). */
  defaultHours: 'Giờ rảnh mặc định: T2–T7, 09:00–18:00. Sửa sau trong Cài đặt.',
  step3Title: 'Tài khoản nhận cọc',
  step3Body: 'Khách chuyển cọc thẳng vào tài khoản của bạn qua mã VietQR. Shotbook không giữ tiền.',
  later: 'Để sau',
  bankReauthLater:
    'Đã quá 10 phút từ lúc đăng nhập nên cần xác thực lại. Bấm "Để sau" rồi thêm trong Cài đặt › Nhận cọc.',
  laterNote: 'Nếu để sau, khách chưa cọc được cho tới khi bạn thêm. App sẽ nhắc ở màn Hôm nay.',
  finish: 'Hoàn tất',
} as const;
