/** Trang xoá tài khoản (Google Play yêu cầu link ngoài app). Nguồn: docs/12 BF-13, docs/15 §4–5. */
export const deleteAccountContent = {
  title: 'Xoá tài khoản Shotbook',
  intro:
    'Trang này dành cho nhiếp ảnh gia có tài khoản Shotbook muốn xoá tài khoản và dữ liệu liên quan. Cách nhanh nhất là xoá ngay trong ứng dụng.',
  inApp: {
    heading: 'Cách 1: Xoá trong ứng dụng',
    steps: [
      'Mở ứng dụng Shotbook và đăng nhập.',
      'Vào Hồ sơ → Xoá tài khoản.',
      'Đọc cảnh báo (kèm số lịch sắp tới còn hiệu lực).',
      'Xác thực lại bằng mã OTP gửi về email và nhập chữ "XOA" để xác nhận.',
    ],
    note: 'Bước xác thực lại là bắt buộc để không ai khác xoá được tài khoản của bạn.',
  },
  outside: {
    heading: 'Cách 2: Gửi yêu cầu qua email',
    intro:
      'Nếu bạn không mở được ứng dụng (mất điện thoại, gỡ app, không đăng nhập được), hãy gửi email theo hướng dẫn:',
    items: [
      'Gửi từ đúng địa chỉ email bạn dùng để đăng nhập Shotbook.',
      'Tiêu đề: "Xoá tài khoản Shotbook".',
      'Nội dung: tên hiển thị và đường dẫn đặt lịch của bạn để chúng tôi nhận ra tài khoản; ghi rõ bạn muốn xoá toàn bộ tài khoản.',
      'Không gửi mật khẩu, số thẻ hay số căn cước qua email.',
    ],
    after:
      'Chúng tôi có thể hỏi thêm một bước xác minh trước khi xoá và sẽ trả lời xác nhận khi đã xử lý (dự kiến trong vòng 7 ngày).',
    emailLabel: 'Email tiếp nhận yêu cầu',
    emailPending:
      'Email tiếp nhận đang được cập nhật. Vui lòng quay lại sau hoặc xoá trong ứng dụng.',
    subject: 'Xoá tài khoản Shotbook',
  },
  whatHappens: {
    heading: 'Điều gì xảy ra khi xoá',
    immediate: {
      heading: 'Ngay lập tức',
      items: [
        'Hồ sơ bị ẩn; trang đặt lịch và các link thanh toán báo "Không còn khả dụng".',
        'Các thiết bị bị đăng xuất và mã nhận thông báo bị xoá.',
      ],
    },
    deleted: {
      heading: 'Bị xoá trong tối đa 30 ngày',
      items: [
        'Hồ sơ, gói chụp, giờ rảnh, tài khoản nhận cọc.',
        'Danh sách khách và lịch hẹn của bạn, gồm tên, số điện thoại, địa điểm và ghi chú của khách.',
        'Email đăng nhập và dữ liệu thiết bị.',
      ],
    },
    retained: {
      heading: 'Có thể được giữ lại',
      items: [
        'Chứng từ thanh toán gói trả phí (nếu bạn từng dùng) trong thời hạn pháp luật về kế toán, thuế yêu cầu.',
        'Nhật ký vận hành đã ẩn danh, giữ tối đa 24 tháng.',
        'Bản sao lưu: tự hết hạn theo chu kỳ (khoảng 7 ngày với sao lưu của nhà cung cấp, tối đa khoảng 4 tuần với sao lưu định kỳ riêng); dữ liệu đã xoá sẽ biến mất khỏi sao lưu sau chu kỳ này.',
      ],
    },
  },
  warnings: {
    heading: 'Lưu ý trước khi xoá',
    items: [
      'Việc xoá không thể hoàn tác sau khi dữ liệu bị xoá cứng.',
      'Lịch sắp tới của khách sẽ không còn quản lý được trong Shotbook; hãy báo khách trước.',
      'Nếu cần bản sao danh sách khách và lịch, hãy yêu cầu xuất dữ liệu qua email trước khi xoá.',
    ],
  },
  customers: {
    heading: 'Bạn là khách đã đặt lịch?',
    body: 'Dữ liệu của khách do nhiếp ảnh gia bạn đặt lịch quản lý. Hãy liên hệ họ để xem, sửa hoặc xoá; nếu không liên hệ được, gửi yêu cầu tới email ở trên, chúng tôi sẽ chuyển cho nhiếp ảnh gia và hỗ trợ xoá.',
  },
} as const;
