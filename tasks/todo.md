# Task Breakdown: DeFintechService Frontend (V1 Live API + V2 Hooks & Query + V3 R2 Loan Documents)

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
- [x] Khi nhiều request bảo vệ cùng nhận `401` đồng thời, `POST /api/auth/refresh` chỉ được gọi đúng **1 lần**, sau đó toàn bộ request đang chờ tự động retry với `accessToken` mới.
- [x] Không bao giờ tự gọi `/api/auth/refresh` khi chính `/api/auth/login` hoặc `/api/auth/refresh` trả `401`; nếu refresh thất bại, tự xóa sạch phiên lưu trữ và phát sự kiện đăng xuất.
- [x] Các phản hồi `204 No Content` trả về thành công mà không gọi `response.json()` trên body rỗng.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/httpClient.test.ts` (5/5 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Unit test giả lập 3 request `401` song song chỉ tạo 1 lượt gọi `/api/auth/refresh`.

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
- [x] `AuthContext` khôi phục phiên từ storage, đồng bộ khi tab khác xoay vòng token hoặc đăng xuất, và cung cấp `hasPermission(code)` chính xác.
- [x] Hàm chọn trang đích mặc định `/` điều hướng theo thứ tự quyền thực tế của user: `loan:read` → `/loans`, `settings:read` → `/settings`, `users:read` → `/users`, `roles:read` → `/roles`.
- [x] Màn hình `/login` validate dữ liệu trống, hiển thị trạng thái loading khi gửi `POST /api/auth/login` và hiển thị đúng thông báo lỗi tiếng Việt từ Backend khi sai tài khoản/mật khẩu (`401`).

**Verification:**
- [x] Tests pass: `npm test -- --run tests/rbac.test.ts` (3/3 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đã xác minh trực quan `/login` (`1440x900` & `390x844`) với nền mới và Light/Dark mode hợp nhất.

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
- [x] Người dùng chưa đăng nhập mở bất kỳ route bảo vệ nào đều bị dẫn về `/login`; người dùng thiếu quyền gõ URL trực tiếp sẽ thấy thông báo `403` rõ ràng kèm nút quay về phân hệ hợp lệ.
- [x] Topbar hiển thị tên/vai trò người dùng hiện tại, nút chuyển Sáng/Tối (`ThemeToggle`, hợp nhất từ 3 theme cũ sau V1), nút **Đăng xuất** (`POST /api/auth/logout`) và nút **Đổi mật khẩu**.
- [x] `ChangePasswordModal` kiểm tra `newPassword` dài `8..200` ký tự, không toàn khoảng trắng, khác `currentPassword`; sau khi đổi thành công sẽ xóa phiên và dẫn về `/login` để đăng nhập lại.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra E2E ẩn/hiện menu Topbar theo `permissions` thật từ Backend và thao tác đổi mật khẩu live.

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
- [x] Tất cả unit test (`httpClient`, `rbac`) vượt qua 100% (`npm test -- --run`)
- [x] Ứng dụng build không có lỗi TypeScript hay bundle (`npm run build`)
- [x] Luồng xác thực `/login`, định tuyến bảo vệ và RBAC Topbar đã hoàn thiện trong mã nguồn

---

## Task 5: Xây dựng `loanApi` (`/api/loan`) và Mở rộng `ResultBadge`

**Description:** Tạo `src/api/loanApi.ts` kết nối 4 endpoints thực tế của Module Đơn vay (`GET /api/loan`, `GET /api/loan/{id}`, `POST /api/loan`, `DELETE /api/loan/{id}`), đồng thời cập nhật `ResultBadge` trong `BadgesAndSelect.tsx` để hiển thị chuẩn toàn bộ giá trị `result` từ Backend (`APPROVE`, `REJECT`, `MANUAL`, `CONTRACT_INT_FAIL`, `ERROR` và trạng thái chờ thẩm định).

**Acceptance criteria:**
- [x] `createLoan` gửi đúng cấu trúc `{ requestId, cicScore, fullName, loanAmount, term }` tới `POST /api/loan` và trả về thông điệp `201 Created` ngay cả khi response không đính kèm trường `data`.
- [x] `deleteLoan(id: number)` truyền đúng `id` số nguyên vào `DELETE /api/loan/${id}` và xử lý thành công mã `204 No Content`.
- [x] `ResultBadge` hiển thị màu sắc và nhãn tiếng Việt rõ ràng cho `MANUAL` (*Thẩm định thủ công*), `ERROR` (*Lỗi xử lý*) và trạng thái rỗng khi đơn đang `Pending`/`Processing`.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/loanApi.test.ts` (2/2 pass; ghi chú: tên `it(...)` còn chữ `request_Id`, cần đồng bộ ở Task 18)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Kiểm tra `ResultBadge` tối giản ở cả 2 chế độ Sáng và Tối.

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
- [x] Nút **+ Tạo khoản vay** chỉ hiển thị khi user có quyền `loan:write`; khi gửi thành công (`201`), hiển thị `message` từ server, đóng modal và tự tải lại danh sách đơn vay.
- [x] Nút **Xóa** (trên dòng và trong Drawer chi tiết) chỉ hiển thị khi user có quyền `loan:delete`, yêu cầu xác nhận rõ `requestId` + `fullName` trước khi gọi `DELETE /api/loan/{id}`.
- [x] Bộ lọc `Result` hỗ trợ lọc đủ các trạng thái mới (`MANUAL`, `ERROR`, chưa có kết quả) và Drawer chi tiết xử lý gọn lỗi `404 Not Found`. *(Đã bổ sung sort `created_on` ở commit `e4ea760`.)*

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Smoke test tạo/lọc/xem/xóa đơn vay trực tiếp với Backend thật và tài khoản thiếu quyền `loan:write` / `loan:delete`.

