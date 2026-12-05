# Bắt đầu: cài đặt và chạy ở máy cá nhân

Trang này đưa bạn từ một bản clone mới tới một site chạy được ở `http://localhost:3000`, rồi nói các biến môi trường dùng cho cả local lẫn production.
Deploy lên Vercel và Supabase cloud ở [operations.md](operations.md); cách viết code, test và các bẫy ở [development.md](development.md).

**Cần có:** Node.js (bản LTS mới), Docker (cho Supabase local), Git.

## 1. Chạy ở máy cá nhân (cần Docker)

```bash
npm install
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env      # chép API_URL, PUBLISHABLE_KEY, SERVICE_ROLE_KEY vào .env.local
node --env-file=.env.local scripts/create-admin.mjs
npm run dev                     # http://localhost:3000, đăng nhập ở /login
```

Cổng local là 54421 (API) và 54422 (DB) nên chạy được cùng lúc với `cloud-cert-prep`. `supabase/seed.sql` thêm một bài chào. **Khi `git pull` có migration mới, DB local không tự có**: áp tay bằng `psql` hoặc `supabase db reset`. Dấu hiệu quên: một RPC báo "function does not exist". (Khi làm trang series, DB local còn thiếu hai migration gần nhất.)

## 2. Biến môi trường

| Biến | Ở đâu | Việc |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel + `.env.local` | Địa chỉ dự án và khoá công khai |
| `NEXT_PUBLIC_SITE_URL` | Vercel + `.env.local` | Địa chỉ thật của site: liên kết chuẩn (canonical), RSS, sitemap, thẻ chia sẻ dùng nó |
| `CRON_SECRET` | Vercel (Production) | Bí mật ≥ 16 ký tự; Vercel Cron gửi nó; DB lưu **băm SHA-256** của nó |
| `RESEND_API_KEY`, `REVIEW_EMAIL_TO`, `REVIEW_EMAIL_FROM` | Vercel (Production) | Email nhắc ôn (tuỳ chọn) |
| `OPENAI_API_KEY` | Vercel (Production) + `.env.local` | Khoá cho các tính năng AI (tuỳ chọn; thiếu thì nút AI bị khoá). **Đặt hạn mức chi tiêu hằng tháng** ở platform.openai.com |
| `OPENAI_MODEL`, `OPENAI_LIGHT_MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_BASE_URL` | Như trên | Tuỳ chọn: model, model nhẹ cho việc nhỏ, mức suy luận, địa chỉ API. Ý nghĩa và giá trị mặc định ở [ai/README.md](ai/README.md) mục 4 |
| `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | **Chỉ `.env.local` ở máy cá nhân** | `create-admin`, `import:notes`, `backup`. **Không bao giờ đặt service-role key lên Vercel**: app không cần. |

## 3. Kiểm tra nhanh

```bash
npm test                 # unit test
npm run lint && npx tsc --noEmit
```

Chi tiết các lệnh kiểm tra và cách thử thay đổi database: [development.md](development.md).
