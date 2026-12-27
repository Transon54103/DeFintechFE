# Plan V4: Hợp đồng Vay PDF & Cấu hình Mẫu Hợp đồng (`loan-contract-pdf`)

- Ngày tạo: `2026-12-26`
- Todo: [tasks/todo/2026-12-26-v4-loan-contract-pdf.md](../todo/2026-12-26-v4-loan-contract-pdf.md)
- Index: [tasks/plan.md](../plan.md)

Source spec: [spec/SPEC-loan-contract-pdf.md](../spec/SPEC-loan-contract-pdf.md)
API contract: [docs/loan_contract/API-CONTRACT.md](../docs/loan_contract/API-CONTRACT.md)

### V4 Architecture Decisions
1. **Chỉ gọi `GET /api/loan/{id}/contract` trên đơn `APPROVE` / `CONTRACT_INT_FAIL` trong Drawer:** Tránh N+1 trên bảng danh sách và tránh bắn lỗi `404` thừa cho đơn `Pending` / `REJECT`.
2. **Xử lý `404` như trạng thái nghiệp vụ sạch:** `loanApi.getContract(id)` trả `null` khi HTTP `404` (đơn cũ chưa có bản ghi hợp đồng) thay vì báo lỗi mạng; vẫn throw `ApiError` với `401`/`403`/`500`.
3. **Polling thông minh khi `PENDING`/`GENERATING`:** `refetchInterval: 4_000` (`refetchIntervalInBackground: false`), tự dừng ngay khi đạt `READY` hoặc `FAILED`.
4. **An toàn `viewUrl` / `downloadUrl` (`15 phút`):** `staleTime: 60_000`, tự kiểm tra `isContractUrlExpired(urlExpiresAt)` trước khi mở xem/tải để làm mới link kịp thời; dùng `<iframe>` gốc của trình duyệt (không cài thêm `pdfjs-dist`).
5. **Xác nhận bắt buộc khi `forceRegenerate: true`:** Tránh vô tình ghi đè PDF hợp đồng đã phát hành và thay đổi `SHA-256`.
6. **Cấu hình `LoanContractConfig` PascalCase:** Tích hợp thành Tab thứ 4 trong `/settings`, validate inline (`onBlur` + submit), `useUnsavedChanges`, khóa Read-only khi thiếu `settings:write`.

### V4 Dependency Graph

```text
Task 25: Types (api.ts) + queryKeys + loanApi (contract) + settingsApi (LoanContractConfig) + tests/loanContract.test.ts
  │
  ├──► Task 26: LoanContractPanel.tsx (metadata, SHA-256 copy, confirm regenerate, PDF iframe modal) + CSS
  │      └──► Task 27: Wire LoanContractPanel into LoanOperations Detail Drawer (nested Escape guard)
  │
  └──► Task 28: LoanContractConfigEditor.tsx (9 PascalCase fields, inline blur validation, JSON preview, RBAC)
         └──► Task 29: Add Tab 4 "Mẫu Hợp đồng PDF" into DeSettingsPage.tsx (keyboard nav + dirty guard)
                └──► Task 30: Impeccable review & polish, fold specs, update ARCHITECTURE.md & sync todo
```

### Phase 10: V4 Contract API & Loan Drawer Panel
- [x] Task 25: Mở rộng `src/types/api.ts`, `queryKeys.ts`, `loanApi.ts` (`getContract` 404→null, `generateContract`), `settingsApi.ts` (`LoanContractConfig` parse/validate/serialize PascalCase) & `tests/loanContract.test.ts`
- [x] Task 26: Xây dựng `src/features/loans/LoanContractPanel.tsx` (polling `4s`, copy SHA-256, hộp thoại xác nhận `forceRegenerate`, Modal xem PDF `<iframe>`) & CSS Light/Dark
- [x] Task 27: Gắn `LoanContractPanel` vào Loan Detail Drawer trong `LoanOperations.tsx` (tách lớp `Escape` Modal PDF / Confirm vs Drawer)

### Checkpoint 10: V4 Loan Contract Panel
- [x] Unit test `tests/loanContract.test.ts` + toàn bộ test suite pass và `npm run build` sạch

### Phase 11: V4 Contract Config Tab, Impeccable Review & Spec Closure
- [x] Task 28: Xây dựng `src/features/settings/LoanContractConfigEditor.tsx` (9 trường PascalCase, validate `onBlur`, JSON preview, Read-only RBAC)
- [x] Task 29: Tích hợp Tab 4 (`Mẫu Hợp đồng PDF`) vào `DeSettingsPage.tsx` (điều hướng bàn phím + `useUnsavedChanges`)
- [x] Task 30: Review giao diện bằng `impeccable detect` / polish (`text-decoration: none` cho `<a className="vc-btn">`, gỡ rule trùng `.vc-subnav-inner`), gộp spec vào `SPEC-loan-management.md` & `SPEC-de-settings.md`, đánh `Status: implemented` cho `SPEC-loan-contract-pdf.md`, cập nhật `docs/ARCHITECTURE.md`

