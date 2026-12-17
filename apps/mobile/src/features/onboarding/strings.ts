/** Cọc mặc định của gói đầu tiên; thợ sửa sau trong Cài đặt › Gói chụp. */
export const DEFAULT_DEPOSIT_PERCENT = 30;

export const onboardingStrings = {
  progress: (step: number) => `Bước ${step}/3`,
  step1Title: 'Tên và link đặt lịch',
  step1Intro: 'Khách sẽ thấy tên này và đặt lịch qua link bên dưới.',
  displayName: 'Tên hiển thị',
  displayNamePlaceholder: 'Ví dụ: Nguyễn An Photography',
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
  packageNamePlaceholder: 'Ví dụ: Chân dung ngoài trời',
  packageNameRequired: 'Nhập tên gói.',
  price: 'Giá (₫)',
  pricePlaceholder: '1.500.000',
  pricePreview: (price: string, deposit: string) =>
    `Khách thấy giá ${price}, cọc ${DEFAULT_DEPOSIT_PERCENT}% (${deposit})`,
  priceInvalid: 'Giá phải là số nguyên dương.',
  duration: 'Thời lượng',
  packageSaveLost:
    'Chưa cập nhật được gói vừa tạo. Hãy để nguyên thông tin đã nhập trước đó để tiếp tục, rồi sửa gói trong Cài đặt › Gói chụp.',
  /** BF-01: giờ rảnh mặc định Thứ 2–Thứ 7, 09:00–18:00 (data/types.ts DEFAULT_AVAILABILITY). */
  defaultHours: 'Giờ rảnh mặc định: Thứ 2–Thứ 7, 09:00–18:00. Bạn đổi được trong Cài đặt.',
  step3Title: 'Tài khoản nhận cọc',
  step3Body: 'Khách chuyển cọc thẳng vào tài khoản của bạn qua mã VietQR. Shotbook không giữ tiền.',
  later: 'Để sau',
  bankReauthLater:
    'Đã quá 10 phút kể từ lúc đăng nhập nên chưa lưu được. Bấm "Để sau", rồi thêm trong Cài đặt › Tài khoản nhận cọc.',
  laterNote: 'Nếu để sau, khách chưa thể cọc cho đến khi bạn thêm tài khoản. Shotbook sẽ nhắc bạn ở màn Hôm nay.',
  finish: 'Hoàn tất',
  leaveA11y: 'Thoát thiết lập',
  leaveTitle: 'Thoát thiết lập?',
  leaveBody: 'Bạn sẽ bị đăng xuất. Lần sau đăng nhập, bạn quay lại đúng bước đang làm dở.',
  leaveStay: 'Ở lại',
  leaveConfirm: 'Đăng xuất',
} as const;
