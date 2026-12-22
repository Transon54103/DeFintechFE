# Frontend Spec: Upload Ảnh Hồ Sơ Vay (Cloudflare R2)

Tài liệu hướng dẫn đội ngũ **Frontend** tích hợp luồng upload **3 ảnh bắt buộc** (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`) khi tạo và xem hồ sơ vay trên `DeFintechService`.

---

## 1. Kiến trúc luồng xử lý (3 bước)

```text
[Frontend] ──(1) POST /api/loan/upload-urls──▶ [Backend .NET] (ký Presigned PUT URL, 10 phút)
[Frontend] ──(2) PUT <uploadUrl> (binary)────▶ [Cloudflare R2] (đẩy thẳng file lên Private Bucket)
[Frontend] ──(3) POST /api/loan (3 keys)─────▶ [Backend .NET] (xác minh file trên R2 & tạo đơn)
```

> **Lưu ý quan trọng:**
> - Ảnh được lưu trong **Private Bucket**, không có link public vĩnh viễn.
> - Khi gọi `POST /api/loan`, **bắt buộc phải gửi đủ cả 3 loại ảnh**: `SELFIE`, `CCCD_FRONT`, `CCCD_BACK`. Nếu thiếu 1 ảnh, Backend trả `400 Bad Request`.

---

## 2. Quy tắc Validate trên UI (Trước khi gọi API)

| Ràng buộc | Giá trị cho phép |
|---|---|
| **`docType`** | `SELFIE`, `CCCD_FRONT`, `CCCD_BACK` (mỗi loại đúng 1 ảnh, không trùng) |
| **`contentType`** | `image/jpeg`, `image/png`, `image/webp` |
| **`fileSize`** | `1 byte` đến `5 MB` (`5_242_880` bytes) |

---

## 3. Chi tiết từng bước tích hợp

### Bước 1: Xin Presigned Upload URL (`POST /api/loan/upload-urls`)
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Permission yêu cầu:** `loan:write`
- **Request Body:**
```json
{
  "files": [
    { "docType": "SELFIE", "contentType": "image/jpeg", "fileSize": 245120 },
    { "docType": "CCCD_FRONT", "contentType": "image/png", "fileSize": 512000 },
    { "docType": "CCCD_BACK", "contentType": "image/webp", "fileSize": 398400 }
  ]
}
```
- **Response `200 OK`:**
```json
{
  "data": [
    {
      "docType": "SELFIE",
      "objectKey": "temp/2026/12/a1b2c3d4...-selfie.jpg",
      "uploadUrl": "https://fa47f507f48f7ea97783b2d6086eb5f9.r2.cloudflarestorage.com/de-fintech-v1/temp/...",
      "expiresAt": "2026-12-22T17:10:00+00:00"
    }
  ],
  "statusCode": 200,
  "success": true,
  "message": "Tạo upload URL thành công"
}
```

---

### Bước 2: Đẩy file ảnh thẳng lên Cloudflare R2 (`PUT <uploadUrl>`)
- **Method:** `PUT` tới từng `uploadUrl` nhận được ở Bước 1 (có thể chạy song song bằng `Promise.all`).
- **Body:** File nhị phân gốc (`File` / `Blob`), **không bọc `FormData`**.
- **CẢNH BÁO QUAN TRỌNG:**
  1. **KHÔNG gửi header `Authorization: Bearer ...`** lên R2 (nếu dùng Axios instance chung có interceptor tự gắn Bearer token, hãy dùng `fetch` thuần hoặc `axios.create()` riêng cho R2 — nếu không R2 sẽ trả `403 SignatureDoesNotMatch` / `400`).
  2. Header **`Content-Type`** khi `PUT` lên R2 **phải khớp 100%** với `contentType` đã khai báo ở Bước 1.
- **Kết quả mong đợi:** HTTP `200 OK` từ R2.

---

### Bước 3: Gửi form tạo hồ sơ vay (`POST /api/loan`)
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Permission yêu cầu:** `loan:write`
- **Request Body:**
```json
{
  "requestId": "REQ-2026-001",
  "cicScore": 720,
  "fullName": "Nguyễn Văn A",
  "loanAmount": 5000000,
  "term": 9,
  "documents": [
    {
      "docType": "SELFIE",
      "objectKey": "temp/2026/12/a1b2c3d4...-selfie.jpg",
      "contentType": "image/jpeg",
      "fileSize": 245120
    },
    {
      "docType": "CCCD_FRONT",
      "objectKey": "temp/2026/12/e5f6g7h8...-cccd_front.png",
      "contentType": "image/png",
      "fileSize": 512000
    },
    {
      "docType": "CCCD_BACK",
      "objectKey": "temp/2026/12/i9j0k1l2...-cccd_back.webp",
      "contentType": "image/webp",
      "fileSize": 398400
    }
  ]
}
```
- **Response `201 Created`:** `{ "statusCode": 201, "success": true, "message": "Thành công thêm khoản vay mã 16" }`
- **Lỗi `400 Bad Request`:** Khi thiếu bất kỳ ảnh nào trong 3 ảnh, sai định dạng, hoặc Frontend quên chạy Bước 2 (chưa upload file lên R2).

---

## 4. Hiển thị ảnh khi xem chi tiết đơn (`GET /api/loan/{id}`)

- **Permission yêu cầu:** `loan:read`
- Trong `data` trả về có mảng `documents`:
```json
{
  "id": 16,
  "requestId": "REQ-2026-001",
  "cicScore": 720,
  "fullName": "Nguyễn Văn A",
  "loanAmount": 5000000,
  "term": 9,
  "status": 0,
  "result": "",
  "documents": [
    {
      "docType": "SELFIE",
      "viewUrl": "https://fa47f507f48f7ea97783b2d6086eb5f9.r2.cloudflarestorage.com/de-fintech-v1/loans/16/selfie.jpg?X-Amz-...",
      "contentType": "image/jpeg",
      "fileSize": 245120
    }
  ]
}
```
- `viewUrl` là link tạm thời **có hiệu lực 15 phút**, Frontend gắn thẳng vào `<img src={doc.viewUrl} />`. Nếu người dùng mở trang quá 15 phút bị lỗi load ảnh, gọi lại `GET /api/loan/{id}` để lấy link mới.
- **Lưu ý:** `GET /api/loan` (danh sách) không sinh `viewUrl` để tối ưu hiệu năng; chỉ `GET /api/loan/{id}` (chi tiết) mới trả kèm `documents`.

---

## 5. Code TypeScript mẫu cho Frontend

```typescript
export type LoanDocType = 'SELFIE' | 'CCCD_FRONT' | 'CCCD_BACK';

export interface SelectedLoanFiles {
  SELFIE: File;
  CCCD_FRONT: File;
  CCCD_BACK: File;
}

export async function createLoanWithDocuments(
  apiBaseUrl: string,
  accessToken: string,
  form: { requestId: string; cicScore: number; fullName: string; loanAmount: number; term: number },
  files: SelectedLoanFiles
) {
  const entries = (Object.entries(files) as [LoanDocType, File][]).map(([docType, file]) => ({
    docType,
    file,
    contentType: file.type,
    fileSize: file.size,
  }));

  // Bước 1: Xin Presigned PUT URLs
  const presignRes = await fetch(`${apiBaseUrl}/api/loan/upload-urls`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      files: entries.map(({ docType, contentType, fileSize }) => ({ docType, contentType, fileSize })),
    }),
  });
  const presignJson = await presignRes.json();
  if (!presignRes.ok || !presignJson.success) {
    throw new Error(presignJson.message || 'Không lấy được link upload');
  }

  const uploadItems: Array<{ docType: LoanDocType; objectKey: string; uploadUrl: string }> = presignJson.data;

  // Bước 2: Upload thẳng lên R2 (dùng fetch thuần, KHÔNG gửi Authorization header)
  await Promise.all(
    uploadItems.map(async (item) => {
      const target = entries.find((e) => e.docType === item.docType)!;
      const r2Res = await fetch(item.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': target.contentType },
        body: target.file,
      });
      if (!r2Res.ok) {
        throw new Error(`Upload ảnh ${item.docType} lên R2 thất bại (${r2Res.status})`);
      }
    })
  );

  // Bước 3: Tạo hồ sơ vay kèm 3 objectKey
  const createRes = await fetch(`${apiBaseUrl}/api/loan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      ...form,
      documents: uploadItems.map((item) => {
        const target = entries.find((e) => e.docType === item.docType)!;
        return {
          docType: item.docType,
          objectKey: item.objectKey,
          contentType: target.contentType,
          fileSize: target.fileSize,
        };
      }),
    }),
  });

  const createJson = await createRes.json();
  if (!createRes.ok || !createJson.success) {
    throw new Error(createJson.message || 'Tạo hồ sơ vay thất bại');
  }
  return createJson;
}
```

