# Frontend Mini-Guide: Cập nhật Phân Trang Chung (`GET /api/loan` & `GET /api/users`)

Tài liệu ngắn hướng dẫn đội ngũ **Frontend** cập nhật sau khi Backend gom phân trang về chuẩn chung `PaginationRequest` / `PaginationResponse<T>`.

---

## 1. Tóm tắt thay đổi (Breaking Change cho `/api/loan`)

| Endpoint | Trước | Sau |
|---|---|---|
| `GET /api/loan` | Trả `data: LoanOrder[]` | **Đổi sang** `GET /api/loan?pageNumber=1&pageSize=20` → trả `data: PaginationResponse<LoanOrder>` (sắp xếp mới nhất trước: `Id DESC`) |
| `GET /api/users` | Đã phân trang (`data`, `totalRecords`, `pageNumber`, `pageSize`) | **Bổ sung thêm** trường `totalPages` |
| `GET /api/roles` | `data: RoleDetail[]` | Không đổi |
| `GET /api/settings` | `data: DeCheckSetting[]` | Không đổi |

### Query Params chuẩn
- `pageNumber`: mặc định `1` (nếu gửi `< 1` BE tự ép về `1`).
- `pageSize`: mặc định `20`, tối đa `100` (nếu gửi `< 1` về `20`, `> 100` về `100`).

---

## 2. TypeScript Interfaces

```typescript
export interface PaginationRequest {
  pageNumber?: number; // mặc định 1
  pageSize?: number;   // mặc định 20, tối đa 100
}

export interface PaginationResponse<T> {
  data: T[];
  totalRecords: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}
```

---

## 3. Sample Response (`GET /api/loan?pageNumber=1&pageSize=20`)

```json
{
  "data": {
    "data": [
      {
        "id": 15,
        "requestId": "REQ-2026-001",
        "cicScore": 680,
        "fullName": "Nguyen Van A",
        "loanAmount": 5000000,
        "term": 9,
        "status": 2,
        "result": "APPROVE",
        "resultSteps": "...",
        "resultCode": 1,
        "created_on": "2026-12-16T14:30:00Z",
        "updated_on": "2026-12-16T14:31:00Z"
      }
    ],
    "totalRecords": 45,
    "pageNumber": 1,
    "pageSize": 20,
    "totalPages": 3
  },
  "statusCode": 200,
  "success": true,
  "message": null
}
```

---

## 4. Checklist sửa nhanh ở Frontend (ReactJS)

1. **Đổi cách lấy mảng đơn vay:**
   ```ts
   // Trước:
   const loans = res.data.data;

   // Sau:
   const { data: loans, totalRecords, pageNumber, pageSize, totalPages } = res.data.data;
   ```
2. **Truyền query params khi gọi API:**
   ```ts
   export async function getLoansPaged(pageNumber = 1, pageSize = 20) {
     const res = await api.get<ApiResponse<PaginationResponse<LoanOrder>>>('/api/loan', {
       params: { pageNumber, pageSize },
     });
     return res.data.data;
   }
   ```
3. **Nút phân trang:** Dùng trực tiếp `totalPages` trả về từ BE thay vì tự tính `Math.ceil(totalRecords / pageSize)`. Disable nút `Trước` khi `pageNumber <= 1`, disable nút `Sau` khi `pageNumber >= totalPages`.
4. **Sau khi tạo/xóa đơn vay:** Gọi lại `getLoansPaged(1, pageSize)` (khi tạo mới, vì BE sắp xếp `Id DESC` nên đơn mới nằm ở trang 1).

