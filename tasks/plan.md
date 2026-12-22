# Implementation Plan: DeFintechService Frontend (V1 Live API + V2 Hooks & Query + V3 R2 Loan Documents)

Source specs:
- [spec/capability-map.md](../spec/capability-map.md)
- [spec/SPEC-auth-client.md](../spec/SPEC-auth-client.md)
- [spec/SPEC-loan-management.md](../spec/SPEC-loan-management.md)
- [spec/SPEC-de-settings.md](../spec/SPEC-de-settings.md)
- [spec/SPEC-iam-admin.md](../spec/SPEC-iam-admin.md)

Task list target: [tasks/todo.md](./todo.md)

## Overview

Chuyển đổi toàn bộ ứng dụng Frontend **DeFintechService** sang kết nối 100% Live REST API của `.NET 8 Backend` theo đặc tả [FRONTEND-API-GUIDE.md](../FRONTEND-API-GUIDE.md), loại bỏ hoàn toàn tầng Mock cục bộ cũ. Kế hoạch triển khai theo đúng thứ tự phụ thuộc một chiều đã duyệt: xây dựng nền tảng HTTP Client có **Single-flight Refresh Token Rotation**, xác thực `/login` và khung định tuyến phân quyền RBAC (`auth-client`), sau đó tích hợp lần lượt 3 phân hệ nghiệp vụ độc lập gồm **Quản lý Đơn vay** (`loan-management`), **Cấu hình Thẩm định DE Check** (`de-settings`) và **Quản trị Người dùng & Vai trò** (`iam-admin`), giữ trọn hệ thống nhận diện VietCredit 3 chủ đề màu.

## Dependency Graph

```text
Task 1: Router, Vitest & Canonical API Types (src/types/api.ts)
  │
  └──► Task 2: HTTP Client + Single-Flight Refresh Mutex (src/api/httpClient.ts, authApi.ts)
         │
         └──► Task 3: AuthContext, RBAC Helpers & Login Page (/login)
                │
                └──► Task 4: Protected AppShell, Change Password & Route Guards
                       │
                       ├──► [Module: loan-management]
                       │      Task 5: Loan API Client & Extended Verdict Badges
                       │        └──► Task 6: /loans Live Screen (Create w/ term, Delete 204, RBAC)
                       │
                       ├──► [Module: de-settings]
                       │      Task 7: Settings API Client & PascalCase 2-Layer Serializers
                       │        └──► Task 8: /settings Live Flow, Rules & Matrix Builder (Read/Write RBAC)
                       │
                       └──► [Module: iam-admin]
                              Task 9: Users & Roles API Clients + Admin Protection Helpers
                                ├──► Task 10: /users Paginated Management Screen
                                └──► Task 11: /roles & Permission Matrix Screen
```

## Architecture Decisions

1. **Fetch Wrapper + Single-Flight Refresh Mutex (`src/api/httpClient.ts`):**
   - Dùng `fetch` chuẩn kết hợp biến khóa `refreshInFlight: Promise<boolean> | null` ở cấp module và đồng bộ `window.addEventListener('storage')` giữa các tab trình duyệt. Khi nhiều API cùng nhận `401`, chỉ duy nhất 1 request gọi `POST /api/auth/refresh`, ngăn chặn tuyệt đối lỗi Replay Detection thu hồi toàn bộ phiên của user.
2. **Type-safe Enums tương thích `erasableSyntaxOnly: true` (`src/types/api.ts`):**
   - `tsconfig.json` bật `erasableSyntaxOnly: true`, do đó toàn bộ enum (`LoanStatus`, `PermissionCode`) được khai báo bằng `as const` object + union type thay vì từ khóa `enum` của TypeScript.
3. **Chuẩn hóa PascalCase & JSON 2 lớp tại biên Serializer (`src/api/settingsApi.ts`):**
   - Tách riêng bộ hàm `parseDeCheckRules` / `serializeDeCheckRuleConfig` có unit test độc lập trước khi gắn vào UI để đảm bảo payload gửi lên `PUT /api/settings/DeCheckRuleConfig` luôn giữ khóa `"NodeName"` và `"Rules"` (PascalCase) và các chỉ số Matrix chỉ stringify đúng 2 lớp.
