# Plan V3: Upload & Xem Ảnh Hồ Sơ Vay trên Cloudflare R2 (`loan-documents`)

- Ngày tạo: `2026-12-23`
- Todo: [tasks/todo/2026-12-23-v3-r2-kyc-upload.md](../todo/2026-12-23-v3-r2-kyc-upload.md)
- Index: [tasks/plan.md](../plan.md)

Source spec: [spec/SPEC-loan-documents.md](../spec/SPEC-loan-documents.md)
API guide: [docs/loan_documents_file/FRONTEND-GUIDE.md](../docs/loan_documents_file/FRONTEND-GUIDE.md)

### V3 Architecture Decisions
1. **Eager Upload (tải ngầm ngay khi chọn ảnh) qua Presigned URL trực tiếp R2:** ngay khi chọn/thả từng ảnh (`SELFIE`, `CCCD_FRONT`, `CCCD_BACK`), chạy độc lập `POST /api/loan/upload-urls` → `PUT <uploadUrl>` bằng `XMLHttpRequest` thuần (**không** gắn `Authorization`, **không** bọc `FormData`, khớp tuyệt đối `Content-Type`, có tiến trình `%`, `AbortController` và sequence guard riêng từng ô). Bấm **Gửi đơn vay** khi 3 ảnh đã xong sẽ gọi ngay `POST /api/loan` kèm 3 `documents`. *(Khuyến nghị bật Lifecycle Rule tự xóa `temp/` sau 24h trên R2.)*
2. **Giữ `objectKey` khi retry một phần:** Nếu 1 ảnh upload lỗi hoặc Bước 3 (`POST /api/loan`) trả `400` (ví dụ trùng `requestId`), giữ nguyên các `objectKey` đã upload thành công để người dùng không phải đẩy lại cả 3 ảnh (chỉ xóa khi đổi file mới hoặc đóng/reset modal).
3. **Zero new dependencies:** Tự viết `uploadFileToR2`, `KycUploadSection`, `KycDocumentViewer` và Lightbox dựa trên token CSS Light/Dark + `useEscapeKey` / `useBodyScrollLock` sẵn có.
4. **An toàn `viewUrl` tạm thời (`15 phút`):** Đặt `staleTime: 60_000` cho `detailQuery` trong `LoanOperations.tsx`, cung cấp nút **Làm mới liên kết ảnh** gọi `refetch()` khi `<img>` tải lỗi.
5. **Tách lớp `Escape` Lightbox vs Drawer:** Khi Lightbox đang mở trong Drawer, nhấn `Escape` chỉ đóng Lightbox (giữ nguyên Drawer phía sau).

### V3 Dependency Graph

```text
Task 19: Types (api.ts) + loanDocuments.ts + loanApi.presignUploadUrls + tests/loanDocuments.test.ts
  │
  ├──► Task 20: KycUploadSection.tsx (3 slots, drag/drop, preview, progress %, retry) + CSS
  │      └──► Task 21: Wire 3-step R2 upload into LoanOperations Create Modal
  │
  └──► Task 22: KycDocumentViewer.tsx (3 thumbnails, expired retry, Lightbox + rotate) + CSS
         └──► Task 23: Wire KycDocumentViewer into Loan Detail Drawer (staleTime: 60_000, nested Escape)
                └──► Task 24: Fold SPEC-loan-documents.md into SPEC-loan-management.md & sync docs
```

### Phase 8: V3 Foundation & Upload Flow
- [x] Task 19: Mở rộng DTO `src/types/api.ts`, thêm `loanApi.presignUploadUrls`, tạo `src/features/loans/loanDocuments.ts` & unit test `tests/loanDocuments.test.ts`
- [x] Task 20: Xây dựng `KycUploadSection.tsx` (3 ô `SELFIE` / `CCCD_FRONT` / `CCCD_BACK`, kéo-thả, preview tự `revokeObjectURL`, tiến trình `%`, nút thử lại) & CSS Light/Dark
- [x] Task 21: Tích hợp luồng upload 3 bước vào Create Loan Modal trong `LoanOperations.tsx` (giữ `objectKey` khi retry một phần, sửa nhãn `request_Id` → `requestId`)

### Checkpoint 8: V3 Upload Flow
- [x] Unit test (`tests/loanDocuments.test.ts` + toàn bộ suite cũ) pass 100% và `npm run build` sạch
- [x] Mã nguồn đảm bảo đúng thứ tự `POST /api/loan/upload-urls`, `PUT <uploadUrl>` không có `Authorization`, và `POST /api/loan` đủ 3 `documents`

### Phase 9: V3 Document Viewer & Spec Closure
- [x] Task 22: Xây dựng `KycDocumentViewer.tsx` (lưới 3 ảnh, empty state hồ sơ cũ, nút làm mới `viewUrl` hết hạn, Lightbox phóng to + xoay 90°) & CSS Light/Dark
- [x] Task 23: Gắn `KycDocumentViewer` vào Loan Detail Drawer trong `LoanOperations.tsx` (`staleTime: 60_000`, `Escape` đóng đúng Lightbox trước Drawer)
- [x] Task 24: Gộp kết quả vào `spec/SPEC-loan-management.md`, đánh `Status: implemented` cho `spec/SPEC-loan-documents.md` và cập nhật `docs/ARCHITECTURE.md`

### Checkpoint 9: V3 Complete
- [x] Toàn bộ test suite (`npm test -- --run`: 10/10 files, 28/28 tests) và `npm run build` pass 100%
- [x] Review `impeccable detect` trả về `0` cảnh báo; đã sửa độ tương phản badge `Đã tải lên R2` (`#047857`, `5.48:1`), nâng sàn cỡ chữ `12px`, và bổ sung `:focus-visible` ring xanh lam
- [ ] Smoke test E2E cùng `.NET 8 Backend` & Cloudflare R2 thật (CORS, PUT, xem `viewUrl`, Lightbox & xóa đơn)

