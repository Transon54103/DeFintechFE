# Spec Delta: Chuẩn hóa Phân Trang Server (`GET /api/loan` & `GET /api/users`) (`pagination`)

Status: implemented
Affected Modules: `loan-management` ([SPEC-loan-management.md](./SPEC-loan-management.md)), `iam-admin` ([SPEC-iam-admin.md](./SPEC-iam-admin.md))
API Guide: [tasks/docs_task/FRONTEND-GUIDE.md](../tasks/docs_task/FRONTEND-GUIDE.md)

## Assumptions

1. `GET /api/loan` đã chuyển sang phân trang bắt buộc phía Backend (`GET /api/loan?pageNumber=1&pageSize=20`), trả về `ApiResponse<PaginationResponse<LoanOrder>>` được sắp xếp mới nhất trước (`Id DESC`).
2. `GET /api/users` giữ nguyên cấu trúc phân trang hiện tại và **bổ sung thêm trường `totalPages`** trong `PaginationResponse<UserSummary>`.
3. `GET /api/roles` và `GET /api/settings` **không thay đổi** (vẫn trả mảng trực tiếp).
4. `GET /api/loan` hiện chỉ nhận `pageNumber` và `pageSize` (chưa nhận query param tìm kiếm/lọc từ server); do đó bộ lọc `searchQuery`, `statusFilter`, `resultFilter` và KPI pills trên `/loans` tạm thời áp dụng trên **dữ liệu của trang hiện tại** (ghi rõ trong UI để tránh hiểu nhầm).
5. Không cài thêm dependency mới; tái sử dụng hook `usePagination`, `keepPreviousData` của TanStack Query v5 và CSS `.vc-pagination-bar` hiện hữu.

---

## Objective

Đồng bộ hợp đồng `PaginationRequest` / `PaginationResponse<T>` mới của Backend lên toàn bộ Frontend:
1. Cập nhật `src/types/api.ts`, `queryKeys.ts`, `loanApi.ts` và `LoanOperations.tsx` để `/loans` phân trang phía server (`pageNumber`, `pageSize`, `totalRecords`, `totalPages`), tự về trang `1` sau khi tạo đơn mới.
2. Cập nhật `UsersManagementPage.tsx` ưu tiên sử dụng trực tiếp `totalPages` do Backend trả về thay vì tự tính `Math.ceil(totalRecords / pageSize)`.

---

## Current Behavior

- `src/types/api.ts`: `PaginationResponse<T>` hiện thiếu trường `totalPages` và chưa có `PaginationRequest`.
- `src/api/loanApi.ts` & `src/features/loans/LoanOperations.tsx`: `loanApi.getAll()` gọi `/api/loan` không truyền `pageNumber`/`pageSize`, đọc `res.data` như `LoanOrder[]`, và không có thanh phân trang ở cuối bảng `/loans`.
- `src/features/iam/UsersManagementPage.tsx`: tự tính `totalPages = getTotalPages(totalRecords)` thay vì đọc `usersQuery.data?.totalPages`.

---

## New Behavior

### 1. Hợp đồng Kiểu Dữ liệu & API (`src/types/api.ts`, `queryKeys.ts`, `loanApi.ts`)
- Bổ sung `PaginationRequest` và thêm `totalPages?: number` (hoặc `totalPages: number` với fallback an toàn ở helper) vào `PaginationResponse<T>`:
  ```ts
  export interface PaginationRequest {
    pageNumber?: number;
    pageSize?: number;
  }

  export interface PaginationResponse<T> {
    data: T[];
    totalRecords: number;
    pageNumber: number;
    pageSize: number;
    totalPages: number;
  }
  ```
- `queryKeys.loans.list(pageNumber, pageSize)` → `['loans', 'list', pageNumber, pageSize]`.
- `loanApi.getAll(pageNumber = 1, pageSize = 20, signal?: AbortSignal)` gọi:
  `GET /api/loan?pageNumber=${safePage}&pageSize=${safeSize}` (clamp `pageNumber >= 1`, `pageSize` trong `1..100`), trả về `Promise<ApiResponse<PaginationResponse<LoanOrder>>>`.

### 2. Thanh Phân Trang & Hành vi Trang `/loans` (`LoanOperations.tsx`)
- Dùng `usePagination({ initialPage: 1, initialPageSize: 20 })` + `placeholderData: keepPreviousData`.
- Tổng số trang lấy từ `loansQuery.data?.totalPages ?? getTotalPages(totalRecords)`.
- Hiển thị thanh phân trang `.vc-pagination-bar` ở chân bảng `/loans`:
  - Tổng số bản ghi (`totalRecords`), số trang hiện tại / `totalPages`.
  - Select chọn `pageSize` (`10`, `20`, `50`, `100` dòng/trang) — đổi `pageSize` tự reset về trang `1`.
  - Nút **Trang trước** (`disabled={pageNumber <= 1}`) và **Trang sau** (`disabled={pageNumber >= totalPages}`).
- **Sau khi tạo đơn vay mới (`POST /api/loan`):** gọi `resetPage()` về trang `1` vì Backend sắp xếp `Id DESC` (đơn mới nhất nằm ở trang `1`), và `invalidateQueries({ queryKey: queryKeys.loans.all })`.
- **Sau khi xóa đơn vay (`DELETE /api/loan/{id}`):** nếu xóa dòng cuối cùng của trang `> 1` khiến trang hiện tại rỗng, tự lùi về `pageNumber - 1`.
- Hàm sinh mã gợi ý `generateNextRequestId(totalRecords)` dùng `totalRecords` thay cho `loans.length` để không bị trùng `REQ-...` khi chuyển trang.

