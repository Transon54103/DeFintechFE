# Spec: DE Check Settings & Dynamic Matrix (`/api/settings`) (`de-settings`) — V2

Module ID: `de-settings`
Depends on: `auth-client` ([SPEC-auth-client.md](./SPEC-auth-client.md))
Capability Map: [capability-map.md](./capability-map.md)

## Objective

Kết nối phân hệ **Cấu hình DE Check** tại đường dẫn `/settings` trực tiếp với 4 endpoints `/api/settings` của Backend `.NET 8`, đảm bảo tính chính xác tuyệt đối khi serialize JSON 2 lớp, tuân thủ quy tắc phân biệt hoa/thường (`PascalCase`) của `System.Text.Json` và phân quyền `settings:read` / `settings:write`.

Người vận hành có quyền tương ứng có thể:
- Xem cấu hình `DeCheckFlow` và `DeCheckRuleConfig` trực tiếp từ PostgreSQL (`GET /api/settings`) cùng trạng thái Flow đang active trên cache (`GET /api/settings/flow`).
- Chỉ chọn và sắp xếp các Node thực sự đã đăng ký DI từ `GET /api/settings/nodes`, cập nhật qua `PUT /api/settings/DeCheckFlow`.
- Chỉnh sửa các cặp chỉ số `Rules` đơn hoặc chỉ số `Matrix JSON` đa chiều (thông qua công cụ **Matrix JSON Builder** không fix cứng định nghĩa) và lưu an toàn qua `PUT /api/settings/DeCheckRuleConfig`.
- Xem và cập nhật **Mẫu Hợp đồng PDF** (`PUT /api/settings/LoanContractConfig`, chuẩn PascalCase) qua tab thứ 4 (`LoanContractConfigEditor.tsx`) — chi tiết tại [SPEC-loan-contract-pdf.md](./SPEC-loan-contract-pdf.md).

## Tech Stack

- Kế thừa toàn bộ stack của `auth-client` (React 19, TypeScript, Vite, `react-router-dom`, `lucide-react`, `vitest`).

## Commands

```bash
Dev:   npm run dev
Build: npm run build
Test:  npm test -- --run
```

## Project Structure

```text
src/
  api/
    settingsApi.ts               → GET /api/settings, /nodes, /flow; PUT /api/settings/{key}
  services/
    matrixEngine.ts              → Bộ parse & sinh chuỗi Matrix JSON đa chiều chống lỗi double-escape
  components/
    settings/
      DeSettingsPage.tsx         → Trang quản trị 3 tab (Flow, Chỉ số từng Node, Thiết kế Matrix JSON)
      DeCheckFlowEditor.tsx      → Kéo-thả & sắp xếp Node dựa trên GET /api/settings/nodes
      DeCheckRuleEditor.tsx      → Bảng Key-Value động (Giá trị đơn | Matrix JSON), xuất PascalCase
      LoanPackageGenerator.tsx   → Matrix JSON Builder thuần túy (Từ_Đến / Giá trị → Options)
tests/
  settingsSerializer.test.ts     → Kiểm thử PascalCase (NodeName, Rules) và JSON stringify 2 lớp
```

## Code Style

Mọi payload gửi lên `PUT /api/settings/DeCheckRuleConfig` bắt buộc dùng khóa PascalCase `NodeName` và `Rules`, đồng thời chuẩn hóa cả trường hợp dữ liệu đọc về có thể viết hoa hoặc thường:

```typescript
export interface DeCheckRuleItem {
  NodeName: string;
  Rules: Record<string, string>;
}

export function serializeDeCheckRuleConfig(items: DeCheckRuleItem[]): UpdateSettingRequest {
  const normalized: DeCheckRuleItem[] = items.map((item) => ({
    NodeName: item.NodeName.trim(),
    Rules: { ...item.Rules },
  }));
  return {
    settingValue: JSON.stringify(normalized),
  };
}
```

## Testing Strategy

