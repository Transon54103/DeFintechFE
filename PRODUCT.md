# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Chuyên viên Quản trị Rủi ro & Vận hành Tín dụng (Credit Risk / Credit Operations — VietCredit):** Cấu hình thứ tự luồng xét duyệt (`DeCheckFlow`), điều chỉnh các ngưỡng chỉ số và ma trận điều kiện (`DeCheckRuleConfig`), theo dõi danh sách khoản vay và đối chiếu kết quả thực thi từng bước (`ResultSteps`).
- **Kỹ thuật / BA / QA nội bộ:** Kiểm thử hành vi của động cơ phê duyệt (`DeCheckService.DeCheckV2`), xác minh dữ liệu đầu vào/đầu ra qua chế độ mô phỏng cục bộ hoặc kết nối trực tiếp tới Backend API trước và sau khi mở rộng thêm Node kiểm tra mới.

## Product Purpose

Cung cấp bàn điều khiển Backoffice / Admin nội bộ cho hệ thống **DeFintechService** (Credit Decision Engine), giúp đội ngũ vận hành tín dụng và kỹ thuật làm chủ quy trình xét duyệt khoản vay tự động mà không cần can thiệp sửa mã nguồn hay triển khai lại giao diện mỗi khi thay đổi quy tắc nghiệp vụ.

Thành công của sản phẩm được đo bằng khả năng:
- Thay đổi thứ tự Node phê duyệt, thêm/bớt tham số cấu hình và sinh chuỗi JSON ma trận đa chiều chính xác, không gây lỗi định dạng (`FormatException` hay lỗi double-escape `\\\"`) ở Backend.
- Tra cứu, khởi tạo thử và truy vết minh bạch lý do phê duyệt (`APPROVE`), từ chối (`REJECT`) hoặc lỗi khởi tạo hợp đồng (`CONTRACT_INT_FAIL`) đến từng bước Node.

## Positioning

Khác với các trang quản trị cấu hình cố định theo từng biểu mẫu cứng (hardcoded form fields cho điểm CIC, số tiền hay kỳ hạn), Client **DeFintechService** vận hành theo kiến trúc **100% cấu hình động (schema-agnostic rule & matrix authoring)**:
- Bất kỳ `IDeCheckNode` mới nào đăng ký ở Backend đều có thể đưa ngay vào `DeCheckFlow` từ giao diện.
- Mọi chỉ số trong `Dictionary<string, string>` đều có thể chuyển đổi linh hoạt giữa giá trị đơn và ma trận đa chiều (`Từ_Đến` hoặc giá trị phân hạng như `A1`, `B1`, mã gói...) mà không cần sửa code Frontend.

## Operating Context

- Công cụ Backoffice / Admin nội bộ của VietCredit, sử dụng chủ yếu trên trình duyệt máy tính để bàn (Desktop) trong ca làm việc vận hành tín dụng và kiểm thử kỹ thuật, đồng thời hỗ trợ hiển thị đáp ứng (responsive) để tra cứu nhanh trên tablet hoặc điện thoại khi cần.
- Tương tác trực tiếp với dịch vụ Backend `.NET` (`DeFintechService` — `LoanController`, `DeCheckService.DeCheckV2`, `DeCheckSetting`) hoặc chạy độc lập qua bộ mô phỏng `DeCheckV2` cục bộ tích hợp sẵn trên trình duyệt.

## Capabilities and Constraints

- **Quản lý & Thao tác Khoản vay (`/api/Loan`):**
  - Danh sách khoản vay (`GET /api/Loan`), lọc theo `Status` (`0: Pending`, `1: Processing`, `2: Finishing`), `ApprovalResult` (`0: INIT`, `1: APPROVE`, `2: REJECT`, `3: CONTRACT_INT_FAIL`) và tìm kiếm theo `RequestId`, `FullName`, `Id`.
  - Tạo mới khoản vay (`POST /api/Loan` với `LoanOrderCreateDto`: `requestId`, `cicScore`, `fullName`, `loanAmount`).
  - Xem chi tiết hồ sơ (`GET /api/Loan/{Id}`) kèm lịch sử thực thi tuần tự `ResultSteps`.
  - `PUT /api/Loan/{id}` và `DELETE /api/Loan/{id}` hiện là stub ở Backend (chưa triển khai).
- **Quản lý Luồng Phê duyệt (`DeCheckSetting.DeCheckFlow`):**
  - Chuỗi JSON mảng `string[]` quy định danh sách và thứ tự chạy tuần tự các `IDeCheckNode`; bất kỳ Node nào trả về `REJECT` sẽ dừng luồng ngay lập tức, tất cả `APPROVE` sẽ chuyển sang khởi tạo `LoanContract`.
  - Hỗ trợ thêm Node (từ danh mục cài sẵn hoặc nhập `NodeName` mới, không trùng lặp), kéo-thả / đổi thứ tự bước, và gỡ Node khỏi Flow mà vẫn bảo toàn dữ liệu `Rules` của Node đó trong `DeCheckRuleConfig`.
