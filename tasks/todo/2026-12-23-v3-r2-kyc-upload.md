# Todo V3: Upload & Xem Ảnh Hồ Sơ Vay trên Cloudflare R2 (`loan-documents`)

- Ngày tạo: `2026-12-23`
- Plan: [tasks/plan/2026-12-23-v3-r2-kyc-upload.md](../plan/2026-12-23-v3-r2-kyc-upload.md)
- Index: [tasks/todo.md](../todo.md)
Source spec: [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)
API guide: [docs/loan_documents_file/FRONTEND-GUIDE.md](../docs/loan_documents_file/FRONTEND-GUIDE.md)

---

## Task 19: Mở rộng DTO `api.ts`, `loanApi.presignUploadUrls` & Helpers `loanDocuments.ts`

**Description:** Bổ sung kiểu dữ liệu chuẩn cho 3 loại ảnh (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) trong `src/types/api.ts` (tương thích `erasableSyntaxOnly: true`), thêm hàm `presignUploadUrls` gọi `POST /api/loan/upload-urls` vào `src/api/loanApi.ts`, và tạo `src/features/loans/loanDocuments.ts` chứa validate file (`image/jpeg|png|webp`, `1B..5MB`), payload builder (loại bỏ `uploadUrl`/`viewUrl`), và `uploadFileToR2` dùng `XMLHttpRequest` thuần (không gửi `Authorization`, hỗ trợ tiến trình `%` & `AbortSignal`).

**Acceptance criteria:**
- [x] `validateLoanDocumentFile` chấp nhận đúng `image/jpeg`, `image/png`, `image/webp` (`1 byte .. 5_242_880 bytes`) và từ chối file rỗng, vượt `5 MB`, hoặc sai MIME type (`application/pdf`, `image/svg+xml`, ...).
- [x] `hasAllRequiredDocuments` kiểm tra đủ cả 3 loại `SELFIE`, `CCCD_FRONT`, `CCCD_BACK`; `buildLoanDocumentsPayload` chỉ trả `{ docType, objectKey, contentType, fileSize }`.
- [x] `uploadFileToR2` gửi `PUT` binary gốc kèm header `Content-Type` khớp 100%, **không** gửi `Authorization`, **không** bọc `FormData`, và có test Vitest xác minh đầy đủ.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/loanDocuments.test.ts` (5/5 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đối chiếu DTO khớp 100% với mục 2–4 trong `docs/loan_documents_file/FRONTEND-GUIDE.md`.

**Dependencies:** Checkpoint 7

**Files likely touched:**
- `src/types/api.ts`
- `src/api/loanApi.ts`
- `src/features/loans/loanDocuments.ts`
- `tests/loanDocuments.test.ts`

**Estimated scope:** Medium: 4 files

---

## Task 20: Xây dựng Component `KycUploadSection.tsx` (3 ô upload kéo-thả) & CSS

**Description:** Tạo `src/features/loans/KycUploadSection.tsx` hiển thị 3 ô upload cố định (`Ảnh chân dung cá nhân`, `CCCD mặt trước`, `CCCD mặt sau` với `capture="user"` / `"environment"` trên mobile). Hỗ trợ chọn file, kéo-thả, xem thumbnail cục bộ (tự `URL.revokeObjectURL` khi thay/xóa/unmount), thanh tiến trình `%` từng ảnh, trạng thái `Đã tải lên R2`, thông báo lỗi rõ ràng từng ô và nút **Thử lại** riêng cho ảnh lỗi.

**Acceptance criteria:**
- [x] Đủ 3 slot riêng biệt (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`), hỗ trợ cả bàn phím (`label` / `button` chuẩn) lẫn kéo-thả và tương thích cả Light/Dark mode + mobile `390×844`.
- [x] Hiển thị thanh tiến trình `%` và trạng thái độc lập cho từng ảnh; mọi object URL xem trước đều được `URL.revokeObjectURL` sạch khi thay/xóa/unmount.
- [x] Lỗi validate định dạng/dung lượng hiển thị inline ngay tại đúng ô bị lỗi.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra trực tiếp trên trình duyệt Light/Dark mode, kéo-thả file sai loại (báo lỗi inline) và file hợp lệ (hiện thumbnail).

**Dependencies:** Task 19

