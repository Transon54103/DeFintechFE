# Spec Delta: Hợp đồng Vay PDF & Cấu hình Mẫu Hợp đồng (`loan-contract-pdf`)

Status: implemented
Affected Modules: `loan-management` ([SPEC-loan-management.md](./SPEC-loan-management.md)), `de-settings` ([SPEC-de-settings.md](./SPEC-de-settings.md))
API Reference: [docs/loan_contract/API-CONTRACT.md](../docs/loan_contract/API-CONTRACT.md)

## Assumptions

1. Triển khai theo đúng hợp đồng REST API trong `docs/loan_contract/API-CONTRACT.md`:
   - `GET /api/loan/{id}/contract` (`loan:read`)
   - `POST /api/loan/{id}/contract/generate` (`loan:write`, body `{ forceRegenerate: boolean }`)
   - `PUT /api/settings/LoanContractConfig` (`settings:write`, đọc qua `GET /api/settings` sẵn có với `settings:read`).
2. `GET /api/loan/{id}/contract` chỉ được gọi khi người dùng mở **Loan Detail Drawer** của đơn vay có kết quả liên quan đến hợp đồng (`result === 'APPROVE'` hoặc `result === 'CONTRACT_INT_FAIL'`), **không** tự gọi cho các đơn `Pending`, `Processing`, `REJECT`, `MANUAL`, `ERROR` để tránh phát sinh lỗi `404` dư thừa trên console.
3. Các đơn `APPROVE` cũ (tạo trước khi Backend có bảng `loan_contracts`) hoặc đơn vừa duyệt xong đang chờ job có thể trả `404 Not Found` ở `GET /api/loan/{id}/contract`; Frontend xử lý `404` như trạng thái **"Chưa có bản ghi hợp đồng"** (không coi là lỗi sập mạng) và cho phép user có quyền `loan:write` bấm **Tạo hợp đồng PDF** (`forceRegenerate: false`).
4. Cấu hình `LoanContractConfig` trong `GET /api/settings` có thể chưa tồn tại trên môi trường DB mới; khi chưa có bản ghi, UI hiển thị bộ giá trị gợi ý mặc định theo `API-CONTRACT.md` kèm nhãn trạng thái rõ ràng để Admin lưu lần đầu qua `PUT /api/settings/LoanContractConfig`.
5. Giữ nguyên **100% stack hiện tại** (`React 19`, `TypeScript`, `TanStack Query v5`, `ToastContext`, `useEscapeKey`, `useBodyScrollLock`, `useUnsavedChanges`, `useCopyToClipboard`, `Vitest`) — **không** cài thêm thư viện PDF bên thứ ba (sử dụng trình xem PDF gốc của trình duyệt qua `<iframe>` kết hợp nút mở tab mới & tải trực tiếp).

---

## Objective

Mở rộng ứng dụng Frontend **DeFintechService** ở 2 phân hệ hiện có để vận hành trọn vẹn vòng đời **Hợp đồng vay tiền PDF trên Cloudflare R2**:

1. **Trên `/loans` (Loan Detail Drawer):** Cho phép nhân viên có quyền `loan:read` theo dõi trạng thái sinh hợp đồng (`PENDING`, `GENERATING`, `READY`, `FAILED`), đối chiếu thông tin hợp đồng (`contractCode`, `interestRate`, `templateVersion`, `pdfFileSize`, mã băm `pdfSha256`, `generatedAt`), **xem trực tiếp (inline)** và **tải xuống file PDF A4** từ Cloudflare R2 (`viewUrl` / `downloadUrl` hiệu lực `15 phút`); đồng thời cho phép nhân viên có quyền `loan:write` **khởi tạo / thử lại** (`forceRegenerate: false`) hoặc **tạo lại bản PDF mới** (`forceRegenerate: true`) sau khi cập nhật mẫu cấu hình.
2. **Trên `/settings` (`DeSettingsPage`):** Bổ sung tab **Mẫu Hợp đồng PDF (`LoanContractConfig`)** cho phép xem (`settings:read`) và cập nhật (`settings:write`) thông tin bên cho vay, lãi suất mặc định, phạt trả chậm, phiên bản biểu mẫu và địa danh ký hợp đồng mà không cần khởi động lại Backend.