- **Quản lý Chỉ số Động & Ma trận (`DeCheckSetting.DeCheckRuleConfig`):**
  - Chuỗi JSON mảng `List<DeCheckRules>` (`NodeName` + `Rules: Dictionary<string, string>`).
  - Hỗ trợ thêm/sửa/xóa cặp `Rule Key` – `Rule Value` động cho mọi Node, cảnh báo khi xóa tham số bắt buộc (`CheckScoreCIC.MinCICScore`, `CheckMatrixLoanPackage.LoanPackage`), kiểm tra kiểu dữ liệu hợp lệ và chống double-escape khi đóng gói JSON payload.
  - Công cụ tạo Matrix JSON không khóa cứng tên chiều hay đơn vị: cho phép thêm/bớt số cột điều kiện tùy ý (`Từ_Đến` hoặc `Giá trị` đơn), nhập danh sách `Options` trả về, nhập ngược từ chuỗi JSON có sẵn, xuất chuỗi JSON escaped hoặc gán trực tiếp vào bất kỳ `NodeName.RuleKey` nào.
- **Chuẩn giao tiếp API bắt buộc:** Mọi phản hồi từ `LoanController` tuân thủ cấu trúc bọc `ApiResponse<T>` (`statusCode`, `success`, `message`, `data`).
- **Các quyết định mở (chưa chốt):**
  - Cơ chế xác thực người dùng (SSO / phân quyền Role), quy trình phê duyệt cấu hình 2 lớp (Maker–Checker) và lưu vết lịch sử phiên bản cấu hình (`Audit Log`) sẽ được quyết định ở các giai đoạn mở rộng tiếp theo.
  - Đường dẫn endpoint chính thức ở Backend để đọc/ghi trực tiếp bảng `DeCheckSetting` trên môi trường Production cần đồng bộ khi Backend hoàn thiện API Setting.

## Brand Commitments

- Thương hiệu chủ quản: **VietCredit**.
- Tài sản nhận diện chính thức trong kho mã: `logo/logo_vietcredit.jpg` (đồng bộ tại `public/logo_vietcredit.jpg`).
- Ngôn ngữ giao diện: Tiếng Việt chuẩn nghiệp vụ tài chính – tín dụng, giữ nguyên các định danh kỹ thuật Backend (`RequestId`, `DeCheckFlow`, `DeCheckRuleConfig`, `NodeName`, mã `Status` / `ApprovalResult`) ở các vị trí đối chiếu với API.

## Evidence on Hand

- Đặc tả nghiệp vụ và hợp đồng API Client: `client-ui-spec.md`.
- Logo thương hiệu VietCredit: `logo/logo_vietcredit.jpg`.
- Ứng dụng Web Client hiện hữu (React + TypeScript + Vite) kèm dữ liệu mẫu mô phỏng luồng `DeCheckV2` trong `src/services/deFintechApi.ts` và bộ xử lý ma trận động trong `src/services/matrixEngine.ts`.
- Không tự bịa đặt số liệu thống kê kinh doanh thực tế, cam kết lãi suất thương mại hay thông tin khách hàng thật ngoài dữ liệu kiểm thử.

## Product Principles

1. **Mở rộng không cần sửa UI (Zero-UI-Change Extensibility):** Mọi Node kiểm tra mới hoặc cấu hình ma trận mới phát sinh ở Backend đều phải cấu hình được ngay trên giao diện hiện có thông qua cơ chế `NodeName` mở, `Dictionary<string, string>` động và bộ tạo Matrix không khóa cứng định nghĩa.
2. **An toàn hợp đồng dữ liệu với Backend (Strict Wire Fidelity):** Mọi chuỗi JSON sinh ra từ Client (`DeCheckFlow`, `DeCheckRuleConfig`, các giá trị Matrix JSON) phải được kiểm tra hợp lệ trước khi lưu và đảm bảo tuyệt đối không lỗi cú pháp hoặc double-escape khi Backend `.NET` deserialize.
3. **Minh bạch quyết định tín dụng (Decision Traceability):** Người vận hành và QA luôn nhìn thấy rõ luồng Node nào đang kích hoạt và từng hồ sơ vay đã đi qua những bước nào, dừng ở đâu, với bộ tham số nào.
4. **Bảo toàn cấu hình vận hành (Safe Configuration Editing):** Gỡ một Node khỏi luồng chạy không làm mất bộ chỉ số `Rules` đã cấu hình của Node đó; chuyển đổi qua lại giữa các Node khi chưa lưu luôn có cảnh báo bảo vệ dữ liệu.
