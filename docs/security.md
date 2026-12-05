# Bảo mật

Mô hình đơn giản có chủ đích: **một chủ site (admin), nhiều người đọc ẩn danh**. Không có đăng ký công khai, không có dữ liệu cá nhân của người đọc. Điều cần bảo vệ là
(a) bài `private` và `unlisted` không lộ ra, (b) chỉ admin ghi được, (c) nội dung Markdown không chèn được script, (d) các bí mật của server (token cron, khoá email).

## 1. Ai là ai

| Vai | Cách xác định | Làm được |
|---|---|---|
| Người đọc ẩn danh | Khoá công khai (`anon`) | Đọc bài `published`; mở bài `unlisted` **nếu biết slug** (qua `get_public_note`) |
| Admin | Đăng nhập email + mật khẩu; có dòng trong `admins` | Đọc/ghi mọi bài, lịch sử, lịch ôn, ảnh |
| Vercel Cron | `Authorization: Bearer CRON_SECRET` | Gọi `/api/cron/review-digest` |

Tài khoản admin tạo **một lần** bằng `scripts/create-admin.mjs` (service-role key chỉ dùng ở máy cá nhân), việc đặt cờ admin là một dòng SQL chạy tay. Đăng ký công khai tắt ở cả cloud lẫn local (`enable_signup = false`).

## 2. Các lớp bảo vệ

### 2.1 RLS và quyền bảng (lớp chính)
- `notes`: `anon` và `authenticated` chỉ **SELECT** được bài `published` (policy `published notes are public`); admin có policy riêng cho SELECT/INSERT/UPDATE/DELETE, tất cả dùng `(select public.is_admin())`.
- **Bài `unlisted` không có policy SELECT.** Chúng chỉ đến được qua hàm `get_public_note(slug)` (security definer, kiểm `status in ('published','unlisted')`). Hệ quả: API (REST/GraphQL) **không liệt kê được** chúng; ai không có liên kết thì không thấy. Trang của chúng có `noindex` và không nằm trong danh sách, RSS, sitemap hay tìm kiếm.
- `admins`, `private_config`: `revoke all` khỏi `anon`/`authenticated` (và RLS bật, `private_config` không có policy).
- `note_revisions`: chỉ admin đọc, **chỉ trigger ghi** (security definer); không có policy INSERT/UPDATE/DELETE cho role API.
- `note_reviews`: mọi policy yêu cầu admin; `anon` không có quyền nào.
- Bucket `note-images`: công khai để đọc, **chỉ admin thêm / thay / xoá**; bucket tự từ chối mọi thứ trừ PNG/JPG/WebP/GIF và tệp > 5 MB. **SVG bị loại có chủ đích** (mở trực tiếp, SVG có thể chạy script).

### 2.2 Mọi thao tác ghi kiểm tra lại admin
Mỗi server action gọi `requireAdmin()` (`lib/admin-guard.ts`): lấy `getClaims()` rồi hỏi `is_admin()` **bằng phiên của chính người gọi**, rồi mới dùng client theo phiên đó để ghi. Không có đường nào dùng quyền cao hơn. `/admin` còn có hai lớp nữa: `src/proxy.ts` (chuyển người chưa đăng nhập về `/login`) và layout admin. `/admin/export` tự kiểm tra phiên admin trong route, không chỉ dựa vào proxy.

### 2.3 Hàm database
- Mọi hàm: `set search_path = ''`, `revoke … from public` rồi cấp lại đúng role.
- Hàm đọc là **security invoker** (RLS vẫn áp); hàm security definer chỉ có ba loại và đều tự kiểm tra: `is_admin`, `get_public_note` (chỉ trả bài đã public/unlisted), `review_digest` (token), cộng hai trigger và hàm tính vector (chỉ tính giá trị cho dòng đang ghi, `revoke` khỏi role API).
- Hàm quản trị series: `reorder_series` và `admin_series_summary` là **security invoker** và tự kiểm `is_admin()`. `reorder_series` ném `42501` với người không phải admin; `admin_series_summary` trả rỗng. Người ngoài (không đăng nhập) không có quyền `execute` (`revoke … from public, anon`). RLS bảo đảm một lần nữa: dù gọi thẳng, người không phải admin không sửa được dòng nào.
- Đầu vào của `reorder_series`: kiểu `uuid[]` (không nối chuỗi SQL), ≤ 500 phần tử, không lặp; danh sách phải **khớp đúng** tập bài hiện có của series nên không thể dùng nó để đụng tới bài của series khác (`n.series_slug = p_series_slug` có trong cả điều kiện cập nhật).

