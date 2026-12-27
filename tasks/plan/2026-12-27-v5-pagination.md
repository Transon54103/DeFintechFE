# Plan V5: Chuẩn hóa Phân Trang Server (`GET /api/loan` & `GET /api/users`)

- Ngày tạo: `2026-12-27`
- Source spec: [spec/SPEC-pagination.md](../../spec/SPEC-pagination.md)
- API guide: [tasks/docs_task/FRONTEND-GUIDE.md](../docs_task/FRONTEND-GUIDE.md)
- Todo: [tasks/todo/2026-12-27-v5-pagination.md](../todo/2026-12-27-v5-pagination.md)
- Index: [tasks/plan.md](../plan.md)

## Overview

Đồng bộ hợp đồng `PaginationRequest` / `PaginationResponse<T>` mới của Backend lên Frontend: chuyển `GET /api/loan` sang phân trang server (`?pageNumber=1&pageSize=20`, sắp xếp `Id DESC`), ưu tiên sử dụng trường `totalPages` từ Backend cho cả `/loans` và `/users`, giữ nguyên toàn bộ luồng KYC R2 & Hợp đồng PDF hiện hữu.

## Architecture Decisions

1. **Chuẩn hóa `PaginationResponse<T>` & fallback `resolveTotalPages`:** Thêm `PaginationRequest` và `totalPages: number` vào `src/types/api.ts`; bổ sung helper `resolveTotalPages(apiTotalPages, totalRecords, pageSize)` trong `src/hooks/usePagination.ts` ưu tiên số trang từ Backend và chỉ fallback tính toán khi thiếu.
2. **Tái sử dụng `usePagination` + `keepPreviousData` trên `/loans`:** Đồng nhất hoàn toàn với cách `/users` đang vận hành, dùng chung CSS `.vc-pagination-bar`.
3. **Sau khi tạo đơn vay mới → về trang `1`:** Vì Backend sort `Id DESC` (đơn mới ở đầu trang `1`), gọi `resetPage()` trong `createLoanMutation.onSuccess`.
4. **Minh bạch phạm vi lọc cục bộ:** Khi người dùng dùng ô tìm kiếm / bộ lọc `Status` / `Result` trên `/loans`, hiển thị ghi chú nhỏ *"Đang lọc trên trang hiện tại"* vì Backend `GET /api/loan` chưa nhận filter params.

## Dependency Graph

```text
Task 31: Types (api.ts) + queryKeys.loans.list(page, size) + loanApi.getAll + resolveTotalPages + Unit Tests
  │
  ├──► Task 32: LoanOperations.tsx (usePagination, keepPreviousData, .vc-pagination-bar, resetPage on create)
  └──► Task 33: UsersManagementPage.tsx (resolveTotalPages) + Sync SPEC-pagination & docs
```

## Task List

### Phase 12: V5 Server Pagination
- [x] Task 31: Cập nhật `PaginationResponse<T>` (`totalPages`), `queryKeys.loans.list`, `loanApi.getAll(pageNumber, pageSize)`, `resolveTotalPages` & unit tests
- [x] Task 32: Tích hợp thanh phân trang server vào `LoanOperations.tsx` (tạo mới về trang 1, xóa dòng cuối lùi trang, ghi chú lọc trang hiện tại)
- [x] Task 33: Cập nhật `UsersManagementPage.tsx` dùng `resolveTotalPages`, đánh `Status: implemented` cho `SPEC-pagination.md` & gộp spec

### Checkpoint 12: V5 Complete
- [x] Toàn bộ test suite (`npm test -- --run`: 11/11 files, 36/36 tests) và `npm run build` pass 100%
- [x] `impeccable detect --json` sạch (`[]`) trên `LoanOperations.tsx` & `UsersManagementPage.tsx`
- [ ] Smoke test E2E cùng Backend thật trên `/loans` và `/users`