4. **Định tuyến URL thực với `react-router-dom`:**
   - Tách URL rõ ràng (`/login`, `/loans`, `/settings`, `/users`, `/roles`) bọc qua `<ProtectedRoute requiredPermission="...">`, giúp chia sẻ link trực tiếp, hỗ trợ nút Back/Forward trình duyệt và chặn truy cập trái quyền (`403`).
5. **Loại bỏ hoàn toàn chế độ Mock cục bộ:**
   - Gỡ bỏ `localStorage` mock engine trong `src/services/deFintechApi.ts` và nút chuyển đổi Mock/Live trên Topbar; cấu hình Base URL thống nhất qua biến môi trường `VITE_API_BASE_URL` (mặc định dùng Vite proxy `/api` trỏ tới `http://localhost:5000` hoặc `https://localhost:7149`).

## Parallelization Opportunities

- **Bắt buộc tuần tự (Sequential):** Tasks `1 → 2 → 3 → 4` (`auth-client` là nền móng dùng chung cho mọi API và route bảo vệ).
- **Có thể chạy song song (Parallelizable sau Checkpoint 1):** Sau khi Task 4 hoàn tất, 3 nhánh `[Tasks 5–6: loan-management]`, `[Tasks 7–8: de-settings]` và `[Tasks 9–11: iam-admin]` không phụ thuộc lẫn nhau và có thể giao cho các subagent độc lập (chỉ cần phối hợp điểm gắn route trong `src/App.tsx`). Trong nhánh `iam-admin`, Task 10 (`/users`) và Task 11 (`/roles`) cũng độc lập sau khi xong Task 9.

## Task List

### Phase 1: Foundation & Authentication (`auth-client`)
- [x] Task 1: Cài đặt `react-router-dom`, `vitest` và định nghĩa toàn bộ hợp đồng kiểu dữ liệu `src/types/api.ts`
- [x] Task 2: Xây dựng `httpClient` hỗ trợ `ApiResponse<T>`, `204 No Content` và Single-flight Refresh Token Mutex
- [x] Task 3: Xây dựng `AuthContext`, bộ kiểm tra quyền RBAC và màn hình Đăng nhập `/login`
- [x] Task 4: Lắp ráp khung định tuyến bảo vệ (`ProtectedRoute`), Topbar theo quyền và Modal Đổi mật khẩu

### Checkpoint 1: Foundation (`auth-client`)
- [x] Tất cả unit test HTTP Client, Refresh Mutex và RBAC pass (`npm test -- --run`)
- [x] Build sản phẩm sạch (`npm run build`)
- [x] Luồng `/login` → chuyển hướng theo quyền → Đổi mật khẩu / Đăng xuất đã hoàn thiện (sau V1 đã hợp nhất 3 theme cũ thành 1 theme VietCredit Crimson có Light/Dark mode + ảnh nền `/login`)

### Phase 2: Loan Operations (`loan-management`)
- [x] Task 5: Xây dựng `loanApi` (`/api/loan`) và mở rộng `ResultBadge` hỗ trợ `MANUAL`, `ERROR`
- [x] Task 6: Nâng cấp màn hình `/loans` kết nối Live API (Tạo đơn kèm `term`, Xóa đơn `204`, ẩn/hiện theo `loan:*`; bổ sung sort `created_on` ở commit `e4ea760`)

### Checkpoint 2: Loan Operations (`loan-management`)
- [x] Unit test `loanApi` pass và `npm run build` sạch
- [x] Code & giao diện tạo đơn vay (`Pending` chờ Hangfire), xem chi tiết và xóa đơn vay (`204`) đã hoàn tất *(chờ test E2E cùng Backend thật khi bật server)*

### Phase 3: DE Check Settings (`de-settings`)
- [x] Task 7: Xây dựng `settingsApi` và bộ Serializer PascalCase (`NodeName`, `Rules`) + JSON 2 lớp
- [x] Task 8: Kết nối trang `/settings` với `GET /api/settings`, `/nodes`, `PUT /api/settings/{key}` và chế độ Read-only RBAC