- Unit test trong `tests/settingsSerializer.test.ts` và `tests/matrixEngine.test.ts`:
  1. Xác minh chuỗi `settingValue` sinh ra cho `DeCheckRuleConfig` chứa chính xác `"NodeName"` và `"Rules"` (PascalCase), khi parse ngược lại không bao giờ bị mất `NodeName`.
  2. Xác minh một chỉ số kiểu Matrix (ví dụ `Rules["LoanPackage"]` hoặc bất kỳ `Rules["CustomMatrix"]` nào) được stringify đúng **2 lớp** (`settingValue` là chuỗi JSON của mảng, bên trong `Rules[key]` là chuỗi JSON của `Record<string, string>`), không bị double-escape dư thành `\\\\\"` dù người dùng dán chuỗi escaped hay chuỗi thuần.
  3. Xác minh validate chặn gửi mảng `DeCheckFlow` rỗng `[]` hoặc chứa Node nằm ngoài danh sách `registeredNodes`.

## Boundaries

- **Always:**
  - Tải đồng thời `GET /api/settings` và `GET /api/settings/nodes` khi mở trang `/settings`.
  - Chỉ cho phép thêm vào `DeCheckFlow` các Node có trong kết quả `GET /api/settings/nodes` (khớp với rule validate `400` của Backend). Nếu cấu hình DB đang chứa một Node cũ không còn trong DI, hiển thị cảnh báo rõ ràng để người dùng gỡ bỏ trước khi lưu.
  - Chặn lưu `DeCheckFlow` rỗng `[]` hoặc `DeCheckRuleConfig` rỗng `[]` ngay trên Client với thông báo rõ ràng.
  - Validate `CheckScoreCIC.MinCICScore` là số nguyên hợp lệ; với `CheckMatrixLoanPackage.LoanPackage`, cảnh báo nếu cấu trúc key khác `<minScore>_<maxScore>,<minAmount>_<maxAmount>` hoặc kỳ hạn không phải số nguyên dương để tránh lỗi runtime trong `appraisal-job`, trong khi các chỉ số Matrix khác vẫn tự do mở rộng đa chiều (`Từ_Đến` hoặc mã `A1`, `B1`...).
  - Nếu user chỉ có `settings:read` mà **không có** `settings:write`: chuyển toàn bộ màn hình sang chế độ **Chỉ xem (Read-only)**, ẩn/vô hiệu hóa các nút *Sửa Flow*, *Lưu Flow*, *Thêm/Xóa/Lưu chỉ số*, và *Gán Matrix vào Node*.
- **Ask first:**
  - Thêm màn hình xem lịch sử `DeCheckSettingHistory` (hiện tại tài liệu mục 8 chưa công bố endpoint `GET` đọc bảng lịch sử này).
- **Never:**
  - Gửi thuộc tính `"nodeName"` hoặc `"rules"` viết thường trong chuỗi `settingValue` của `PUT /api/settings/DeCheckRuleConfig`.

## Success Criteria

1. Mở `/settings` hiển thị đúng dữ liệu thực tế từ `GET /api/settings` và danh sách Node khả dụng từ `GET /api/settings/nodes`.
2. Kéo-thả đổi thứ tự, thêm/gỡ Node và bấm **Lưu Flow** gọi `PUT /api/settings/DeCheckFlow` trả `200 OK`, cập nhật ngay trạng thái Flow active (và vẫn giữ nguyên cấu hình `Rules` của Node vừa gỡ trong state `DeCheckRuleConfig`).
3. Thêm/sửa chỉ số đơn hoặc chỉ số **Matrix JSON**, bấm **Lưu chỉ số** gọi `PUT /api/settings/DeCheckRuleConfig` trả `200 OK` mà không gặp lỗi `400: "Mỗi rule phải có NodeName"` hay lỗi JSON không hợp lệ.
4. Tài khoản chỉ có `settings:read` xem được toàn bộ Flow, Rules và dùng thử công cụ tạo/copy Matrix JSON nhưng không thể ghi đè cấu hình lên server.
5. `npm test -- --run` và `npm run build` vượt qua 100%.

## Out of Scope (Deferred)

- Giao diện tra cứu bảng lịch sử `DeCheckSettingHistory` — Backend hiện tự ghi audit ngầm khi `PUT`, chưa mở API `GET` lịch sử.

## Open Questions

- Không còn câu hỏi mở cho module này.