---

## Current Behavior

- **Tại `/loans` ([SPEC-loan-management.md](./SPEC-loan-management.md) V2):**
  - Loan Detail Drawer hiển thị thông tin đơn vay, trạng thái/kết quả thẩm định, 3 ảnh KYC (`KycDocumentViewer`) và nút xóa đơn (`loan:delete`). Chưa hiển thị thông tin hợp đồng hay file PDF khi đơn đạt `APPROVE`.
- **Tại `/settings` ([SPEC-de-settings.md](./SPEC-de-settings.md) V1):**
  - `DeSettingsPage.tsx` hiện có 3 tab (`DeCheckFlow`, `DeCheckRuleConfig`, `Thiết kế Matrix JSON`), và `settingsApi.updateSetting` chỉ định kiểu key cho `'DeCheckFlow' | 'DeCheckRuleConfig'`. Chưa hỗ trợ cấu hình `LoanContractConfig`.

---

## New Behavior

### Phần 1 — Khu vực Hợp đồng Vay PDF trong Loan Detail Drawer (`src/features/loans/`)

Khi mở Drawer chi tiết của đơn vay có `result === 'APPROVE'` hoặc `result === 'CONTRACT_INT_FAIL'`, hiển thị khu vực **`LoanContractPanel`**:

1. **Trạng thái tải & tự động polling:**
   - Truy vấn `GET /api/loan/{id}/contract` qua TanStack Query (`queryKeys.loans.contract(id)`, `staleTime: 60_000`).
   - Khi `pdfStatus === 'PENDING'` hoặc `'GENERATING'`: hiển thị badge tiến trình (*Đang chờ tạo PDF* / *Đang render & tải lên R2...*) và tự động `refetchInterval: 4_000` (`refetchIntervalInBackground: false`), tự dừng ngay khi chuyển sang `'READY'` hoặc `'FAILED'`.
2. **Khi `pdfStatus === 'READY'`:**
   - Hiển thị thông tin hợp đồng:
     - Mã hợp đồng (`contractCode`, monospace) + Phiên bản mẫu (`templateVersion`)
     - Lãi suất năm (`interestRate%`) · Số tiền vay · Kỳ hạn
     - Kích thước file (`pdfFileSize`) · Thời điểm tạo (`generatedAt`)
     - Mã kiểm tra toàn vẹn `SHA-256` (`pdfSha256` rút gọn kèm nút **Sao chép SHA-256** dùng `useCopyToClipboard()`).
   - Các nút thao tác:
     - **Xem hợp đồng PDF:** mở Modal xem trước PDF kích thước lớn (`<iframe src={viewUrl} />`), trong header modal có sẵn nút **Mở tab mới** và **Tải xuống PDF** (đảm bảo xem được trên cả trình duyệt mobile không hỗ trợ PDF inline).
     - **Tải xuống PDF:** mở/tải qua `downloadUrl` (`response-content-disposition=attachment`).
     - **Làm mới link:** gọi `refetch()` nếu liên kết tạm `15 phút` (`urlExpiresAt`) sắp hoặc đã hết hạn (tự động kiểm tra `urlExpiresAt` trước khi mở xem/tải — nếu đã hết hạn thì tự `refetch` lấy URL mới).
     - **Tạo lại PDF (`forceRegenerate: true`):** chỉ hiển thị khi `hasPermission('loan:write')`. Bấm vào sẽ mở **hộp thoại xác nhận** (nêu rõ PDF cũ và mã `SHA-256` sẽ được render lại theo `LoanContractConfig` mới nhất) trước khi gọi `POST /api/loan/{id}/contract/generate` với `{ forceRegenerate: true }`.
3. **Khi `pdfStatus === 'FAILED'`:**
   - Hiển thị cảnh báo đỏ nêu rõ `errorMessage` từ Backend.
   - Nếu có quyền `loan:write`: hiển thị nút **Thử tạo lại PDF** gọi `POST /api/loan/{id}/contract/generate` với `{ forceRegenerate: false }`.
