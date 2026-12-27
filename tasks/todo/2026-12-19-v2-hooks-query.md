# Todo V2: Scalable Hooks, Context, TanStack Query & Overlay UX

- Ngày tạo: `2026-12-19`
- Plan: [tasks/plan/2026-12-19-v2-hooks-query.md](../plan/2026-12-19-v2-hooks-query.md)
- Index: [tasks/todo.md](../todo.md)

---

## Task 12: Tạo Helper `getErrorMessage` và `ToastContext` (`useToast`)

**Description:** Tách logic chuẩn hóa thông báo lỗi `ApiError` ra `src/utils/errors.ts` và chuyển hệ thống thông báo Toast từ prop-drill `onNotify` trong `App.tsx` sang `src/context/ToastContext.tsx` (`ToastProvider` + `useToast()`), có cleanup timer khi unmount và cho phép toast lỗi (`error`) hiển thị lâu hơn hoặc đóng tay (xử lý critique `F16`).

**Acceptance criteria:**
- [x] `src/utils/errors.ts` cung cấp `getErrorMessage(err, fallback)` dùng thống nhất cho toàn bộ API error.
- [x] `ToastContext` quản lý hàng đợi toast, cleanup `setTimeout` khi unmount/đóng tay, và `useToast()` hoạt động tách biệt khỏi `AuthContext` / `ThemeContext`.
- [x] Loại bỏ hoàn toàn prop `onNotify` khỏi `AppShell` và `App.tsx`.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/errors.test.ts` (3/3 pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Thử kích hoạt toast `success` và `error` trên trình duyệt live, xác nhận toast lỗi giữ lại tới khi bấm đóng.

**Dependencies:** Checkpoint 4

**Files likely touched:**
- `src/utils/errors.ts`
- `src/context/ToastContext.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `tests/errors.test.ts`

**Estimated scope:** Medium: 5 files

---

## Task 13: Thiết lập TanStack Query (`QueryClientProvider`), `queryKeys.ts` và `useCopyToClipboard`

**Description:** Cài đặt `@tanstack/react-query`, cấu hình `QueryClient` với mặc định hợp lý cho dashboard nội bộ (`retry: 1`, `staleTime`, `refetchOnWindowFocus: false` trừ khi cần), khai báo `src/api/queryKeys.ts` tập trung cho 4 phân hệ, và tạo `src/hooks/useCopyToClipboard.ts` có fallback cho môi trường HTTP nội bộ (xử lý critique `F4`).

**Acceptance criteria:**
- [x] `package.json` có `@tanstack/react-query` và `main.tsx` bọc `<QueryClientProvider>`.
- [x] `src/api/queryKeys.ts` định nghĩa key factory chuẩn cho `loans`, `settings`, `users`, `roles`.
- [x] `useCopyToClipboard` dùng `navigator.clipboard.writeText` và tự fallback sang `textarea` + `document.execCommand('copy')` khi không có Clipboard API.

