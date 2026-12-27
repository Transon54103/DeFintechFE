# API Contract: Loan Contract PDF (`loan-contract-pdf`)

Tài liệu đặc tả REST API và cấu hình động cho chức năng tạo, xem và tải **Hợp đồng vay tiền dạng PDF** trên `DeFintechService`.

---

## 1. Luồng tổng thể

```text
[DEJob duyệt APPROVE]
    │
    ▼
Tạo bản ghi loan_contracts (pdf_status = PENDING)
    │
    ▼ (Hangfire Background Job: LoanContractPdfJob, auto-retry 3 lần)
QuestPDF render A4 tiếng Việt ──▶ SHA-256 ──▶ Upload Cloudflare R2 (contracts/{loanOrderId}/{contractCode}.pdf)
    │
    ▼
Cập nhật loan_contracts (pdf_status = READY)
    │
    ▼
[ReactJS FE] ── GET /api/loan/{id}/contract ──▶ Trả metadata + viewUrl (inline, 15p) + downloadUrl (attachment, 15p)
```

---

## 2. Endpoints

### 2.1. Lấy thông tin hợp đồng & link PDF — `GET /api/loan/{id}/contract`
- **Auth:** `Authorization: Bearer <accessToken>`
- **Permission:** `loan:read`
- **Path Param:** `id` (`long`) — ID đơn vay (`orderloan."Id"`).

#### Response `200 OK` (khi `pdfStatus = "READY"`)
```json
{
  "data": {
    "id": 1,
    "loanOrderId": 16,
    "contractCode": "HD-202612-000016",
    "fullName": "Nguyễn Văn A",
    "loanAmount": 10000000,
    "term": 12,
    "interestRate": 18.0,
    "templateVersion": "v1",
    "pdfStatus": "READY",
    "pdfFileSize": 48215,
    "pdfSha256": "a3f9c2...64_hex_chars",
    "generatedAt": "2026-12-26T06:45:00Z",
    "errorMessage": null,
    "viewUrl": "https://<account>.r2.cloudflarestorage.com/de-fintech-v1/contracts/16/HD-202612-000016.pdf?X-Amz-...&response-content-disposition=inline",
    "downloadUrl": "https://<account>.r2.cloudflarestorage.com/de-fintech-v1/contracts/16/HD-202612-000016.pdf?X-Amz-...&response-content-disposition=attachment...",
    "urlExpiresAt": "2026-12-26T07:00:00+00:00"
  },
  "statusCode": 200,
  "success": true,
  "message": "Lấy thông tin hợp đồng thành công"
}
```

#### Response `200 OK` (khi `pdfStatus = "PENDING"` / `"GENERATING"` / `"FAILED"`)
- `viewUrl`, `downloadUrl`, `urlExpiresAt` trả về `null`.
- Khi `pdfStatus = "FAILED"`, `errorMessage` chứa lý do lỗi để hiển thị hoặc hỗ trợ bấm tạo lại.

#### Mã lỗi
| HTTP | Khi nào xảy ra |
|---|---|
| `401` | Chưa đăng nhập / Access Token hết hạn |
| `403` | Thiếu quyền `loan:read` |
| `404` | Chưa có bản ghi hợp đồng cho đơn vay `id` |
| `500` | Lỗi hệ thống không mong muốn |

---

### 2.2. Tạo / Tạo lại file PDF hợp đồng thủ công — `POST /api/loan/{id}/contract/generate`
- **Auth:** `Authorization: Bearer <accessToken>`
- **Permission:** `loan:write`
- **Path Param:** `id` (`long`) — ID đơn vay (`orderloan."Id"`).
- **Request Body (tùy chọn — có thể để trống hoặc `{}`):**
```json
{
  "forceRegenerate": false
}
```
  - `forceRegenerate = false` (mặc định): Idempotent. Nếu PDF đã `READY` trên R2 thì trả lại luôn bản hiện có cùng `viewUrl`/`downloadUrl` mới mà không render lại. Nếu chưa có hoặc đang `FAILED`, tiến hành render & upload lên R2.
  - `forceRegenerate = true`: Ép render lại PDF mới (dùng khi Admin vừa cập nhật cấu hình `LoanContractConfig` và cần xuất lại hợp đồng).

#### Response `200 OK`
Cùng cấu trúc `ApiResponse<LoanContractResponseDto>` như `GET /api/loan/{id}/contract`.

#### Mã lỗi
| HTTP | Khi nào xảy ra |
|---|---|
| `400` | Đơn vay chưa được duyệt (`result != "APPROVE"`) |
| `401` | Chưa đăng nhập / Access Token hết hạn |
| `403` | Thiếu quyền `loan:write` |
| `404` | Không tìm thấy đơn vay `id` |
| `500` | Render PDF hoặc upload Cloudflare R2 thất bại (trạng thái DB tự chuyển sang `FAILED`) |

---

## 3. Cấu hình động trong `DeCheckSetting` (`PUT /api/settings/LoanContractConfig`)
- **Permission:** `settings:write`
- **SettingKey:** `LoanContractConfig`
- **SettingValue (JSON stringified):**
```json
{
  "LenderName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ TÀI CHÍNH DE FINTECH",
  "LenderTaxCode": "0109999999",
  "LenderAddress": "Tầng 10, Tòa nhà Fintech, Quận Cầu Giấy, Hà Nội",
  "LenderRepresentative": "Nguyễn Văn Đại Diện",
  "LenderRepresentativeTitle": "Giám đốc",
  "DefaultAnnualInterestRate": 18.0,
  "LatePenaltyRatePercent": 150.0,
  "TemplateVersion": "v1",
  "ContractCity": "Hà Nội"
}
```
- Khi cập nhật qua `PUT /api/settings/LoanContractConfig`, Backend tự kiểm tra JSON hợp lệ (`LenderName` bắt buộc, `0 <= DefaultAnnualInterestRate <= 100`, `TemplateVersion` bắt buộc), xóa `IMemoryCache` và lưu lịch sử vào `DeCheckSettingHistory` (không cần restart server).

