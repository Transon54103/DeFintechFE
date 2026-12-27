# Spec: Loan Management (`/api/loan`) (`loan-management`) — V4

Module ID: `loan-management`
Depends on: `auth-client` ([SPEC-auth-client.md](./SPEC-auth-client.md))
Capability Map: [capability-map.md](./capability-map.md)

## Objective

Nâng cấp phân hệ **Thao tác Khoản vay** tại đường dẫn `/loans` để làm việc 100% với REST API thực tế `/api/loan` của `.NET 8 DeFintechService` và tuân thủ phân quyền `loan:read`, `loan:write`, `loan:delete`.

Người vận hành có quyền tương ứng có thể:
- Xem và lọc danh sách đơn vay theo **phân trang phía server** (`GET /api/loan?pageNumber=1&pageSize=20`, sắp xếp `Id DESC`, đọc `totalPages` từ Backend), nhận diện rõ các đơn đang chờ Hangfire job thẩm định (`status = 0: Pending`, `1: Processing`) và kết quả sau thẩm định (`APPROVE`, `REJECT`, `MANUAL`, `CONTRACT_INT_FAIL`, `ERROR`). *(Chi tiết chuẩn phân trang chung tại [SPEC-pagination.md](./SPEC-pagination.md).)*
- Tạo đơn vay mới (`POST /api/loan`) với đầy đủ 5 trường chuẩn (`requestId`, `cicScore`, `fullName`, `loanAmount`, `term`) **và bắt buộc đính kèm 3 ảnh định danh trên Cloudflare R2** (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) theo cơ chế **tải ngầm ngay khi chọn ảnh (Eager Upload)** (`POST /api/loan/upload-urls` → `PUT <uploadUrl>` trực tiếp R2; khi bấm Gửi đơn vay sẽ gọi thẳng `POST /api/loan` kèm `documents[]`, cần bật Lifecycle Rule tự xóa `temp/` sau 24h trên R2).
- Xem chi tiết đơn vay (`GET /api/loan/{id}` kèm `documents[].viewUrl` có hiệu lực `15 phút`, hỗ trợ Lightbox phóng to/xoay 90° và nút làm mới liên kết khi hết hạn).
- Xem, tải xuống và tạo/tạo lại **Hợp đồng vay PDF** (`GET /api/loan/{id}/contract`, `POST /api/loan/{id}/contract/generate`) ngay trong Drawer đối với đơn `APPROVE` / `CONTRACT_INT_FAIL` (chi tiết tại [SPEC-loan-contract-pdf.md](./SPEC-loan-contract-pdf.md)).
- Xóa đơn vay (`DELETE /api/loan/{id}` trả `204 No Content`) kèm hộp thoại xác nhận an toàn.

## Tech Stack

- Kế thừa toàn bộ stack của `auth-client` (React 19, TypeScript, Vite, `react-router-dom`, `lucide-react`, `vitest`).

## Commands

```bash
Dev:   npm run dev
Build: npm run build
Test:  npm test -- --run
```

## Project Structure

```text
src/
  api/
    loanApi.ts                 → GET /api/loan, GET /api/loan/{id}, POST /api/loan/upload-urls, POST /api/loan, DELETE /api/loan/{id}
  features/
    loans/
      LoanOperations.tsx       → Bảng danh sách (sort created_on, polling 15s), bộ lọc, Modal tạo đơn 3 bước R2, Drawer chi tiết
      BadgesAndSelect.tsx      → StatusBadge, ResultBadge (APPROVE/REJECT/MANUAL/CONTRACT_INT_FAIL/ERROR), FilterDropdown
      loanDocuments.ts         → Validate file (JPEG/PNG/WEBP, 1B..5MB), payload builder, uploadFileToR2 (XHR, không gửi JWT)
      KycUploadSection.tsx     → 3 ô upload kéo-thả, preview tự revokeObjectURL, tiến trình %, retry riêng từng ảnh
      KycDocumentViewer.tsx    → Lưới 3 ảnh trong Drawer, xử lý hết hạn viewUrl, Lightbox phóng to + xoay 90°
      LoanContractPanel.tsx    → Trạng thái hợp đồng PDF (polling 4s), copy SHA-256, xác nhận tạo lại & Modal xem PDF iframe
tests/
  loanApi.test.ts              → Kiểm thử mapping payload POST (requestId, term) và xử lý DELETE 204
  loanDocuments.test.ts        → Kiểm thử validate file, payload builder, presign API và uploadFileToR2 không gửi Authorization
  loanContract.test.ts         → Kiểm thử getContract (200/404), generateContract, isContractUrlExpired & LoanContractConfig PascalCase
```