### Checkpoint 11: V4 Complete
- [x] Toàn bộ test suite (`npm test -- --run`: 11/11 files, 34/34 tests) và `npm run build` pass 100%
- [x] Review `impeccable detect` trả về `0` cảnh báo trên cả `/loans` và `/settings`
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (PDF polling, xem inline, tải xuống, `forceRegenerate`, lưu `LoanContractConfig`)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Hai request (hoặc 2 tab) cùng nhận `401` và gửi lại `refreshToken` cũ khiến Backend kích hoạt Replay Detection thu hồi toàn bộ phiên | High | Dùng biến khóa Single-flight Promise trong `httpClient.ts` + đồng bộ cặp token mới tức thì qua sự kiện `storage` trước khi thử refresh |
| `System.Text.Json` trên Backend phân biệt hoa/thường đối với `DeCheckRuleConfig` (`NodeName`, `Rules`) gây lỗi `400: "Mỗi rule phải có NodeName"` | High | Khoá chặt kiểu `DeCheckRuleItem` PascalCase và phủ unit test kiểm tra chuỗi `settingValue` trong Task 7 trước khi nối UI |
| `DELETE /api/loan/{requestId}` đặt tên tham số là `requestId` trong route nhưng thực chất nhận `id` số nguyên (`int`) và trả `204 No Content` rỗng | Medium | Định kiểu tham số hàm `deleteLoanById(id: number)` chỉ nhận `number`, xử lý nhánh `res.status === 204` trước khi gọi `res.json()` |
| Đổi mật khẩu hoặc cập nhật Role/khóa User thu hồi toàn bộ Refresh Token ở phía Backend | Medium | Với đổi mật khẩu của chính mình: chủ động xóa phiên và dẫn về `/login`; với khóa/gán role user khác: hiển thị rõ hệ quả trong thông báo xác nhận |
| Cấu hình HTTPS tự ký (`https://localhost:7149`) hoặc khác cổng HTTP (`http://localhost:5000`) trên máy dev | Low | Cho phép cấu hình linh hoạt qua `VITE_API_BASE_URL` và `secure: false` trong Vite dev proxy `/api` |
| Gửi nhầm header `Authorization: Bearer` khi `PUT` lên Cloudflare R2 gây `403 SignatureDoesNotMatch` | High | Tách riêng hàm `uploadFileToR2()` dùng `XMLHttpRequest` thuần (không qua `httpClient`) và khóa bằng unit test trong `tests/loanDocuments.test.ts` |
| Lệch `Content-Type` giữa Bước 1 (`presign`) và Bước 2 (`PUT` R2) khiến R2 từ chối chữ ký | High | Lưu `contentType` chuẩn hóa một lần ngay khi chọn file và dùng cùng biến đó cho cả Bước 1, Bước 2 và Bước 3 |
| Rò rỉ bộ nhớ trình duyệt do tạo nhiều `URL.createObjectURL` khi đổi/xóa ảnh | Medium | Gọi `URL.revokeObjectURL` khi thay file, xóa ảnh, đóng modal hoặc unmount component |
| `viewUrl` hết hạn sau `15 phút` khiến chuyên viên thẩm định thấy ảnh vỡ | Medium | Đặt `staleTime: 60_000` cho `detailQuery`, bắt sự kiện `onError` trên `<img>` và hiện nút **Làm mới liên kết ảnh** (`refetch()`) |
| `GET /api/loan/{id}/contract` trả `404` trên đơn `APPROVE` cũ chưa có hợp đồng | Medium | Bắt `ApiError(404)` trong `loanApi.getContract()` và trả `null` để UI hiện trạng thái "Chưa có hợp đồng" kèm nút tạo |
| Liên kết PDF `viewUrl` / `downloadUrl` hết hạn sau `15 phút` khi mở Drawer lâu | Medium | Helper `isContractUrlExpired(urlExpiresAt, 30_000)` chủ động `refetch()` trước khi mở/tải PDF và hiển thị nút Làm mới link |
| Admin lưu `LoanContractConfig` sai casing hoặc lãi suất ngoài `0..100` | High | Validate inline (`onBlur` + submit) và serialize 100% PascalCase trong `settingsApi.ts` có unit test trong `tests/loanContract.test.ts` |
| Trình duyệt mobile không hiển thị PDF inline trong `<iframe>` | Low | Luôn cung cấp nút **Mở tab mới** và **Tải xuống PDF** ngay trong header của Modal xem trước PDF |

## Open Questions

- *(V3 — xem [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)):* Xác nhận giữ nút xoay 90° trong Lightbox (`Task 22`) và giữ nguyên `objectKey` đã upload khi Bước 3 (`POST /api/loan`) trả lỗi (`Task 21`). *(Mặc định kế hoạch đang bật cả 2.)*
