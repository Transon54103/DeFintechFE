# Spec Delta: Upload Ảnh Hồ Sơ Vay lên Cloudflare R2 (`loan-documents`)

Status: implemented
Module ID: `loan-management` (delta)
Original Spec: [SPEC-loan-management.md](./SPEC-loan-management.md)
API Reference: [docs/loan_documents_file/FRONTEND-GUIDE.md](../docs/loan_documents_file/FRONTEND-GUIDE.md)

## Assumptions

1. Triển khai theo đúng **3 bước Presigned URL** trong `docs/loan_documents_file/FRONTEND-GUIDE.md` (`POST /api/loan/upload-urls` → `PUT <uploadUrl>` trực tiếp R2 → `POST /api/loan` kèm 3 `documents`).
2. CloudFlare R2 Bucket đã được cấu hình Private Access và CORS (`PUT`, `GET`, `HEAD`, `AllowedHeaders: ["Content-Type"]`) cho origin dev (`http://localhost:5173`) và production.
3. Sử dụng **100% stack hiện có** (`React 19`, `TypeScript`, `TanStack Query v5`, `ToastContext`, `useEscapeKey`, `useBodyScrollLock`, `Vitest`) — **không** cài thêm dependency mới.
4. `file.type` đôi lúc có thể rỗng trên một số trình duyệt/thiết bị khi kéo-thả; spec giữ kiểm tra chuẩn theo `contentType` whitelist (`image/jpeg`, `image/png`, `image/webp`) và để mục xử lý fallback extension trong Open Questions nếu cần.
5. `documents` trên `GET /api/loan/{id}` giữ dạng optional (`documents?: LoanDocumentView[]`) để hiển thị an toàn các hồ sơ cũ được tạo trước khi tính năng này ra mắt.

---

## Objective

Mở rộng phân hệ `/loans` (`src/features/loans/`) để:
1. Bắt buộc đính kèm **đủ 3 ảnh hồ sơ vay** (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) khi tạo khoản vay mới qua luồng đẩy thẳng lên **Cloudflare R2 Private Bucket**.
2. Hiển thị rõ **3 ảnh hồ sơ vay** (`viewUrl` có hiệu lực `15 phút`) trong **Loan Detail Drawer** khi xem `GET /api/loan/{id}`, kèm hỗ trợ phóng to để chuyên viên thẩm định soi rõ thông tin CCCD và nút làm mới liên kết khi URL hết hạn.

---

## Current Behavior

Theo [SPEC-loan-management.md](./SPEC-loan-management.md):
- Modal **Tạo khoản vay mới** trong `src/features/loans/LoanOperations.tsx` chỉ nhập 5 trường (`requestId`, `cicScore`, `fullName`, `loanAmount`, `term`) và gọi thẳng `POST /api/loan`.
- Drawer chi tiết (`GET /api/loan/{id}`) chỉ hiển thị thông tin văn bản/số (`cicScore`, `loanAmount`, `term`, `requestId`, `status`, `result`, timestamps), chưa có khu vực ảnh đính kèm.
- *Lưu ý hiện trạng:* nhãn input mã yêu cầu trong Create Modal hiện vẫn còn chữ `request_Id` (sẽ đồng bộ thành `requestId` khi triển khai delta này).

---

## New Behavior

### 1. Luồng Tạo Hồ Sơ Vay Kèm 3 Ảnh (Create Loan Modal)
- Bổ sung khu vực **`KycUploadSection`** gồm đúng **3 ô cố định**:
  1. `SELFIE` — **Ảnh chân dung cá nhân** (`capture="user"` trên mobile)
  2. `CCCD_FRONT` — **CCCD mặt trước** (`capture="environment"` trên mobile)
  3. `CCCD_BACK` — **CCCD mặt sau** (`capture="environment"` trên mobile)
- Hỗ trợ bấm chọn tệp và kéo-thả trực tiếp vào từng ô.
- **Validate ngay tại UI** trước khi gọi API:
  - Đủ cả 3 loại `SELFIE`, `CCCD_FRONT`, `CCCD_BACK` (mỗi loại đúng 1 ảnh, không trùng).
  - `contentType` thuộc `image/jpeg`, `image/png`, `image/webp`.
  - `fileSize` trong khoảng `1 byte` đến `5_242_880 bytes` (`5 MB`).