### Checkpoint 3: DE Check Settings (`de-settings`)
- [x] Unit test `settingsSerializer` pass (không lỗi chữ thường `nodeName`, không double-escape Matrix)
- [x] Đã xóa bỏ hoàn toàn file mock `src/services/deFintechApi.ts`; Matrix Builder hỗ trợ nhãn gợi nhớ cục bộ & modal xác nhận ghi đè

### Phase 4: User & Role Administration (`iam-admin`)
- [x] Task 9: Xây dựng `usersApi`, `rolesApi` và các hàm kiểm tra bảo vệ Role `Admin` / chống tự khóa tài khoản
- [x] Task 10: Xây dựng màn hình Quản lý Người dùng `/users` có phân trang server, khóa/mở khóa và gán Role
- [x] Task 11: Xây dựng màn hình Quản lý Vai trò & Ma trận Quyền `/roles` có bảo vệ Role hệ thống `Admin`

### Checkpoint 4: Complete (All V1 Specs)
- [x] Toàn bộ test suite (`npm test -- --run`: 6/6 files, 18/18 tests) và production build (`npm run build`) đạt 100%
- [x] Code cả 4 phân hệ (`auth-client`, `loan-management`, `de-settings`, `iam-admin`) đã hoàn tất và đồng bộ `requestId`
- [ ] Smoke test E2E trực tiếp với `.NET 8 Backend` đang chạy cho cả 4 phân hệ

---

## V2 Plan: Scalable Hooks, Context & TanStack Query Architecture

### V2 Architecture Decisions
1. **Giữ `httpClient.ts` (`fetch`) — KHÔNG thêm Axios:** `httpClient.ts` đã xử lý đủ Bearer token, Single-flight Refresh Mutex, `204 No Content`, `ApiError`, và `AbortSignal`. Chỉ cân nhắc Axios nếu sau này cần progress bar upload/download file lớn hoặc chuẩn hóa convention toàn công ty.
2. **Dùng TanStack Query (`@tanstack/react-query`) — KHÔNG thêm Redux thuần:** Ứng dụng thiên về server-state (`loans`, `users`, `roles`, `settings`). TanStack Query giải quyết trực tiếp cache, dedupe, hủy request qua `signal`, `invalidateQueries`, và polling Hangfire (`refetchInterval` tự dừng khi tab ẩn) với lượng code ít nhất. *(Không cài song song với RTK Query.)*
3. **Tách Context nhỏ theo tần suất thay đổi:** Giữ riêng `AuthContext` và `ThemeContext`; thêm `ToastContext` (`useToast()`) để bỏ prop-drill `onNotify` từ `App.tsx`.
4. **Chuẩn hóa Hooks dùng chung (`src/hooks/`):** Gom `useEscapeKey`, `useBodyScrollLock`, `useUnsavedChanges`, `usePagination`, `useDebounce`, `useCopyToClipboard` và helper `src/utils/errors.ts` (`getErrorMessage(err)`).

### V2 Dependency Graph

```text
Task 12: utils/errors.ts + context/ToastContext.tsx (useToast)
  │
  └──► Task 13: @tanstack/react-query setup + queryKeys.ts + useCopyToClipboard
         │
         ├──► Task 14: Refactor /loans (useQuery/useMutation + useDebounce + Hangfire polling)
         ├──► Task 15: Refactor /users & /roles (useQuery/useMutation + usePagination)
         └──► Task 16: Refactor /settings (useQuery/useMutation + useUnsavedChanges)
                │
                └──► Task 17: useEscapeKey + useBodyScrollLock across all Modals/Drawers
                       └──► Task 18: Cleanup stale test label & backlog polish (F1, F6, PRODUCT.md)
```

### Phase 5: V2 Foundation (`hooks` & `query`)
- [x] Task 12: Tạo `src/utils/errors.ts` và `ToastContext` (`useToast()`), bỏ prop-drill `onNotify` khỏi `App.tsx` (kèm cải thiện toast lỗi `F16`)
- [x] Task 13: Cài đặt `@tanstack/react-query`, cấu hình `QueryClientProvider`, `src/api/queryKeys.ts` và `useCopyToClipboard` (fallback non-HTTPS `F4`)

