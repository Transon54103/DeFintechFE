# Hướng dẫn Triển khai Production — DeFintechService Frontend

Tài liệu này hướng dẫn từng bước triển khai bản build production của **VietCredit — DeFintechService Frontend**.

> **Lưu ý quan trọng:** Vite dev proxy trong `vite.config.ts` **chỉ chạy khi `npm run dev`**. Mọi biến `VITE_*` được **đóng cứng tại thời điểm chạy `npm run build`** — không được chứa secret/password trong `VITE_*`.

---

## 1. Chọn mô hình kết nối Backend `.NET 8`

| Mô hình | Cấu hình `VITE_API_BASE_URL` | Cần bật CORS ở Backend? |
|---|---|---|
| **Cùng domain (khuyến nghị nội bộ)** — Reverse proxy `/api/*` về Backend | Để trống `""` | **Không** |
| **Khác domain** — Frontend chạy CDN/Static host riêng | `https://api.yourdomain.com` *(truyền lúc build)* | **Có** (chỉ cho phép đúng origin frontend) |

Xem mẫu biến môi trường tại [`.env.example`](../.env.example).

---

## 2. Phương án 1 (Mặc định): Docker + Nginx

Repo đã có sẵn [`Dockerfile`](../Dockerfile), [`.dockerignore`](../.dockerignore) và [`nginx.conf`](../nginx.conf).

### Bước 1: Chọn chế độ API
- Nếu dùng **cùng domain** qua Nginx: bỏ comment block `location /api/ { ... }` trong `nginx.conf` và trỏ `proxy_pass` về địa chỉ Backend `.NET 8`.
- Nếu dùng **khác domain**: giữ nguyên `nginx.conf` và truyền `--build-arg VITE_API_BASE_URL=https://api.yourdomain.com`.

### Bước 2: Build & chạy container
```powershell
# Cùng domain (reverse proxy /api)
docker build -t defintech-fe:1.0.0 .

# Hoặc khác domain
docker build -t defintech-fe:1.0.0 --build-arg VITE_API_BASE_URL=https://api.yourdomain.com .

docker run -d --name defintech-fe -p 8080:80 defintech-fe:1.0.0
```

### Bước 3: Kiểm tra healthcheck
```powershell
curl http://localhost:8080/healthz
# Kết quả mong đợi: ok
```

> Đặt reverse proxy HTTPS (TLS 1.2+) phía trước container (Ingress / Load Balancer / Nginx host / Cloudflare).

---

## 3. Phương án 2: Windows Server + IIS

Phù hợp khi hệ thống `.NET 8 Backend` cũng đang chạy trên IIS nội bộ.

1. Cài **IIS URL Rewrite Module** (và **ARR** nếu muốn proxy `/api` cùng domain).
2. Build trên máy CI/dev:
   ```powershell
   npm ci
   npm test -- --run
   $env:VITE_API_BASE_URL="https://api.yourdomain.com"   # bỏ qua nếu proxy /api cùng domain
   npm run build
   ```
3. Tạo file `web.config` trong thư mục site IIS (cùng cấp `index.html` sau khi copy nội dung `dist/`):
   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <configuration>
     <system.webServer>
       <rewrite>
         <rules>
           <rule name="SPA Fallback" stopProcessing="true">
             <match url=".*" />
             <conditions logicalGrouping="MatchAll">
               <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
               <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
               <add input="{REQUEST_URI}" pattern="^/(api)" negate="true" />
             </conditions>
             <action type="Rewrite" url="/index.html" />
           </rule>
         </rules>
       </rewrite>
       <httpProtocol>
         <customHeaders>
           <add name="X-Content-Type-Options" value="nosniff" />
           <add name="X-Frame-Options" value="DENY" />
           <add name="Referrer-Policy" value="strict-origin-when-cross-origin" />
         </customHeaders>
       </httpProtocol>
     </system.webServer>
   </configuration>
   ```
4. Bind chứng chỉ HTTPS (TLS 1.2+) vào site IIS.

---

## 4. Phương án 3: Vercel / Static Hosting

1. Tạo file `vercel.json` ở root nếu deploy lên Vercel:
   ```json
   {
     "buildCommand": "npm run build",
     "outputDirectory": "dist",
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }],
     "headers": [
       {
         "source": "/assets/(.*)",
         "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
       },
       {
         "source": "/index.html",
         "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
       }
     ]
   }
   ```
2. Import repo GitHub `https://github.com/transon5503/DEFintechFrontend`.
3. Khai báo `VITE_API_BASE_URL` trong *Environment Variables* của Vercel (HTTPS Backend production).
4. Bật CORS trên Backend `.NET 8` cho đúng domain Vercel / custom domain.

---

## 5. CI/CD Gate (GitHub Actions)

File [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) tự động chạy trên mỗi lần push hoặc Pull Request vào `main`:
1. `npm ci`
2. `npm test -- --run`
3. `npm run build`

---

## 6. Checklist Smoke Test & Rollback

### Smoke Test sau khi deploy
- [ ] Mở trực tiếp `/login`, `/loans`, `/settings`, `/users`, `/roles` và nhấn **F5** — không lỗi `404`.
- [ ] Ảnh nền `/login-bg.png` và logo `/logo_vietcredit.jpg` tải `200 OK`; Light/Dark mode lưu đúng sau reload.
- [ ] Đăng nhập sai hiện lỗi tiếng Việt; đăng nhập đúng chuyển đúng route theo quyền; refresh token chỉ gọi 1 lần khi nhiều request cùng trả `401`.
- [ ] `/loans`: tạo đơn kèm `term`, kiểm tra auto-polling `15s` khi còn đơn `Pending`/`Processing`, xem chi tiết, xóa đơn (nếu có quyền `loan:delete`).
- [ ] `/settings`: tải Flow/Rules/Nodes, kiểm tra chế độ Read-only khi thiếu `settings:write`, Copy Matrix JSON hoạt động.
- [ ] `/users` & `/roles`: phân trang server đúng, Role `Admin` được khóa bảo vệ, không thể tự khóa chính mình.

### Rollback nhanh
- **Docker:** giữ tag image cũ (`defintech-fe:<prev-tag>`) để đổi lại container trong `< 1 phút`.
- **IIS:** luôn backup `dist_prev/` trước khi chép đè `dist/` mới.
- **Vercel:** bấm *Promote to Production* về deployment ổn định trước đó.
