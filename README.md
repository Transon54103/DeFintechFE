# VietCredit — DeFintechService Frontend

Ứng dụng quản trị nội bộ cho hệ thống **DeFintechService** (Credit Decision Engine), xây dựng bằng **React 19 + TypeScript + Vite + TanStack Query**.

## Công nghệ chính

- **UI & Routing:** React 19, TypeScript, React Router DOM v7, Lucide Icons
- **Server State & API:** `fetch` (`src/api/httpClient.ts` có Single-flight Refresh Token Mutex) + **TanStack Query v5**
- **Global Client State:** React Context tách nhỏ (`AuthContext`, `ThemeContext`, `ToastContext`)
- **Testing & Build:** Vitest, Vite 8
- **Giao diện:** 1 theme **VietCredit Crimson** đồng bộ **Light / Dark mode**

## Bắt đầu nhanh

```powershell
# Chạy từ thư mục gốc dự án (DE_Fintech)
npm install
npm run dev
```

Mặc định dev server mở tại **http://localhost:5173** và proxy `/api` về `http://localhost:5000` (cấu hình được qua biến môi trường):

- `VITE_API_BASE_URL`: URL gốc của Backend `.NET 8` (bỏ trống khi dùng Vite dev proxy)
- `VITE_API_PROXY_TARGET`: đích proxy `/api` khi chạy dev (mặc định `http://localhost:5000`)

## Lệnh thường dùng

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy dev server (HMR) tại port `5173` |
| `npm test -- --run` | Chạy toàn bộ unit test (Vitest) |
| `npm run build` | Kiểm tra TypeScript (`tsc`) và build production (`vite build`) |
| `npm run preview` | Xem thử bản build trong `dist/` |

## Cấu trúc thư mục

```text
src/
├── api/                  # HTTP Client, QueryClient, queryKeys & các module API
├── components/
│   └── layout/           # Khung AppShell, ProtectedRoute, ThemeToggle
├── context/              # AuthContext, ThemeContext, ToastContext
├── features/             # 4 phân hệ nghiệp vụ tách biệt theo domain
│   ├── auth/             # LoginPage, ChangePasswordModal
│   ├── loans/            # LoanOperations, BadgesAndSelect
│   ├── settings/         # DeSettingsPage, Flow/Rule editors, Matrix Builder & engine
│   └── iam/              # UsersManagementPage, RolesManagementPage
├── hooks/                # Custom hooks dùng chung (Escape, scroll lock, debounce...)
├── types/                # Hợp đồng kiểu dữ liệu API (api.ts)
├── utils/                # Pure helper dễ test (errors, rbac, iamGuards)
├── App.tsx               # Khai báo routes & ProtectedRoute
├── index.css             # Design tokens Light/Dark & styles
└── main.tsx              # Gắn Router, QueryClientProvider & các Context

tests/                    # Unit test Vitest (mirror theo api, hooks, utils)
docs/                     # Tài liệu kiến trúc chi tiết
spec/                     # Đặc tả từng phân hệ (SPEC-*.md)
tasks/                    # Plan & checklist triển khai (plan.md, todo.md)
```

## Tài liệu tham khảo

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Kiến trúc tổng thể, luồng dữ liệu, quy ước hooks & hướng dẫn mở rộng tính năng mới
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Hướng dẫn triển khai Production (Docker + Nginx, Windows IIS, Vercel) & rollback
- [PRODUCT.md](./PRODUCT.md) — Mục tiêu sản phẩm & ràng buộc nghiệp vụ
- [FRONTEND-API-GUIDE.md](./FRONTEND-API-GUIDE.md) — Hợp đồng REST API của `.NET 8 Backend`
- [tasks/plan.md](./tasks/plan.md) & [tasks/todo.md](./tasks/todo.md) — Kế hoạch và tiến độ V1/V2
