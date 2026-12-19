export const ownerReviewStrings = {
  eyebrow: 'ĐÁNH GIÁ', title: 'Đánh giá của tôi',
  all: (n: number) => 'Tất cả ' + n, unanswered: (n: number) => 'Chưa trả lời ' + n,
  empty: 'Chưa có đánh giá. Đánh giá xuất hiện sau khi khách chụp xong qua Shotbook.', emptyUnanswered: 'Bạn đã trả lời hết.',
  reply: 'Trả lời', report: 'Báo cáo đánh giá', submitReply: 'Gửi trả lời', sendReport: 'Gửi báo cáo',
  confirmTitle: 'Gửi trả lời?', confirmBody: 'Bạn không xoá hoặc sửa được sau khi gửi.', confirm: 'Gửi', cancel: 'Xem lại',
  replyPlaceholder: 'Viết câu trả lời (tối đa 500 ký tự)', reportTitle: 'Báo cáo đánh giá',
  reportSent: 'Đã gửi báo cáo. Cảm ơn bạn.', replySent: 'Đã gửi trả lời.', failed: 'Chưa hoàn tất được. Thử lại nhé.', alertTitle: 'Thông báo',
  replyExists: 'Bạn đã trả lời đánh giá này rồi.', replyRejected: 'Câu trả lời không được chứa SĐT, liên kết hoặc ký tự lạ. Sửa lại rồi gửi nhé.',
  rateLimited: 'Bạn thao tác nhiều quá. Thử lại sau nhé.', notFound: 'Không tìm thấy đánh giá này.', reportExists: 'Bạn đã báo cáo đánh giá này rồi.',
  held: 'Đang chờ Shotbook xem xét', hidden: 'Đã bị ẩn',
  footnote: 'Chỉ khách đã chụp xong qua Shotbook mới viết được đánh giá.',
  reasons: [
    { value: 'fake_review', label: 'Không có thật' }, { value: 'harassment', label: 'Xúc phạm' },
    { value: 'wrong_info', label: 'Thông tin sai' }, { value: 'spam', label: 'Spam' },
    { value: 'inappropriate', label: 'Không phù hợp' }, { value: 'coerced_review', label: 'Bị ép buộc' },
  ] as const,
} as const;
