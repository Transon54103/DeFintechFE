# Tài liệu Đặc tả Giao diện Client — DeFintechService

Tài liệu này mô tả cấu trúc dữ liệu, luồng nghiệp vụ và thiết kế giao diện Client cho hệ thống **DeFintechService**, bao gồm:
1. **Thao tác Khoản vay (Loan Operations)**
2. **Quản lý & Chỉnh sửa Flow phê duyệt (`DeCheckFlow`)**
3. **Chỉnh sửa Thông số Check động cho từng Node (`DeCheckRuleConfig`)**
4. **Công cụ Tạo Ma trận Gói vay sinh JSON (`Loan Package JSON Generator`)**

---

## 1. Chuẩn Giao tiếp API & Enums

Mọi endpoint trong `LoanController` bọc kết quả trả về theo cấu trúc `ApiResponse` / `ApiResponse<T>`:

```json
{
  "statusCode": 200,
  "success": true,
  "message": "string | null",
  "data": "T | null"
}
```

### Bảng mã Trạng thái

| Enum | Giá trị | Ý nghĩa |
| :--- | :--- | :--- |
| **Status** | `0` (`Pending`) | Chờ xử lý |
| | `1` (`Processing`) | Đang xử lý |
| | `2` (`Finishing`) | Hoàn thành |
| **ApprovalResult** | `0` (`INIT`) | Khởi tạo |
| | `1` (`APPROVE`) | Phê duyệt |
| | `2` (`REJECT`) | Từ chối |
| | `3` (`CONTRACT_INT_FAIL`) | Khởi tạo hợp đồng thất bại |

---

## 2. Module 1: Thao tác Khoản vay (Loan Operations)

### 2.1. Danh sách API (`api/Loan`)

| Phương thức | Endpoint | Mô tả | Request / Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/Loan` | Lấy danh sách khoản vay | Response: `ApiResponse<IEnumerable<LoanOrderDto>>` |
| `GET` | `/api/Loan/{Id}` | Lấy chi tiết khoản vay | Response: `ApiResponse<LoanOrder>` |
| `POST` | `/api/Loan` | Tạo mới khoản vay | Body: `LoanOrderCreateDto` → `201 Created` |
| `PUT` | `/api/Loan/{id}` | *(Stub — chưa implement)* | — |
| `DELETE` | `/api/Loan/{id}` | *(Stub — chưa implement)* | — |

### 2.2. Cấu trúc DTO

**`LoanOrderCreateDto` (Request):**
```json
{
  "requestId": "REQ-20261212-001",
  "cicScore": 650,
  "fullName": "Nguyen Van A",
  "loanAmount": 50000000
}
```

**`LoanOrderDto` (Response List Item):**
```json
{
  "id": 1,
  "requestId": "REQ-20261212-001",
  "cicScore": 650,
  "fullName": "Nguyen Van A",
  "status": 2,
  "result": "APPROVE",
  "created_on": "2026-12-12T10:00:00Z",
  "updated_on": "2026-12-12T10:05:00Z"
}
```

### 2.3. Màn hình Khoản vay
- **Danh sách khoản vay:** Bảng hiển thị `Id`, `RequestId`, `FullName`, `CicScore`, `Status` (badge), `Result` (badge màu), `created_on`, `updated_on`; kèm bộ lọc theo `Status`, `Result` và ô tìm kiếm `RequestId` / `FullName`.
- **Tạo khoản vay:** Nút **"+ Tạo khoản vay"** mở Modal nhập `requestId`, `FullName`, `CICScore`, `LoanAmount`.
- **Chi tiết khoản vay:** Click vào dòng để mở Drawer/Modal hiển thị đầy đủ `LoanOrder` và lịch sử các bước check (`ResultSteps`).

---

## 3. Module 2: Chỉnh Flow & Thông số Check từng Node

### 3.1. Cơ chế hoạt động ở Backend (`DeCheckService.DeCheckV2`)

Hệ thống đọc 2 cấu hình từ bảng `DeCheckSetting`:
1. **`DeCheckFlow`**: Chuỗi JSON mảng `string[]` quy định danh sách và thứ tự thực thi các Node.
   ```json
   ["CheckScoreCIC", "CheckDeDup", "CheckMatrixLoanPackage"]
   ```
   - Backend chạy tuần tự từng Node trong mảng; nếu bất kỳ Node nào trả về `REJECT`, luồng dừng ngay lập tức.
2. **`DeCheckRuleConfig`**: Chuỗi JSON mảng `List<DeCheckRules>`, mỗi phần tử chứa `NodeName` và `Rules` (`Dictionary<string, string>`).
   ```json
   [
     {
       "NodeName": "CheckScoreCIC",
       "Rules": {
         "MinCICScore": "600"
       }
     },
     {
       "NodeName": "CheckDeDup",
       "Rules": {}
     },
     {
       "NodeName": "CheckMatrixLoanPackage",
       "Rules": {
         "LoanPackage": "{\"500_600,5000000_20000000\":\"3,6,12\",\"601_800,5000000_50000000\":\"6,12,24\"}"
       }
     }
   ]
   ```

```mermaid
flowchart LR
    A["LoanOrder"] --> B["Node 1: CheckScoreCIC"]
    B -->|APPROVE| C["Node 2: CheckDeDup"]
    B -->|REJECT| X["Dừng & Cập nhật REJECT"]
    C -->|APPROVE| D["Node 3: CheckMatrixLoanPackage"]
    C -->|REJECT| X
    D -->|APPROVE| E["Khởi tạo LoanContract"]
    D -->|REJECT| X
