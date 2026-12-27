# Todo V4: Hợp đồng Vay PDF & Cấu hình Mẫu Hợp đồng (`loan-contract-pdf`)

- Ngày tạo: `2026-12-26`
- Plan: [tasks/plan/2026-12-26-v4-loan-contract-pdf.md](../plan/2026-12-26-v4-loan-contract-pdf.md)
- Index: [tasks/todo.md](../todo.md)
Source spec: [spec/SPEC-loan-contract-pdf.md](../spec/SPEC-loan-contract-pdf.md)
API contract: [docs/loan_contract/API-CONTRACT.md](../docs/loan_contract/API-CONTRACT.md)

---

## Task 25: DTO `api.ts`, `queryKeys`, `loanApi` (Contract), `settingsApi` (`LoanContractConfig`) & Tests

**Description:** Bổ sung kiểu dữ liệu chuẩn (`ContractPdfStatus`, `LoanContract`, `GenerateLoanContractRequest`, `LoanContractConfig`) vào `src/types/api.ts`; thêm `queryKeys.loans.contract(id)`; bổ sung `loanApi.getContract` (`404 → null`), `loanApi.generateContract` và `isContractUrlExpired`; mở rộng `settingsApi.ts` hỗ trợ `'LoanContractConfig'` kèm `parseLoanContractConfigSetting`, `validateLoanContractConfig`, `buildUpdateLoanContractConfigPayload` (PascalCase 100%) và unit test `tests/loanContract.test.ts`.

**Acceptance criteria:**
- [x] `loanApi.getContract(id)` trả `LoanContract` khi `200`, trả `null` an toàn khi `404`, và throw `ApiError` với `403` / `500`.
- [x] `loanApi.generateContract(id, { forceRegenerate })` gửi `POST /api/loan/{id}/contract/generate` kèm Bearer token.
- [x] `parseLoanContractConfigSetting` đọc an toàn PascalCase/camelCase/chuỗi rỗng; `buildUpdateLoanContractConfigPayload` xuất 100% khóa PascalCase; `validateLoanContractConfig` chặn `LenderName` rỗng, `TemplateVersion` rỗng, `DefaultAnnualInterestRate` ngoài `0..100`, `LatePenaltyRatePercent < 0`.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/loanContract.test.ts` (6/6 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đối chiếu từng trường DTO khớp 100% `docs/loan_contract/API-CONTRACT.md`.

**Dependencies:** Checkpoint 9

**Files likely touched:**
- `src/types/api.ts`
- `src/api/queryKeys.ts`
- `src/api/loanApi.ts`
- `src/api/settingsApi.ts`
- `tests/loanContract.test.ts`

**Estimated scope:** Medium: 5 files

---

## Task 26: Xây dựng `LoanContractPanel.tsx` & Styles Light/Dark

**Description:** Tạo `src/features/loans/LoanContractPanel.tsx` hiển thị trạng thái và thao tác hợp đồng PDF trong Loan Detail Drawer: polling `4s` khi `PENDING`/`GENERATING` (`refetchIntervalInBackground: false`), hiển thị metadata (`contractCode`, `templateVersion`, `interestRate`, `pdfFileSize`, `generatedAt`, sao chép `pdfSha256`), nút **Xem PDF** (Modal `<iframe>` kèm nút *Mở tab mới* & *Tải xuống PDF*), nút **Tải xuống**, tự làm mới link nếu `isContractUrlExpired`, trạng thái `FAILED` kèm nút **Thử tạo lại**, trạng thái `404` kèm nút **Tạo hợp đồng PDF** (chỉ khi `loanStatusResult === 'APPROVE'` & có `loan:write`), và hộp thoại xác nhận khi `forceRegenerate: true`.

**Acceptance criteria:**
- [x] Chỉ render & gọi API khi đơn vay có `result === 'APPROVE'` hoặc `'CONTRACT_INT_FAIL'`.
- [x] Nút tạo / thử lại / tạo lại chỉ hiển thị khi `hasPermission('loan:write')`; `forceRegenerate: true` luôn qua hộp thoại xác nhận rõ ràng.
- [x] Báo trạng thái `onOverlayOpenChange(true/false)` khi Modal PDF hoặc Confirm Modal đang mở để Drawer phía sau không đóng nhầm khi nhấn `Escape`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra đủ 4 trạng thái (`PENDING`/`GENERATING`, `READY`, `FAILED`, `404`) trực tiếp cùng Backend thật ở cả Light & Dark mode.

**Dependencies:** Task 25

**Files likely touched:**
- `src/features/loans/LoanContractPanel.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 27: Gắn `LoanContractPanel` vào Loan Detail Drawer (`LoanOperations.tsx`)

**Description:** Tích hợp `LoanContractPanel` vào phần chi tiết của Loan Detail Drawer ngay dưới `KycDocumentViewer`, nối state `isContractOverlayOpen` vào `useEscapeKey` của Drawer để đảm bảo nhấn `Escape` luôn đóng đúng lớp trên cùng trước.

**Acceptance criteria:**
- [x] Mở Drawer đơn `APPROVE` / `CONTRACT_INT_FAIL` hiển thị `LoanContractPanel`; đơn `Pending` / `REJECT` không gọi `/api/loan/{id}/contract`.
- [x] Khi Modal PDF hoặc Confirm Regenerate đang mở, nhấn `Escape` chỉ đóng modal con, không đóng Drawer phía dưới.
- [x] Không hồi quy tính năng KYC ảnh R2, auto-polling `15s`, bộ lọc hay xóa đơn.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Mở Drawer → mở Modal PDF → nhấn `Escape` lần 1 (đóng PDF) → nhấn `Escape` lần 2 (đóng Drawer).

