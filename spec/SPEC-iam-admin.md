# Spec: User, Role & Permission Administration (`iam-admin`) — V1

Module ID: `iam-admin`
Depends on: `auth-client` ([SPEC-auth-client.md](./SPEC-auth-client.md))
Capability Map: [capability-map.md](./capability-map.md)

## Objective

Xây dựng mới phân hệ quản trị danh tính và phân quyền (IAM) gồm 2 màn hình `/users` (**Quản lý Người dùng** — `/api/users`) và `/roles` (**Quản lý Vai trò & Quyền** — `/api/roles`), tuân thủ đầy đủ các quy tắc bảo vệ tài khoản `Admin` và phân quyền `users:read|write`, `roles:read|write`.

## Tech Stack

- Kế thừa toàn bộ stack của `auth-client` (React 19, TypeScript, Vite, `react-router-dom`, `lucide-react`, `vitest`).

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
    usersApi.ts                  → GET /api/users (phân trang), GET /{id}, POST, PUT /{id}, PUT /{id}/roles
    rolesApi.ts                  → GET /api/roles, GET /permissions, POST, PUT /{id}, DELETE /{id}, PUT /{id}/permissions
  components/
    iam/
      UsersManagementPage.tsx    → Bảng User có phân trang, Drawer chi tiết, Modal tạo User, Sửa/Khóa User & Gán Role
      RolesManagementPage.tsx    → Danh sách Role, Modal Tạo/Sửa/Xóa Role, Bảng checkbox gán Permissions theo nhóm
tests/
  iamGuards.test.ts              → Kiểm thử luật bảo vệ Role Admin, tự khóa bản thân và nhóm quyền theo prefix
```

## Code Style

Nhóm danh sách `PermissionItem` theo tiền tố tài nguyên (`loan`, `settings`, `users`, `roles`) để quản trị viên dễ rà soát khi tích chọn quyền cho Role:

```typescript
export function groupPermissionsByResource(
  items: PermissionItem[]
): Record<string, PermissionItem[]> {
  return items.reduce<Record<string, PermissionItem[]>>((acc, item) => {
    const [resource = 'other'] = item.code.split(':');
    (acc[resource] ??= []).push(item);
    return acc;
  }, {});
}
```

## Testing Strategy

- Unit test trong `tests/iamGuards.test.ts`:
  1. Kiểm tra hàm nhóm `PermissionItem` theo tiền tố (`loan:*`, `settings:*`, `users:*`, `roles:*`).
  2. Kiểm tra điều kiện vô hiệu hóa thao tác nguy hiểm trên UI: không cho phép sửa/xóa/đổi quyền Role có `name === 'Admin'`; không cho phép user tự khóa chính mình (`targetUser.id === currentUser.userId`) hoặc tự gỡ Role `Admin` khỏi chính mình.
  3. Kiểm tra query builder phân trang `GET /api/users?pageNumber=1&pageSize=20` giới hạn `pageSize` trong khoảng `1..100`.

## Boundaries

- **Always:**
  - **Màn hình Người dùng (`/users` — yêu cầu `users:read`):**
    - Hỗ trợ phân trang phía server (`pageNumber`, `pageSize` chọn `10 / 20 / 50`, hiển thị tổng `totalRecords`).
    - Xem chi tiết User (`GET /api/users/{id}`) hiển thị đầy đủ `roles` và danh sách `permissions` hiệu lực.
    - Chỉ hiển thị các thao tác Tạo User, Cập nhật `fullName` / Khóa–Mở khóa (`isActive`) và Gán Role khi có `users:write`.
    - Khi tạo User (`POST /api/users`): validate `username` (1..100 ký tự), `password` (8..200 ký tự), `fullName` (<= 200 ký tự). Nếu người thao tác không có role `Admin`, không cho tích chọn gán role `Admin` (tránh lỗi `403`).
    - Vô hiệu hóa nút khóa tài khoản trên chính dòng tài khoản đang đăng nhập (`id === currentUser.userId`), và hiển thị rõ thông báo từ Backend khi chạm lỗi `409` (trùng `username` hoặc cố khóa/gỡ quyền `Admin` hoạt động cuối cùng).
  - **Màn hình Vai trò & Quyền (`/roles` — yêu cầu `roles:read`):**
    - Tải danh sách Role (`GET /api/roles`) và danh mục toàn bộ Permission hệ thống (`GET /api/roles/permissions`).
    - Với Role hệ thống `name === 'Admin'`: gắn nhãn **"Vai trò hệ thống (Bảo vệ)"** và khóa toàn bộ nút Sửa tên, Xóa Role, Lưu thay đổi Permission (khớp quy tắc bảo vệ `403` của Backend).
    - Chỉ hiển thị nút Tạo Role, Sửa tên/mô tả (`name <= 50`, `description <= 255`), Xóa Role và Lưu bảng checkbox Permission (`PUT /api/roles/{id}/permissions`) khi user có `roles:write`.
    - Nếu người thao tác có `roles:write` nhưng không phải `Admin`, chỉ cho phép tích chọn các quyền mà chính người đó đang sở hữu.
    - Xử lý rõ thông báo lỗi `409` khi xóa một Role đang được gán cho ít nhất 1 user (*"Cần gỡ vai trò này khỏi các tài khoản đang sử dụng trước khi xóa"*).
- **Ask first:**
  - Bổ sung tính năng Admin đặt lại mật khẩu cho User khác (hiện tại mục 5 `/api/users` trong `FRONTEND-API-GUIDE.md` chưa có endpoint reset password cho user khác).
- **Never:**
  - Cho phép gọi `DELETE /api/roles/{id}` mà không có hộp thoại xác nhận nêu rõ tên Role và hệ quả.

## Success Criteria

1. Trang `/users` phân trang chính xác với `GET /api/users?pageNumber=&pageSize=`, tạo mới user thành công (`201`), cập nhật họ tên & khóa/mở khóa (`PUT /api/users/{id}`), và cập nhật danh sách Role (`PUT /api/users/{id}/roles`).
2. Trang `/roles` hiển thị toàn bộ Role kèm số lượng quyền, cho phép tạo/sửa/xóa các Role tùy chỉnh và lưu ma trận checkbox Permission (`PUT /api/roles/{id}/permissions`), đồng thời khóa bảo vệ an toàn Role `Admin`.
3. Mọi mã lỗi nghiệp vụ `400`, `403`, `404`, `409` từ `/api/users` và `/api/roles` đều hiển thị nguyên văn `message` tiếng Việt của Backend lên form hoặc toast.
4. `npm test -- --run` và `npm run build` vượt qua 100%.

## Out of Scope (Deferred)

- Admin Reset Password cho tài khoản nhân viên khác — Chờ Backend mở endpoint tương ứng.
- Tìm kiếm / lọc danh sách User theo từ khóa phía server — Hiện tại `GET /api/users` mới nhận `pageNumber` và `pageSize` (có thể lọc nhanh trên trang hiện tại ở client).

## Open Questions

- Không còn câu hỏi mở cho module này.
