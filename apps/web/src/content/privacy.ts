import type { LegalDoc } from './legal-types';

/** Chính sách quyền riêng tư — BẢN NHÁP dựa trên docs/15-data-governance.md. Chưa qua rà soát pháp lý. */
export const privacyDoc: LegalDoc = {
  title: 'Chính sách quyền riêng tư',
  intro: [
    `Chính sách này giải thích Shotbook (tên làm việc) thu thập, dùng, lưu và chia sẻ dữ liệu cá nhân như thế nào. Chủ thể vận hành: {{operator}}.`,
    'Shotbook không bán dữ liệu cá nhân và không gắn công cụ theo dõi quảng cáo của bên thứ ba lên trang đặt lịch của khách.',
  ],
  sections: [
    {
      id: 'vai-tro',
      heading: '1. Vai trò của chúng tôi',
      items: [
        'Với dữ liệu của nhiếp ảnh gia (tài khoản, hồ sơ, tài khoản nhận cọc): Shotbook là bên kiểm soát dữ liệu.',
        'Với dữ liệu khách mà nhiếp ảnh gia nhập hoặc khách điền khi đặt lịch: nhiếp ảnh gia quyết định mục đích sử dụng; Shotbook xử lý theo yêu cầu của nhiếp ảnh gia để vận hành dịch vụ.',
      ],
    },
    {
      id: 'du-lieu-thu-thap',
      heading: '2. Dữ liệu chúng tôi thu thập',
      items: [
        'Nhiếp ảnh gia: email đăng nhập (hoặc tài khoản Google nếu bạn chọn), tên hiển thị, đường dẫn đặt lịch, mô tả, ảnh đại diện, số điện thoại, gói chụp và giá, giờ rảnh.',
        'Tài khoản nhận cọc của nhiếp ảnh gia: ngân hàng, số tài khoản, tên chủ tài khoản. Chỉ hiển thị cho khách có đường dẫn thanh toán của đúng lịch đó khi đang chờ cọc.',
        'Khách đặt lịch: họ tên, số điện thoại, Zalo và email (nếu điền), địa điểm chụp, ghi chú, thời điểm đồng ý chính sách và phiên bản đã đồng ý.',
        'Lịch hẹn và tiền cọc: gói, giờ, số tiền cọc, mã nội dung chuyển khoản, trạng thái và lịch sử thay đổi trạng thái.',
        'Mã thiết bị nhận thông báo (push token) của nhiếp ảnh gia.',
        'Dữ liệu chống lạm dụng: địa chỉ IP và số điện thoại được băm một chiều để giới hạn tần suất, không lưu dạng thô.',
        'Báo cáo vi phạm: lý do, nội dung mô tả và thông tin liên hệ (nếu người báo cáo điền).',
        'Nhật ký lỗi kỹ thuật, đã lọc dữ liệu cá nhân.',
      ],
      paragraphs: [
        'Chúng tôi không lưu số thẻ hay thông tin đăng nhập ngân hàng. Xin đừng nhập thông tin nhạy cảm (số căn cước, mật khẩu, số thẻ) vào ô ghi chú.',
      ],
    },
    {
      id: 'muc-dich',
      heading: '3. Mục đích sử dụng',
      items: [
        'Cung cấp dịch vụ đặt lịch: hiển thị trang thợ, chọn giờ, tạo mã VietQR, báo cho nhiếp ảnh gia.',
        'Đăng nhập, bảo mật tài khoản và xác thực lại khi thao tác nhạy cảm.',
        'Gửi thông báo đẩy cho nhiếp ảnh gia (nội dung chỉ ghi chung như "Có lịch mới", không kèm số điện thoại, địa điểm hay ghi chú).',
        'Chống lạm dụng và gian lận; xử lý báo cáo vi phạm; đối soát khi có tranh chấp.',
        'Gỡ lỗi và cải thiện độ ổn định.',
      ],
    },
    {
      id: 'luu-giu',
      heading: '4. Thời gian lưu giữ',
      items: [
        'Dữ liệu tài khoản nhiếp ảnh gia: đến khi tài khoản bị xoá.',
        'Lịch hẹn huỷ hoặc hết hạn không có tiền cọc: tên, số điện thoại, địa điểm, ghi chú của khách được ẩn danh sau 90 ngày.',
        'Lịch hẹn có tiền cọc: giữ khi tài khoản nhiếp ảnh gia còn hoạt động để đối soát.',
        'Sau khi một lịch kết thúc 30 ngày, trang theo đường dẫn chỉ còn thông tin tóm tắt.',
        'Dữ liệu giới hạn tần suất (băm): xoá sau 24 giờ. Hàng chờ thông báo: xoá sau 30 ngày.',
        'Nhật ký ứng dụng: 30 ngày. Báo cáo vi phạm: 12 tháng sau khi đóng. Nhật ký vận hành: 24 tháng.',
        'Khi tài khoản nhiếp ảnh gia bị xoá: hồ sơ bị ẩn ngay; dữ liệu của nhiếp ảnh gia và khách của họ được xoá cứng trong tối đa 30 ngày, trừ phần pháp luật yêu cầu giữ. Bản sao lưu tự hết hạn theo chu kỳ (khoảng 7 ngày với bản sao lưu của nhà cung cấp, tối đa khoảng 4 tuần với bản sao lưu định kỳ riêng).',
      ],
    },
    {
      id: 'ben-xu-ly',
      heading: '5. Bên xử lý và nơi lưu dữ liệu',
      paragraphs: [
        'Chúng tôi dùng các nhà cung cấp dưới đây. Một số nằm ngoài Việt Nam, nghĩa là dữ liệu cá nhân có thể được chuyển ra nước ngoài.',
      ],
      items: [
        'Supabase (cơ sở dữ liệu, đăng nhập, lưu trữ tệp): Singapore (ap-southeast-1).',
        'Cloudflare (phân phối trang web, chống bot Turnstile): mạng biên toàn cầu; Turnstile xử lý tín hiệu trình duyệt và địa chỉ IP để xác minh.',
        'Expo Push Notification Service chuyển tiếp qua Apple (APNs) và Google (FCM) để gửi thông báo: Hoa Kỳ.',
        'Google (đăng nhập bằng tài khoản Google, chỉ khi bạn chọn): toàn cầu; chia sẻ email, tên và mã tài khoản Google.',
        'Sentry (theo dõi lỗi, đã lọc dữ liệu cá nhân): EU hoặc Hoa Kỳ tuỳ cấu hình. [Xác nhận khu vực trước khi ra mắt.]',
      ],
    },
    {
      id: 'chia-se',
      heading: '6. Chia sẻ dữ liệu',
      items: [
        'Thông tin khách đặt lịch được chia sẻ với nhiếp ảnh gia mà khách đặt.',
        'Khách có đường dẫn lịch hẹn xem được thông tin lịch của chính mình, số điện thoại của nhiếp ảnh gia và (khi đang chờ cọc) tài khoản nhận cọc.',
        'Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi có yêu cầu hợp lệ theo pháp luật.',
      ],
    },
    {
      id: 'quyen',
      heading: '7. Quyền của bạn',
      items: [
        'Nhiếp ảnh gia: xem và sửa dữ liệu trong ứng dụng; xoá tài khoản trong ứng dụng; yêu cầu xuất dữ liệu qua email hỗ trợ (xử lý trong vòng 7 ngày).',
        'Khách: liên hệ nhiếp ảnh gia đã nhận lịch để xem, sửa hoặc xoá dữ liệu; nếu không liên hệ được, gửi yêu cầu tới email hỗ trợ bên dưới để chúng tôi chuyển cho nhiếp ảnh gia và hỗ trợ xoá.',
        'Bạn có thể rút lại đồng ý bằng cách liên hệ như trên; lịch đang chờ có thể bị huỷ.',
        'Mỗi yêu cầu được ghi nhận loại, ngày nhận và ngày xử lý.',
      ],
    },
    {
      id: 'bao-mat',
      heading: '8. Bảo mật',
      paragraphs: [
        'Dữ liệu truyền qua HTTPS. Truy cập dữ liệu được phân quyền theo từng tài khoản; số tài khoản ngân hàng không xuất hiện ở danh sách công khai; chúng tôi không ghi số điện thoại, số tài khoản hay token vào nhật ký. Không có hệ thống nào an toàn tuyệt đối; nếu xảy ra sự cố ảnh hưởng đến dữ liệu của bạn, chúng tôi sẽ thông báo theo quy định.',
      ],
    },
    {
      id: 'tre-em',
      heading: '9. Trẻ em',
      paragraphs: [
        'Dịch vụ dành cho người từ đủ 18 tuổi. Nếu bạn là phụ huynh và cho rằng con bạn đã cung cấp dữ liệu, hãy liên hệ để chúng tôi xoá.',
      ],
    },
    {
      id: 'thay-doi',
      heading: '10. Thay đổi chính sách',
      paragraphs: [
        'Khi chính sách thay đổi, chúng tôi cập nhật phiên bản và ngày hiệu lực ở đầu trang và thông báo trong ứng dụng nếu thay đổi đáng kể.',
      ],
    },
    {
      id: 'lien-he',
      heading: '11. Liên hệ',
      paragraphs: [`Chủ thể vận hành: {{operator}}. Địa chỉ: [Địa chỉ liên hệ]. Email: {{email}}.`],
    },
  ],
};