**Verification:**
- [x] Tests pass: `npm test -- --run` (`tests/queryKeys.test.ts` pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Xác nhận copy Matrix JSON hoạt động mượt cả khi mô phỏng thiếu `navigator.clipboard`.

**Dependencies:** Task 12

**Files likely touched:**
- `package.json`
- `src/api/queryKeys.ts`
- `src/hooks/useCopyToClipboard.ts`
- `src/main.tsx`

**Estimated scope:** Medium: 4 files

---

## Checkpoint 5: After Tasks 12–13 (V2 Foundation)
- [x] Toàn bộ test suite pass (`npm test -- --run`)
- [x] Build sạch (`npm run build`)
- [x] `AuthContext`, `ThemeContext`, `ToastContext` và `QueryClientProvider` hoạt động tách biệt

---

## Task 14: Refactor `/loans` sang TanStack Query, `useDebounce` & Hangfire Polling

**Description:** Chuyển `LoanOperations.tsx` sang `useQuery` / `useMutation` + `useToast()` + `src/hooks/useDebounce.ts` cho ô tìm kiếm. Truyền `signal` từ TanStack Query vào `loanApi` để hủy request cũ khi rời trang, và cấu hình `refetchInterval` chỉ chạy khi trong danh sách còn đơn ở trạng thái `Pending` hoặc `Processing` (tự dừng khi tab ẩn).

**Acceptance criteria:**
- [x] Tạo/xóa đơn vay gọi `invalidateQueries({ queryKey: queryKeys.loans.all })` và hiển thị toast qua `useToast()`.
- [x] Khi không còn đơn `Pending`/`Processing`, app **không** tự bắn request polling dư thừa (`refetchIntervalInBackground: false`).
- [x] Ô tìm kiếm dùng `useDebounce`, không tính lọc lại dồn dập trên mỗi phím bấm.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra tab Network khi mở `/loans` lúc có đơn `Pending` vs khi toàn bộ đã `Finishing`.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/useDebounce.ts`
- `src/components/LoanOperations.tsx`
- `src/App.tsx`

**Estimated scope:** Medium: 3 files

---

## Task 15: Refactor `/users` và `/roles` sang TanStack Query & `usePagination`

**Description:** Tạo `src/hooks/usePagination.ts` quản lý `pageNumber`, `pageSize` (clamp `1..100`) và chuyển `UsersManagementPage.tsx`, `RolesManagementPage.tsx` sang `useQuery` / `useMutation` + `useToast()`. Đảm bảo đổi trang nhanh không bị response cũ ghi đè response mới nhờ `AbortSignal` & query key theo `[pageNumber, pageSize]`.

**Acceptance criteria:**
- [x] `UsersManagementPage` dùng `usePagination` + `queryKeys.users.list(pageNumber, pageSize)` kèm `placeholderData: keepPreviousData`.
- [x] Các mutation tạo/sửa/gán role/xóa ở `/users` và `/roles` tự invalidate đúng query key tương ứng.
- [x] Bỏ hoàn toàn prop `onNotify` trên 2 component này.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/usePagination.test.ts` (1/1 pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Đổi nhanh `pageNumber` / `pageSize` trên `/users` và kiểm tra không giật bảng hoặc lệch dữ liệu.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/usePagination.ts`
- `src/components/UsersManagementPage.tsx`
- `src/components/RolesManagementPage.tsx`
- `tests/usePagination.test.ts`

**Estimated scope:** Medium: 4 files

---

## Task 16: Refactor `/settings` sang TanStack Query & `useUnsavedChanges`

**Description:** Chuyển `DeSettingsPage.tsx` sang `useQuery` / `useMutation` + `useToast()`, đồng thời tạo `src/hooks/useUnsavedChanges.ts` (lắng nghe `beforeunload` và trả helper xác nhận) để cảnh báo khi người dùng đổi tab/Node/Role mà còn thay đổi chưa lưu ở `DeCheckFlowEditor`, `DeCheckRuleEditor` hoặc `RolesManagementPage` (xử lý critique `F10`).

**Acceptance criteria:**
- [x] Lưu `DeCheckFlow` hoặc `DeCheckRuleConfig` thành công tự invalidate `queryKeys.settings.all` và reset trạng thái `dirty`.
- [x] Rời tab trình duyệt hoặc chuyển tab nội bộ khi đang có thay đổi chưa lưu sẽ hiện cảnh báo xác nhận; chọn hủy phải giữ nguyên bản nháp.
- [x] `LoanPackageGenerator` dùng `useCopyToClipboard()` thay cho gọi trực tiếp `navigator.clipboard`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Sửa thử Flow/Rule rồi thử chuyển tab/tải lại trang để xác nhận cảnh báo hoạt động đúng.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/useUnsavedChanges.ts`
- `src/components/DeSettingsPage.tsx`
- `src/components/LoanPackageGenerator.tsx`
- `src/components/RolesManagementPage.tsx`

**Estimated scope:** Medium: 4 files

---

## Checkpoint 6: After Tasks 14–16 (V2 Server-State Migration)
- [x] Cả 4 phân hệ đều dùng TanStack Query, không còn prop-drill `onNotify` từ `App.tsx`
- [x] Tất cả unit test và `npm run build` pass sạch

---

## Task 17: Chuẩn hóa `useEscapeKey` & `useBodyScrollLock` cho Toàn bộ Modal/Drawer

**Description:** Tạo `src/hooks/useEscapeKey.ts` và `src/hooks/useBodyScrollLock.ts` rồi áp dụng đồng bộ cho tất cả Modal/Drawer ở `LoanOperations.tsx`, `UsersManagementPage.tsx`, `RolesManagementPage.tsx`, `LoanPackageGenerator.tsx` và `ChangePasswordModal.tsx` (xử lý critique `F12`).

**Acceptance criteria:**
- [x] Mọi Modal và Drawer đều khóa cuộn nền khi mở và khôi phục `overflow` đúng khi đóng (hỗ trợ mở chồng 2 lớp qua bộ đếm lock).
- [x] Nhấn `Escape` đóng đúng lớp Modal/Drawer đang ở trên cùng (bị khóa khi đang `submitting`).
- [x] Loại bỏ code `keydown` / `body.style.overflow` trùng lặp viết tay trong `LoanOperations`, `LoanPackageGenerator`, `ChangePasswordModal`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Mở/đóng từng modal trên `/loans`, `/users`, `/roles`, `/settings` bằng phím `Escape` và kiểm tra cuộn nền.

**Dependencies:** Task 14, Task 15, Task 16

**Files likely touched:**
- `src/hooks/useEscapeKey.ts`
- `src/hooks/useBodyScrollLock.ts`
- `src/components/LoanOperations.tsx`
- `src/components/UsersManagementPage.tsx`
- `src/components/RolesManagementPage.tsx`

**Estimated scope:** Medium: 5 files

---

## Task 18: Dọn dẹp Đồng bộ Docs/Test & Xử lý Backlog Critique (`F1`, `F6`)

**Description:** Cập nhật tiêu đề test cũ `request_Id` → `requestId` trong `tests/loanApi.test.ts`, đồng bộ `PRODUCT.md` cho khớp kiến trúc hiện tại (1 theme Crimson Light/Dark + `requestId`), và triển khai/xác nhận 2 mục critique ưu tiên còn lại: `F1` (hiển thị `ResultSteps` trong Loan Detail Drawer) và `F6` (đồng bộ bộ đếm `pending` với filter).

**Acceptance criteria:**
- [x] `tests/loanApi.test.ts` không còn chuỗi `request_Id` lỗi thời (cả tên test và payload).
- [x] `PRODUCT.md` phản ánh đúng Light/Dark theme, live API, và tham số `requestId`.
- [x] Đã sửa `F6` (đổi pill sang `Chưa có kết quả` khớp đúng `summary.noResult` và cập nhật banner auto-polling 15s) và ghi nhận `F1` (`ResultSteps` chưa có trong API contract `FRONTEND-API-GUIDE.md`).

**Verification:**
- [x] Tests pass: `npm test -- --run` (9/9 files, 23/23 tests)
- [x] Build succeeds: `npm run build`
- [x] Manual check: `Select-String` xác nhận không còn `request_Id` trong `tests/*.ts` và `PRODUCT.md`.

**Dependencies:** Task 17

**Files likely touched:**
- `tests/loanApi.test.ts`
- `PRODUCT.md`
- `src/components/LoanOperations.tsx`

**Estimated scope:** Small: 3 files

---

## Checkpoint 7: Final Verification (V2 Complete)
- [x] Toàn bộ test suite vượt qua 100%: `npm test -- --run` (9/9 files, 23/23 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [ ] Smoke test E2E trực tiếp với `.NET 8 Backend` đang chạy (polling, unsaved guard, modal Escape)

---