```

---

### 3.2. Tính năng Chỉnh sửa Flow (`DeCheckFlow`)

Client hiển thị danh sách các Node đang hoạt động theo đúng thứ tự thực thi (dạng Pipeline / Stepper dọc hoặc ngang) kèm nút **"Sửa Flow"**.

Khi bật chế độ **"Sửa Flow"**, người dùng có thể thực hiện các thao tác:

| Thao tác | Mô tả giao diện & Hành vi |
| :--- | :--- |
| **Thêm Node vào Flow** | Nút **"+ Thêm Node"** cho phép chọn Node từ danh sách các Node hệ thống đã cài đặt (`CheckScoreCIC`, `CheckDeDup`, `CheckMatrixLoanPackage`, ...) hoặc nhập `NodeName` mới khớp với `IDeCheckNode.NodeName` ở backend. Không cho thêm trùng `NodeName` đã có trong Flow. |
| **Sửa thứ tự Check** | Hỗ trợ kéo-thả (**Drag & Drop**) hoặc cặp nút **Lên (▲) / Xuống (▼)** ở từng Node để thay đổi vị trí thực thi. Số thứ tự bước (`Bước 1`, `Bước 2`, ...) cập nhật tức thì. |
| **Xóa Node khỏi Flow** | Nút **Xóa (🗑)** trên mỗi Node kèm popup xác nhận. Khi xóa khỏi `DeCheckFlow`, Node sẽ không chạy trong luồng duyệt nữa (nên giữ lại cấu hình `Rules` tương ứng trong `DeCheckRuleConfig` để tránh mất dữ liệu nếu bật lại sau này). |
| **Lưu / Hủy Flow** | Nút **"Lưu Flow"** serialize danh sách `NodeName` thành `string[]` JSON gửi lên API Setting; nút **"Hủy"** khôi phục lại trạng thái ban đầu. |

---

### 3.3. Tính năng Chỉnh sửa Thông số Check từng Node (`DeCheckRuleConfig`)

Khi người dùng chọn 1 Node (từ danh sách Flow hoặc tab cấu hình Node) và bấm **"Sửa chỉ số"**, giao diện mở bảng quản lý cặp **Key – Value động** (`Dictionary<string, string>`).

#### Cơ chế Key – Value động (Dynamic Rules Editor)
Vì backend nhận `Dictionary<string, string> rules` cho mỗi `IDeCheckNode`, giao diện cần cho phép:
- **Thêm chỉ số mới (`+ Thêm chỉ số`):** Người dùng nhập `Rule Key` (tên tham số mà code backend sẽ gọi `rules["RuleKey"]` để parse) và `Rule Value` (giá trị dạng chuỗi).
- **Sửa giá trị (`Rule Value`):** Chỉnh sửa trực tiếp giá trị của các chỉ số hiện có (hỗ trợ ô text ngắn cho số/chuỗi đơn và ô textarea/JSON viewer cho chuỗi dài như `LoanPackage`).
- **Xóa chỉ số:** Xóa các chỉ số không còn sử dụng (có cảnh báo nếu là chỉ số bắt buộc của Node hiện tại).

#### Bảng tham số chuẩn theo từng Node hiện có trong Backend

| `NodeName` | `Rule Key` | Kiểu Backend Parse | Ví dụ `Rule Value` | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `CheckScoreCIC` | `MinCICScore` | `int.Parse(rules["MinCICScore"])` | `"600"` | Bắt buộc. `CICScore < MinCICScore` → `REJECT`. |
| `CheckDeDup` | *(Chưa dùng key)* | — | — | Có thể thêm key mới sau này (vd `DedupDays`) mà không cần sửa UI. |
| `CheckMatrixLoanPackage` | `LoanPackage` | `JsonSerializer.Deserialize<Dictionary<string, string>>(rules["LoanPackage"])` | `"{\"500_600,5000000_20000000\":\"3,6,12\"}"` | Bắt buộc. Nhận chuỗi JSON từ công cụ **Tạo Ma trận Gói vay** ở mục 3.4. |

#### Quy tắc Validate trên Client trước khi Lưu `DeCheckRuleConfig`
1. `Rule Key` không được để trống, tự động trim khoảng trắng, không được trùng nhau trong cùng 1 Node.
2. Nếu `NodeName == "CheckScoreCIC"` và có key `MinCICScore`: kiểm tra `Rule Value` là số nguyên hợp lệ.
3. Nếu `NodeName == "CheckMatrixLoanPackage"` và có key `LoanPackage`: kiểm tra `Rule Value` parse được thành JSON Object (`Dictionary<string, string>`) và mỗi key tuân thủ đúng định dạng `{SFrom}_{STo},{AFrom}_{ATo}` để tránh lỗi `FormatException` ở backend.

---

### 3.4. Công cụ Tạo Ma trận Gói vay (`Loan Package JSON Generator`)

Đây là tiện ích tích hợp ngay trên Client (có thể đặt thành 1 Tab/Modal riêng hoặc nút **"Tạo JSON gói vay"** ngay cạnh ô nhập `LoanPackage`), giúp người vận hành tạo chuỗi JSON ma trận gói vay chuẩn xác rồi **Copy** dán vào tính năng sửa chỉ số.

#### Quy tắc định dạng của Backend (`Helper/LoanPackageParser.cs`)
Hàm `LoanPackageChecker.ParseRules` đọc từng cặp Key – Value của `Dictionary<string, string>` theo đúng cấu trúc:
- **Key:** `"{SFrom}_{STo},{AFrom}_{ATo}"`
  - `SFrom`, `STo`: Khoảng điểm CIC (`decimal`, từ `SFrom` đến `STo`, bao gồm 2 đầu mút).
  - `AFrom`, `ATo`: Khoảng số tiền vay (`decimal`, từ `AFrom` đến `ATo`, bao gồm 2 đầu mút).
- **Value:** `"{Term1},{Term2},..."`
  - Danh sách các kỳ hạn hợp lệ tính theo tháng (`int`), phân cách bằng dấu phẩy `,`.

> [!NOTE]
> **Các mã kết quả trả về từ `CheckLoanPackage`:**
> - `RJ_PACKAGE_SCORE`: Điểm CIC không khớp khoảng `[SFrom, STo]` nào.
> - `RJ_PACKAGE_AMOUNT`: Điểm CIC khớp nhưng số tiền vay không khớp `[AFrom, ATo]`.
> - `RJ_PACKAGE_TERM`: Điểm và tiền đều khớp nhưng kỳ hạn không nằm trong danh sách `Terms`.
> - `PASS`: Đạt điều kiện gói vay.

#### Thiết kế Giao diện Công cụ Tạo Gói vay
1. **Bảng nhập liệu các dòng gói vay (Editable Table):**
   Mỗi dòng đại diện cho 1 gói vay với các cột:
   - **Điểm CIC từ (`SFrom`)** — Input số (vd: `500`)
   - **Điểm CIC đến (`STo`)** — Input số (vd: `600`)
   - **Số tiền vay từ (`AFrom`)** — Input tiền VNĐ (vd: `5000000`)
   - **Số tiền vay đến (`ATo`)** — Input tiền VNĐ (vd: `20000000`)
   - **Kỳ hạn cho phép (`Terms`)** — Multi-select / Tag input các số tháng (vd: `3`, `6`, `12`)
   - **Thao tác:** Nhân bản dòng / Xóa dòng.
   - Nút **"+ Thêm gói vay"** để thêm dòng mới.

2. **Tính năng Import ngược (Khuyến nghị):**
   - Nút **"Nhập từ JSON cũ"**: Cho phép dán chuỗi JSON `LoanPackage` hiện tại vào, Client tự tách thành các dòng trên bảng để người dùng dễ sửa/thêm gói mới mà không phải gõ lại từ đầu.

3. **Validate dữ liệu trước khi sinh JSON:**
   - Bắt buộc nhập đủ 5 trường trên mỗi dòng.
   - `SFrom <= STo` và `AFrom <= ATo`.
   - `Terms` có ít nhất 1 giá trị nguyên dương (`> 0`), tự động loại bỏ trùng lặp và sắp xếp tăng dần.
   - Cảnh báo nếu có 2 dòng trùng cặp Key `{SFrom}_{STo},{AFrom}_{ATo}` (tránh ghi đè key trong `Dictionary`).

4. **Vùng xem trước & Copy JSON Output:**
   - Tự động cập nhật chuỗi JSON escaped theo thời gian thực khi bảng thay đổi và cung cấp nút **"Copy JSON"** trả về đúng định dạng chuỗi chuẩn:
     ```text
     {\"500_600,5000000_20000000\":\"3,6,12\",\"601_800,5000000_50000000\":\"6,12,24\"}
     ```
   - Quy tắc sinh chuỗi ở Client: Serialize object ma trận thành JSON minify (`JSON.stringify(matrix)`), sau đó escape dấu ngoặc kép `"` thành `\"` để ra đúng chuỗi trên cho người dùng copy và dán vào trường `LoanPackage` ở tính năng **Sửa chỉ số**.
   - *(Lưu ý khi gửi lên API)*: Đảm bảo Client không bị double-escape (`\\\"`) khi đóng gói chuỗi này vào JSON payload của `DeCheckRuleConfig` (chỉ lưu đúng giá trị JSON bên trong `Rules["LoanPackage"]` sao cho khi backend deserialize `DeCheckRuleConfig` sẽ lấy được JSON hợp lệ cho `LoanPackageChecker`).

---

## 4. Tóm tắt Luồng Thao tác Người dùng (User Flow)

```mermaid
flowchart TD
    Start["Mở màn hình Cấu hình DE Check"] --> Tab1["Tab 1: Flow Phê duyệt"]
    Start --> Tab2["Tab 2: Chỉ số từng Node"]
    Start --> Tab3["Tab 3: Tạo JSON Gói vay"]

    Tab1 --> F1["Bấm 'Sửa Flow'"]
    F1 --> F2["Thêm Node / Kéo-thả đổi thứ tự / Xóa Node"]
    F2 --> F3["Lưu DeCheckFlow"]

    Tab3 --> G1["Nhập bảng SFrom, STo, AFrom, ATo, Terms"]
    G1 --> G2["Validate & Sinh chuỗi JSON"]
    G2 --> G3["Bấm 'Copy JSON'"]
    G3 -.->|"Dán vào key LoanPackage"| R2

    Tab2 --> R1["Chọn Node cần chỉnh"]
    R1 --> R2["Thêm / Sửa / Xóa cặp Key - Value"]
    R2 --> R3["Validate & Lưu DeCheckRuleConfig"]
```