4. **Khi API trả `404 Not Found` (chưa có bản ghi hợp đồng):**
   - Hiển thị trạng thái trung tính *"Đơn vay chưa có bản ghi hợp đồng PDF"*.
   - Nếu `selectedLoanDetail.result === 'APPROVE'` và user có quyền `loan:write`: hiển thị nút **Tạo hợp đồng PDF** gọi `POST /api/loan/{id}/contract/generate` với `{ forceRegenerate: false }`.
5. **Tách lớp phím `Escape`:**
   - Khi Modal xem trước PDF đang mở chồng lên Loan Detail Drawer, nhấn `Escape` **chỉ đóng Modal PDF**, giữ nguyên Drawer phía sau (tương tự cơ chế Lightbox ảnh KYC).

### Phần 2 — Tab Cấu hình Mẫu Hợp đồng PDF tại `/settings` (`src/features/settings/`)

1. Mở rộng `DeSettingsPage.tsx` thêm tab thứ 4: **`Mẫu Hợp đồng PDF (LoanContractConfig)`** (hỗ trợ điều hướng bàn phím `ArrowLeft` / `ArrowRight` / `Home` / `End` và `useUnsavedChanges` như 3 tab hiện hữu).
2. Xây dựng component **`LoanContractConfigEditor.tsx`** đọc setting có `settingKey === 'LoanContractConfig'` từ `GET /api/settings`:
   - Các trường cấu hình (map đúng khóa **PascalCase** khi lưu JSON):
     - `LenderName` *(bắt buộc)* — Tên pháp nhân bên cho vay
     - `LenderTaxCode` — Mã số thuế
     - `LenderAddress` — Địa chỉ trụ sở
     - `LenderRepresentative` — Người đại diện
     - `LenderRepresentativeTitle` — Chức vụ người đại diện
     - `DefaultAnnualInterestRate` *(bắt buộc, số thực `0 .. 100`)* — Lãi suất mặc định (%/năm)
     - `LatePenaltyRatePercent` *(số thực `>= 0`)* — Tỷ lệ lãi phạt quá hạn (%)
     - `TemplateVersion` *(bắt buộc)* — Mã phiên bản mẫu (ví dụ `v1`)
     - `ContractCity` — Địa danh ký hợp đồng (ví dụ `Hà Nội`)
   - Khung xem trước chuỗi JSON `settingValue` (chế độ thu gọn/mở rộng) + nút **Khôi phục bản đang lưu** khi `isDirty`.
   - Khi lưu: validate đầy đủ tại client → gọi `PUT /api/settings/LoanContractConfig` → hiện toast thành công, reset `isDirty`, invalidate `queryKeys.settings.all`.
   - Nếu user chỉ có `settings:read` (thiếu `settings:write`): toàn bộ input chuyển sang `readOnly`/`disabled` kèm thông báo chế độ chỉ xem nhất quán với các tab khác.

---

## Commands

```powershell
Dev:   npm run dev
Test:  npm test -- --run
Build: npm run build
```

---

## Project Structure

```text
src/
  types/
    api.ts                                    → Thêm ContractPdfStatus, LoanContract, GenerateLoanContractRequest, LoanContractConfig & mở rộng SettingKey
  api/
    queryKeys.ts                              → Thêm queryKeys.loans.contract(id)
    loanApi.ts                                → Thêm getContract(id, signal) [404 -> null] & generateContract(id, payload)
    settingsApi.ts                            → Mở rộng updateSetting nhận 'LoanContractConfig' + parse/validate/serialize LoanContractConfig (PascalCase)
  features/
    loans/
      LoanContractPanel.tsx                   → Panel trạng thái hợp đồng, copy SHA-256, xác nhận tạo lại & Modal xem PDF inline
      LoanOperations.tsx                      → Gắn LoanContractPanel vào Detail Drawer (chặn Escape đóng nhầm Drawer khi mở PDF Modal)
    settings/
      LoanContractConfigEditor.tsx            → Biểu mẫu cấu hình LoanContractConfig có validate, dirty tracking & Read-only RBAC
      DeSettingsPage.tsx                      → Bổ sung Tab 4: Mẫu Hợp đồng PDF (LoanContractConfig)
  index.css                                   → Styles Light/Dark cho contract card, SHA-256 pill & PDF preview modal
tests/
  loanContract.test.ts                        → Unit test getContract (200 & 404), generateContract, parse/validate/serialize LoanContractConfig PascalCase
```

---