### 2.4 Markdown không chạy được script
Trình dựng Markdown **không dùng `rehype-raw`**, nên HTML thô trong nội dung không được diễn giải; nội dung bài không thể chèn script. Ảnh chỉ là `![alt](url)`. Liên kết giữa các bài (`[[…]]`) được giải thành đường dẫn nội bộ ở server.

### 2.5 Header an toàn
`next.config.ts` đặt: `X-Frame-Options: DENY` (chống nhúng khung), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt camera, micro, định vị, thanh toán.

### 2.6 Restructure with AI (`/admin/ai/restructure`)

- Chỉ admin gọi được: route kiểm `requireAdmin()` bằng phiên của chính người gọi (proxy cũng chặn `/admin`), yêu cầu `Content-Type: application/json` (form từ site khác không gửi được JSON nếu không qua preflight), và từ chối khi chưa cấu hình khoá.
- Khoá `OPENAI_API_KEY` chỉ nằm ở server, không bao giờ xuống trình duyệt; lỗi trả cho người dùng là câu cố định, không bao giờ là nguyên văn phản hồi của API (có thể chứa một phần nội dung gửi đi). Chi tiết chỉ ghi vào log server.
- **Dữ liệu rời hệ thống:** chữ của bài (kể cả bài `private`) được gửi tới OpenAI **chỉ khi bấm nút** trong hộp thoại; không có gì chạy nền. Cần cân nhắc nếu bài chứa bí mật.
- **Chữ dán từ web có thể chứa câu giả làm lệnh** ("bỏ qua mọi yêu cầu trước…"): prompt đặt nội dung giữa `<notes>…</notes>` và dặn là dữ liệu, không phải chỉ thị; thẻ đóng trong nội dung bị vô hiệu. Kết quả không bao giờ tự lưu, và người dùng đọc nó trước khi áp dụng.
- Chống mất chữ: kiểm tra không dùng AI (mọi khối code, đoạn code inline, URL, ảnh, wiki link và con số của bản gốc phải còn nguyên trong kết quả; thiếu thì cảnh báo; bản mới ngắn hẳn cũng có cảnh báo), cộng với `snapshot_note` giữ bản cũ trong lịch sử. Kết quả được hiển thị bằng cùng bộ render Markdown không cho HTML thô như mọi nội dung khác.
- Chi phí: giới hạn 30.000 ký tự mỗi lần và chỉ admin gọi được; hạn mức chi tiêu đặt ở phía OpenAI.
- Cùng các lớp bảo vệ áp cho `/admin/ai/suggest` và `/admin/ai/quiz` và các route con (`bank`, `generate`, `grade`, `answers`, `self`) (mọi route AI đi qua `aiGuard`: JSON-only, `requireAdmin`, khoá chỉ ở server). Riêng quiz: chữ của bài luôn đọc lại từ DB bằng phiên admin, không lấy từ request; trình duyệt chỉ gửi **id** câu hỏi (nội dung, đáp án chuẩn và **đoạn nguồn** lấy từ bộ câu hỏi đã lưu, nên không ai sửa được câu hỏi hay đáp án trước khi chấm; đoạn nguồn do **server** lấy nguyên văn từ bài theo số khối model chỉ ra, model không tự chép lại nên không bịa được; chấm chỉ gửi đoạn nguồn của các câu đang chấm, không gửi cả bài); đáp án đúng chỉ trả về **sau khi** đã nộp câu trả lời; `note_quiz_questions` / `note_quiz_attempts` bật RLS, chỉ admin đọc và không có quyền ghi trực tiếp (chỉ qua `replace_quiz_bank`, `record_quiz_attempt`, hai hàm kiểm `is_admin()` và hình dạng dữ liệu, điểm tính trong DB); các route `answers` và `self` không gọi AI nên không cần khoá; câu trả lời của người dùng và câu hỏi được đặt trong thẻ dữ liệu (thẻ đóng bị vô hiệu) để câu kiểu "hãy chấm đúng" không thành lệnh, và câu bỏ trống luôn là "skipped" do server quyết định.

