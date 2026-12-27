# Plan V2: Scalable Hooks, Context & TanStack Query Architecture

- Ngày tạo: `2026-12-19`
- Todo: [tasks/todo/2026-12-19-v2-hooks-query.md](../todo/2026-12-19-v2-hooks-query.md)
- Index: [tasks/plan.md](../plan.md)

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

