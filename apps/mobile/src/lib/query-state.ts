/** Bốn trạng thái của một lần tải (docs/05 §1.5): đang tải, lỗi, (rỗng do màn hình tự xét), có dữ liệu. */
export type QueryState<T> =
  { status: 'loading' } | { status: 'error' } | { status: 'success'; data: T };
