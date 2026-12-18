import type { LegalDoc } from './legal-types';

/** Điều khoản sử dụng — BẢN NHÁP dựa trên docs/12 (BR), docs/15. Chưa qua rà soát pháp lý. */
export const termsDoc: LegalDoc = {
  title: 'Điều khoản sử dụng',
  intro: [
    `Shotbook (tên làm việc) là công cụ giúp nhiếp ảnh gia tự do tạo một đường dẫn đặt lịch cá nhân, để khách chọn giờ chụp và giữ lịch bằng khoản cọc chuyển thẳng cho nhiếp ảnh gia. Dịch vụ do {{operator}} vận hành ("chúng tôi").`,
    'Khi tạo tài khoản, dùng ứng dụng hoặc đặt lịch qua đường dẫn của nhiếp ảnh gia, bạn đồng ý với các điều khoản dưới đây.',
  ],
  sections: [
    {
      id: 'dich-vu',
      heading: '1. Dịch vụ cung cấp',
      paragraphs: [
        'Shotbook cung cấp ứng dụng cho nhiếp ảnh gia (quản lý hồ sơ, gói chụp, giờ rảnh, lịch hẹn, danh sách khách) và trang web đặt lịch công khai cho khách của họ.',
        'Shotbook không phải bên cung cấp dịch vụ chụp ảnh. Hợp đồng chụp ảnh là thoả thuận trực tiếp giữa nhiếp ảnh gia và khách.',
      ],
    },
    {
      id: 'tai-khoan',
      heading: '2. Tài khoản nhiếp ảnh gia',
      items: [
        'Bạn cung cấp thông tin chính xác (tên hiển thị, số điện thoại, tài khoản nhận cọc) và chịu trách nhiệm về tài khoản của mình.',
        'Đổi tài khoản nhận cọc, đổi email và xoá tài khoản đều yêu cầu xác thực lại để bảo vệ bạn.',
        'Đường dẫn đặt lịch (slug) của bạn có thể bị thay đổi hoặc từ chối nếu trùng, bị đặt trước hoặc mạo danh.',
      ],
    },
    {
      id: 'dat-lich-coc',
      heading: '3. Đặt lịch và tiền cọc',
      items: [
        'Shotbook không giữ tiền của bất kỳ ai. Khoản cọc được khách chuyển trực tiếp vào tài khoản ngân hàng của nhiếp ảnh gia bằng mã VietQR.',
        'Việc xác nhận đã nhận cọc do nhiếp ảnh gia thực hiện thủ công. Nút "Tôi đã chuyển khoản" của khách chỉ là thông báo cho nhiếp ảnh gia, không phải bằng chứng thanh toán.',
        'Lịch được giữ chỗ trong một khoảng thời gian giới hạn; hết thời gian mà nhiếp ảnh gia chưa xác nhận cọc, lịch có thể hết hạn và giờ đó được mở lại.',
        'Số tiền cọc được tính lại ở máy chủ từ gói chụp của nhiếp ảnh gia; giá hiển thị trên thiết bị của khách không có giá trị quyết định.',
      ],
    },
    {
      id: 'huy-hoan-tien',
      heading: '4. Huỷ lịch và hoàn cọc',
      paragraphs: [
        'Chính sách huỷ và hoàn cọc do từng nhiếp ảnh gia tự đặt và công bố trên trang của họ. Việc hoàn cọc (nếu có) là thoả thuận và giao dịch trực tiếp giữa nhiếp ảnh gia và khách.',
        'Shotbook không đứng ra thu, giữ, hoàn hay xử lý tranh chấp về tiền. Chúng tôi chỉ ghi lại lịch sử thay đổi trạng thái lịch để các bên đối chiếu.',
      ],
    },
    {
      id: 'trach-nhiem-nguoi-dung',
      heading: '5. Trách nhiệm và hành vi bị cấm',
      items: [
        'Không dùng Shotbook để lừa đảo, mạo danh, thu cọc khi không có ý định cung cấp dịch vụ, hoặc đăng nội dung vi phạm pháp luật.',
        'Không nhập thông tin nhạy cảm (số căn cước, mật khẩu, số thẻ) vào ô ghi chú.',
        'Không can thiệp trái phép vào hệ thống, thử dò token, hoặc gửi yêu cầu tự động với mục đích gây quá tải.',
        'Nhiếp ảnh gia chịu trách nhiệm với dữ liệu khách mà mình nhập hoặc nhận qua Shotbook và phải dùng đúng mục đích liên hệ, thực hiện buổi chụp.',
      ],
    },
    {
      id: 'bao-cao-vi-pham',
      heading: '6. Báo cáo vi phạm và khoá trang',
      paragraphs: [
        'Bạn có thể báo cáo một trang nhiếp ảnh gia ngay ở chân trang của họ. Chúng tôi có thể tạm khoá hoặc gỡ trang nếu có dấu hiệu vi phạm và sẽ ghi lại lý do xử lý.',
      ],
    },
    {
      id: 'cam-ket-gioi-han',
      heading: '7. Không bảo đảm và giới hạn trách nhiệm',
      paragraphs: [
        'Dịch vụ được cung cấp "như hiện có". Chúng tôi cố gắng vận hành ổn định nhưng không bảo đảm dịch vụ không gián đoạn hay không có lỗi.',
        'Trong phạm vi pháp luật cho phép, chúng tôi không chịu trách nhiệm về thiệt hại phát sinh từ giao dịch giữa nhiếp ảnh gia và khách, gồm tiền cọc, chất lượng buổi chụp hay việc huỷ lịch. [Nội dung giới hạn trách nhiệm cần luật sư xác nhận.]',
      ],
    },
    {
      id: 'du-lieu',
      heading: '8. Dữ liệu cá nhân',
      paragraphs: [
        'Việc thu thập và xử lý dữ liệu cá nhân được mô tả trong Chính sách quyền riêng tư. Với dữ liệu khách mà nhiếp ảnh gia nhập hoặc nhận được, nhiếp ảnh gia quyết định mục đích sử dụng, còn Shotbook xử lý theo yêu cầu của nhiếp ảnh gia để vận hành dịch vụ. [Thoả thuận xử lý dữ liệu chi tiết cần luật sư soạn.]',
      ],
    },
    {
      id: 'cham-dut',
      heading: '9. Chấm dứt và xoá tài khoản',
      paragraphs: [
        'Nhiếp ảnh gia có thể xoá tài khoản trong ứng dụng (Hồ sơ → Xoá tài khoản) hoặc yêu cầu qua trang Xoá tài khoản. Chúng tôi có thể tạm ngưng hoặc chấm dứt tài khoản vi phạm điều khoản.',
      ],
    },
    {
      id: 'thay-doi',
      heading: '10. Thay đổi điều khoản',
      paragraphs: [
        'Khi điều khoản thay đổi đáng kể, chúng tôi sẽ cập nhật phiên bản và ngày hiệu lực ở đầu trang và thông báo trong ứng dụng.',
      ],
    },
    {
      id: 'luat-lien-he',
      heading: '11. Luật áp dụng và liên hệ',
      paragraphs: [
        'Điều khoản này chịu sự điều chỉnh của pháp luật Việt Nam. [Cơ quan giải quyết tranh chấp — chờ luật sư xác nhận.]',
        `Chủ thể vận hành: {{operator}}. Địa chỉ: [Địa chỉ liên hệ]. Liên hệ: {{email}}.`,
      ],
    },
  ],
};