## Code Style

Payload tạo đơn vay sử dụng tên trường `requestId` (`camelCase`) và `term` (số nguyên tháng) theo DTO C#:

```typescript
export interface CreateLoanOrderRequest {
  requestId: string;
  cicScore: number;
  fullName: string;
  loanAmount: number;
  term: number;
}

export async function deleteLoanById(id: number): Promise<void> {
  await httpClient.delete<void>(`/api/loan/${id}`);
}
```

## Testing Strategy

- Unit test trong `tests/loanApi.test.ts`:
  - Kiểm tra `createLoanOrder` gửi đúng JSON body `{ requestId, cicScore, fullName, loanAmount, term }` tới `POST /api/loan` và xử lý đúng phản hồi `201 Created` khi server chỉ trả `{ statusCode: 201, success: true, message }` (không bắt buộc có `data` object).
  - Kiểm tra `deleteLoanById(16)` gọi đúng `DELETE /api/loan/16` (dùng `id` số nguyên của bản ghi, không truyền nhầm chuỗi `REQ-...`) và xử lý thành công HTTP `204 No Content`.

## Boundaries

- **Always:**
  - Ẩn nút **"+ Tạo khoản vay"** nếu user không có quyền `loan:write`.
  - Ẩn nút **"Xóa"** trên dòng và trong Drawer chi tiết nếu user không có quyền `loan:delete`.
  - Hiển thị rõ thông báo sau khi tạo đơn: đơn mới ở trạng thái `Pending (0)` và sẽ được Hangfire `appraisal-job` tự động quét thẩm định mỗi phút (kèm nút **Làm mới** hoặc tùy chọn tự động làm mới danh sách khi có đơn `Pending` / `Processing`).
  - Xử lý đầy đủ các giá trị `result`: `"APPROVE"`, `"REJECT"`, `"MANUAL"`, `"CONTRACT_INT_FAIL"`, `"ERROR"`, và trạng thái rỗng/`null` khi đơn chưa thẩm định xong.
- **Ask first:**
  - Bổ sung tính năng sửa đơn vay (`PUT /api/loan/{id}`) — hiện tại Backend đang là stub rỗng nên tuyệt đối không hiển thị nút Sửa trên UI.
- **Never:**
  - Truyền `loan.requestId` (chuỗi `"REQ-..."`) vào path `DELETE /api/loan/{requestId}` — tài liệu mục 7.5 quy định rõ tham số đường dẫn này là `id` số nguyên (`int`).

## Success Criteria

1. Trang `/loans` tải danh sách thực từ `GET /api/loan`, lọc chính xác theo `status` (`0`, `1`, `2`), `result` (`APPROVE`, `REJECT`, `MANUAL`, `CONTRACT_INT_FAIL`, `ERROR`, hoặc `Chưa có kết quả`) và tìm kiếm theo `requestId` / `fullName` / `id`.
2. Form **Tạo khoản vay** validate đầy đủ `requestId`, `fullName`, `cicScore`, `loanAmount > 0`, `term > 0`; gửi `POST /api/loan` nhận `201` sẽ hiển thị `res.message` và tải lại danh sách.
3. Click vào dòng mở Drawer gọi `GET /api/loan/{id}` hiển thị chi tiết bản ghi (xử lý gọn trường hợp `404`).
4. Nút **Xóa đơn vay** (chỉ hiện khi có `loan:delete`) mở popup xác nhận nêu rõ mã đơn & tên khách hàng, gọi `DELETE /api/loan/{id}`, nhận `204` và cập nhật ngay danh sách.
5. `npm test -- --run` và `npm run build` vượt qua 100%.

## Out of Scope (Deferred)

- Chỉnh sửa đơn vay (`PUT /api/loan/{id}`) — Chờ Backend triển khai logic thực tế cho stub endpoint này.
- Phân trang phía server cho `/api/loan` — Hiện tại `GET /api/loan` trả mảng `LoanOrder[]` không phân trang.

## Open Questions

- Không còn câu hỏi mở cho module này.