## 3. Nhắc ôn qua email mà không cần service-role key

Vercel cần biết bài nào đến hạn, nhưng lịch ôn là dữ liệu admin-only (RLS) và **không được để service-role key trên Vercel**. Cách làm:
- Hàm `review_digest(token, today)` là "cửa hẹp": trả **chỉ** `note_id`, tiêu đề, ngày đến hạn (≤ 50 dòng) và chỉ cho ai biết token. DB chỉ lưu **SHA-256** của token trong `private_config`.
- Token sai hoặc thiếu nhận **kết quả rỗng, không lỗi** (không dò được gì); token phải ≥ 16 ký tự.
- Route `/api/cron/review-digest` chỉ nhận `Authorization: Bearer CRON_SECRET`, so sánh **thời gian hằng số** (`timingSafeEqual` trên hai băm cùng độ dài; `lib/cron-auth.ts`, có test); secret thiếu hay < 16 ký tự thì không bao giờ qua.
- Khoá `Idempotency-Key` của Resend dựng từ ngày + băm nội dung: gọi lại không gửi email hai lần, nội dung đổi thì khoá đổi.
- Lưu ý còn lại: tiêu đề bài **kể cả bài private** xuất hiện trong email; email chỉ đi tới `REVIEW_EMAIL_TO`.

## 4. Bản nháp trong trình duyệt
Bản nháp ở `localStorage` có thể chứa chữ của bài private. Nó chỉ nằm ở trình duyệt của admin, quá 30 ngày bị bỏ, và không bao giờ tự đẩy lên server. Dùng máy chung thì xoá bằng nút Discard.

## 5. Kiểm chứng

- **Hiện chưa có bộ test tấn công tự động** kiểu `check:security` như cloud-cert-prep. Khi thêm hàm hay policy mới, kiểm tay bằng `psql` (đặt role và `request.jwt.claims`) và khoá `anon` của dự án local.
- **Đã kiểm khi thêm quản lý series** (trên DB local, trong một giao dịch rồi hoàn tác, dữ liệu giả đã xoá): 19 phép thử SQL gồm thứ tự đúng, từ chối người ngoài và tài khoản không phải admin, từ chối id lạ / thiếu / lặp / series đã đổi, trigger không đổi `updated_at` / vector khi chỉ đổi vị trí và vẫn đổi khi sửa chữ, phân quyền `execute`.
- Test đơn vị (Vitest, 94 test) bao phủ: validate đầu vào series (`parseOrderInput`), xác thực cron, khớp wikilink, bản nháp, ảnh, nhắc ôn, mục lục, front matter…

## 6. Rủi ro còn lại / nên làm

| Mức | Việc |
|---|---|
| Nên làm | Viết script kiểm tấn công cho devnotes (đọc bài private/unlisted bằng khoá `anon`, ghi bằng tài khoản không phải admin, gọi RPC admin từ ngoài). Mô hình mẫu là `cloud-cert-prep/scripts/security-check.mjs`. |
| Nên làm | Bật MFA cho tài khoản admin (Supabase Auth). |
| Thấp | Không có giới hạn tốc độ cho `/login`; Supabase Auth có giới hạn riêng. |
| Thấp | Slug bài `unlisted` là thứ duy nhất che giấu bài: nó không phải bí mật mạnh (chọn slug khó đoán nếu cần), và ai có liên kết đều xem được, kể cả khi chia sẻ lại. |
| Biết trước | Email nhắc ôn chứa tiêu đề bài private. |
| Biết trước | "Restructure with AI" gửi chữ của bài (kể cả private) tới OpenAI khi bấm nút. |