### 3. Đồng bộ `/users` (`UsersManagementPage.tsx`)
- Ưu tiên đọc `totalPages = usersQuery.data?.totalPages ?? getTotalPages(totalRecords)`.
- Giữ nguyên toàn bộ nút phân trang, `keepPreviousData`, và RBAC `users:read`/`users:write`.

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
    api.ts                              → Thêm PaginationRequest & trường totalPages cho PaginationResponse<T>
  api/
    queryKeys.ts                        → Cập nhật loans.list(pageNumber, pageSize)
    loanApi.ts                          → Cập nhật getAll(pageNumber, pageSize, signal) trả PaginationResponse<LoanOrder>
  hooks/
    usePagination.ts                    → Thêm helper resolveTotalPages(totalPagesFromApi, totalRecords, pageSize)
  features/
    loans/
      LoanOperations.tsx                → Dùng usePagination, keepPreviousData, thanh phân trang & reset về trang 1 khi tạo mới
    iam/
      UsersManagementPage.tsx           → Dùng resolveTotalPages ưu tiên totalPages từ Backend
tests/
  loanApi.test.ts                       → Cập nhật & thêm test getAll(pageNumber, pageSize) trả PaginationResponse
  usePagination.test.ts                 → Thêm test resolveTotalPages
  queryKeys.test.ts                     → Cập nhật assert queryKeys.loans.list(1, 20)
```

---

## Code Style

```ts
export function resolveTotalPages(
  apiTotalPages: number | undefined,
  totalRecords: number,
  pageSize: number
): number {
  if (
    typeof apiTotalPages === 'number' &&
    Number.isFinite(apiTotalPages) &&
    apiTotalPages >= 1
  ) {
    return Math.floor(apiTotalPages);
  }
  return computeTotalPages(totalRecords, pageSize);
}
```

---

## Testing Strategy

- **`tests/loanApi.test.ts`:** kiểm tra `loanApi.getAll(2, 50)` gọi đúng `/api/loan?pageNumber=2&pageSize=50` và parse `PaginationResponse<LoanOrder>` (kèm `totalPages`); kiểm tra clamp `pageNumber < 1 → 1` và `pageSize > 100 → 100`.
- **`tests/usePagination.test.ts`:** kiểm tra `resolveTotalPages` ưu tiên giá trị hợp lệ từ Backend và fallback về `computeTotalPages` khi thiếu/không hợp lệ.
- **`tests/queryKeys.test.ts`:** xác nhận `queryKeys.loans.list(2, 20)` giữ root key `loans`.

---

## Boundaries

- **Always:**
  - Dùng trực tiếp `totalPages` từ Backend (có fallback an toàn qua `resolveTotalPages`).
  - Disable nút **Trước** khi `pageNumber <= 1`, disable nút **Sau** khi `pageNumber >= totalPages`.
  - Về trang `1` sau khi tạo đơn vay mới thành công.
  - Giữ nguyên toàn bộ tính năng KYC ảnh R2, Hợp đồng PDF, auto-polling `15s` và RBAC hiện có.
- **Ask first:**
  - Chuyển ô tìm kiếm / bộ lọc `Status` / `Result` trên `/loans` sang filter phía server (cần Backend mở thêm query params trên `GET /api/loan`).
- **Never:**
  - Gọi `GET /api/loan` mà xử lý `res.data` như mảng phẳng `LoanOrder[]` (sẽ gây crash runtime sau bản cập nhật Backend này).
  - Truyền `pageSize > 100` hoặc `pageNumber < 1` lên API.

---

## Success Criteria

1. `GET /api/loan?pageNumber=...&pageSize=...` chạy đúng với `PaginationResponse<LoanOrder>`, hiển thị dữ liệu từng trang, đổi `pageSize` (`10/20/50/100`) và chuyển trang mượt không giật bảng (`keepPreviousData`).
2. Nút **Trang trước** / **Trang sau** disable chính xác theo `pageNumber` và `totalPages` từ Backend.
3. Tạo đơn vay mới xong tự quay về trang `1` và hiển thị đơn vừa tạo trên đầu bảng (`Id DESC`).
4. `/users` sử dụng `totalPages` trả về từ `GET /api/users`.
5. `npm test -- --run` và `npm run build` pass 100% không lỗi TypeScript.

---

## Out of Scope (Deferred)

- Tìm kiếm & lọc (`searchQuery`, `status`, `result`) trên toàn bộ DB phía server cho `/loans` — Chờ Backend bổ sung query params tương ứng vào `PaginationRequest` / `LoanFilterRequest`.
- Hiển thị `resultSteps` & `resultCode` trong Drawer (có xuất hiện trong JSON mẫu nhưng chưa thuộc phạm vi task phân trang này).

---

## Open Questions

1. **Bộ lọc trên `/loans`:** Trong lúc `GET /api/loan` chỉ nhận `pageNumber` & `pageSize`, bộ lọc `Tìm kiếm / Trạng thái / Kết quả` hiện chỉ lọc trên **trang đang xem** (`20` dòng hiện tại) — tôi sẽ thêm chú thích nhỏ *"Đang lọc trên trang hiện tại"* khi user gõ/chọn filter để tránh hiểu nhầm là tìm toàn bộ DB, bạn thấy ổn chứ?
2. **Giá trị `pageSize` mặc định:** Giữ mặc định **`20` dòng/trang** (khớp với Backend) cho cả `/loans` và `/users` đúng không?
