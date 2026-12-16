# Capability Map: DeFintechService Frontend Integration — V1

Tài liệu tham chiếu API gốc: [FRONTEND-API-GUIDE.md](../FRONTEND-API-GUIDE.md)
Tài liệu định hướng sản phẩm: [PRODUCT.md](../PRODUCT.md)

| Module id | Responsibility | Depends on | Spec File |
|---|---|---|---|
| `auth-client` | HTTP Client chuẩn (`ApiResponse<T>`, `PaginationResponse<T>`, `204 No Content`), Single-flight Refresh Token Rotation (`/api/auth/refresh`), Đăng nhập / Đăng xuất / Đổi mật khẩu (`/api/auth/*`), Định tuyến bảo vệ (`react-router-dom`) và RBAC Permission Guard (`PermissionCode`). | — | [SPEC-auth-client.md](./SPEC-auth-client.md) |
| `loan-management` | Quản lý Đơn vay kết nối trực tiếp `/api/loan` (`GET`, `GET /{id}`, `POST` có trường `term` chờ Hangfire `appraisal-job`, `DELETE /{id}` `204 No Content`), hiển thị đầy đủ mã `Status` & `Result` (`APPROVE`, `REJECT`, `MANUAL`, `CONTRACT_INT_FAIL`, `ERROR`), kiểm soát quyền `loan:read`, `loan:write`, `loan:delete`. | `auth-client` | [SPEC-loan-management.md](./SPEC-loan-management.md) |
| `de-settings` | Quản trị Cấu hình Thẩm định DE Check kết nối `/api/settings` (`GET /api/settings`, `GET /api/settings/nodes`, `GET /api/settings/flow`, `PUT /api/settings/DeCheckFlow`, `PUT /api/settings/DeCheckRuleConfig` chuẩn PascalCase `NodeName`/`Rules` + Matrix JSON Builder động), kiểm soát quyền `settings:read`, `settings:write`. | `auth-client` | [SPEC-de-settings.md](./SPEC-de-settings.md) |
| `iam-admin` | Quản trị Người dùng (`/api/users` có phân trang server, khóa/mở khóa, gán Role) và Quản trị Vai trò & Quyền (`/api/roles`, `/api/roles/permissions`, ma trận checkbox Permission, bảo vệ Role hệ thống `Admin`), kiểm soát quyền `users:read|write`, `roles:read|write`. | `auth-client` | [SPEC-iam-admin.md](./SPEC-iam-admin.md) |

**Build order:** `auth-client` → `loan-management` → `de-settings` → `iam-admin`