## Code Style

Tuân thủ `erasableSyntaxOnly: true` (`as const` + union type) và khóa **PascalCase** cho JSON `LoanContractConfig`:

```ts
export const ContractPdfStatus = {
  Pending: 'PENDING',
  Generating: 'GENERATING',
  Ready: 'READY',
  Failed: 'FAILED',
} as const;

export type ContractPdfStatusValue =
  (typeof ContractPdfStatus)[keyof typeof ContractPdfStatus];

export interface LoanContract {
  id: number;
  loanOrderId: number;
  contractCode: string;
  fullName: string;
  loanAmount: number;
  term: number;
  interestRate: number;
  templateVersion: string;
  pdfStatus: ContractPdfStatusValue;
  pdfFileSize: number | null;
  pdfSha256: string | null;
  generatedAt: string | null;
  errorMessage: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
  urlExpiresAt: string | null;
}

export interface GenerateLoanContractRequest {
  forceRegenerate?: boolean;
}

export interface LoanContractConfig {
  LenderName: string;
  LenderTaxCode: string;
  LenderAddress: string;
  LenderRepresentative: string;
  LenderRepresentativeTitle: string;
  DefaultAnnualInterestRate: number;
  LatePenaltyRatePercent: number;
  TemplateVersion: string;
  ContractCity: string;
}
```

---

## Testing Strategy

Unit test trong `tests/loanContract.test.ts` (Vitest):
1. **`loanApi.getContract(id)`:**
   - Trả đúng `LoanContract` khi Backend phản hồi `200 OK`.
   - Trả `null` an toàn (không throw lỗi đỏ) khi Backend trả `404 Not Found` (chưa có hợp đồng), nhưng vẫn throw `ApiError` với `403` / `500`.
2. **`loanApi.generateContract(id, { forceRegenerate })`:**
   - Gửi đúng `POST /api/loan/{id}/contract/generate` kèm body `{ forceRegenerate: false | true }` và Bearer token.
3. **`parseLoanContractConfigSetting` & `buildUpdateLoanContractConfigPayload`:**
   - Đọc an toàn chuỗi JSON từ `GET /api/settings` (chịu được cả khóa PascalCase lẫn camelCase hoặc chuỗi rỗng).
   - Khi serialize gửi `PUT /api/settings/LoanContractConfig`, xuất **100% khóa PascalCase** (`LenderName`, `DefaultAnnualInterestRate`, `TemplateVersion`, ...).
4. **`validateLoanContractConfig`:**
   - Chặn `LenderName` rỗng, `TemplateVersion` rỗng, `DefaultAnnualInterestRate < 0` hoặc `> 100`, và `LatePenaltyRatePercent < 0`.
5. **`isContractUrlExpired(urlExpiresAt)`:**
   - Phát hiện chính xác thời điểm URL R2 đã hết hạn (hoặc còn `< 30 giây`) để chủ động làm mới trước khi mở/tải PDF.

---

## Boundaries

- **Always:**
  - Ẩn toàn bộ nút **Tạo hợp đồng PDF** / **Thử lại** / **Tạo lại PDF** nếu user không có quyền `loan:write`.
  - Khóa chỉnh sửa form `LoanContractConfig` ở chế độ Read-only nếu user chỉ có `settings:read` (thiếu `settings:write`).
  - Yêu cầu xác nhận rõ ràng trước khi gửi `forceRegenerate: true` trên hợp đồng đã `READY`.
  - Serialize `LoanContractConfig` đúng khóa **PascalCase** như mục 3 của `API-CONTRACT.md`.
  - Đóng Modal xem PDF bằng `Escape` trước khi đóng Loan Detail Drawer phía dưới.
- **Ask first:**
  - Thêm cột trạng thái hợp đồng trực tiếp vào bảng danh sách `/loans` (vì `GET /api/loan` danh sách không trả thông tin hợp đồng; gọi N request cho từng dòng sẽ gây lỗi N+1).
  - Cài thêm thư viện render PDF nặng như `pdfjs-dist` / `react-pdf`.
