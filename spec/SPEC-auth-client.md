# Spec: Auth, HTTP Client & RBAC Shell (`auth-client`) — V1

Module ID: `auth-client`
Capability Map: [capability-map.md](./capability-map.md)

## Objective

Xây dựng nền tảng giao tiếp HTTP Live API, quản lý phiên đăng nhập JWT + Refresh Token Rotation an toàn và hệ thống định tuyến phân quyền (RBAC) cho ứng dụng Frontend **DeFintechService**.

Người dùng (Chuyên viên Rủi ro/Vận hành tín dụng, Admin, QA) có thể:
- Đăng nhập vào hệ thống qua `/login` (`POST /api/auth/login`).
- Duy trì phiên làm việc liền mạch khi `accessToken` hết hạn nhờ cơ chế tự động gọi `POST /api/auth/refresh` một luồng duy nhất (**Single-flight Mutex**), tránh lỗi thu hồi toàn bộ phiên do gửi trùng `refreshToken` cũ (Replay Detection).
- Tự động đổi mật khẩu cá nhân (`POST /api/auth/change-password`) và đăng xuất an toàn (`POST /api/auth/logout`).
- Chỉ nhìn thấy các menu và trang mà tài khoản được cấp quyền trong mảng `permissions: PermissionCode[]`.

## Tech Stack

- React `^19.3.1` + TypeScript `~7.0.2` (strict, `erasableSyntaxOnly: true`)
- Vite `^8.4.0`
- `react-router-dom` `^7.x` (BrowserRouter, Protected Routes)
- `lucide-react` `^1.91.0`
- `vitest` `^3.x` (Unit & integration testing cho HTTP client, token rotation mutex, RBAC helpers)

## Commands

```bash
Dev:   npm run dev
Build: npm run build
Test:  npm test -- --run
```

## Project Structure

```text
src/
  api/
    httpClient.ts        → Fetch wrapper chuẩn ApiResponse<T>, 204 No Content, 401 Single-flight Refresh
    authApi.ts           → POST /api/auth/login, /refresh, /logout, /change-password
  context/
    AuthContext.tsx      → Lưu trữ phiên user, roles, permissions, hasPermission(), đồng bộ giữa các tab
  components/
    layout/
      AppShell.tsx       → Khung giao diện VietCredit (Topbar 3 theme, Menu theo Permission, User menu)
      ProtectedRoute.tsx → Chặn truy cập khi chưa đăng nhập hoặc thiếu PermissionCode
    auth/
      LoginPage.tsx      → Màn hình đăng nhập /login
      ChangePasswordModal.tsx → Hộp thoại đổi mật khẩu cá nhân
  types/
    api.ts               → Toàn bộ TypeScript interfaces chuẩn từ FRONTEND-API-GUIDE.md (dùng const object thay enum)
tests/
  httpClient.test.ts     → Unit test single-flight refresh mutex, 204 handling, 401/403/409 error parsing
```

## Code Style

Tuân thủ `"erasableSyntaxOnly": true` trong `tsconfig.json` (dùng `as const` object + union type thay cho từ khóa `enum` của TypeScript) và chuẩn hóa lỗi API thành `ApiError` có cấu trúc rõ ràng:

```typescript
export class ApiError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = executeRefreshToken().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}
```

## Testing Strategy

- **Framework:** `vitest` chạy môi trường Node / Happy-DOM với `vi.fn()` mock `globalThis.fetch`.
- **Vị trí test:** `tests/httpClient.test.ts` và `tests/rbac.test.ts`.
- **Trọng tâm bắt buộc kiểm thử:**
  1. Khi 3 request song song cùng nhận `401`, `POST /api/auth/refresh` chỉ được gọi **đúng 1 lần** (Single-flight Mutex), sau đó cả 3 request tự động retry với `accessToken` mới.
  2. Nếu `POST /api/auth/refresh` trả `401`, toàn bộ token trong storage bị xóa sạch và trạng thái phiên chuyển về `unauthenticated`.
  3. Phản hồi `204 No Content` không ném lỗi `JSON.parse` trên body rỗng.
  4. Hàm `hasPermission(code)` và điều hướng mặc định `/` chọn đúng trang đầu tiên user có quyền (`loan:read` → `/loans`, `settings:read` → `/settings`, `users:read` → `/users`, `roles:read` → `/roles`).

## Boundaries

- **Always:**
  - Gắn header `Authorization: Bearer <accessToken>`, `Content-Type: application/json`, `Accept: application/json` cho mọi endpoint bảo vệ.
  - Bỏ hoàn toàn chế độ Mock / Mô phỏng cục bộ cũ theo quyết định kiến trúc đã chốt.
  - Khi `POST /api/auth/change-password` thành công, xóa phiên hiện tại và chuyển về `/login` kèm thông báo đăng nhập lại (do Backend đã thu hồi toàn bộ Refresh Token của user).
  - Lắng nghe sự kiện `window.addEventListener('storage', ...)` để khi Tab A vừa xoay vòng (rotate) `refreshToken` mới hoặc đăng xuất, Tab B cập nhật ngay cặp token mới trong bộ nhớ thay vì gửi lại `refreshToken` cũ.
- **Ask first:**
  - Thay đổi cơ chế lưu trữ token (ví dụ chuyển sang HttpOnly Cookie phía Backend) hoặc thêm thư viện state/fetching bên ngoài (`axios`, `@tanstack/react-query`).
- **Never:**
  - Gọi tự động `/api/auth/refresh` khi chính endpoint `/api/auth/login` hoặc `/api/auth/refresh` trả về `401` (tránh vòng lặp vô hạn).
  - Log `password`, `accessToken`, hoặc `refreshToken` ra `console.log`.

## Success Criteria

1. Chưa đăng nhập truy cập bất kỳ đường dẫn bảo vệ nào (`/loans`, `/settings`, `/users`, `/roles`) đều tự chuyển hướng về `/login`.
2. Đăng nhập sai hiển thị đúng `message` từ Backend (`401`); đăng nhập đúng lưu phiên và điều hướng vào trang đầu tiên user có quyền.
3. Trên Topbar hiển thị `fullName` / `username`, danh sách `roles`, nút mở Modal **Đổi mật khẩu** (validate `newPassword` dài `8..200` ký tự, không chỉ chứa khoảng trắng, khác `currentPassword`), nút **Đăng xuất** và bộ chuyển đổi **3 chủ đề màu VietCredit**.
4. Menu điều hướng chính tự động ẩn các phân hệ mà user không có quyền `:read` tương ứng; nếu gõ trực tiếp URL không đủ quyền sẽ hiển thị màn hình `403 Không đủ quyền truy cập`.
5. Bộ unit test `npm test -- --run` và `npm run build` vượt qua 100%.

## Out of Scope (Deferred)

- Quên mật khẩu / Reset mật khẩu qua Email hoặc OTP — Backend chưa có endpoint tương ứng.
- Đăng nhập SSO / OAuth2 doanh nghiệp — Để dành cho giai đoạn mở rộng sau V1.

## Open Questions

- Không còn câu hỏi mở cho module này.
