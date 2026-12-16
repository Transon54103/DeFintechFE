# Task Breakdown: DeFintechService Frontend Live API Integration — V1

Plan document: [tasks/plan.md](./plan.md)
Capability map: [spec/capability-map.md](../spec/capability-map.md)

---

## Task 1: Thiết lập Router, Vitest và Hệ thống Kiểu Dữ liệu Chuẩn (`api.ts`)

**Description:** Cài đặt `react-router-dom` và `vitest`, bổ sung script `npm test` cùng cấu hình Vite proxy hỗ trợ `VITE_API_BASE_URL` (`secure: false` cho HTTPS local), đồng thời khai báo toàn bộ TypeScript interfaces chuẩn từ `FRONTEND-API-GUIDE.md` trong `src/types/api.ts` (tương thích `erasableSyntaxOnly: true`).

**Acceptance criteria:**
- [x] `package.json` có `react-router-dom`, `vitest` và script `"test": "vitest"`.
- [x] `src/types/api.ts` định nghĩa đầy đủ `ApiResponse<T>`, `PaginationResponse<T>`, `PermissionCode`, và toàn bộ DTO cho Auth, Users, Roles, Loans (`CreateLoanOrderRequest` có `term`), Settings (`DeCheckRuleItem` PascalCase) mà không dùng từ khóa `enum` vi phạm `erasableSyntaxOnly`.
- [x] `vite.config.ts` cấu hình proxy `/api` đọc `VITE_API_PROXY_TARGET` (mặc định `http://localhost:5000`, `secure: false`) và cấu hình `vitest`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Kiểm tra `tsc` không báo lỗi kiểu nào trên `src/types/api.ts`.

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `vite.config.ts`
- `src/types/api.ts`
- `tests/setup.test.ts`

**Estimated scope:** Medium: 4 files

---

## Task 2: Xây dựng HTTP Client Live & Single-Flight Refresh Token Mutex

**Description:** Hiện thực hóa `src/api/httpClient.ts` và `src/api/authApi.ts` để giao tiếp chuẩn với `.NET 8 Backend`: tự động đính kèm `Authorization: Bearer <accessToken>`, đọc dữ liệu `ApiResponse<T>`, xử lý an toàn HTTP `204 No Content`, chuẩn hóa lỗi `400/403/404/409/500` thành `ApiError`, và tự động xoay vòng token (`POST /api/auth/refresh`) bằng cơ chế **Single-flight Promise Mutex** kèm đồng bộ `localStorage` đa tab.

**Acceptance criteria:**
- [ ] Khi nhiều request bảo vệ cùng nhận `401` đồng thời, `POST /api/auth/refresh` chỉ được gọi đúng **1 lần**, sau đó toàn bộ request đang chờ tự động retry với `accessToken` mới.
- [ ] Không bao giờ tự gọi `/api/auth/refresh` khi chính `/api/auth/login` hoặc `/api/auth/refresh` trả `401`; nếu refresh thất bại, tự xóa sạch phiên lưu trữ và phát sự kiện đăng xuất.
- [ ] Các phản hồi `204 No Content` trả về thành công mà không gọi `response.json()` trên body rỗng.

**Verification:**
- [ ] Tests pass: `npm test -- --run tests/httpClient.test.ts`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Xem lại log test giả lập 3 request `401` song song chỉ tạo 1 lượt gọi `/api/auth/refresh`.

**Dependencies:** Task 1

**Files likely touched:**
- `src/api/httpClient.ts`
- `src/api/authApi.ts`
- `tests/httpClient.test.ts`

**Estimated scope:** Medium: 3 files

---

## Task 3: Xây dựng `AuthContext`, Bộ Kiểm tra Quyền RBAC và Trang Đăng nhập (`/login`)

**Description:** Tạo `AuthContext` quản lý thông tin phiên đăng nhập (`userId`, `username`, `fullName`, `roles`, `permissions`), cung cấp helper `hasPermission(code)` và hàm xác định đường dẫn mặc định đầu tiên user có quyền truy cập, đồng thời thiết kế màn hình `LoginPage.tsx` mang nhận diện thương hiệu VietCredit (hỗ trợ cả 3 chủ đề màu).

**Acceptance criteria:**
- [ ] `AuthContext` khôi phục phiên từ storage, đồng bộ khi tab khác xoay vòng token hoặc đăng xuất, và cung cấp `hasPermission(code)` chính xác.
- [ ] Hàm chọn trang đích mặc định `/` điều hướng theo thứ tự quyền thực tế của user: `loan:read` → `/loans`, `settings:read` → `/settings`, `users:read` → `/users`, `roles:read` → `/roles`.
- [ ] Màn hình `/login` validate dữ liệu trống, hiển thị trạng thái loading khi gửi `POST /api/auth/login` và hiển thị đúng thông báo lỗi tiếng Việt từ Backend khi sai tài khoản/mật khẩu (`401`).

