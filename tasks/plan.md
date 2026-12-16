# Implementation Plan: DeFintechService Frontend Live API Integration — V1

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
- [ ] Task 1: Cài đặt `react-router-dom`, `vitest` và định nghĩa toàn bộ hợp đồng kiểu dữ liệu `src/types/api.ts`
- [ ] Task 2: Xây dựng `httpClient` hỗ trợ `ApiResponse<T>`, `204 No Content` và Single-flight Refresh Token Mutex
- [ ] Task 3: Xây dựng `AuthContext`, bộ kiểm tra quyền RBAC và màn hình Đăng nhập `/login`
- [ ] Task 4: Lắp ráp khung định tuyến bảo vệ (`ProtectedRoute`), Topbar theo quyền và Modal Đổi mật khẩu

### Checkpoint 1: Foundation (`auth-client`)
- [ ] Tất cả unit test HTTP Client, Refresh Mutex và RBAC pass (`npm test -- --run`)
- [ ] Build sản phẩm sạch (`npm run build`)
- [ ] Luồng `/login` → chuyển hướng theo quyền → Đổi mật khẩu / Đăng xuất hoạt động trọn vẹn

### Phase 2: Loan Operations (`loan-management`)
- [ ] Task 5: Xây dựng `loanApi` (`/api/loan`) và mở rộng `ResultBadge` hỗ trợ `MANUAL`, `ERROR`
- [ ] Task 6: Nâng cấp màn hình `/loans` kết nối Live API (Tạo đơn kèm `term`, Xóa đơn `204`, ẩn/hiện theo `loan:*`)

### Checkpoint 2: Loan Operations (`loan-management`)
- [ ] Unit test `loanApi` pass và `npm run build` sạch
- [ ] Tạo đơn vay (`Pending` chờ Hangfire), xem chi tiết và xóa đơn vay (`204`) hoạt động đúng phân quyền

### Phase 3: DE Check Settings (`de-settings`)
- [ ] Task 7: Xây dựng `settingsApi` và bộ Serializer PascalCase (`NodeName`, `Rules`) + JSON 2 lớp
- [ ] Task 8: Kết nối trang `/settings` với `GET /api/settings`, `/nodes`, `PUT /api/settings/{key}` và chế độ Read-only RBAC

### Checkpoint 3: DE Check Settings (`de-settings`)
- [ ] Unit test `settingsSerializer` pass (không lỗi chữ thường `nodeName`, không double-escape Matrix)
- [ ] Cập nhật `DeCheckFlow` và `DeCheckRuleConfig` thành công, xóa bỏ hoàn toàn file mock `deFintechApi.ts` cũ

### Phase 4: User & Role Administration (`iam-admin`)
- [ ] Task 9: Xây dựng `usersApi`, `rolesApi` và các hàm kiểm tra bảo vệ Role `Admin` / chống tự khóa tài khoản
- [ ] Task 10: Xây dựng màn hình Quản lý Người dùng `/users` có phân trang server, khóa/mở khóa và gán Role
- [ ] Task 11: Xây dựng màn hình Quản lý Vai trò & Ma trận Quyền `/roles` có bảo vệ Role hệ thống `Admin`

### Checkpoint 4: Complete (All V1 Specs)
- [ ] Toàn bộ test suite (`npm test -- --run`) và production build (`npm run build`) đạt 100%
- [ ] Đối chiếu đạt toàn bộ Success Criteria của cả 4 file `spec/SPEC-*.md`
- [ ] Sẵn sàng nghiệm thu cùng người dùng

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Hai request (hoặc 2 tab) cùng nhận `401` và gửi lại `refreshToken` cũ khiến Backend kích hoạt Replay Detection thu hồi toàn bộ phiên | High | Dùng biến khóa Single-flight Promise trong `httpClient.ts` + đồng bộ cặp token mới tức thì qua sự kiện `storage` trước khi thử refresh |
| `System.Text.Json` trên Backend phân biệt hoa/thường đối với `DeCheckRuleConfig` (`NodeName`, `Rules`) gây lỗi `400: "Mỗi rule phải có NodeName"` | High | Khoá chặt kiểu `DeCheckRuleItem` PascalCase và phủ unit test kiểm tra chuỗi `settingValue` trong Task 7 trước khi nối UI |
| `DELETE /api/loan/{requestId}` đặt tên tham số là `requestId` trong route nhưng thực chất nhận `id` số nguyên (`int`) và trả `204 No Content` rỗng | Medium | Định kiểu tham số hàm `deleteLoanById(id: number)` chỉ nhận `number`, xử lý nhánh `res.status === 204` trước khi gọi `res.json()` |
| Đổi mật khẩu hoặc cập nhật Role/khóa User thu hồi toàn bộ Refresh Token ở phía Backend | Medium | Với đổi mật khẩu của chính mình: chủ động xóa phiên và dẫn về `/login`; với khóa/gán role user khác: hiển thị rõ hệ quả trong thông báo xác nhận |
| Cấu hình HTTPS tự ký (`https://localhost:7149`) hoặc khác cổng HTTP (`http://localhost:5000`) trên máy dev | Low | Cho phép cấu hình linh hoạt qua `VITE_API_BASE_URL` và `secure: false` trong Vite dev proxy `/api` |

## Open Questions

- Không còn câu hỏi mở nào.
