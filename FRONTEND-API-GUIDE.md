# DeFintechService — Tài liệu tích hợp API cho Frontend

Tài liệu tổng hợp toàn bộ REST API của hệ thống **DeFintechService (.NET 8 Web API)** dành cho đội ngũ phát triển Frontend (kèm mẫu JSON Request/Response, quy tắc Refresh Token, phân quyền UI và TypeScript Interfaces).

---

## 1. Thông tin kết nối chung

### Base URL (Môi trường Development)
- **HTTP (chạy trực tiếp `.exe` / Kestrel mặc định):** `http://localhost:5000`
- **HTTPS (profile `https`):** `https://localhost:7149` (hoặc `http://localhost:5188`)
- **Swagger UI:** `<BASE_URL>/swagger`
- **Hangfire Job Dashboard:** `<BASE_URL>/hangfire`

### Headers bắt buộc
```http
Content-Type: application/json
Accept: application/json
Authorization: Bearer <accessToken>   # Bắt buộc cho tất cả API trừ /api/auth/login và /api/auth/refresh
```

### Quy ước đặt tên JSON
ASP.NET Core serialize JSON theo **`camelCase`** mặc định (ngoại trừ 2 trường giữ snake_case theo tên property C# trên `LoanOrderDto`: `created_on`, `updated_on`). Xem mục **8. TypeScript Interfaces** ở cuối tài liệu để tránh lệch tên trường.

---

## 2. Cấu trúc Response chuẩn & Mã lỗi HTTP

Mọi API (kể cả lỗi `400`, `401`, `403` từ middleware) đều trả về cùng một cấu trúc `ApiResponse` hoặc `ApiResponse<T>`, trong đó `statusCode` trong JSON luôn khớp với HTTP Status Code.

### Thành công có dữ liệu (`ApiResponse<T>`)
```json
{
  "data": { ... },
  "statusCode": 200,
  "success": true,
  "message": "Đăng nhập thành công"
}
```

### Thành công có phân trang (`ApiResponse<PaginationResponse<T>>`)
```json
{
  "data": {
    "data": [ ... ],
    "totalRecords": 45,
    "pageNumber": 1,
    "pageSize": 20
  },
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### Thất bại (`ApiResponse`)
```json
{
  "statusCode": 401,
  "success": false,
  "message": "Bạn chưa đăng nhập hoặc token không hợp lệ"
}
```
*(Lưu ý riêng với `DELETE /api/loan/{requestId}`: khi xóa thành công server trả HTTP `204 No Content` nên trình duyệt/Axios sẽ nhận body rỗng).*

### Hướng dẫn xử lý HTTP Status Code cho Axios / Fetch Interceptor
| HTTP Code | Ý nghĩa | Cách xử lý gợi ý ở Frontend |
|---|---|---|
| `200` / `201` | Thành công | Đọc `res.data.data` và hiển thị `res.data.message` (nếu có) |
| `204` | Xóa thành công (không có body) | Coi là thành công, cập nhật lại danh sách trên UI |
| `400` | Dữ liệu đầu vào không hợp lệ | Hiển thị `res.data.message` lên form/toast |
| `401` | Chưa đăng nhập / Access Token hết hạn | Tự động gọi `POST /api/auth/refresh` (1 lần, chống gọi song song). Nếu refresh cũng `401`, xóa storage và chuyển về trang `/login` |
| `403` | Đã đăng nhập nhưng thiếu Permission / chạm rule bảo vệ `Admin` | Hiển thị thông báo không đủ quyền (`res.data.message`) |
| `404` | Không tìm thấy bản ghi | Hiển thị trạng thái Not Found |
| `409` | Xung đột dữ liệu (trùng `username`/tên `role`, xóa role đang có user, hoặc khóa Admin cuối cùng) | Hiển thị `res.data.message` cho người dùng |
| `500` | Lỗi hệ thống | Hiển thị thông báo lỗi chung |

---

## 3. Danh mục Permissions (Dùng để ẩn/hiện UI)

Khi đăng nhập thành công (`POST /api/auth/login`), backend trả về mảng `permissions: string[]` (đồng thời nhúng các claim `"permission"` bên trong JWT Access Token). Frontend dựa vào danh sách này để ẩn/hiện menu và nút thao tác:

| Permission Code | Ý nghĩa | Chức năng UI tương ứng |
|---|---|---|
| `loan:read` | Xem đơn vay | Trang danh sách & chi tiết khoản vay |
| `loan:write` | Tạo/sửa đơn vay | Nút "Tạo khoản vay mới" |
| `loan:delete` | Xóa đơn vay | Nút "Xóa khoản vay" |
| `settings:read` | Xem cấu hình DE Check | Trang xem cấu hình Flow & Rules thẩm định |
| `settings:write` | Cập nhật cấu hình DE Check | Nút "Lưu cấu hình" Flow / Rule |
| `users:read` | Xem người dùng | Trang danh sách & chi tiết tài khoản |
| `users:write` | Quản lý người dùng | Tạo tài khoản, khóa/mở khóa, gán Role cho User |
| `roles:read` | Xem vai trò & quyền | Trang danh sách Role và danh sách Permission hệ thống |
| `roles:write` | Quản lý vai trò | Tạo/sửa/xóa Role, gán Permission cho Role |

---

## 4. Module 1: Xác thực (`/api/auth`)

### 4.1. Đăng nhập — `POST /api/auth/login`
- **Auth:** Công khai (`AllowAnonymous`)
- **Request Body:**
```json
{
  "username": "Vanson",
  "password": "YourPassword123"
}
```
- **Response `200 OK`:**
```json
{
  "data": {
    "userId": 2,
    "username": "Vanson",
    "fullName": "Vanson Admin",
    "roles": ["Admin"],
    "permissions": [
      "loan:delete",
      "loan:read",
      "loan:write",
      "roles:read",
      "roles:write",
      "settings:read",
      "settings:write",
      "users:read",
      "users:write"
    ],
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "8fK9x2...",
    "expiresAt": "2026-12-16T15:00:00+00:00"
  },
  "statusCode": 200,
  "success": true,
  "message": "Đăng nhập thành công"
}
```
- **Lỗi:** `400` (thiếu trường), `401` (`"Tên đăng nhập hoặc mật khẩu không đúng"`).

### 4.2. Làm mới Token (Token Rotation) — `POST /api/auth/refresh`
- **Auth:** Công khai (`AllowAnonymous`)
- **Lưu ý quan trọng cho FE:** Hệ thống áp dụng **Refresh Token Rotation** + **Replay Detection**. Mỗi lần gọi `/api/auth/refresh` thành công, `refreshToken` cũ bị vô hiệu hóa ngay lập tức và trả về cặp `accessToken` + `refreshToken` mới. Nếu FE gửi lại `refreshToken` cũ đã dùng (ví dụ 2 tab cùng refresh một lúc), toàn bộ phiên của user đó sẽ bị thu hồi để chống đánh cắp token. FE nên dùng cơ chế **mutex / single-flight promise** khi refresh.
- **Request Body:**
```json
{
  "refreshToken": "8fK9x2..."
}
```
- **Response `200 OK`:**
```json
{
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "mP4vL1...",
    "expiresAt": "2026-12-16T15:15:00+00:00"
  },
  "statusCode": 200,
  "success": true,
  "message": "Làm mới token thành công"
}
```
- **Lỗi:** `401` (`"Refresh token không hợp lệ hoặc đã hết hạn"`).

### 4.3. Đăng xuất — `POST /api/auth/logout`
- **Auth:** `Bearer <accessToken>`
- **Request Body:**
```json
{
  "refreshToken": "mP4vL1..."
}
```
- **Response `200 OK`:** `ApiResponse` (`"Đăng xuất thành công"`).
- **Lỗi:** `401` (chưa đăng nhập hoặc `refreshToken` không thuộc user hiện tại).

### 4.4. Đổi mật khẩu — `POST /api/auth/change-password`
- **Auth:** `Bearer <accessToken>`
- **Lưu ý:** Sau khi đổi mật khẩu thành công, toàn bộ `refreshToken` cũ của user bị thu hồi (FE nên yêu cầu đăng nhập lại hoặc cập nhật phiên).
- **Request Body:** (`newPassword` từ `8..200` ký tự, không chỉ chứa khoảng trắng, phải khác `currentPassword`)
```json
{
  "currentPassword": "OldPassword123",
  "newPassword": "NewStrongPassword456"
}
```
- **Response `200 OK`:** `ApiResponse` (`"Đổi mật khẩu thành công"`).
- **Lỗi:** `400` (mật khẩu mới < 8 ký tự, toàn khoảng trắng, hoặc trùng mật khẩu cũ), `401` (mật khẩu hiện tại sai).

---

## 5. Module 2: Quản lý Người dùng (`/api/users`)

### 5.1. Danh sách User có phân trang — `GET /api/users`
- **Permission:** `users:read`
- **Query Params:**
  - `pageNumber` (mặc định `1`, tối thiểu `1`)
  - `pageSize` (mặc định `20`, giới hạn `1..100`)
- **Ví dụ:** `GET /api/users?pageNumber=1&pageSize=20`
- **Response `200 OK`:**
```json
{
  "data": {
    "data": [
      {
        "id": 2,
        "username": "Vanson",
        "fullName": "Vanson Admin",
        "isActive": true,
        "roles": ["Admin"],
        "createdAt": "2026-12-16T14:09:00+00:00",
        "updatedAt": "2026-12-16T14:09:00+00:00"
      }
    ],
    "totalRecords": 1,
    "pageNumber": 1,
    "pageSize": 20
  },
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### 5.2. Chi tiết User — `GET /api/users/{id}`
- **Permission:** `users:read`
- **Response `200 OK`:**
```json
{
  "data": {
    "id": 2,
    "username": "Vanson",
    "fullName": "Vanson Admin",
    "isActive": true,
    "roles": ["Admin"],
    "permissions": ["loan:delete", "loan:read", "loan:write", "roles:read", "roles:write", "settings:read", "settings:write", "users:read", "users:write"],
    "createdAt": "2026-12-16T14:09:00+00:00",
    "updatedAt": "2026-12-16T14:09:00+00:00"
  },
  "statusCode": 200,
  "success": true,
  "message": null
}
```
- **Lỗi:** `400` (`id <= 0`), `404` (không tìm thấy).

### 5.3. Tạo User mới — `POST /api/users`
- **Permission:** `users:write`
- **Request Body:** (`username` tối đa 100 ký tự; `password` 8..200 ký tự; `fullName` tùy chọn tối đa 200 ký tự; `roleIds` tùy chọn)
```json
{
  "username": "staff01",
  "password": "StaffPassword123",
  "fullName": "Nguyễn Văn Nhân Viên",
  "roleIds": [2]
}
```
- **Response `201 Created`:** `ApiResponse<UserDetailDto>`
- **Lỗi:** `400` (dữ liệu/roleIds không hợp lệ), `403` (user không phải `Admin` cố gán role `Admin`), `409` (trùng `username`).

### 5.4. Cập nhật thông tin & Khóa/Mở khóa User — `PUT /api/users/{id}`
- **Permission:** `users:write`
- **Lưu ý nghiệp vụ:** Khi đặt `isActive: false`, toàn bộ Refresh Token của user đó bị thu hồi ngay. Hệ thống chặn tự khóa chính mình (`400`) và chặn khóa Admin hoạt động cuối cùng (`409`).
- **Request Body:**
```json
{
  "fullName": "Nguyễn Văn Nhân Viên (Đã cập nhật)",
  "isActive": false
}
```
- **Response `200 OK`:** `ApiResponse<UserDetailDto>`
- **Lỗi:** `400` (tự khóa mình / dữ liệu lỗi), `404` (không tìm thấy user), `409` (khóa Admin cuối cùng).

### 5.5. Gán danh sách Role cho User — `PUT /api/users/{id}/roles`
- **Permission:** `users:write`
- **Lưu ý nghiệp vụ:** Ghi đè toàn bộ danh sách Role của user (truyền `[]` để gỡ hết role, trừ Admin cuối cùng / chính mình) và tự động thu hồi toàn bộ Refresh Token của user đó.
- **Request Body:**
```json
{
  "roleIds": [1, 2]
}
```
- **Response `200 OK`:** `ApiResponse<UserDetailDto>`
- **Lỗi:** `400` (`roleIds` null/chứa ID không tồn tại hoặc tự gỡ role `Admin`), `403` (không phải `Admin` cố gán/gỡ `Admin`), `404` (không tìm thấy user), `409` (gỡ `Admin` khỏi Admin cuối cùng).

---

## 6. Module 3: Quản lý Vai trò & Quyền (`/api/roles`)

### 6.1. Danh sách toàn bộ Role (kèm Permissions) — `GET /api/roles`
- **Permission:** `roles:read`
- **Response `200 OK`:**
```json
{
  "data": [
    {
      "id": 1,
      "name": "Admin",
      "description": "Toàn quyền quản trị hệ thống và cấu hình DE Check",
      "permissions": [
        {
          "id": 1,
          "code": "loan:read",
          "description": "Xem danh sách và chi tiết khoản vay"
        }
      ]
    }
  ],
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### 6.2. Danh sách toàn bộ Permissions hệ thống — `GET /api/roles/permissions`
- **Permission:** `roles:read`
- **Mục đích:** Dùng để render danh sách checkbox khi tạo/chỉnh sửa quyền của một Role.
- **Response `200 OK`:** `ApiResponse<PermissionDto[]>` (`[{ "id": 1, "code": "loan:read", "description": "..." }, ...]`).

### 6.3. Tạo Role mới — `POST /api/roles`
- **Permission:** `roles:write`
- **Request Body:** (`name` tối đa 50 ký tự; `description` tối đa 255 ký tự)
```json
{
  "name": "Auditor",
  "description": "Chỉ xem đơn vay và cấu hình"
}
```
- **Response `201 Created`:** `ApiResponse<RoleDetailDto>`
- **Lỗi:** `400` (dữ liệu lỗi), `409` (trùng tên Role).

### 6.4. Cập nhật tên & mô tả Role — `PUT /api/roles/{id}`
- **Permission:** `roles:write`
- **Request Body:**
```json
{
  "name": "Senior Auditor",
  "description": "Kiểm toán viên cao cấp"
}
```
- **Response `200 OK`:** `ApiResponse<RoleDetailDto>`
- **Lỗi:** `403` (không được phép sửa Role hệ thống `Admin`), `404` (không tìm thấy), `409` (trùng tên Role khác).

### 6.5. Xóa Role — `DELETE /api/roles/{id}`
- **Permission:** `roles:write`
- **Response `200 OK`:** `ApiResponse` (`"Xóa vai trò thành công"`).
- **Lỗi:** `403` (cấm xóa Role `Admin`), `404` (không tìm thấy), `409` (Role đang được gán cho ít nhất 1 user — cần gỡ khỏi user trước khi xóa).

### 6.6. Gán danh sách Permissions cho Role — `PUT /api/roles/{id}/permissions`
- **Permission:** `roles:write`
- **Lưu ý nghiệp vụ:** Ghi đè danh sách quyền của Role và thu hồi toàn bộ Refresh Token của tất cả user đang mang Role này.
- **Request Body:**
```json
{
  "permissionIds": [1, 4]
}
```
- **Response `200 OK`:** `ApiResponse<RoleDetailDto>`
- **Lỗi:** `400` (`permissionIds` chứa ID không hợp lệ), `403` (cấm sửa quyền của Role `Admin` hoặc user không phải `Admin` cố gán quyền mình không sở hữu), `404` (không tìm thấy Role).

---

## 7. Module 4: Quản lý Đơn vay (`/api/loan`)

### Bảng giá trị trạng thái (`Status` & `Result`)
- `status` (`int`):
  - `0` = `Pending` (Chờ Hangfire job thẩm định)
  - `1` = `Processing` (Đang thẩm định)
  - `2` = `Finishing` (Đã hoàn tất thẩm định)
- `result` (`string` sau khi thẩm định): `"APPROVE"`, `"REJECT"`, `"MANUAL"`, `"CONTRACT_INT_FAIL"`, hoặc `"ERROR"`.

### 7.1. Danh sách đơn vay — `GET /api/loan`
- **Permission:** `loan:read`
- **Response `200 OK`:**
```json
{
  "data": [
    {
      "id": 15,
      "requestId": "REQ-2026-001",
      "cicScore": 680,
      "fullName": "Nguyen Van A",
      "status": 2,
      "result": "APPROVE",
      "created_on": "2026-12-16T14:30:00Z",
      "updated_on": "2026-12-16T14:31:00Z"
    }
  ],
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### 7.2. Chi tiết đơn vay — `GET /api/loan/{id}`
- **Permission:** `loan:read`
- **Response `200 OK`:** `ApiResponse<LoanOrderDto>`
- **Lỗi:** `404` (`"Không tìm thấy khoản vay"`).

### 7.3. Tạo đơn vay mới — `POST /api/loan`
- **Permission:** `loan:write`
- **Lưu ý tên trường:** Trường mã yêu cầu đầu vào là **`requestId`** (`camelCase`). Sau khi tạo, đơn vay ở trạng thái `status = 0 (Pending)` và sẽ được job Hangfire (`appraisal-job`) tự động quét thẩm định mỗi phút.
- **Request Body:**
```json
{
  "requestId": "REQ-2026-002",
  "cicScore": 750,
  "fullName": "Trần Thị B",
  "loanAmount": 8000000,
  "term": 6
}
```
- **Response `201 Created`:**
```json
{
  "statusCode": 201,
  "success": true,
  "message": "Thành công thêm khoản vay mã 16"
}
```

### 7.4. Cập nhật đơn vay — `PUT /api/loan/{id}`
- **Permission:** `loan:write`
- **Trạng thái hiện tại:** Endpoint đang là stub rỗng trên backend, **Frontend chưa sử dụng**.

### 7.5. Xóa đơn vay — `DELETE /api/loan/{requestId}`
- **Permission:** `loan:delete`
- **Path Param:** `requestId` ở đây là **`id` (số nguyên `int`)** của bản ghi khoản vay (ví dụ `DELETE /api/loan/16`).
- **Response:** `204 No Content` (xóa thành công, không có body), `404 Not Found` (không tìm thấy), `500` (thất bại).

---

## 8. Module 5: Cấu hình Thẩm định DE Check (`/api/settings`)

Module này điều khiển trực tiếp **Decision Engine (DE)** chạy ngầm mỗi phút trong Hangfire (`appraisal-job`). Cấu hình gồm 2 bản ghi chính trong bảng `DeCheckSetting`:
1. **`DeCheckFlow`**: Mảng quy định **thứ tự các bước (nodes)** sẽ chạy thẩm định và bước nào được bật/tắt. Khi một bước trả về `REJECT`, luồng thẩm định dừng ngay lập tức.
2. **`DeCheckRuleConfig`**: Danh sách tham số chi tiết (`Rules`) truyền vào từng Node khi chạy.

### Tổng hợp Endpoints của Settings
| Method | Endpoint | Permission | Nguồn dữ liệu | Mục đích trên UI |
|---|---|---|---|---|
| `GET` | `/api/settings` | `settings:read` | Trực tiếp từ PostgreSQL | Load màn hình quản trị cấu hình (lấy cả `DeCheckFlow` và `DeCheckRuleConfig`) |
| `GET` | `/api/settings/nodes` | `settings:read` | Từ DI container (`IDeCheckNode`) | Lấy danh sách toàn bộ Node hợp lệ trong code để làm bảng chọn kéo-thả vào Flow |
| `GET` | `/api/settings/flow` | `settings:read` | `IMemoryCache` (30 ngày, tự xóa khi `PUT`) | Đọc nhanh riêng cấu hình `DeCheckFlow` đang active |
| `PUT` | `/api/settings/{key}` | `settings:write` | Ghi DB + lưu `DeCheckSettingHistory` + xóa Cache | Lưu thay đổi cho `DeCheckFlow` hoặc `DeCheckRuleConfig` |

---

### 8.1. Lấy toàn bộ cấu hình — `GET /api/settings`
- **Permission:** `settings:read`
- **Response `200 OK` (dữ liệu thực tế từ DB):**
```json
{
  "data": [
    {
      "id": 1,
      "settingKey": "DeCheckFlow",
      "settingValue": "[\"CheckScoreCIC\", \"CheckMatrixLoanPackage\", \"CheckDeDup\"]",
      "description": "Thứ tự thực hiện các bước kiểm tra hồ sơ"
    },
    {
      "id": 2,
      "settingKey": "DeCheckRuleConfig",
      "settingValue": "[{\"NodeName\":\"CheckScoreCIC\",\"Rules\":{\"MinCICScore\":\"650\"}},{\"NodeName\":\"CheckMatrixLoanPackage\",\"Rules\":{\"LoanPackage\":\"{\\\"500_600,5000000_5000000\\\":\\\"9\\\",\\\"700_800,6000000_9000000\\\":\\\"6,9\\\",\\\"300_400,2000000_4000000\\\":\\\"6,9,12,14,16\\\"}\"}}]",
      "description": ""
    }
  ],
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### 8.2. Lấy danh sách các Node hỗ trợ trong hệ thống — `GET /api/settings/nodes`
- **Permission:** `settings:read`
- **Mục đích:** Frontend dùng danh sách này để biết những Node nào được phép đưa vào `DeCheckFlow`. Nếu gửi một tên Node không nằm trong danh sách này lên `PUT /api/settings/DeCheckFlow`, Backend sẽ từ chối với lỗi `400`.
- **Response `200 OK`:**
```json
{
  "data": [
    "CheckScoreCIC",
    "CheckDeDup",
    "CheckMatrixLoanPackage"
  ],
  "statusCode": 200,
  "success": true,
  "message": null
}
```

### 8.3. Lấy cấu hình Flow đang active — `GET /api/settings/flow`
- **Permission:** `settings:read`
- **Response `200 OK`:**
```json
{
  "data": {
    "id": 1,
    "settingKey": "DeCheckFlow",
    "settingValue": "[\"CheckScoreCIC\", \"CheckMatrixLoanPackage\", \"CheckDeDup\"]",
    "description": "Thứ tự thực hiện các bước kiểm tra hồ sơ"
  },
  "statusCode": 200,
  "success": true,
  "message": null
}
```
- **Lỗi:** `404 Not Found` (`"Không tìm thấy cấu hình DeCheckFlow"`).

---

### 8.4. Cập nhật cấu hình — `PUT /api/settings/{key}`
- **Permission:** `settings:write`
- **Path Param `{key}` (phân biệt hoa/thường):**
  - `DeCheckFlow`
  - `DeCheckRuleConfig`
- **Cơ chế phía Backend khi `PUT` thành công:**
  1. Validate cú pháp JSON của `settingValue` theo đúng loại `key`.
  2. Mở transaction cập nhật bảng `DeCheckSetting` **và** tự động lưu bản ghi audit (`OldValue`, `NewValue`, `ChangedAt`, `ChangedBy`) vào bảng `DeCheckSettingHistory`.
  3. Xóa ngay cache `IMemoryCache` tương ứng để lần chạy `DEJob` kế tiếp áp dụng cấu hình mới tức thì (không cần restart server).

#### Trường hợp A: Cập nhật thứ tự luồng thẩm định — `PUT /api/settings/DeCheckFlow`
- **Cấu trúc trước khi stringify:** `string[]` (mảng tên các Node theo đúng thứ tự muốn chạy).
- **Quy tắc Validate của Backend:**
  - Mảng không được `null` hoặc rỗng `[]` → lỗi `400`: `"DeCheckFlow phải là mảng tên node, không được rỗng"`.
  - Mọi phần tử phải khớp (không phân biệt hoa/thường) với danh sách từ `GET /api/settings/nodes` → nếu sai trả lỗi `400`: `"Flow chứa node chưa đăng ký trong hệ thống: <TênNode>"`.
- **Request Body mẫu:**
```json
{
  "settingValue": "[\"CheckScoreCIC\",\"CheckDeDup\",\"CheckMatrixLoanPackage\"]"
}
```

#### Trường hợp B: Cập nhật tham số quy tắc từng Node — `PUT /api/settings/DeCheckRuleConfig`
> **CẢNH BÁO QUAN TRỌNG CHO FRONTEND (Case-Sensitive JSON):**
> Backend parse `DeCheckRuleConfig` bằng `System.Text.Json.JsonSerializer.Deserialize<List<DeCheckRules>>` với chế độ mặc định **phân biệt chữ hoa/thường**.
> Do đó trong chuỗi `settingValue`, hai thuộc tính của mỗi phần tử **BẮT BUỘC viết PascalCase là `"NodeName"` và `"Rules"`** (nếu viết `"nodeName"` hay `"rules"` chữ thường, Backend sẽ đọc `NodeName = null` và trả lỗi `400: "Mỗi rule phải có NodeName"`).

- **Đặc tả chi tiết tham số `Rules` cho từng Node hiện có:**

| `NodeName` | Key bắt buộc trong `Rules` | Kiểu & Định dạng giá trị | Ý nghĩa nghiệp vụ & Điều kiện Pass/Reject |
|---|---|---|---|
| `CheckScoreCIC` | `"MinCICScore"` | Chuỗi số nguyên (vd: `"650"`) | Nếu `loan.cicScore < MinCICScore` → `REJECT`, ngược lại `PASS`. *(FE phải validate là số nguyên hợp lệ trước khi lưu)*. |
| `CheckDeDup` | *(Không cần key)* | `{}` (hoặc không cần đưa vào mảng `DeCheckRuleConfig`) | Kiểm tra trùng `FullName` với các đơn đã hoàn tất (`Status = 2`, khác `requestId`). Nếu trùng → `REJECT (Hit Dedup)`. |
| `CheckMatrixLoanPackage` | `"LoanPackage"` | **Chuỗi JSON đã stringify lần 2** của object `Record<string, string>` | Đối chiếu tổ hợp `(CICScore, LoanAmount, Term)` với ma trận gói vay (chi tiết cú pháp bên dưới). |

- **Cú pháp ma trận `"LoanPackage"` (bên trong `CheckMatrixLoanPackage`):**
  Giá trị của `Rules["LoanPackage"]` là `JSON.stringify` của một dictionary có dạng:
  ```json
  {
    "500_600,5000000_5000000": "9",
    "700_800,6000000_9000000": "6,9",
    "300_400,2000000_4000000": "6,9,12,14,16"
  }
  ```
  - **Cấu trúc Key (`"<minScore>_<maxScore>,<minAmount>_<maxAmount>"`):**
    - Gồm **2 phần ngăn cách bởi đúng 1 dấu phẩy `,`**:
      1. Khoảng điểm CIC: `<minScore>_<maxScore>` (bao gồm cả 2 đầu: `minScore <= score <= maxScore`).
      2. Khoảng số tiền vay (VNĐ): `<minAmount>_<maxAmount>` (bao gồm cả 2 đầu: `minAmount <= amount <= maxAmount`).
    - Ví dụ `"700_800,6000000_9000000"` nghĩa là: Điểm CIC từ `700` đến `800` **VÀ** số tiền vay từ `6.000.000` đến `9.000.000`.
  - **Cấu trúc Value (`"<term1>,<term2>,..."`):**
    - Danh sách các kỳ hạn vay hợp lệ (số tháng, kiểu số nguyên), ngăn cách bởi dấu phẩy `,`. Ví dụ: `"6,9,12"`.
  - **Kết quả ghi vào `result_steps` của đơn vay:**
    - Không khớp khoảng điểm CIC nào → `REJECT` (`RJ_PACKAGE_SCORE`)
    - Khớp điểm CIC nhưng không khớp khoảng tiền vay → `REJECT` (`RJ_PACKAGE_AMOUNT`)
    - Khớp điểm CIC + tiền vay nhưng kỳ hạn không nằm trong danh sách → `REJECT` (`RJ_PACKAGE_TERM`)
    - Khớp cả 3 điều kiện → `APPROVE` (`PASS`)

- **Request Body mẫu cho `PUT /api/settings/DeCheckRuleConfig`:**
```json
{
  "settingValue": "[{\"NodeName\":\"CheckScoreCIC\",\"Rules\":{\"MinCICScore\":\"650\"}},{\"NodeName\":\"CheckMatrixLoanPackage\",\"Rules\":{\"LoanPackage\":\"{\\\"500_600,5000000_5000000\\\":\\\"9\\\",\\\"700_800,6000000_9000000\\\":\\\"6,9\\\",\\\"300_400,2000000_4000000\\\":\\\"6,9,12\\\"}\"}}]"
}
```

- **Bảng tổng hợp phản hồi của `PUT /api/settings/{key}`:**
  - `200 OK`: `{ "statusCode": 200, "success": true, "message": "Cập nhật thành công cấu hình DeCheckRuleConfig" }`
  - `400 Bad Request`:
    - `"SettingValue không được để trống"`
    - `"DeCheckFlow phải là mảng tên node, không được rỗng"`
    - `"Flow chứa node chưa đăng ký trong hệ thống: ..."`
    - `"DeCheckRuleConfig phải là mảng rule, không được rỗng"`
    - `"Mỗi rule phải có NodeName"` *(thường gặp nếu FE gửi nhầm `"nodeName"` chữ thường)*
    - `"SettingValue không phải JSON hợp lệ cho key ..."`
  - `404 Not Found`: `"Không tìm thấy cấu hình với SettingKey: <key>"`

---

### 8.5. Helper Parse & Serialize mẫu cho Frontend (Tránh lỗi JSON lồng 2 lớp)

Frontend có thể dùng trực tiếp bộ hàm TypeScript dưới đây để chuyển đổi giữa chuỗi `settingValue` của API và state dạng bảng/form dễ chỉnh sửa trên giao diện:

```typescript
export interface LoanPackageRowUI {
  scoreFrom: number;
  scoreTo: number;
  amountFrom: number;
  amountTo: number;
  terms: number[]; // vd: [6, 9, 12]
}

// 1. Parse & Serialize cho DeCheckFlow
export function parseDeCheckFlow(settingValue: string): string[] {
  return JSON.parse(settingValue) as string[];
}

export function buildUpdateFlowPayload(nodes: string[]): UpdateSettingRequest {
  return {
    settingValue: JSON.stringify(nodes),
  };
}

// 2. Parse ma trận LoanPackage từ chuỗi JSON lớp 2 sang mảng hiển thị Table UI
export function parseLoanPackageMatrix(loanPackageJson: string): LoanPackageRowUI[] {
  const rawMap = JSON.parse(loanPackageJson) as Record<string, string>;
  return Object.entries(rawMap).map(([key, termStr]) => {
    const [scorePart, amountPart] = key.split(',');
    const [scoreFrom, scoreTo] = scorePart.split('_').map(Number);
    const [amountFrom, amountTo] = amountPart.split('_').map(Number);
    const terms = termStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);

    return { scoreFrom, scoreTo, amountFrom, amountTo, terms };
  });
}

// 3. Serialize mảng Table UI ngược lại thành chuỗi JSON lớp 2 cho Rules["LoanPackage"]
export function serializeLoanPackageMatrix(rows: LoanPackageRowUI[]): string {
  const map: Record<string, string> = {};
  for (const row of rows) {
    const key = `${row.scoreFrom}_${row.scoreTo},${row.amountFrom}_${row.amountTo}`;
    map[key] = row.terms.join(',');
  }
  return JSON.stringify(map);
}

// 4. Tạo payload chuẩn PascalCase (NodeName, Rules) cho PUT /api/settings/DeCheckRuleConfig
export function buildUpdateRuleConfigPayload(
  minCicScore: number,
  packageRows: LoanPackageRowUI[],
  extraRules: DeCheckRuleItem[] = []
): UpdateSettingRequest {
  const payload: DeCheckRuleItem[] = [
    {
      NodeName: 'CheckScoreCIC',
      Rules: {
        MinCICScore: String(minCicScore),
      },
    },
    {
      NodeName: 'CheckMatrixLoanPackage',
      Rules: {
        LoanPackage: serializeLoanPackageMatrix(packageRows),
      },
    },
    ...extraRules,
  ];

  return {
    settingValue: JSON.stringify(payload),
  };
}
```

---

## 9. TypeScript Interfaces (Copy-paste cho Frontend)

```typescript
// Envelope chuẩn
export interface ApiResponse<T = undefined> {
  statusCode: number;
  success: boolean;
  message?: string | null;
  data?: T;
}

export interface PaginationResponse<T> {
  data: T[];
  totalRecords: number;
  pageNumber: number;
  pageSize: number;
}

// Permissions
export type PermissionCode =
  | 'loan:read'
  | 'loan:write'
  | 'loan:delete'
  | 'settings:read'
  | 'settings:write'
  | 'users:read'
  | 'users:write'
  | 'roles:read'
  | 'roles:write';

// 1. Auth
export interface LoginRequest {
  username: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string; // ISO-8601 DateTimeOffset
}

export interface LoginResponse extends TokenResponse {
  userId: number;
  username: string;
  fullName: string;
  roles: string[];
  permissions: PermissionCode[];
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// 2. Users
export interface UserSummary {
  id: number;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserDetail extends UserSummary {
  permissions: PermissionCode[];
}

export interface CreateUserRequest {
  username: string;
  password: string;
  fullName?: string;
  roleIds?: number[];
}

export interface UpdateUserRequest {
  fullName?: string;
  isActive: boolean;
}

export interface AssignUserRolesRequest {
  roleIds: number[];
}

// 3. Roles & Permissions
export interface PermissionItem {
  id: number;
  code: PermissionCode | string;
  description: string;
}

export interface RoleSummary {
  id: number;
  name: string;
  description: string;
}

export interface RoleDetail extends RoleSummary {
  permissions: PermissionItem[];
}

export interface CreateRoleRequest {
  name: string;
  description?: string;
}

export interface UpdateRoleRequest {
  name: string;
  description?: string;
}

export interface AssignRolePermissionsRequest {
  permissionIds: number[];
}

// 4. Loans
export enum LoanStatus {
  Pending = 0,
  Processing = 1,
  Finishing = 2,
}

export interface LoanOrder {
  id: number;
  requestId: string;
  cicScore: number;
  fullName: string;
  status: LoanStatus;
  result: string;
  created_on: string;
  updated_on: string;
}

export interface CreateLoanOrderRequest {
  requestId: string;
  cicScore: number;
  fullName: string;
  loanAmount: number;
  term: number;
}

// 5. Settings
export interface DeCheckSetting {
  id: number;
  settingKey: 'DeCheckFlow' | 'DeCheckRuleConfig' | string;
  settingValue: string; // JSON stringified
  description: string;
}

export interface DeCheckRuleItem {
  NodeName: string;
  Rules: Record<string, string>;
}

export interface UpdateSettingRequest {
  settingValue: string; // JSON.stringify(string[] | DeCheckRuleItem[])
}
```

