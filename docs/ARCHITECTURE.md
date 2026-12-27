# Kiến trúc Frontend — DeFintechService

Tài liệu này mô tả cách tổ chức mã nguồn sau khi chuẩn hóa theo mô hình **feature-based nhẹ** (`src/features/`), giúp dễ đọc, dễ test và dễ mở rộng thêm phân hệ mới.

## 1. Sơ đồ luồng dữ liệu tổng thể

```mermaid
flowchart LR
  UI["features/* (Pages & Modals)"] --> RQ["TanStack Query (useQuery / useMutation)"]
  UI --> CTX["Context (Auth / Theme / Toast)"]
  UI --> HOOKS["hooks/* (shared UI/UX hooks)"]
  RQ --> KEYS["api/queryKeys.ts"]
  RQ --> API["api/*Api.ts"]
  API --> HTTP["api/httpClient.ts (Bearer + Refresh Mutex + AbortSignal)"]
  HTTP --> BE[".NET 8 Backend (/api/*)"]
```

- **Server state** (`loans`, `settings`, `users`, `roles`) luôn đi qua **TanStack Query**, **không** lưu vào React Context.
- **Client state toàn cục** chỉ giữ đúng 3 Context độc lập (`Auth`, `Theme`, `Toast`) để tránh re-render thừa.
- **Không** cài Axios hay Redux thuần vì `httpClient.ts` + TanStack Query đã giải quyết gọn toàn bộ bài toán hiện tại.

## 2. Trách nhiệm từng thư mục trong `src/`

| Thư mục | Chứa gì | Quy tắc giữ gọn |
|---|---|---|
| `src/api/` | `httpClient.ts`, `queryClient.ts`, `queryKeys.ts`, `authApi.ts`, `loanApi.ts`, `settingsApi.ts`, `usersApi.ts`, `rolesApi.ts` | Mọi hàm GET nên nhận `signal?: AbortSignal` để TanStack Query tự hủy request cũ. |
| `src/context/` | `AuthContext.tsx`, `ThemeContext.tsx`, `ToastContext.tsx` | Mỗi Context một trách nhiệm. `AuthContext` tự gọi `queryClient.clear()` khi đăng xuất/hết phiên. |
| `src/hooks/` | Các hook tái sử dụng ở ≥ 2 nơi | Không chứa gọi API đặc thù nghiệp vụ. |
| `src/components/layout/` | `AppShell.tsx`, `ProtectedRoute.tsx`, `ThemeToggle.tsx` | Chỉ chứa khung giao diện dùng xuyên suốt app. |
| `src/features/<domain>/` | Toàn bộ màn hình, modal, component con và engine riêng của phân hệ đó | Chỉ import dùng chung từ `api/`, `context/`, `hooks/`, `types/`, `utils/`, `components/layout/`. |
| `src/types/` | `api.ts` | Dùng `as const` object + union type thay cho `enum` để tương thích `erasableSyntaxOnly: true`. |
| `src/utils/` | `errors.ts`, `rbac.ts`, `iamGuards.ts` | Hàm thuần (pure functions), ưu tiên viết unit test trong `tests/`. |

## 3. Chi tiết 4 phân hệ (`src/features/`)

| Phân hệ | Route | Quyền tối thiểu | Các file chính |
|---|---|---|---|
| `auth` | `/login` | Công khai (riêng đổi mật khẩu yêu cầu đã đăng nhập) | `LoginPage.tsx`, `ChangePasswordModal.tsx` |
| `loans` | `/loans` | `loan:read` | `LoanOperations.tsx`, `BadgesAndSelect.tsx`, `loanDocuments.ts`, `KycUploadSection.tsx`, `KycDocumentViewer.tsx`, `LoanContractPanel.tsx` *(phân trang server `usePagination` + `keepPreviousData`; auto-polling `15s` khi còn đơn `Pending`/`Processing`; **Eager Upload** 3 ảnh R2; xem/tải/tạo lại hợp đồng PDF)* |
| `settings` | `/settings` | `settings:read` | `DeSettingsPage.tsx`, `DeCheckFlowEditor.tsx`, `DeCheckRuleEditor.tsx`, `LoanPackageGenerator.tsx`, `LoanContractConfigEditor.tsx`, `matrixEngine.ts` *(4 tab kèm cảnh báo chưa lưu & Read-only RBAC)* |
| `iam` | `/users`, `/roles` | `users:read`, `roles:read` | `UsersManagementPage.tsx`, `RolesManagementPage.tsx` |