**Files likely touched:**
- `src/features/loans/KycUploadSection.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 21: Tích hợp Upload 3 Bước vào Create Loan Modal (`LoanOperations.tsx`)

**Description:** Ghép `KycUploadSection` vào Create Loan Modal trong `src/features/loans/LoanOperations.tsx` và điều phối trọn vẹn luồng 3 bước: `POST /api/loan/upload-urls` (chỉ xin link cho các ảnh chưa upload thành công) → song song `uploadFileToR2` (`Promise.allSettled`) → `POST /api/loan` kèm mảng `documents` (3 `objectKey`). Giữ nguyên `objectKey` đã upload khi 1 ảnh khác lỗi hoặc khi Bước 3 trả lỗi (ví dụ trùng `requestId`), và sửa nhãn nhỏ còn sót `request_Id` → `requestId`.

**Acceptance criteria:**
- [x] Không cho gọi API tạo đơn khi thiếu bất kỳ ảnh nào trong 3 ảnh bắt buộc (hiển thị lỗi rõ ràng ngay khu vực ảnh).
- [x] Nếu 1 trong 3 ảnh `PUT` R2 lỗi (hoặc `POST /api/loan` lỗi), giữ lại `objectKey` của các ảnh đã lên R2 thành công để người dùng sửa và bấm gửi lại mà không phải tải lại cả 3 ảnh.
- [x] Sau khi `POST /api/loan` trả `201 Created`: reset toàn bộ state ảnh + revoke object URLs, đóng modal, hiện toast thành công và invalidate `queryKeys.loans.all`; nhãn input mã yêu cầu hiển thị đúng `requestId`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Xác nhận tab Network trên Backend thật khi submit chạy đúng thứ tự `upload-urls` → 3× `PUT` R2 (không `Authorization`) → `POST /api/loan` đủ 3 `documents`.

**Dependencies:** Task 20

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Checkpoint 8: After Tasks 19–21 (V3 Upload Flow Complete)
- [x] Toàn bộ test suite (`npm test -- --run`) và `npm run build` pass sạch
- [x] **Cập nhật sau V3:** Đã chuyển sang **Eager Upload** (tải ngầm ngay khi chọn từng ảnh với `AbortController` + sequence guard riêng từng ô; bấm **Gửi đơn vay** gửi thẳng `POST /api/loan` tức thì khi 3 ảnh đã xong). *(Cần bật Lifecycle Rule xóa `temp/` sau 24h trên R2.)*

---

## Task 22: Xây dựng Component `KycDocumentViewer.tsx` & Lightbox Phóng to

**Description:** Tạo `src/features/loans/KycDocumentViewer.tsx` hiển thị 3 ảnh hồ sơ vay (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) từ `documents[].viewUrl` trong Loan Detail Drawer. Bao gồm: empty state gọn cho hồ sơ cũ chưa có ảnh, bắt `onError` hiển thị nút **Làm mới liên kết ảnh** khi `viewUrl` hết hạn (`15 phút`), và **Lightbox phóng to** (có nút xoay 90° cho ảnh CCCD bị chụp ngược) đóng sạch bằng phím `Escape` hoặc click nền.

**Acceptance criteria:**
- [x] Hiển thị đúng 3 nhãn tiếng Việt, định dạng và dung lượng file gọn gàng trên cả Light/Dark mode.
- [x] Khi `<img>` báo lỗi tải (hết hạn `viewUrl`), hiển thị thông báo ngắn kèm nút **Làm mới liên kết ảnh** gọi callback `onRefresh()`.
- [x] Khi bấm mở Lightbox, báo trạng thái `onLightboxOpenChange(true)` để lớp cha chặn `Escape` đóng nhầm Drawer phía dưới; hỗ trợ xoay 90° trái/phải và đặt lại góc xoay khi đóng.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra hiển thị 3 thumbnail thật, trạng thái lỗi ảnh hết hạn và thao tác Lightbox + xoay 90° trên Desktop & Mobile.

**Dependencies:** Task 19

**Files likely touched:**
- `src/features/loans/KycDocumentViewer.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 23: Gắn `KycDocumentViewer` vào Loan Detail Drawer (`LoanOperations.tsx`)

**Description:** Tích hợp `KycDocumentViewer` vào phần chi tiết của Loan Detail Drawer trong `src/features/loans/LoanOperations.tsx`. Đặt `staleTime: 60_000` cho `detailQuery` (thấp hơn nhiều so với TTL `15 phút` của `viewUrl`), nối nút **Làm mới liên kết ảnh** với `detailQuery.refetch()`, và bảo đảm nhấn `Escape` khi Lightbox đang mở chỉ đóng Lightbox (giữ nguyên Drawer phía dưới).

**Acceptance criteria:**
- [x] Mở Drawer chi tiết gọi `GET /api/loan/{id}` (`staleTime: 60_000`) và hiển thị `KycDocumentViewer` ngay dưới lưới thông tin hồ sơ.
- [x] Khi `Lightbox` đang mở, nhấn `Escape` chỉ đóng `Lightbox`; nhấn `Escape` lần tiếp theo mới đóng Drawer.
- [x] Giữ nguyên toàn bộ hành vi hiện tại của `/loans` (sort `created_on`, auto-polling `15s`, bộ lọc, RBAC `loan:write`/`loan:delete`).

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Mở Drawer → bấm vào ảnh mở Lightbox → nhấn `Escape` lần 1 (chỉ đóng Lightbox) → nhấn `Escape` lần 2 (đóng Drawer).

**Dependencies:** Task 21, Task 22

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`

**Estimated scope:** Small: 1 file

---

## Task 24: Đồng bộ Spec & Tài liệu Kiến trúc sau khi Ship V3

**Description:** Gộp mô tả cuối cùng của tính năng Upload/Xem ảnh R2 vào `spec/SPEC-loan-management.md`, đổi trạng thái `spec/SPEC-loan-documents.md` sang `Status: implemented`, cập nhật `docs/ARCHITECTURE.md` (liệt kê các file mới trong `src/features/loans/`) và cập nhật checkbox thực tế trong `tasks/todo.md`.

**Acceptance criteria:**
- [x] `spec/SPEC-loan-documents.md` được đánh dấu `Status: implemented`.
- [x] `spec/SPEC-loan-management.md` phản ánh đúng luồng 3 bước R2 và `documents[]`.
- [x] `docs/ARCHITECTURE.md` cập nhật đúng danh sách file mới trong `src/features/loans/`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đọc lướt 3 file tài liệu đảm bảo không có tên endpoint/DTO lỗi thời.

**Dependencies:** Task 23

**Files likely touched:**
- `spec/SPEC-loan-documents.md`
- `spec/SPEC-loan-management.md`
- `docs/ARCHITECTURE.md`
- `tasks/todo.md`

**Estimated scope:** Small: 4 files

---

## Checkpoint 9: Final Verification (V3 Complete)
- [x] Toàn bộ test suite pass 100%: `npm test -- --run` (10/10 files, 28/28 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [x] Đã chạy `impeccable detect` (`0` antipattern) và áp dụng chỉnh sửa tương phản badge, sàn chữ `12px`, focus ring
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (CORS, PUT, xem `viewUrl`, Lightbox & xóa đơn)

---
