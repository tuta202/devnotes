# Vận hành

Hướng dẫn ngắn (tiếng Anh) nằm ở [`../README.md`](../README.md); tài liệu này giải thích *vì sao* và các bẫy.

## 1. Biến môi trường

| Biến | Ở đâu | Việc |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel + `.env.local` | Địa chỉ dự án và khoá công khai |
| `NEXT_PUBLIC_SITE_URL` | Vercel + `.env.local` | Địa chỉ thật của site: liên kết chuẩn (canonical), RSS, sitemap, thẻ chia sẻ dùng nó |
| `CRON_SECRET` | Vercel (Production) | Bí mật ≥ 16 ký tự; Vercel Cron gửi nó; DB lưu **băm SHA-256** của nó |
| `RESEND_API_KEY`, `REVIEW_EMAIL_TO`, `REVIEW_EMAIL_FROM` | Vercel (Production) | Email nhắc ôn (tuỳ chọn) |
| `OPENAI_API_KEY` | Vercel (Production) + `.env.local` | Khoá cho "Restructure with AI" (tuỳ chọn; thiếu thì nút bị khoá). **Đặt hạn mức chi tiêu hằng tháng** ở platform.openai.com. |
| `OPENAI_MODEL`, `OPENAI_LIGHT_MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_BASE_URL` | Như trên | Tuỳ chọn. `OPENAI_LIGHT_MODEL` là model nhẹ hơn cho việc nhỏ ("Suggest details"); bỏ trống thì dùng `OPENAI_MODEL`. Model mặc định `gpt-6-luna` (chưa kiểm chứng trên tài khoản thật: nếu tên không tồn tại, hộp thoại báo lỗi; đặt `OPENAI_MODEL` thành model bạn dùng được). `OPENAI_REASONING_EFFORT` (`minimal`/`low`/`medium`/`high`, mặc định **`low`**; `off` = không gửi): việc sắp xếp lại cần trật tự chứ không cần suy nghĩ lâu, mỗi token suy luận tốn thời gian và tiền. Model không nhận tham số này (trả 400 nhắc tới `reasoning`) sẽ được gọi lại không kèm nó, nên mặc định an toàn. |
| `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | **Chỉ `.env.local` ở máy cá nhân** | `create-admin`, `import:notes`, `backup`. **Không bao giờ đặt service-role key lên Vercel**: app không cần. |

## 2. Chạy ở máy cá nhân (cần Docker)

```bash
npm install
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env      # chép API_URL, PUBLISHABLE_KEY, SERVICE_ROLE_KEY vào .env.local
node --env-file=.env.local scripts/create-admin.mjs
npm run dev                     # http://localhost:3000, đăng nhập ở /login
```

Cổng local là 54421 (API) và 54422 (DB) nên chạy được cùng lúc với `cloud-cert-prep`. `supabase/seed.sql` thêm một bài chào. **Khi `git pull` có migration mới, DB local không tự có**: áp tay bằng `psql` hoặc `supabase db reset`. Dấu hiệu quên: một RPC báo "function does not exist". (Khi làm trang series, DB local còn thiếu hai migration gần nhất.)

## 3. Deploy: Vercel + Supabase cloud

**Thứ tự quan trọng:** migration **trước**, code **sau**.
1. Áp migration mới lên Supabase cloud (`supabase db push` hoặc dán vào SQL editor, theo thứ tự tên tệp).
2. Rồi mới push code lên `main` (Vercel tự deploy).

Vì sao: code mới gọi hàm mới (vd. `admin_series_summary`, `reorder_series`); nếu code lên trước, trang đó lỗi cho tới khi migration được áp. Các migration của dự án được viết **chỉ thêm** (hàm / cột / trigger mới, không đổi chữ ký những gì code cũ đang gọi) nên áp trước không làm hỏng bản đang chạy. Migration `20261206000100_series_admin.sql` giả định `20261205000100_search_without_accents.sql` đã áp.

Lần đầu: tạo dự án Supabase; Authentication → Providers → Email: bật và **tắt "Allow new users to sign up"**; URL Configuration: Site URL là địa chỉ thật; áp mọi migration (migration thứ hai tạo bucket `note-images` nên Storage phải bật); chạy `create-admin.mjs` một lần với URL và service-role key của cloud (hoặc tạo user trong dashboard rồi `insert into public.admins (user_id) select id from auth.users where email = '…'`); trên Vercel đặt ba biến công khai (mục 1).
Gói free: Supabase tạm dừng dự án sau khoảng một tuần không hoạt động (mở dashboard để bật lại); Vercel Hobby chỉ cho dùng phi thương mại, và Cron Hobby có thể chạy trong khung giờ đó chứ không chính xác phút.

## 4. Email nhắc ôn (tuỳ chọn)

1. Áp `20261202000100_review_digest.sql`.
2. Tạo bí mật: `openssl rand -hex 32`. Lưu **băm** vào DB (SQL editor):
   `insert into public.private_config (key, value) values ('digest_token_sha256', encode(sha256(convert_to('BÍ-MẬT', 'utf8')), 'hex'));`
3. [Resend](https://resend.com): tạo tài khoản và API key. Chưa xác minh tên miền thì chỉ gửi được tới email của chính tài khoản Resend (người gửi `onboarding@resend.dev`), đủ dùng ở đây. Gói free: 100 email mỗi ngày.
4. Vercel → Environment Variables (Production), rồi redeploy: `CRON_SECRET` (đúng bí mật ở bước 2), `RESEND_API_KEY`, `REVIEW_EMAIL_TO`, tuỳ chọn `REVIEW_EMAIL_FROM`.
5. Thử: `curl -H "Authorization: Bearer $CRON_SECRET" "https://SITE/api/cron/review-digest?dry=1"` cho biết số bài đến hạn mà không gửi; bỏ `?dry=1` thì gửi thật.

Cron chạy 01:00 UTC mỗi ngày (`vercel.json`) = khoảng 08:00 giờ Việt Nam. Không có bài nào đến hạn thì không gửi email.

### 4b. Restructure with AI (tuỳ chọn)

1. Áp lên cloud **trước** khi deploy: `supabase/migrations/20261207000100_snapshot_note.sql` (một hàm) và `20261208000100_note_quiz.sql` (hai bảng và hai hàm cho "Quiz me"); cả hai chỉ thêm. Rồi `20261209000100_quiz_limits.sql` (nâng trần: bộ tới 40 câu, một quiz tới 20 câu; chỉ đổi con số, không đụng dữ liệu): phải áp **trước** khi deploy bản cho phép chọn quiz trên 8 câu hoặc viết bộ trên 30 câu, nếu không các thao tác đó báo "Could not read or save". Cuối cùng `20261210000100_quiz_source.sql` (cột `source`: đoạn nguồn của từng câu hỏi): phải áp **trước** khi deploy, vì mọi route quiz đọc cột này; thiếu nó thì **mọi** thao tác quiz báo lỗi.
2. Tạo khoá ở platform.openai.com, đặt hạn mức chi tiêu, rồi thêm `OPENAI_API_KEY` (và nếu cần `OPENAI_MODEL`) vào Vercel; redeploy.
3. Giới hạn: một lần gửi tối đa 30.000 ký tự (dài hơn thì từ chối thay vì cắt); route chạy tối đa 120 giây (gói Vercel có thể giới hạn thấp hơn: nếu hay hết giờ, đặt `OPENAI_REASONING_EFFORT=low` hoặc chọn model nhanh hơn). Hộp thoại hiện số token đã dùng.
4. Lỗi hiện thành một câu cố định (khoá sai, hết hạn mức, quá giờ, API lỗi); chi tiết chỉ nằm trong log của server.

## 5. Nhập hàng loạt từ thư mục `.md`

```bash
npm run import:notes -- ~/notes --dry-run     # chỉ báo sẽ làm gì, không ghi
npm run import:notes -- ~/notes               # trạng thái lấy từ front matter, không có thì private
npm run import:notes -- ~/notes --status published
```

Cần `SUPABASE_SERVICE_ROLE_KEY`. Front matter đọc như trong trình soạn thảo; không có thì tên tệp thành tiêu đề. Ảnh `![alt](./img/a.png)` được tải lên và thay bằng URL công khai (đặt tên theo **băm nội dung** nên chạy lần hai không nhân đôi ảnh); ảnh thiếu thì báo và để nguyên. Bài trùng slug thì **được cập nhật**, nên sửa tệp rồi nhập lại được. Chưa chuyển `![[ảnh]]` của Obsidian.

## 6. Sao lưu

```bash
npm run backup                  # backups/devnotes-<ngày-giờ>/ (đã nằm trong .gitignore)
npm run backup -- --images      # kèm ảnh của bucket note-images
npm run backup -- --out <thư-mục>
```

Kết quả: `notes-md/<slug>.md` (mọi bài, **kể cả private và unlisted**, nhập lại được bằng `import:notes`), mỗi bảng một `<bảng>.jsonl.gz` (bài, lịch sử, lịch ôn, admin), `auth-users.jsonl.gz` và `manifest.json` (số dòng và từng phần có thành công không). Lệnh thoát mã 1 và nêu phần hỏng nếu có gì không đọc được; không bao giờ xoá bản sao cũ (tự xoá thư mục cũ). Có thể đặt cron tuần: `0 9 * * 1 cd /đường/dẫn/devnotes && npm run backup -- --images`.
**Không có trong bản sao:** mật khẩu, các đối tượng DB (đã nằm trong `supabase/migrations`) và `private_config` (sau khi khôi phục phải đặt lại bí mật email). `--images` cần Storage nên dùng với dự án cloud, không dùng với stack local mặc định. Giữ kết quả riêng tư. Khôi phục đầy đủ DB: `pg_dump` hoặc bản sao lưu của Supabase.

## 7. Kiểm thử

```bash
npm test                 # Vitest, 94 test
npm run lint && npx tsc --noEmit
npm run build            # tạo lại .next/types; xem bẫy bên dưới
npm run check:ui-sync    # bộ UI dùng chung phải khớp ../cloud-cert-prep
```

Khi thêm hoặc sửa hàm / policy / trigger: thử trong `psql` trên DB local, trong một giao dịch rồi `rollback` (đặt `set local role authenticated; set local request.jwt.claims = '{"sub":"<uid>","role":"authenticated"}';` để giả làm admin; không đặt role để giả làm người ngoài bằng `set local role anon`). Dùng tài khoản thử tạo bằng Admin API và xoá sau khi xong, không dùng tài khoản thật.

## 8. Bộ UI dùng chung với cloud-cert-prep

Hai dự án **sao chép tay** một bộ UI nhỏ. `scripts/check-ui-sync.mjs` (chính nó cũng là tệp dùng chung) so các tệp dùng chung (`components/ui/*`, `lib/cn|paging|theme|theme-init`, token CSS trong `globals.css`) với repo kia và **báo lỗi nếu khác**; thư mục kia không tồn tại (vd. CI chỉ checkout một repo) thì bỏ qua và thoát 0. Sửa một tệp trong danh sách thì sửa cả bên kia rồi chạy script ở cả hai repo. Tệp khác nhau **có chủ đích**: `tint.ts`, `zoom-image.tsx`, `sign-in-form.tsx`, `theme-menu.tsx`. Cần một thành phần riêng mà `icons.tsx` chưa có thì vẽ trong chính component (như `Grip` của trang series) thay vì thêm vào tệp dùng chung, trừ khi định dùng ở cả hai dự án.

## 9. Bẫy khi sửa code

- **Next.js phiên bản này khác kiến thức cũ** (xem `AGENTS.md`): đọc `node_modules/next/dist/docs/` trước khi viết code mới (ví dụ `proxy.ts` thay `middleware.ts`, `PageProps<"/route">` có kiểu sinh sẵn).
- **`.next/types` cũ gây lỗi `tsc`** kiểu `AppRoutes` không có route mới: chạy `next build` (hoặc `next dev`) để sinh lại. Thêm route mới thì cần bước này trước khi `tsc` hết lỗi.
- **Dev server cũ gây cảnh báo hydration giả** sau khi đổi component/route: khởi động lại `next dev` trước khi tin vào cảnh báo.
- **Đừng thêm `proxy`/cookie vào trang công khai**: đọc cookie làm trang mất cache (xem [performance.md](performance.md) mục 2). Trang công khai chỉ dùng `createPublicClient()`.
- **Mọi server action ghi phải bắt đầu bằng `requireAdmin()`** và mọi hàm admin mới phải tự kiểm `is_admin()` ở DB; `revoke execute … from public, anon` rồi `grant` cho `authenticated`.
- **Hàm đổi kiểu kết quả không `create or replace` được**: phải `drop function` rồi tạo lại (đã làm cho `get_public_note` khi thêm cột series).
- **Biến plpgsql tên `found` đụng với `FOUND` có sẵn**: đặt tên khác (đã gặp, hàm series dùng `matched`).
- **`row(s.*)` trong plpgsql/SQL thử có thể báo "record type has not been registered"**: ghép chuỗi thay vì dựng bản ghi tạm.
- **Thay đổi hàng loạt cột trên `notes` đi qua trigger `notes_before_write`** (dựng lại vector, đổi `updated_at`). Nếu cần cập nhật hàng loạt mà không muốn thế, phải tắt trigger đúng một câu lệnh như migration tìm không dấu đã làm, hoặc mở rộng điều kiện bỏ qua trong trigger.
- **Liên kết wiki `[[…]]`**: bài chưa public hiện chữ thường ở trang công khai nhưng giữ nguyên trong xem trước của trình soạn thảo; backlinks phải luôn lọc theo bài `published` (RLS đã làm).
- **Token dark mode khai báo hai lần** trong `globals.css`; `cn()` không gộp class Tailwind xung đột; class tuỳ ý phải viết nguyên văn (giống cloud-cert-prep).
- **Sửa `next.config.ts`** thì `next dev` tự khởi động lại; sửa `supabase/config.jsonc` thì phải khởi động lại stack Supabase local.

## 10. Gợi ý việc tiếp theo

1. Script kiểm tấn công cho devnotes (xem [security.md](security.md) mục 6) và đưa vào quy trình mỗi lần sửa migration.
2. Trang series: đổi tên series (tên đang nằm trong từng bài) và gỡ một bài khỏi series ngay trên trang quản lý; một liên kết "Arrange the series" từ trình soạn thảo bài.
3. Bật MFA cho tài khoản admin.
4. Đo hiệu năng thật (Speed Insights / Lighthouse) và kiểm tra vùng Supabase so với Vercel.
5. Nếu số bài lên hàng nghìn: làm mới cache có chọn lọc khi lưu bài (thay `revalidatePath("/", "layout")`) và bảng liên kết dựng lúc lưu thay cho `list_wikilink_sources`.