## 4. Danh sách Custom Hooks dùng chung (`src/hooks/`)

| Hook | Tác dụng | Đang dùng ở |
|---|---|---|
| `useDebounce(value, delayMs)` | Trì hoãn lọc/tìm kiếm khi người dùng đang gõ | `LoanOperations` |
| `usePagination(opts)` | Quản lý `pageNumber`, `pageSize` (clamp `1..100`) và `resolveTotalPages` ưu tiên `totalPages` từ Backend | `LoanOperations`, `UsersManagementPage` |
| `useUnsavedChanges(isDirty, msg)` | Cảnh báo `beforeunload` và trả `confirmDiscard()` khi chuyển tab/mục | `DeSettingsPage`, `RolesManagementPage` |
| `useEscapeKey(active, handler)` | Đóng modal/drawer trên cùng bằng phím `Escape` (ổn định ref) | `Loans`, `Users`, `Roles`, `Matrix`, `ChangePasswordModal` |
| `useBodyScrollLock(locked)` | Khóa cuộn nền theo bộ đếm (an toàn khi mở chồng 2 modal/drawer) | `Loans`, `Users`, `Roles`, `Matrix`, `ChangePasswordModal` |
| `useCopyToClipboard(resetMs)` | Copy qua Clipboard API, tự fallback `textarea` cho môi trường HTTP nội bộ | `LoanPackageGenerator` |

## 5. Quy tắc tầng API & Bảo mật phiên

- **Single-flight Refresh Token Mutex** ([httpClient.ts](../src/api/httpClient.ts)): khi nhiều request cùng trả `401`, chỉ **1** request gọi `POST /api/auth/refresh`, các request còn lại chờ và retry với token mới; đồng bộ đa tab qua sự kiện `storage`.
- **Không retry lỗi `4xx`** ([queryClient.ts](../src/api/queryClient.ts)): tránh lặp lại request sai quyền (`403`) hoặc trùng dữ liệu (`409`).
- **Toast lỗi không tự biến mất** ([ToastContext.tsx](../src/context/ToastContext.tsx)): `error` giữ nguyên cho tới khi người dùng bấm đóng; `success`/`info` tự đóng sau `4.5s`.
- **Xử lý lỗi thống nhất** ([errors.ts](../src/utils/errors.ts)): luôn gọi `getErrorMessage(err, fallback)` thay vì lặp `err instanceof ApiError`.
- **PascalCase & JSON 2 lớp** ([settingsApi.ts](../src/api/settingsApi.ts)): `DeCheckRuleConfig` luôn serialize bằng `"NodeName"` và `"Rules"`, Matrix JSON chỉ stringify đúng 2 lớp và giữ hoàn toàn schema-agnostic (`col.label` chỉ hiển thị cục bộ).

## 6. Checklist thêm một phân hệ mới (ví dụ `contracts`)

1. Khai báo DTO và `PermissionCode` mới trong `src/types/api.ts`.
2. Thêm `src/api/contractsApi.ts` (nhớ nhận `signal?: AbortSignal` cho hàm GET) và thêm root key vào `src/api/queryKeys.ts`.
3. Tạo thư mục `src/features/contracts/` chứa page và component con.
4. Dùng `useQuery`/`useMutation` + `useToast()` + `useEscapeKey`/`useBodyScrollLock` (nếu có modal).
5. Đăng ký route bọc `<ProtectedRoute requiredPermission="...">` trong `src/App.tsx` và link menu trong `src/components/layout/AppShell.tsx`.
6. Viết unit test logic thuần trong `tests/` rồi chạy `npm test -- --run` và `npm run build`.