**Verification:**
- [ ] Tests pass: `npm test -- --run tests/rbac.test.ts`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Mở `/login`, kiểm tra giao diện trên cả 3 chủ đề màu VietCredit và luồng báo lỗi đăng nhập.

**Dependencies:** Task 2

**Files likely touched:**
- `src/context/AuthContext.tsx`
- `src/components/auth/LoginPage.tsx`
- `tests/rbac.test.ts`

**Estimated scope:** Medium: 3 files

---

## Task 4: Lắp ráp Khung Định tuyến Bảo vệ (`ProtectedRoute`), Topbar RBAC & Modal Đổi mật khẩu

**Description:** Tích hợp `BrowserRouter` vào `App.tsx` / `main.tsx`, tạo `ProtectedRoute` chặn truy cập chưa đăng nhập (chuyển về `/login`) hoặc thiếu quyền (hiển thị trang `403 Không đủ quyền`), cập nhật Topbar ẩn/hiện các mục menu (`/loans`, `/settings`, `/users`, `/roles`) theo `PermissionCode`, gỡ bỏ hoàn toàn nút Mock cũ, và bổ sung `ChangePasswordModal` (`POST /api/auth/change-password`).

**Acceptance criteria:**
- [ ] Người dùng chưa đăng nhập mở bất kỳ route bảo vệ nào đều bị dẫn về `/login`; người dùng thiếu quyền gõ URL trực tiếp sẽ thấy thông báo `403` rõ ràng kèm nút quay về phân hệ hợp lệ.
- [ ] Topbar hiển thị tên/vai trò người dùng hiện tại, bộ chọn 3 theme VietCredit, nút **Đăng xuất** (`POST /api/auth/logout`) và nút **Đổi mật khẩu**.
- [ ] `ChangePasswordModal` kiểm tra `newPassword` dài `8..200` ký tự, không toàn khoảng trắng, khác `currentPassword`; sau khi đổi thành công sẽ xóa phiên và dẫn về `/login` để đăng nhập lại.

**Verification:**
- [ ] Tests pass: `npm test -- --run`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra ẩn/hiện menu Topbar theo mảng `permissions` và thao tác mở/đóng Modal Đổi mật khẩu bằng chuột lẫn phím `Escape`.

**Dependencies:** Task 3

