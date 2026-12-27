# Todo V5: Chuẩn hóa Phân Trang Server (`GET /api/loan` & `GET /api/users`)

- Ngày tạo: `2026-12-27`
- Source spec: [spec/SPEC-pagination.md](../../spec/SPEC-pagination.md)
- Plan: [tasks/plan/2026-12-27-v5-pagination.md](../plan/2026-12-27-v5-pagination.md)
- Index: [tasks/todo.md](../todo.md)

---

## Task 31: Cập nhật Types, Query Keys, `loanApi.getAll` & `resolveTotalPages`

**Description:** Thêm `PaginationRequest` và `totalPages` vào `PaginationResponse<T>` trong `src/types/api.ts`; đổi `queryKeys.loans.list(pageNumber, pageSize)`; cập nhật `loanApi.getAll(pageNumber = 1, pageSize = 20, signal?)` gọi `/api/loan?pageNumber=...&pageSize=...` (clamp `pageNumber >= 1`, `pageSize` `1..100`); thêm `resolveTotalPages` trong `src/hooks/usePagination.ts` và cập nhật unit tests (`tests/loanApi.test.ts`, `tests/usePagination.test.ts`, `tests/queryKeys.test.ts`).

**Acceptance criteria:**
- [x] `loanApi.getAll(2, 50)` gọi đúng `/api/loan?pageNumber=2&pageSize=50` và clamp `pageNumber < 1 → 1`, `pageSize > 100 → 100`.
- [x] `resolveTotalPages` ưu tiên `totalPages` hợp lệ từ Backend và fallback về `computeTotalPages` khi thiếu.
- [x] `queryKeys.loans.list(2, 20)` giữ root key `'loans'`.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/loanApi.test.ts tests/usePagination.test.ts tests/queryKeys.test.ts`
- [x] Build succeeds: `npm run build`

**Dependencies:** None

**Files likely touched:**
- `src/types/api.ts`
- `src/api/queryKeys.ts`
- `src/api/loanApi.ts`
- `src/hooks/usePagination.ts`
- `tests/loanApi.test.ts`
- `tests/usePagination.test.ts`
- `tests/queryKeys.test.ts`

**Estimated scope:** Medium: 5–7 files (chủ yếu 1-line ở test)

---

## Task 32: Tích hợp Phân Trang Server cho `/loans` (`LoanOperations.tsx`)

**Description:** Chuyển `LoanOperations.tsx` sang dùng `usePagination({ initialPage: 1, initialPageSize: 20 })`, `keepPreviousData`, `resolveTotalPages`, thêm thanh `.vc-pagination-bar` ở chân bảng (`10/20/50/100` dòng/trang, disable nút Trước/Sau chuẩn theo `pageNumber` & `totalPages`), tự `resetPage()` về trang 1 khi tạo đơn mới, tự lùi trang nếu xóa dòng cuối của trang `> 1`, dùng `totalRecords` cho `generateNextRequestId`, và hiển thị ghi chú lọc trên trang hiện tại khi đang bật filter.

**Acceptance criteria:**
- [x] Đổi trang và đổi `pageSize` gọi đúng `GET /api/loan?pageNumber=...&pageSize=...` mà không giật bảng (`keepPreviousData`).
- [x] Nút Trước disable khi `pageNumber <= 1`; nút Sau disable khi `pageNumber >= totalPages`.
- [x] Tạo đơn mới xong tự về trang 1 (`Id DESC`); xóa dòng cuối ở trang `> 1` tự lùi trang.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra chuyển trang, đổi `pageSize`, tạo đơn mới và xóa đơn trên `/loans` với Backend thật.

**Dependencies:** Task 31

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`

**Estimated scope:** Small: 1 file

---

## Task 33: Đồng bộ `totalPages` cho `/users` & Đóng Spec V5

**Description:** Cập nhật `UsersManagementPage.tsx` dùng `resolveTotalPages(usersQuery.data?.totalPages, totalRecords, pageSize)`. Sau khi kiểm chứng xong, đánh `Status: implemented` cho `spec/SPEC-pagination.md`, gộp tóm tắt vào `SPEC-loan-management.md` & `SPEC-iam-admin.md`, cập nhật `docs/ARCHITECTURE.md` và đồng bộ `tasks/todo/2026-12-27-v5-pagination.md`.

**Acceptance criteria:**
- [x] `UsersManagementPage` ưu tiên dùng `totalPages` từ Backend.
- [x] `spec/SPEC-pagination.md` đánh dấu `Status: implemented` và tài liệu liên quan được cập nhật khớp.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`

**Dependencies:** Task 31

**Files likely touched:**
- `src/features/iam/UsersManagementPage.tsx`
- `spec/SPEC-pagination.md`
- `spec/SPEC-loan-management.md`
- `spec/SPEC-iam-admin.md`
- `docs/ARCHITECTURE.md`

**Estimated scope:** Small: 5 files

---

## Checkpoint 12: Final Verification (V5 Complete)
- [x] Toàn bộ test suite pass 100%: `npm test -- --run` (11/11 files, 36/36 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [ ] Smoke test E2E cùng Backend thật trên `/loans` và `/users`