**Dependencies:** Task 5

**Files likely touched:**
- `src/components/LoanOperations.tsx`
- `src/App.tsx`
- `src/index.css`

**Estimated scope:** Medium: 3 files

---

## Checkpoint 2: After Tasks 5–6 (`loan-management` Complete)
- [x] Toàn bộ unit test pass (`npm test -- --run`)
- [x] Ứng dụng build sạch (`npm run build`)
- [x] Trang `/loans` đã chuyển hoàn toàn sang Live API (không còn phụ thuộc mock data)

---

## Task 7: Xây dựng `settingsApi` & Bộ Serializer PascalCase JSON 2 Lớp

**Description:** Hiện thực hóa `src/api/settingsApi.ts` cho 4 endpoints `/api/settings`, `/api/settings/nodes`, `/api/settings/flow` và `PUT /api/settings/{key}`, kèm bộ hàm parse/serialize đảm bảo `DeCheckRuleConfig` luôn xuất đúng khóa **PascalCase** (`NodeName`, `Rules`), chống lỗi double-escape trên mọi chỉ số Matrix JSON và kiểm tra ràng buộc danh sách Node hợp lệ.

**Acceptance criteria:**
- [x] `buildUpdateRuleConfigPayload` luôn xuất chuỗi JSON `settingValue` với thuộc tính `"NodeName"` và `"Rules"` viết PascalCase, tuyệt đối không xuất `"nodeName"` hoặc `"rules"`.
- [x] Mọi chỉ số Matrix JSON bên trong `Rules[key]` được stringify đúng 2 lớp (khi `JSON.parse(settingValue)` lần 1 thu được mảng rule, và `JSON.parse(rule.Rules[key])` lần 2 thu được object `Record<string, string>` sạch).
- [x] Helper validate chặn mảng `DeCheckFlow` rỗng `[]` và phát hiện các tên Node không nằm trong danh sách `registeredNodes` từ `GET /api/settings/nodes` (không phân biệt hoa/thường).