### Checkpoint 5: V2 Foundation
- [x] Tests pass (`npm test -- --run`) và `npm run build` sạch
- [x] `AuthContext`, `ThemeContext`, `ToastContext` tách biệt, `QueryClientProvider` sẵn sàng ở `main.tsx` (và tự `queryClient.clear()` khi đăng xuất/hết phiên)

### Phase 6: V2 Server-State Migration (Vertical Slices)
- [x] Task 14: Refactor `/loans` sang `useQuery` / `useMutation`, `useDebounce` và auto-polling khi còn đơn `Pending`/`Processing`
- [x] Task 15: Refactor `/users` và `/roles` sang `useQuery` / `useMutation` và `usePagination`
- [x] Task 16: Refactor `/settings` sang `useQuery` / `useMutation` và `useUnsavedChanges` (`F10`)

### Checkpoint 6: V2 Server-State Migration
- [x] Cả 4 phân hệ đều dùng TanStack Query (tự động hủy request qua `AbortSignal`, invalidate cache đúng sau mutation)
- [x] Tests pass và build sạch, không còn boilerplate `loading/loadError` trùng lặp

### Phase 7: V2 Shared Overlay Hooks & Cleanup
- [x] Task 17: Tạo `useEscapeKey` + `useBodyScrollLock` và áp dụng đồng bộ cho mọi Modal/Drawer (`Loans`, `Users`, `Roles`, `Matrix`, `ChangePasswordModal` — `F12`)
- [x] Task 18: Đồng bộ tiêu đề & payload test `tests/loanApi.test.ts` (`request_Id` → `requestId`), `PRODUCT.md`, xử lý `F6` (đồng bộ đếm `Chưa có kết quả` trên `/loans`), và ghi nhận `F1` (`ResultSteps` chưa có trong API contract)

### Checkpoint 7: V2 Complete
- [x] Toàn bộ test suite (`npm test -- --run`: 9/9 files, 23/23 tests) và `npm run build` pass 100%
- [ ] Smoke test E2E trực tiếp với `.NET 8 Backend` đang chạy (polling, unsaved guard, modal Escape)

---

## V3 Plan: Upload & Xem Ảnh Hồ Sơ Vay trên Cloudflare R2 (`loan-documents`)

Source spec: [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)
API guide: [docs/loan_documents_file/FRONTEND-GUIDE.md](../docs/loan_documents_file/FRONTEND-GUIDE.md)