- Tạo thumbnail xem trước cục bộ bằng `URL.createObjectURL(file)` và **bắt buộc `URL.revokeObjectURL`** khi thay ảnh, xóa ảnh hoặc đóng/unmount modal.
- **Cơ chế tải ngầm ngay khi chọn ảnh (Eager Upload):**
  - Ngay khi người dùng chọn/thả từng ảnh hợp lệ (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`), Frontend **tự động** chạy độc lập: `POST /api/loan/upload-urls` (1 file) → `PUT <uploadUrl>` trực tiếp lên Cloudflare R2 (`XMLHttpRequest` thuần có tiến trình `%`, **không** gửi header `Authorization`, **không** bọc `FormData`, header `Content-Type` khớp 100%).
  - Người dùng **vẫn có thể tiếp tục chọn 2 ảnh còn lại hoặc nhập form** trong lúc ảnh đang tải ngầm.
  - Mỗi ô có **`AbortController` và sequence guard riêng** — đổi/xóa ảnh đang tải sẽ hủy đúng request của ô đó và không cho response cũ ghi đè file mới.
  - Lỗi định dạng, CORS, hoặc mạng được báo **ngay lập tức** tại đúng ô kèm nút **Thử lại** riêng.
  - Khi bấm **Gửi đơn vay**:
    - Nếu cả 3 ảnh đã ở trạng thái `uploaded` (`objectKey` sẵn có): gọi thẳng **`POST /api/loan`** gần như tức thì (không phải chờ upload lại).
    - Nếu có ảnh đang `uploading`: nút **Gửi đơn vay** tạm vô hiệu kèm trạng thái *Đang tải ảnh...* để tránh gửi sớm.
    - Nếu có ảnh đang `error`: tự động kích hoạt tải lại ảnh lỗi và báo rõ cho người dùng.
  - *Lưu ý hạ tầng R2:* khuyến nghị bật **Lifecycle Rule tự xóa prefix `temp/` sau 24 giờ** trên Cloudflare R2 để dọn các ảnh đã upload ngầm nếu người dùng đóng modal bỏ ngang.
- Sau khi `POST /api/loan` trả `201 Created`: hiện toast thành công qua `useToast()`, đóng modal, dọn object URLs và `invalidateQueries({ queryKey: queryKeys.loans.all })`.

### 2. Hiển thị Ảnh Trong Loan Detail Drawer (`GET /api/loan/{id}`)
- Bổ sung component **`KycDocumentViewer`** hiển thị 3 thẻ ảnh tương ứng (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) từ `selectedLoanDetail.documents`.
- Dùng `staleTime: 60_000` (1 phút, nhỏ hơn nhiều so với TTL `15 phút` của `viewUrl`) cho `detailQuery` trong `LoanOperations.tsx`.
- Gắn thẳng `<img src={doc.viewUrl} alt="..." loading="lazy" />`.
- Nếu tải ảnh lỗi (ví dụ mở Drawer quá `15 phút` khiến `viewUrl` hết hạn): hiển thị trạng thái lỗi rõ ràng kèm nút **Làm mới liên kết ảnh** (`refetch()` lại `GET /api/loan/{id}`).
- Click vào từng ảnh mở **Lightbox phóng to** (tái sử dụng `useEscapeKey` và `useBodyScrollLock`) để kiểm tra rõ thông tin trên CCCD.
- Nếu hồ sơ cũ không có `documents` hoặc mảng rỗng: hiển thị trạng thái gọn *"Hồ sơ này chưa có ảnh đính kèm"* thay vì khung trống lỗi.

---

## Commands

```powershell
Dev:   npm run dev
Test:  npm test -- --run
Build: npm run build
```

---

## Project Structure

Tuân thủ kiến trúc `src/features/` hiện có ([docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)):

```text
src/
  types/
    api.ts                              → Thêm LoanDocType, Presign*, LoanDocument* & mở rộng LoanOrder / CreateLoanOrderRequest
  api/
    loanApi.ts                          → Thêm presignUploadUrls(payload) → POST /api/loan/upload-urls
  features/
    loans/
      loanDocuments.ts                  → Validate file (type/size), map payload & hàm uploadFileToR2 (XHR progress + no JWT)
      KycUploadSection.tsx              → 3 slot upload (kéo-thả, preview, % tiến trình, trạng thái lỗi/thử lại)
      KycDocumentViewer.tsx             → Lưới 3 ảnh trong Drawer + Lightbox + xử lý link viewUrl hết hạn
      LoanOperations.tsx                → Ghép 3 bước upload vào Create Modal, gắn viewer vào Drawer, sửa nhãn requestId
  index.css                             → Thêm styles token-driven (Light/Dark mode) cho dropzone, progress & lightbox
tests/
  loanDocuments.test.ts                 → Unit test validate file, payload builder, và kiểm chứng không gửi Authorization sang R2
```

---

## Code Style

Tuân thủ `erasableSyntaxOnly: true` (dùng `as const` + union type, không dùng `enum`):

```ts
export const LoanDocType = {
  Selfie: 'SELFIE',
  CccdFront: 'CCCD_FRONT',
  CccdBack: 'CCCD_BACK',
} as const;

export type LoanDocTypeValue = (typeof LoanDocType)[keyof typeof LoanDocType];

export const LOAN_DOC_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const LOAN_DOC_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export interface LoanDocumentUploadRequestItem {
  docType: LoanDocTypeValue;
  contentType: string;
  fileSize: number;
}

export interface LoanDocumentPresignItem {
  docType: LoanDocTypeValue;
  objectKey: string;
  uploadUrl: string;
  expiresAt: string;
}

export interface LoanDocumentInput {
  docType: LoanDocTypeValue;
  objectKey: string;
  contentType: string;
  fileSize: number;
}

export interface LoanDocumentView {
  docType: LoanDocTypeValue;
  viewUrl: string;
  contentType: string;
  fileSize: number;
}
```

---

## Testing Strategy

- **Unit test (`tests/loanDocuments.test.ts`, Vitest):**
  - `validateLoanDocumentFile`: chấp nhận `image/jpeg`, `image/png`, `image/webp` (`1 byte` → `5_242_880 bytes`); từ chối file rỗng (`0 byte`), file `> 5_242_880 bytes`, và định dạng ngoài danh sách (`application/pdf`, `image/svg+xml`, `text/plain`).
  - `hasAllRequiredDocuments`: bắt buộc đủ 3 loại `SELFIE`, `CCCD_FRONT`, `CCCD_BACK`.
  - `buildLoanDocumentsPayload`: chỉ xuất đúng `{ docType, objectKey, contentType, fileSize }`, tuyệt đối **không** chứa `uploadUrl` hoặc `viewUrl`.
  - `loanApi.presignUploadUrls`: gửi đúng body `{ files: [...] }` tới `POST /api/loan/upload-urls` (kèm `Bearer` qua `httpClient`).
  - Kiểm chứng `uploadFileToR2`: gửi `PUT` với `Content-Type` khớp 100%, body là binary gốc, và **không** gắn header `Authorization`.
- **Kiểm chứng thủ công & trực quan:**
  - Test Light/Dark mode và viewport `1440×900` + `390×844` (chú ý khả năng truy cập keyboard, focus ring xanh lam, `aria-label`, `Escape` đóng Lightbox không đóng nhầm cả Drawer bên dưới!).
  - Smoke test E2E cùng `.NET 8 Backend` + Cloudflare R2 thật.

---

## Boundaries

*(Kế thừa toàn bộ Boundaries từ [SPEC-loan-management.md](./SPEC-loan-management.md), bổ sung riêng cho delta này:)*

- **Always:**
  - Gửi đủ cả 3 ảnh (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) khi gọi `POST /api/loan`.
  - Gửi header `Content-Type` khi `PUT` lên R2 khớp tuyệt đối với `contentType` đã gửi lên `POST /api/loan/upload-urls`.
  - Thu hồi toàn bộ `URL.createObjectURL` khi xóa/thay file hoặc đóng/unmount modal.
  - Đóng **Lightbox** bằng phím `Escape` trước khi đóng **Loan Detail Drawer** (không đóng cả 2 lớp cùng lúc).
  - Giữ nguyên sort `created_on`, auto-polling `15s` cho đơn `Pending`/`Processing`, và RBAC `loan:write` / `loan:delete` hiện có.
- **Ask first:**
  - Tự động nén/resize ảnh phía trình duyệt trước khi upload (vì có thể ảnh hưởng chất lượng OCR/đọc số CCCD).
  - Thay đổi danh sách định dạng ảnh cho phép (ví dụ thêm `PDF`) hoặc đổi giới hạn `5 MB`.
  - Thêm dependency bên thứ ba (ví dụ thư viện dropzone hoặc image cropper).
- **Never:**
  - Gửi header `Authorization: Bearer ...` trong request `PUT` lên Cloudflare R2.
  - Bọc file trong `FormData` khi `PUT` lên `uploadUrl`.
  - Lưu khóa Cloudflare R2 (`AccessKey` / `SecretKey`) ở Frontend hoặc biến `VITE_*`.
  - Gọi `GET /api/loan/{id}` cho mọi dòng ngay trong bảng danh sách (chỉ gọi khi mở Drawer).

---

## Success Criteria

1. Create Loan Modal có 3 ô upload riêng biệt (`Ảnh cá nhân`, `CCCD mặt trước`, `CCCD mặt sau`), validate chuẩn định dạng (`JPEG/PNG/WEBP`) và dung lượng (`1B..5MB`), chặn submit khi thiếu bất kỳ ảnh nào.
2. Chọn xong từng ảnh hợp lệ sẽ **tự động upload ngầm** lên Cloudflare R2 (`POST /api/loan/upload-urls` → `PUT <uploadUrl>` binary, không `Authorization`, khớp `Content-Type`, hiển thị `%`) trong khi người dùng vẫn nhập form; bấm **Gửi đơn vay** khi đủ 3 ảnh sẽ gửi thẳng `POST /api/loan` kèm đủ 3 `documents` (`docType`, `objectKey`, `contentType`, `fileSize`).
3. Đổi/xóa ảnh đang tải ngầm chỉ hủy đúng request của ô đó (không ảnh hưởng 2 ô còn lại); nếu 1 ảnh lỗi hoặc `POST /api/loan` lỗi, giữ nguyên `objectKey` của các ảnh đã lên R2 thành công để thử lại ngay.
4. Loan Detail Drawer hiển thị đủ 3 ảnh từ `GET /api/loan/{id}` (`viewUrl`), hỗ trợ phóng to Lightbox (đóng từng lớp bằng `Escape`), xử lý sạch hồ sơ cũ không có ảnh và có nút **Làm mới liên kết ảnh** khi `viewUrl` hết hạn (`> 15 phút`).
5. Không làm hồi quy bất kỳ hành vi hiện có nào của `/loans` (sort `created_on`, filter, pill `Chưa có kết quả`, auto-polling `15s`, `loan:write` / `loan:delete`, `useEscapeKey` / `useBodyScrollLock`).
6. Toàn bộ test suite (`npm test -- --run`, bao gồm `tests/loanDocuments.test.ts`) và `npm run build` đều pass 100%.

---

## Out of Scope (Deferred)

- Tự động nén/resize ảnh phía trình duyệt — Chờ xác nhận yêu cầu chất lượng ảnh/OCR CCCD.
- Chụp ảnh live camera kèm khung căn CCCD / kiểm tra liveness eKYC — Để giai đoạn V2.
- Chỉnh sửa/thay thế ảnh cho đơn vay đã tạo — Phụ thuộc Backend triển khai `PUT /api/loan/{id}`.
- Hỗ trợ tài liệu `PDF` hoặc nhiều hơn 3 loại ảnh — Ngoài phạm vi `FRONTEND-GUIDE.md` hiện tại.

---

## Open Questions

1. **Hiển thị Lightbox phóng to:** Trong Loan Detail Drawer, bạn có muốn bấm vào ảnh để mở **Lightbox phóng to** (có nút phóng to/xoay nhẹ ảnh CCCD nếu bị chụp ngược) hay chỉ cần mở ảnh tab mới / xem kích thước vừa Drawer?
2. **Xử lý khi `upload` lại sau lỗi ở Bước 3 (`POST /api/loan`):** Nếu cả 3 ảnh đã `PUT` lên R2 thành công nhưng `POST /api/loan` trả `400` (ví dụ trùng `requestId`), bạn muốn giữ nguyên 3 `objectKey` đã upload để user chỉ sửa `requestId` rồi bấm gửi lại luôn (đỡ tốn băng thông upload lại) đúng không?
3. **Đồng bộ `SPEC-loan-management.md`:** Sau khi delta này triển khai xong, tôi sẽ gộp nội dung vào `spec/SPEC-loan-management.md` và đổi trạng thái file này thành `Status: implemented` (đúng quy trình Spec-Driven Development).