**Dependencies:** Task 26

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`

**Estimated scope:** Small: 1 file

---

## Checkpoint 10: After Tasks 25–27 (V4 Loan Contract Panel Complete)
- [x] Toàn bộ test suite (`npm test -- --run`) và `npm run build` pass sạch

---

## Task 28: Xây dựng `LoanContractConfigEditor.tsx` (Cấu hình Mẫu Hợp đồng PDF)

**Description:** Tạo `src/features/settings/LoanContractConfigEditor.tsx` cho 9 trường cấu hình `LoanContractConfig` (`LenderName`, `LenderTaxCode`, `LenderAddress`, `LenderRepresentative`, `LenderRepresentativeTitle`, `DefaultAnnualInterestRate`, `LatePenaltyRatePercent`, `TemplateVersion`, `ContractCity`) kèm validate inline (`onBlur` + submit), cờ `onDirtyChange`, khung xem trước JSON PascalCase, nút **Khôi phục**, lưu qua `PUT /api/settings/LoanContractConfig` và chế độ Read-only khi thiếu `settings:write`.

**Acceptance criteria:**
- [x] Tất cả input đều có `<label htmlFor="...">` rõ ràng và hiển thị lỗi inline tiếng Việt ngay dưới trường sai (`LenderName`, `TemplateVersion`, `DefaultAnnualInterestRate` `0..100`, `LatePenaltyRatePercent >= 0`).
- [x] Lưu thành công gọi `PUT /api/settings/LoanContractConfig` với khóa PascalCase, thông báo qua `useToast()`, reset `isDirty` và invalidate `queryKeys.settings.all`.
- [x] Nếu tài khoản thiếu `settings:write`, toàn bộ input bị khóa chỉ xem và ẩn nút Lưu.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra trạng thái chưa có cấu hình trên DB thật, chỉnh sửa dirty, khôi phục, validate inline và lưu.

**Dependencies:** Task 25

**Files likely touched:**
- `src/features/settings/LoanContractConfigEditor.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 29: Tích hợp Tab 4 (`Mẫu Hợp đồng PDF`) vào `DeSettingsPage.tsx`

**Description:** Bổ sung tab `'contract'` (`Mẫu Hợp đồng PDF`) vào `DeSettingsPage.tsx`, đọc `LoanContractConfig` từ `GET /api/settings`, nối `onDirtyChange={setEditorDirty}` với `useUnsavedChanges`, hỗ trợ phím mũi tên `ArrowLeft`/`ArrowRight`/`Home`/`End`, và invalidate cache khi lưu.

**Acceptance criteria:**
- [x] `DeSettingsPage` hiển thị 4 tab gọn gàng trên cả Desktop & Mobile (`overflow-x: auto` không vỡ dòng).
- [x] Chuyển tab khi `LoanContractConfigEditor` có thay đổi chưa lưu bật cảnh báo `useUnsavedChanges`.
- [x] Lưu cấu hình cập nhật lại cache `queryKeys.settings.bundle()` không bị nhảy về giá trị cũ.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Chuyển qua lại 4 tab bằng chuột và phím mũi tên, kiểm tra cảnh báo khi chưa lưu.

**Dependencies:** Task 28

**Files likely touched:**
- `src/features/settings/DeSettingsPage.tsx`

**Estimated scope:** Small: 1 file

---

## Task 30: Review Giao diện bằng `impeccable`, Đồng bộ Spec & Docs

**Description:** Chạy `impeccable detect --json` trên toàn bộ file UI mới/sửa, rà soát tương phản WCAG AA Light/Dark, cỡ chữ tối thiểu `12px`, focus ring và responsive layout; sửa ngay mọi vấn đề phát hiện được. Sau đó gộp thay đổi vào `spec/SPEC-loan-management.md` và `spec/SPEC-de-settings.md`, đổi `spec/SPEC-loan-contract-pdf.md` sang `Status: implemented`, và cập nhật `docs/ARCHITECTURE.md`.

**Acceptance criteria:**
- [x] `impeccable detect --json` sạch lỗi (`[]`) trên toàn bộ file mới/sửa.
- [x] `spec/SPEC-loan-contract-pdf.md` đánh dấu `Status: implemented`, `SPEC-loan-management.md` / `SPEC-de-settings.md` / `docs/ARCHITECTURE.md` phản ánh đúng tính năng mới.
- [x] `tasks/plan.md` và `tasks/todo.md` được đồng bộ trung thực theo kết quả kiểm chứng.

**Verification:**
- [x] Tests pass: `npm test -- --run` (11/11 files, 34/34 tests)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Xác nhận không còn import thừa hay kiểu dữ liệu lệch hợp đồng `API-CONTRACT.md`.

**Dependencies:** Task 27, Task 29

**Files likely touched:**
- `src/index.css`
- `spec/SPEC-loan-contract-pdf.md`
- `spec/SPEC-loan-management.md`
- `spec/SPEC-de-settings.md`
- `docs/ARCHITECTURE.md`

**Estimated scope:** Medium: 5 files

---

## Checkpoint 11: Final Verification (V4 Complete)
- [x] Toàn bộ test suite pass 100%: `npm test -- --run` (11/11 files, 34/34 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [x] Review `impeccable detect` sạch lỗi trên cả `/loans` và `/settings` (đã thêm `text-decoration: none` cho `.vc-btn` và bỏ rule trùng `.vc-subnav-inner`)
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (PDF polling, xem inline, tải xuống, `forceRegenerate`, lưu `LoanContractConfig`)