**Files likely touched:**
- `src/components/layout/ProtectedRoute.tsx`
- `src/components/auth/ChangePasswordModal.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `src/index.css`

**Estimated scope:** Medium: 5 files

---

## Checkpoint 1: After Tasks 1–4 (`auth-client` Complete)
- [ ] Tất cả unit test (`httpClient`, `rbac`) vượt qua 100% (`npm test -- --run`)
- [ ] Ứng dụng build không có lỗi TypeScript hay bundle (`npm run build`)
- [ ] Luồng xác thực `/login`, định tuyến bảo vệ và RBAC Topbar chạy hoàn chỉnh

---

## Task 5: Xây dựng `loanApi` (`/api/loan`) và Mở rộng `ResultBadge`

**Description:** Tạo `src/api/loanApi.ts` kết nối 4 endpoints thực tế của Module Đơn vay (`GET /api/loan`, `GET /api/loan/{id}`, `POST /api/loan`, `DELETE /api/loan/{id}`), đồng thời cập nhật `ResultBadge` trong `BadgesAndSelect.tsx` để hiển thị chuẩn toàn bộ giá trị `result` từ Backend (`APPROVE`, `REJECT`, `MANUAL`, `CONTRACT_INT_FAIL`, `ERROR` và trạng thái chờ thẩm định).

**Acceptance criteria:**
- [x] `createLoan` gửi đúng cấu trúc `{ requestId, cicScore, fullName, loanAmount, term }` tới `POST /api/loan` và trả về thông điệp `201 Created` ngay cả khi response không đính kèm trường `data`.
- [ ] `deleteLoan(id: number)` truyền đúng `id` số nguyên vào `DELETE /api/loan/${id}` và xử lý thành công mã `204 No Content`.
- [ ] `ResultBadge` hiển thị màu sắc và nhãn tiếng Việt rõ ràng cho `MANUAL` (*Thẩm định thủ công*), `ERROR` (*Lỗi xử lý*) và trạng thái rỗng khi đơn đang `Pending`/`Processing`.

**Verification:**
- [ ] Tests pass: `npm test -- --run tests/loanApi.test.ts`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra hiển thị tất cả biến thể `ResultBadge` ở chế độ Sáng, Navy và Tối.

**Dependencies:** Task 4

**Files likely touched:**
- `src/api/loanApi.ts`
- `src/components/BadgesAndSelect.tsx`
- `tests/loanApi.test.ts`

**Estimated scope:** Medium: 3 files

---

## Task 6: Nâng cấp Màn hình `/loans` với Tạo Đơn Hangfire (`term`), Xóa Đơn & RBAC

**Description:** Chuyển `LoanOperations.tsx` sang sử dụng hoàn toàn `loanApi.ts`, bổ sung trường bắt buộc `term` (số tháng) trên form tạo khoản vay kèm thông báo cơ chế Hangfire `appraisal-job` quét mỗi phút, thêm chức năng **Xóa khoản vay** có hộp thoại xác nhận, và kiểm soát chặt hiển thị nút theo quyền `loan:write` và `loan:delete`.

**Acceptance criteria:**
- [ ] Nút **+ Tạo khoản vay** chỉ hiển thị khi user có quyền `loan:write`; khi gửi thành công (`201`), hiển thị `message` từ server, đóng modal và tự tải lại danh sách đơn vay.
- [ ] Nút **Xóa** (trên dòng và trong Drawer chi tiết) chỉ hiển thị khi user có quyền `loan:delete`, yêu cầu xác nhận rõ `requestId` + `fullName` trước khi gọi `DELETE /api/loan/{id}`.
- [ ] Bộ lọc `Result` hỗ trợ lọc đủ các trạng thái mới (`MANUAL`, `ERROR`, chưa có kết quả) và Drawer chi tiết xử lý gọn lỗi `404 Not Found`.

**Verification:**
- [ ] Tests pass: `npm test -- --run`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra tạo đơn, lọc đơn, xem chi tiết, xóa đơn và thử với tài khoản thiếu quyền `loan:write` / `loan:delete`.

**Dependencies:** Task 5

**Files likely touched:**
- `src/components/LoanOperations.tsx`
- `src/App.tsx`
- `src/index.css`

**Estimated scope:** Medium: 3 files

---

## Checkpoint 2: After Tasks 5–6 (`loan-management` Complete)
- [ ] Toàn bộ unit test pass (`npm test -- --run`)
- [ ] Ứng dụng build sạch (`npm run build`)
- [ ] Trang `/loans` hoạt động 100% qua Live API không còn phụ thuộc mock data

---

## Task 7: Xây dựng `settingsApi` & Bộ Serializer PascalCase JSON 2 Lớp

**Description:** Hiện thực hóa `src/api/settingsApi.ts` cho 4 endpoints `/api/settings`, `/api/settings/nodes`, `/api/settings/flow` và `PUT /api/settings/{key}`, kèm bộ hàm parse/serialize đảm bảo `DeCheckRuleConfig` luôn xuất đúng khóa **PascalCase** (`NodeName`, `Rules`), chống lỗi double-escape trên mọi chỉ số Matrix JSON và kiểm tra ràng buộc danh sách Node hợp lệ.

**Acceptance criteria:**
- [ ] `buildUpdateRuleConfigPayload` luôn xuất chuỗi JSON `settingValue` với thuộc tính `"NodeName"` và `"Rules"` viết PascalCase, tuyệt đối không xuất `"nodeName"` hoặc `"rules"`.
- [ ] Mọi chỉ số Matrix JSON bên trong `Rules[key]` được stringify đúng 2 lớp (khi `JSON.parse(settingValue)` lần 1 thu được mảng rule, và `JSON.parse(rule.Rules[key])` lần 2 thu được object `Record<string, string>` sạch).
- [ ] Helper validate chặn mảng `DeCheckFlow` rỗng `[]` và phát hiện các tên Node không nằm trong danh sách `registeredNodes` từ `GET /api/settings/nodes` (không phân biệt hoa/thường).

**Verification:**
- [ ] Tests pass: `npm test -- --run tests/settingsSerializer.test.ts`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Đối chiếu output JSON của test khớp 100% với mẫu mục 8.4 trong `FRONTEND-API-GUIDE.md`.

**Dependencies:** Task 4

**Files likely touched:**
- `src/api/settingsApi.ts`
- `src/services/matrixEngine.ts`
- `tests/settingsSerializer.test.ts`

**Estimated scope:** Medium: 3 files

---

## Task 8: Kết nối Trang `/settings` (Flow, Rules, Matrix Builder) & Dọn Bỏ Mock Cũ

**Description:** Tạo trang `DeSettingsPage.tsx` quản lý 3 tab cấu hình DE Check, kết nối `DeCheckFlowEditor`, `DeCheckRuleEditor` và `LoanPackageGenerator` trực tiếp với `settingsApi.ts` (ràng buộc bảng chọn Node theo `GET /api/settings/nodes`, lưu qua `PUT /api/settings/DeCheckFlow` & `PUT /api/settings/DeCheckRuleConfig`), áp dụng chế độ **Chỉ xem (Read-only)** khi user thiếu quyền `settings:write`, và xóa bỏ hoàn toàn file mock cũ `src/services/deFintechApi.ts`.

**Acceptance criteria:**
- [ ] Bảng **+ Thêm Node** trong `DeCheckFlowEditor` lấy danh sách trực tiếp từ `GET /api/settings/nodes` (cảnh báo nếu Flow hiện tại chứa Node lạ ngoài DI và không cho lưu Flow rỗng).
- [ ] Lưu Flow và Lưu chỉ số gọi đúng `PUT /api/settings/DeCheckFlow` và `PUT /api/settings/DeCheckRuleConfig`, hiển thị thông báo thành công từ server; nếu tài khoản chỉ có `settings:read` (thiếu `settings:write`), toàn bộ nút chỉnh sửa/lưu đều bị khóa ở chế độ Read-only.
- [ ] Xóa sạch file `src/services/deFintechApi.ts` mà không còn bất kỳ import dư thừa nào trong toàn bộ dự án.

**Verification:**
- [ ] Tests pass: `npm test -- --run`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Thử kéo-thả lưu Flow, tạo một chỉ số Matrix mới gán vào Node rồi bấm Lưu chỉ số, kiểm tra payload mạng gửi đi.

**Dependencies:** Task 6, Task 7

**Files likely touched:**
- `src/components/DeSettingsPage.tsx`
- `src/components/DeCheckFlowEditor.tsx`
- `src/components/DeCheckRuleEditor.tsx`
- `src/components/LoanPackageGenerator.tsx`
- `src/services/deFintechApi.ts` (xóa bỏ)

**Estimated scope:** Medium: 5 files

---

## Checkpoint 3: After Tasks 7–8 (`de-settings` Complete)
- [ ] Toàn bộ unit test pass (`npm test -- --run`)
- [ ] Build sạch hoàn toàn sau khi xóa `deFintechApi.ts` (`npm run build`)
- [ ] Cả `/loans` và `/settings` vận hành hoàn toàn trên Live API

---

## Task 9: Xây dựng `usersApi`, `rolesApi` và Bộ Quy tắc Bảo vệ IAM

**Description:** Tạo `src/api/usersApi.ts` (`/api/users` có phân trang `pageNumber`/`pageSize`, chi tiết user, tạo user, cập nhật `fullName`/`isActive`, gán `roleIds`) và `src/api/rolesApi.ts` (`/api/roles`, `/api/roles/permissions`, CRUD role, gán `permissionIds`), kèm các hàm helper nhóm quyền theo tài nguyên (`loan`, `settings`, `users`, `roles`) và kiểm tra điều kiện khóa thao tác bảo vệ Role `Admin` / chống tự khóa chính mình.

**Acceptance criteria:**
- [ ] `usersApi` và `rolesApi` bao phủ đầy đủ 11 endpoints thuộc Module 2 & Module 3 của `FRONTEND-API-GUIDE.md` với đúng kiểu request/response.
- [ ] Helper `groupPermissionsByResource` gom chính xác danh sách `PermissionItem` theo tiền tố (`loan`, `settings`, `users`, `roles`).
- [ ] Helper bảo vệ IAM trả về đúng trạng thái chặn: cấm sửa/xóa/gán lại quyền trên Role `name === 'Admin'`, cấm tự đặt `isActive = false` trên `currentUser.userId`, và cấm user không mang role `Admin` gán role `Admin` hoặc gán quyền mình không sở hữu.

**Verification:**
- [ ] Tests pass: `npm test -- --run tests/iamGuards.test.ts`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Rà soát các test case bảo vệ tài khoản `Admin` và giới hạn `pageSize` (`1..100`).

**Dependencies:** Task 4

**Files likely touched:**
- `src/api/usersApi.ts`
- `src/api/rolesApi.ts`
- `tests/iamGuards.test.ts`

**Estimated scope:** Medium: 3 files

---

## Task 10: Xây dựng Màn hình Quản lý Người dùng Có Phân trang (`/users`)

**Description:** Xây dựng `UsersManagementPage.tsx` tại route `/users` (yêu cầu `users:read`): hiển thị bảng tài khoản có điều khiển phân trang phía server (`pageNumber`, `pageSize` `10/20/50`, tổng `totalRecords`), Drawer xem chi tiết quyền hiệu lực của user (`GET /api/users/{id}`), và các thao tác dành cho quyền `users:write` gồm Tạo User mới, Cập nhật họ tên / Khóa–Mở khóa tài khoản và Gán danh sách Role.

**Acceptance criteria:**
- [ ] Bảng `/users` chuyển trang và đổi `pageSize` gọi đúng `GET /api/users?pageNumber=&pageSize=`, hiển thị rõ trạng thái `Đang hoạt động` / `Đã khóa` và danh sách badge `roles`.
- [ ] Khi có `users:write`: mở được Modal Tạo User (validate `username <= 100`, `password 8..200`), sửa `fullName` & khóa/mở khóa (`PUT /api/users/{id}`, vô hiệu hóa nút tự khóa chính mình), và gán Role (`PUT /api/users/{id}/roles`).
- [ ] Hiển thị rõ thông báo lỗi tiếng Việt từ Backend cho các mã `400`, `403` (cố gán `Admin` khi không phải `Admin`) và `409` (trùng `username` hoặc khóa/gỡ quyền `Admin` cuối cùng).

**Verification:**
- [ ] Tests pass: `npm test -- --run`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra chuyển trang `/users`, tạo user, gán role và xác nhận nút khóa bị vô hiệu trên chính tài khoản đang đăng nhập.

**Dependencies:** Task 9

**Files likely touched:**
- `src/components/UsersManagementPage.tsx`
- `src/App.tsx`
- `src/index.css`

**Estimated scope:** Medium: 3 files

---

## Task 11: Xây dựng Màn hình Quản lý Vai trò & Ma trận Quyền (`/roles`)

**Description:** Xây dựng `RolesManagementPage.tsx` tại route `/roles` (yêu cầu `roles:read`): hiển thị danh sách Role bên trái và chi tiết cấu hình Role bên phải gồm bảng checkbox `Permissions` gom theo từng nhóm phân hệ (`GET /api/roles/permissions`), hỗ trợ Tạo/Sửa/Xóa Role tùy chỉnh và Lưu phân quyền (`PUT /api/roles/{id}/permissions`) khi có `roles:write`, đồng thời khóa bảo vệ hoàn toàn Role hệ thống `Admin`.

**Acceptance criteria:**
- [ ] Role có `name === 'Admin'` hiển thị badge **"Vai trò hệ thống (Bảo vệ)"** và vô hiệu hóa toàn bộ thao tác Sửa tên, Xóa Role và Lưu thay đổi Permission.
- [ ] Với các Role khác khi user có `roles:write`: tạo mới (`POST /api/roles`), cập nhật tên/mô tả (`PUT /api/roles/{id}`), xóa có hộp thoại xác nhận (`DELETE /api/roles/{id}`, báo rõ lỗi `409` nếu Role đang có user sử dụng), và tích chọn/lưu danh sách quyền (`PUT /api/roles/{id}/permissions`).
- [ ] Nếu tài khoản chỉ có `roles:read` (không có `roles:write`), toàn bộ checkbox quyền và nút CRUD chuyển sang chế độ chỉ xem rõ ràng.

**Verification:**
- [ ] Tests pass: `npm test -- --run`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra giao diện `/roles` trên Desktop & Mobile ở cả 3 chủ đề màu VietCredit, thử tích chọn nhóm quyền và kiểm tra trạng thái khóa của Role `Admin`.

**Dependencies:** Task 9, Task 10

**Files likely touched:**
- `src/components/RolesManagementPage.tsx`
- `src/App.tsx`
- `src/index.css`

**Estimated scope:** Medium: 3 files

---

## Checkpoint 4: Final Verification (After Tasks 9–11)
- [ ] Toàn bộ test suite vượt qua 100%: `npm test -- --run`
- [ ] Bản build production sạch không lỗi/cảnh báo: `npm run build`
- [ ] Toàn bộ 4 phân hệ (`auth-client`, `loan-management`, `de-settings`, `iam-admin`) đáp ứng đầy đủ các tiêu chí trong `spec/SPEC-*.md`
- [ ] Sẵn sàng bàn giao và review cùng người dùng