- **Never:**
  - Gọi `POST /api/loan/{id}/contract/generate` cho đơn vay có `result !== 'APPROVE'` (Backend sẽ trả `400`).
  - Lưu cứng `viewUrl` / `downloadUrl` vào `localStorage` (link R2 chỉ có hiệu lực `15 phút`).
  - Gửi `Authorization` header tới domain Cloudflare R2 khi mở `viewUrl` / `downloadUrl`.

---

## Success Criteria

1. Mở Drawer chi tiết của một đơn vay `APPROVE`:
   - Tự tải `GET /api/loan/{id}/contract`; nếu `PENDING` / `GENERATING` tự động polling mỗi `4 giây` tới khi `READY` hoặc `FAILED`.
   - Khi `READY`: hiển thị đủ `contractCode`, `interestRate`, `templateVersion`, `pdfFileSize`, `generatedAt`, sao chép được `pdfSha256`, xem được PDF trong Modal inline (kèm nút mở tab mới) và tải xuống qua `downloadUrl`.
   - Khi `urlExpiresAt` đã qua: bấm xem/tải tự làm mới link trước hoặc cho bấm **Làm mới link** ngay.
   - Khi `404` hoặc `FAILED`: hiển thị trạng thái rõ ràng và cho phép user có `loan:write` bấm tạo / thử lại (`forceRegenerate: false`).
   - Khi bấm **Tạo lại PDF** (`forceRegenerate: true`): hiện hộp thoại xác nhận trước khi ghi đè bản PDF cũ.
2. Mở Drawer của đơn `Pending` / `REJECT`: không bắn request thừa tới `/api/loan/{id}/contract`.
3. Tại `/settings`:
   - Tab **Mẫu Hợp đồng PDF (`LoanContractConfig`)** hiển thị, validate đúng ràng buộc (`LenderName` bắt buộc, `0 <= DefaultAnnualInterestRate <= 100`, `TemplateVersion` bắt buộc), cảnh báo `useUnsavedChanges` khi chuyển tab chưa lưu, và lưu thành công qua `PUT /api/settings/LoanContractConfig`.
   - Tài khoản thiếu `settings:write` chỉ xem được ở chế độ Read-only.
4. Không làm hồi quy bất kỳ tính năng hiện có nào của `/loans` (upload/xem 3 ảnh KYC R2, sort `created_on`, polling Hangfire `15s`, xóa đơn) và `/settings` (Flow, Rules, Matrix Builder).
5. `npm test -- --run` (bao gồm `tests/loanContract.test.ts`) và `npm run build` pass 100% với `0` lỗi.

---

## Out of Scope (Deferred)

- Ký số điện tử (e-Signature / OTP khách hàng ký hợp đồng) — Chưa nằm trong `API-CONTRACT.md` hiện tại.
- Lịch sử các phiên bản file PDF cũ của cùng một đơn vay — Backend hiện lưu 1 bản ghi hợp đồng hiện hành cho mỗi `loanOrderId`.
- Hiển thị trạng thái PDF ngay trên bảng danh sách `/loans` — Chờ Backend bổ sung trường tóm tắt trong `GET /api/loan` nếu cần tránh N+1 requests.

---

## Open Questions

1. **Cách xem file PDF khi bấm "Xem hợp đồng PDF":** Bạn muốn mở **Modal xem PDF ngay trong trang** (kèm nút *Mở tab mới* & *Tải xuống* ở thanh tiêu đề modal như trong spec), hay muốn mở thẳng `viewUrl` ra tab trình duyệt mới cho gọn?
2. **Vị trí cấu hình `LoanContractConfig`:** Đặt làm **Tab thứ 4 ngay trong trang `/settings` (`Cấu hình DE`)** có đúng ý bạn không, hay bạn muốn tách thành một mục riêng trên thanh menu Topbar?
3. **Đơn có kết quả `CONTRACT_INT_FAIL`:** Với đơn vay có `result === 'CONTRACT_INT_FAIL'`, bạn chỉ cần cho xem trạng thái lỗi hợp đồng từ `GET /api/loan/{id}/contract`, hay Backend cũng cho phép gọi `generate` lại trên đơn đó? *(Hiện tại theo mục 2.2 của `API-CONTRACT.md`, `POST /generate` trả `400` nếu `result != "APPROVE"`, nên spec đang khóa nút `Tạo hợp đồng PDF` chỉ bật khi `result === 'APPROVE'`.)*