**Verification:**
- [x] Tests pass: `npm test -- --run tests/settingsSerializer.test.ts` (4/4 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đối chiếu output JSON của test khớp mẫu mục 8.4 trong `FRONTEND-API-GUIDE.md`.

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
- [x] Bảng **+ Thêm Node** trong `DeCheckFlowEditor` lấy danh sách trực tiếp từ `GET /api/settings/nodes` (cảnh báo nếu Flow hiện tại chứa Node lạ ngoài DI và không cho lưu Flow rỗng).
- [x] Lưu Flow và Lưu chỉ số gọi đúng `PUT /api/settings/DeCheckFlow` và `PUT /api/settings/DeCheckRuleConfig`, hiển thị thông báo thành công từ server; nếu tài khoản chỉ có `settings:read` (thiếu `settings:write`), toàn bộ nút chỉnh sửa/lưu đều bị khóa ở chế độ Read-only. *(Đã bổ sung nhãn gợi nhớ cục bộ & modal xác nhận ghi đè cho Matrix Builder.)*
- [x] Xóa sạch file `src/services/deFintechApi.ts` mà không còn bất kỳ import dư thừa nào trong toàn bộ dự án.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Smoke test kéo-thả lưu Flow và gán Matrix live trên Backend thật.

**Dependencies:** Task 6, Task 7

**Files likely touched:**
- `src/components/DeSettingsPage.tsx`
- `src/components/DeCheckFlowEditor.tsx`
- `src/components/DeCheckRuleEditor.tsx`
- `src/components/LoanPackageGenerator.tsx`
- `src/services/deFintechApi.ts` (đã xóa)

**Estimated scope:** Medium: 5 files

---

## Checkpoint 3: After Tasks 7–8 (`de-settings` Complete)
- [x] Toàn bộ unit test pass (`npm test -- --run`)
- [x] Build sạch hoàn toàn sau khi xóa `deFintechApi.ts` (`npm run build`)
- [x] Cả `/loans` và `/settings` đã nối hoàn toàn trên Live API

---

## Task 9: Xây dựng `usersApi`, `rolesApi` và Bộ Quy tắc Bảo vệ IAM

**Description:** Tạo `src/api/usersApi.ts` (`/api/users` có phân trang `pageNumber`/`pageSize`, chi tiết user, tạo user, cập nhật `fullName`/`isActive`, gán `roleIds`) và `src/api/rolesApi.ts` (`/api/roles`, `/api/roles/permissions`, CRUD role, gán `permissionIds`), kèm các hàm helper nhóm quyền theo tài nguyên (`loan`, `settings`, `users`, `roles`) và kiểm tra điều kiện khóa thao tác bảo vệ Role `Admin` / chống tự khóa chính mình.

**Acceptance criteria:**
- [x] `usersApi` và `rolesApi` bao phủ đầy đủ 11 endpoints thuộc Module 2 & Module 3 của `FRONTEND-API-GUIDE.md` với đúng kiểu request/response.
- [x] Helper `groupPermissionsByResource` gom chính xác danh sách `PermissionItem` theo tiền tố (`loan`, `settings`, `users`, `roles`).
- [x] Helper bảo vệ IAM trả về đúng trạng thái chặn: cấm sửa/xóa/gán lại quyền trên Role `name === 'Admin'`, cấm tự đặt `isActive = false` trên `currentUser.userId`, và cấm user không mang role `Admin` gán role `Admin` hoặc gán quyền mình không sở hữu.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/iamGuards.test.ts` (3/3 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đã phủ unit test bảo vệ `Admin` và giới hạn `pageSize` (`1..100`).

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
- [x] Bảng `/users` chuyển trang và đổi `pageSize` gọi đúng `GET /api/users?pageNumber=&pageSize=`, hiển thị rõ trạng thái `Đang hoạt động` / `Đã khóa` và danh sách badge `roles`.
- [x] Khi có `users:write`: mở được Modal Tạo User (validate `username <= 100`, `password 8..200`), sửa `fullName` & khóa/mở khóa (`PUT /api/users/{id}`, vô hiệu hóa nút tự khóa chính mình), và gán Role (`PUT /api/users/{id}/roles`).
- [x] Hiển thị rõ thông báo lỗi tiếng Việt từ Backend cho các mã `400`, `403` (cố gán `Admin` khi không phải `Admin`) và `409` (trùng `username` hoặc khóa/gỡ quyền `Admin` cuối cùng).

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Smoke test `/users` trực tiếp với Backend thật (tạo user, gán role, khóa/mở khóa).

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
- [x] Role có `name === 'Admin'` hiển thị badge **"Vai trò hệ thống (Bảo vệ)"** và vô hiệu hóa toàn bộ thao tác Sửa tên, Xóa Role và Lưu thay đổi Permission.
- [x] Với các Role khác khi user có `roles:write`: tạo mới (`POST /api/roles`), cập nhật tên/mô tả (`PUT /api/roles/{id}`), xóa có hộp thoại xác nhận (`DELETE /api/roles/{id}`, báo rõ lỗi `409` nếu Role đang có user sử dụng), và tích chọn/lưu danh sách quyền (`PUT /api/roles/{id}/permissions`).
- [x] Nếu tài khoản chỉ có `roles:read` (không có `roles:write`), toàn bộ checkbox quyền và nút CRUD chuyển sang chế độ chỉ xem rõ ràng.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Smoke test `/roles` trực tiếp với Backend thật trên Sáng/Tối & Mobile.

**Dependencies:** Task 9, Task 10

**Files likely touched:**
- `src/components/RolesManagementPage.tsx`
- `src/App.tsx`
- `src/index.css`

**Estimated scope:** Medium: 3 files

---

## Checkpoint 4: Final Verification (After Tasks 9–11 — V1 Complete)
- [x] Toàn bộ test suite vượt qua 100%: `npm test -- --run` (6/6 files, 18/18 tests)
- [x] Bản build production sạch không lỗi: `npm run build`
- [x] Toàn bộ 4 phân hệ (`auth-client`, `loan-management`, `de-settings`, `iam-admin`) đã hoàn thiện mã nguồn theo `spec/SPEC-*.md`
- [ ] Chạy smoke test E2E trực tiếp với `.NET 8 Backend` cho cả 4 phân hệ

---
---

# V2 Tasks: Scalable Hooks, Context, TanStack Query & Overlay UX

> **Kiến trúc chốt:** Giữ `httpClient.ts` (`fetch` + Single-flight Refresh Mutex), **không** thêm Axios hay Redux thuần. Dùng **TanStack Query (`@tanstack/react-query`)** cho server state, tách **`ToastContext` (`useToast()`)** khỏi `App.tsx`, và chuẩn hóa custom hooks trong `src/hooks/`.

---

## Task 12: Tạo Helper `getErrorMessage` và `ToastContext` (`useToast`)

**Description:** Tách logic chuẩn hóa thông báo lỗi `ApiError` ra `src/utils/errors.ts` và chuyển hệ thống thông báo Toast từ prop-drill `onNotify` trong `App.tsx` sang `src/context/ToastContext.tsx` (`ToastProvider` + `useToast()`), có cleanup timer khi unmount và cho phép toast lỗi (`error`) hiển thị lâu hơn hoặc đóng tay (xử lý critique `F16`).

**Acceptance criteria:**
- [x] `src/utils/errors.ts` cung cấp `getErrorMessage(err, fallback)` dùng thống nhất cho toàn bộ API error.
- [x] `ToastContext` quản lý hàng đợi toast, cleanup `setTimeout` khi unmount/đóng tay, và `useToast()` hoạt động tách biệt khỏi `AuthContext` / `ThemeContext`.
- [x] Loại bỏ hoàn toàn prop `onNotify` khỏi `AppShell` và `App.tsx`.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/errors.test.ts` (3/3 pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Thử kích hoạt toast `success` và `error` trên trình duyệt live, xác nhận toast lỗi giữ lại tới khi bấm đóng.

**Dependencies:** Checkpoint 4

**Files likely touched:**
- `src/utils/errors.ts`
- `src/context/ToastContext.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `tests/errors.test.ts`

**Estimated scope:** Medium: 5 files

---

## Task 13: Thiết lập TanStack Query (`QueryClientProvider`), `queryKeys.ts` và `useCopyToClipboard`

**Description:** Cài đặt `@tanstack/react-query`, cấu hình `QueryClient` với mặc định hợp lý cho dashboard nội bộ (`retry: 1`, `staleTime`, `refetchOnWindowFocus: false` trừ khi cần), khai báo `src/api/queryKeys.ts` tập trung cho 4 phân hệ, và tạo `src/hooks/useCopyToClipboard.ts` có fallback cho môi trường HTTP nội bộ (xử lý critique `F4`).

**Acceptance criteria:**
- [x] `package.json` có `@tanstack/react-query` và `main.tsx` bọc `<QueryClientProvider>`.
- [x] `src/api/queryKeys.ts` định nghĩa key factory chuẩn cho `loans`, `settings`, `users`, `roles`.
- [x] `useCopyToClipboard` dùng `navigator.clipboard.writeText` và tự fallback sang `textarea` + `document.execCommand('copy')` khi không có Clipboard API.

**Verification:**
- [x] Tests pass: `npm test -- --run` (`tests/queryKeys.test.ts` pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Xác nhận copy Matrix JSON hoạt động mượt cả khi mô phỏng thiếu `navigator.clipboard`.

**Dependencies:** Task 12

**Files likely touched:**
- `package.json`
- `src/api/queryKeys.ts`
- `src/hooks/useCopyToClipboard.ts`
- `src/main.tsx`

**Estimated scope:** Medium: 4 files

---

## Checkpoint 5: After Tasks 12–13 (V2 Foundation)
- [x] Toàn bộ test suite pass (`npm test -- --run`)
- [x] Build sạch (`npm run build`)
- [x] `AuthContext`, `ThemeContext`, `ToastContext` và `QueryClientProvider` hoạt động tách biệt

---

## Task 14: Refactor `/loans` sang TanStack Query, `useDebounce` & Hangfire Polling

**Description:** Chuyển `LoanOperations.tsx` sang `useQuery` / `useMutation` + `useToast()` + `src/hooks/useDebounce.ts` cho ô tìm kiếm. Truyền `signal` từ TanStack Query vào `loanApi` để hủy request cũ khi rời trang, và cấu hình `refetchInterval` chỉ chạy khi trong danh sách còn đơn ở trạng thái `Pending` hoặc `Processing` (tự dừng khi tab ẩn).

**Acceptance criteria:**
- [x] Tạo/xóa đơn vay gọi `invalidateQueries({ queryKey: queryKeys.loans.all })` và hiển thị toast qua `useToast()`.
- [x] Khi không còn đơn `Pending`/`Processing`, app **không** tự bắn request polling dư thừa (`refetchIntervalInBackground: false`).
- [x] Ô tìm kiếm dùng `useDebounce`, không tính lọc lại dồn dập trên mỗi phím bấm.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra tab Network khi mở `/loans` lúc có đơn `Pending` vs khi toàn bộ đã `Finishing`.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/useDebounce.ts`
- `src/components/LoanOperations.tsx`
- `src/App.tsx`

**Estimated scope:** Medium: 3 files

---

## Task 15: Refactor `/users` và `/roles` sang TanStack Query & `usePagination`

**Description:** Tạo `src/hooks/usePagination.ts` quản lý `pageNumber`, `pageSize` (clamp `1..100`) và chuyển `UsersManagementPage.tsx`, `RolesManagementPage.tsx` sang `useQuery` / `useMutation` + `useToast()`. Đảm bảo đổi trang nhanh không bị response cũ ghi đè response mới nhờ `AbortSignal` & query key theo `[pageNumber, pageSize]`.

**Acceptance criteria:**
- [x] `UsersManagementPage` dùng `usePagination` + `queryKeys.users.list(pageNumber, pageSize)` kèm `placeholderData: keepPreviousData`.
- [x] Các mutation tạo/sửa/gán role/xóa ở `/users` và `/roles` tự invalidate đúng query key tương ứng.
- [x] Bỏ hoàn toàn prop `onNotify` trên 2 component này.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/usePagination.test.ts` (1/1 pass)
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Đổi nhanh `pageNumber` / `pageSize` trên `/users` và kiểm tra không giật bảng hoặc lệch dữ liệu.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/usePagination.ts`
- `src/components/UsersManagementPage.tsx`
- `src/components/RolesManagementPage.tsx`
- `tests/usePagination.test.ts`

**Estimated scope:** Medium: 4 files

---

## Task 16: Refactor `/settings` sang TanStack Query & `useUnsavedChanges`

**Description:** Chuyển `DeSettingsPage.tsx` sang `useQuery` / `useMutation` + `useToast()`, đồng thời tạo `src/hooks/useUnsavedChanges.ts` (lắng nghe `beforeunload` và trả helper xác nhận) để cảnh báo khi người dùng đổi tab/Node/Role mà còn thay đổi chưa lưu ở `DeCheckFlowEditor`, `DeCheckRuleEditor` hoặc `RolesManagementPage` (xử lý critique `F10`).

**Acceptance criteria:**
- [x] Lưu `DeCheckFlow` hoặc `DeCheckRuleConfig` thành công tự invalidate `queryKeys.settings.all` và reset trạng thái `dirty`.
- [x] Rời tab trình duyệt hoặc chuyển tab nội bộ khi đang có thay đổi chưa lưu sẽ hiện cảnh báo xác nhận; chọn hủy phải giữ nguyên bản nháp.
- [x] `LoanPackageGenerator` dùng `useCopyToClipboard()` thay cho gọi trực tiếp `navigator.clipboard`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Sửa thử Flow/Rule rồi thử chuyển tab/tải lại trang để xác nhận cảnh báo hoạt động đúng.

**Dependencies:** Task 13

**Files likely touched:**
- `src/hooks/useUnsavedChanges.ts`
- `src/components/DeSettingsPage.tsx`
- `src/components/LoanPackageGenerator.tsx`
- `src/components/RolesManagementPage.tsx`

**Estimated scope:** Medium: 4 files

---

## Checkpoint 6: After Tasks 14–16 (V2 Server-State Migration)
- [x] Cả 4 phân hệ đều dùng TanStack Query, không còn prop-drill `onNotify` từ `App.tsx`
- [x] Tất cả unit test và `npm run build` pass sạch

---

## Task 17: Chuẩn hóa `useEscapeKey` & `useBodyScrollLock` cho Toàn bộ Modal/Drawer

**Description:** Tạo `src/hooks/useEscapeKey.ts` và `src/hooks/useBodyScrollLock.ts` rồi áp dụng đồng bộ cho tất cả Modal/Drawer ở `LoanOperations.tsx`, `UsersManagementPage.tsx`, `RolesManagementPage.tsx`, `LoanPackageGenerator.tsx` và `ChangePasswordModal.tsx` (xử lý critique `F12`).

**Acceptance criteria:**
- [x] Mọi Modal và Drawer đều khóa cuộn nền khi mở và khôi phục `overflow` đúng khi đóng (hỗ trợ mở chồng 2 lớp qua bộ đếm lock).
- [x] Nhấn `Escape` đóng đúng lớp Modal/Drawer đang ở trên cùng (bị khóa khi đang `submitting`).
- [x] Loại bỏ code `keydown` / `body.style.overflow` trùng lặp viết tay trong `LoanOperations`, `LoanPackageGenerator`, `ChangePasswordModal`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Mở/đóng từng modal trên `/loans`, `/users`, `/roles`, `/settings` bằng phím `Escape` và kiểm tra cuộn nền.

**Dependencies:** Task 14, Task 15, Task 16

**Files likely touched:**
- `src/hooks/useEscapeKey.ts`
- `src/hooks/useBodyScrollLock.ts`
- `src/components/LoanOperations.tsx`
- `src/components/UsersManagementPage.tsx`
- `src/components/RolesManagementPage.tsx`

**Estimated scope:** Medium: 5 files

---

## Task 18: Dọn dẹp Đồng bộ Docs/Test & Xử lý Backlog Critique (`F1`, `F6`)

**Description:** Cập nhật tiêu đề test cũ `request_Id` → `requestId` trong `tests/loanApi.test.ts`, đồng bộ `PRODUCT.md` cho khớp kiến trúc hiện tại (1 theme Crimson Light/Dark + `requestId`), và triển khai/xác nhận 2 mục critique ưu tiên còn lại: `F1` (hiển thị `ResultSteps` trong Loan Detail Drawer) và `F6` (đồng bộ bộ đếm `pending` với filter).

**Acceptance criteria:**
- [x] `tests/loanApi.test.ts` không còn chuỗi `request_Id` lỗi thời (cả tên test và payload).
- [x] `PRODUCT.md` phản ánh đúng Light/Dark theme, live API, và tham số `requestId`.
- [x] Đã sửa `F6` (đổi pill sang `Chưa có kết quả` khớp đúng `summary.noResult` và cập nhật banner auto-polling 15s) và ghi nhận `F1` (`ResultSteps` chưa có trong API contract `FRONTEND-API-GUIDE.md`).

**Verification:**
- [x] Tests pass: `npm test -- --run` (9/9 files, 23/23 tests)
- [x] Build succeeds: `npm run build`
- [x] Manual check: `Select-String` xác nhận không còn `request_Id` trong `tests/*.ts` và `PRODUCT.md`.

**Dependencies:** Task 17

**Files likely touched:**
- `tests/loanApi.test.ts`
- `PRODUCT.md`
- `src/components/LoanOperations.tsx`

**Estimated scope:** Small: 3 files

---

## Checkpoint 7: Final Verification (V2 Complete)
- [x] Toàn bộ test suite vượt qua 100%: `npm test -- --run` (9/9 files, 23/23 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [ ] Smoke test E2E trực tiếp với `.NET 8 Backend` đang chạy (polling, unsaved guard, modal Escape)

---
---

# V3 Tasks: Upload & Xem Ảnh Hồ Sơ Vay trên Cloudflare R2 (`loan-documents`)

Source spec: [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)
API guide: [docs/loan_documents_file/FRONTEND-GUIDE.md](../docs/loan_documents_file/FRONTEND-GUIDE.md)

---

## Task 19: Mở rộng DTO `api.ts`, `loanApi.presignUploadUrls` & Helpers `loanDocuments.ts`

**Description:** Bổ sung kiểu dữ liệu chuẩn cho 3 loại ảnh (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) trong `src/types/api.ts` (tương thích `erasableSyntaxOnly: true`), thêm hàm `presignUploadUrls` gọi `POST /api/loan/upload-urls` vào `src/api/loanApi.ts`, và tạo `src/features/loans/loanDocuments.ts` chứa validate file (`image/jpeg|png|webp`, `1B..5MB`), payload builder (loại bỏ `uploadUrl`/`viewUrl`), và `uploadFileToR2` dùng `XMLHttpRequest` thuần (không gửi `Authorization`, hỗ trợ tiến trình `%` & `AbortSignal`).

**Acceptance criteria:**
- [x] `validateLoanDocumentFile` chấp nhận đúng `image/jpeg`, `image/png`, `image/webp` (`1 byte .. 5_242_880 bytes`) và từ chối file rỗng, vượt `5 MB`, hoặc sai MIME type (`application/pdf`, `image/svg+xml`, ...).
- [x] `hasAllRequiredDocuments` kiểm tra đủ cả 3 loại `SELFIE`, `CCCD_FRONT`, `CCCD_BACK`; `buildLoanDocumentsPayload` chỉ trả `{ docType, objectKey, contentType, fileSize }`.
- [x] `uploadFileToR2` gửi `PUT` binary gốc kèm header `Content-Type` khớp 100%, **không** gửi `Authorization`, **không** bọc `FormData`, và có test Vitest xác minh đầy đủ.

**Verification:**
- [x] Tests pass: `npm test -- --run tests/loanDocuments.test.ts` (5/5 pass)
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đối chiếu DTO khớp 100% với mục 2–4 trong `docs/loan_documents_file/FRONTEND-GUIDE.md`.

**Dependencies:** Checkpoint 7

**Files likely touched:**
- `src/types/api.ts`
- `src/api/loanApi.ts`
- `src/features/loans/loanDocuments.ts`
- `tests/loanDocuments.test.ts`

**Estimated scope:** Medium: 4 files

---

## Task 20: Xây dựng Component `KycUploadSection.tsx` (3 ô upload kéo-thả) & CSS

**Description:** Tạo `src/features/loans/KycUploadSection.tsx` hiển thị 3 ô upload cố định (`Ảnh chân dung cá nhân`, `CCCD mặt trước`, `CCCD mặt sau` với `capture="user"` / `"environment"` trên mobile). Hỗ trợ chọn file, kéo-thả, xem thumbnail cục bộ (tự `URL.revokeObjectURL` khi thay/xóa/unmount), thanh tiến trình `%` từng ảnh, trạng thái `Đã tải lên R2`, thông báo lỗi rõ ràng từng ô và nút **Thử lại** riêng cho ảnh lỗi.

**Acceptance criteria:**
- [x] Đủ 3 slot riêng biệt (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`), hỗ trợ cả bàn phím (`label` / `button` chuẩn) lẫn kéo-thả và tương thích cả Light/Dark mode + mobile `390×844`.
- [x] Hiển thị thanh tiến trình `%` và trạng thái độc lập cho từng ảnh; mọi object URL xem trước đều được `URL.revokeObjectURL` sạch khi thay/xóa/unmount.
- [x] Lỗi validate định dạng/dung lượng hiển thị inline ngay tại đúng ô bị lỗi.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra trực tiếp trên trình duyệt Light/Dark mode, kéo-thả file sai loại (báo lỗi inline) và file hợp lệ (hiện thumbnail).

**Dependencies:** Task 19

**Files likely touched:**
- `src/features/loans/KycUploadSection.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 21: Tích hợp Upload 3 Bước vào Create Loan Modal (`LoanOperations.tsx`)

**Description:** Ghép `KycUploadSection` vào Create Loan Modal trong `src/features/loans/LoanOperations.tsx` và điều phối trọn vẹn luồng 3 bước: `POST /api/loan/upload-urls` (chỉ xin link cho các ảnh chưa upload thành công) → song song `uploadFileToR2` (`Promise.allSettled`) → `POST /api/loan` kèm mảng `documents` (3 `objectKey`). Giữ nguyên `objectKey` đã upload khi 1 ảnh khác lỗi hoặc khi Bước 3 trả lỗi (ví dụ trùng `requestId`), và sửa nhãn nhỏ còn sót `request_Id` → `requestId`.

**Acceptance criteria:**
- [x] Không cho gọi API tạo đơn khi thiếu bất kỳ ảnh nào trong 3 ảnh bắt buộc (hiển thị lỗi rõ ràng ngay khu vực ảnh).
- [x] Nếu 1 trong 3 ảnh `PUT` R2 lỗi (hoặc `POST /api/loan` lỗi), giữ lại `objectKey` của các ảnh đã lên R2 thành công để người dùng sửa và bấm gửi lại mà không phải tải lại cả 3 ảnh.
- [x] Sau khi `POST /api/loan` trả `201 Created`: reset toàn bộ state ảnh + revoke object URLs, đóng modal, hiện toast thành công và invalidate `queryKeys.loans.all`; nhãn input mã yêu cầu hiển thị đúng `requestId`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Xác nhận tab Network trên Backend thật khi submit chạy đúng thứ tự `upload-urls` → 3× `PUT` R2 (không `Authorization`) → `POST /api/loan` đủ 3 `documents`.

**Dependencies:** Task 20

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Checkpoint 8: After Tasks 19–21 (V3 Upload Flow Complete)
- [x] Toàn bộ test suite (`npm test -- --run`) và `npm run build` pass sạch
- [x] **Cập nhật sau V3:** Đã chuyển sang **Eager Upload** (tải ngầm ngay khi chọn từng ảnh với `AbortController` + sequence guard riêng từng ô; bấm **Gửi đơn vay** gửi thẳng `POST /api/loan` tức thì khi 3 ảnh đã xong). *(Cần bật Lifecycle Rule xóa `temp/` sau 24h trên R2.)*

---

## Task 22: Xây dựng Component `KycDocumentViewer.tsx` & Lightbox Phóng to

**Description:** Tạo `src/features/loans/KycDocumentViewer.tsx` hiển thị 3 ảnh hồ sơ vay (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) từ `documents[].viewUrl` trong Loan Detail Drawer. Bao gồm: empty state gọn cho hồ sơ cũ chưa có ảnh, bắt `onError` hiển thị nút **Làm mới liên kết ảnh** khi `viewUrl` hết hạn (`15 phút`), và **Lightbox phóng to** (có nút xoay 90° cho ảnh CCCD bị chụp ngược) đóng sạch bằng phím `Escape` hoặc click nền.

**Acceptance criteria:**
- [x] Hiển thị đúng 3 nhãn tiếng Việt, định dạng và dung lượng file gọn gàng trên cả Light/Dark mode.
- [x] Khi `<img>` báo lỗi tải (hết hạn `viewUrl`), hiển thị thông báo ngắn kèm nút **Làm mới liên kết ảnh** gọi callback `onRefresh()`.
- [x] Khi bấm mở Lightbox, báo trạng thái `onLightboxOpenChange(true)` để lớp cha chặn `Escape` đóng nhầm Drawer phía dưới; hỗ trợ xoay 90° trái/phải và đặt lại góc xoay khi đóng.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Kiểm tra hiển thị 3 thumbnail thật, trạng thái lỗi ảnh hết hạn và thao tác Lightbox + xoay 90° trên Desktop & Mobile.

**Dependencies:** Task 19

**Files likely touched:**
- `src/features/loans/KycDocumentViewer.tsx`
- `src/index.css`

**Estimated scope:** Small: 2 files

---

## Task 23: Gắn `KycDocumentViewer` vào Loan Detail Drawer (`LoanOperations.tsx`)

**Description:** Tích hợp `KycDocumentViewer` vào phần chi tiết của Loan Detail Drawer trong `src/features/loans/LoanOperations.tsx`. Đặt `staleTime: 60_000` cho `detailQuery` (thấp hơn nhiều so với TTL `15 phút` của `viewUrl`), nối nút **Làm mới liên kết ảnh** với `detailQuery.refetch()`, và bảo đảm nhấn `Escape` khi Lightbox đang mở chỉ đóng Lightbox (giữ nguyên Drawer phía dưới).

**Acceptance criteria:**
- [x] Mở Drawer chi tiết gọi `GET /api/loan/{id}` (`staleTime: 60_000`) và hiển thị `KycDocumentViewer` ngay dưới lưới thông tin hồ sơ.
- [x] Khi `Lightbox` đang mở, nhấn `Escape` chỉ đóng `Lightbox`; nhấn `Escape` lần tiếp theo mới đóng Drawer.
- [x] Giữ nguyên toàn bộ hành vi hiện tại của `/loans` (sort `created_on`, auto-polling `15s`, bộ lọc, RBAC `loan:write`/`loan:delete`).

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Mở Drawer → bấm vào ảnh mở Lightbox → nhấn `Escape` lần 1 (chỉ đóng Lightbox) → nhấn `Escape` lần 2 (đóng Drawer).

**Dependencies:** Task 21, Task 22

**Files likely touched:**
- `src/features/loans/LoanOperations.tsx`

**Estimated scope:** Small: 1 file

---

## Task 24: Đồng bộ Spec & Tài liệu Kiến trúc sau khi Ship V3

**Description:** Gộp mô tả cuối cùng của tính năng Upload/Xem ảnh R2 vào `spec/SPEC-loan-management.md`, đổi trạng thái `spec/SPEC-loan-documents.md` sang `Status: implemented`, cập nhật `docs/ARCHITECTURE.md` (liệt kê các file mới trong `src/features/loans/`) và cập nhật checkbox thực tế trong `tasks/todo.md`.

**Acceptance criteria:**
- [x] `spec/SPEC-loan-documents.md` được đánh dấu `Status: implemented`.
- [x] `spec/SPEC-loan-management.md` phản ánh đúng luồng 3 bước R2 và `documents[]`.
- [x] `docs/ARCHITECTURE.md` cập nhật đúng danh sách file mới trong `src/features/loans/`.

**Verification:**
- [x] Tests pass: `npm test -- --run`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Đọc lướt 3 file tài liệu đảm bảo không có tên endpoint/DTO lỗi thời.

**Dependencies:** Task 23

**Files likely touched:**
- `spec/SPEC-loan-documents.md`
- `spec/SPEC-loan-management.md`
- `docs/ARCHITECTURE.md`
- `tasks/todo.md`

**Estimated scope:** Small: 4 files

---

## Checkpoint 9: Final Verification (V3 Complete)
- [x] Toàn bộ test suite pass 100%: `npm test -- --run` (10/10 files, 28/28 tests)
- [x] Build production sạch không lỗi: `npm run build`
- [x] Đã chạy `impeccable detect` (`0` antipattern) và áp dụng chỉnh sửa tương phản badge, sàn chữ `12px`, focus ring
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (CORS, PUT, xem `viewUrl`, Lightbox & xóa đơn)