### V3 Architecture Decisions
1. **Eager Upload (tải ngầm ngay khi chọn ảnh) qua Presigned URL trực tiếp R2:** ngay khi chọn/thả từng ảnh (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`), chạy độc lập `POST /api/loan/upload-urls` → `PUT <uploadUrl>` bằng `XMLHttpRequest` thuần (**không** gắn `Authorization`, **không** bọc `FormData`, khớp tuyệt đối `Content-Type`, có tiến trình `%`, `AbortController` và sequence guard riêng từng ô). Bấm **Gửi đơn vay** khi 3 ảnh đã xong sẽ gọi ngay `POST /api/loan` kèm 3 `documents`. *(Khuyến nghị bật Lifecycle Rule tự xóa `temp/` sau 24h trên R2.)*
2. **Giữ `objectKey` khi retry một phần:** Nếu 1 ảnh upload lỗi hoặc Bước 3 (`POST /api/loan`) trả `400` (ví dụ trùng `requestId`), giữ nguyên các `objectKey` đã upload thành công để người dùng không phải đẩy lại cả 3 ảnh (chỉ xóa khi đổi file mới hoặc đóng/reset modal).
3. **Zero new dependencies:** Tự viết `uploadFileToR2`, `KycUploadSection`, `KycDocumentViewer` và Lightbox dựa trên token CSS Light/Dark + `useEscapeKey` / `useBodyScrollLock` sẵn có.
4. **An toàn `viewUrl` tạm thời (`15 phút`):** Đặt `staleTime: 60_000` cho `detailQuery` trong `LoanOperations.tsx`, cung cấp nút **Làm mới liên kết ảnh** gọi `refetch()` khi `<img>` tải lỗi.
5. **Tách lớp `Escape` Lightbox vs Drawer:** Khi Lightbox đang mở trong Drawer, nhấn `Escape` chỉ đóng Lightbox (giữ nguyên Drawer phía sau).

### V3 Dependency Graph

```text
Task 19: Types (api.ts) + loanDocuments.ts + loanApi.presignUploadUrls + tests/loanDocuments.test.ts
  │
  ├──► Task 20: KycUploadSection.tsx (3 slots, drag/drop, preview, progress %, retry) + CSS
  │      └──► Task 21: Wire 3-step R2 upload into LoanOperations Create Modal
  │
  └──► Task 22: KycDocumentViewer.tsx (3 thumbnails, expired retry, Lightbox + rotate) + CSS
         └──► Task 23: Wire KycDocumentViewer into Loan Detail Drawer (staleTime: 60_000, nested Escape)
                └──► Task 24: Fold SPEC-loan-documents.md into SPEC-loan-management.md & sync docs
```

### Phase 8: V3 Foundation & Upload Flow
- [x] Task 19: Mở rộng DTO `src/types/api.ts`, thêm `loanApi.presignUploadUrls`, tạo `src/features/loans/loanDocuments.ts` & unit test `tests/loanDocuments.test.ts`
- [x] Task 20: Xây dựng `KycUploadSection.tsx` (3 ô `SELFIE` / `CCCD_FRONT` / `CCCD_BACK`, kéo-thả, preview tự `revokeObjectURL`, tiến trình `%`, nút thử lại) & CSS Light/Dark
- [x] Task 21: Tích hợp luồng upload 3 bước vào Create Loan Modal trong `LoanOperations.tsx` (giữ `objectKey` khi retry một phần, sửa nhãn `request_Id` → `requestId`)

### Checkpoint 8: V3 Upload Flow
- [x] Unit test (`tests/loanDocuments.test.ts` + toàn bộ suite cũ) pass 100% và `npm run build` sạch
- [x] Mã nguồn đảm bảo đúng thứ tự `POST /api/loan/upload-urls`, `PUT <uploadUrl>` không có `Authorization`, và `POST /api/loan` đủ 3 `documents`

### Phase 9: V3 Document Viewer & Spec Closure
- [x] Task 22: Xây dựng `KycDocumentViewer.tsx` (lưới 3 ảnh, empty state hồ sơ cũ, nút làm mới `viewUrl` hết hạn, Lightbox phóng to + xoay 90°) & CSS Light/Dark
- [x] Task 23: Gắn `KycDocumentViewer` vào Loan Detail Drawer trong `LoanOperations.tsx` (`staleTime: 60_000`, `Escape` đóng đúng Lightbox trước Drawer)
- [x] Task 24: Gộp kết quả vào `spec/SPEC-loan-management.md`, đánh `Status: implemented` cho `spec/SPEC-loan-documents.md` và cập nhật `docs/ARCHITECTURE.md`

### Checkpoint 9: V3 Complete
- [x] Toàn bộ test suite (`npm test -- --run`: 10/10 files, 28/28 tests) và `npm run build` pass 100%
- [x] Review `impeccable detect` trả về `0` cảnh báo; đã sửa độ tương phản badge `Đã tải lên R2` (`#047857`, `5.48:1`), nâng sàn cỡ chữ `12px`, và bổ sung `:focus-visible` ring xanh lam
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (CORS, PUT, xem `viewUrl`, Lightbox & xóa đơn)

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

## Open Questions

- *(V3 — xem [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)):* Xác nhận giữ nút xoay 90° trong Lightbox (`Task 22`) và giữ nguyên `objectKey` đã upload khi Bước 3 (`POST /api/loan`) trả lỗi (`Task 21`). *(Mặc định kế hoạch đang bật cả 2.)*
