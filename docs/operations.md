# Vận hành: deploy, email nhắc ôn, nhập dữ liệu và sao lưu

Dành cho người chạy site. Cài đặt local và biến môi trường ở [getting-started.md](getting-started.md); viết code và test ở [development.md](development.md).

## 1. Deploy: Vercel + Supabase cloud

**Thứ tự quan trọng:** migration **trước**, code **sau**.
1. Áp migration mới lên Supabase cloud (`supabase db push` hoặc dán vào SQL editor, theo thứ tự tên tệp).
2. Rồi mới push code lên `main` (Vercel tự deploy).

Vì sao: code mới gọi hàm mới (vd. `admin_series_summary`, `reorder_series`); nếu code lên trước, trang đó lỗi cho tới khi migration được áp. Các migration của dự án được viết **chỉ thêm** (hàm / cột / trigger mới, không đổi chữ ký những gì code cũ đang gọi) nên áp trước không làm hỏng bản đang chạy. Migration `20261206000100_series_admin.sql` giả định `20261205000100_search_without_accents.sql` đã áp.

Lần đầu: tạo dự án Supabase; Authentication → Providers → Email: bật và **tắt "Allow new users to sign up"**; URL Configuration: Site URL là địa chỉ thật; áp mọi migration (migration thứ hai tạo bucket `note-images` nên Storage phải bật); chạy `create-owner.mjs` một lần với URL và service-role key của cloud (hoặc tạo user trong dashboard rồi `insert into public.admins (user_id) select id from auth.users where email = '…'`); trên Vercel đặt ba biến công khai (xem [getting-started.md](getting-started.md) mục 2) và, để mời người từ trang People, thêm `SUPABASE_SERVICE_ROLE_KEY` (bí mật, Production).
Gói free: Supabase tạm dừng dự án sau khoảng một tuần không hoạt động (mở dashboard để bật lại); Vercel Hobby chỉ cho dùng phi thương mại, và Cron Hobby có thể chạy trong khung giờ đó chứ không chính xác phút.

## 2. Email nhắc ôn (tuỳ chọn)

Mỗi người nhận **một email riêng** (gửi tới email của chính tài khoản đó, chỉ liệt kê bài của họ) nếu họ bật "E-mail me each morning…" ở trang Account. Chủ site mặc định đã bật (như trước đây). Người mới được mời mặc định **tắt**.

1. Áp `20261202000100_review_digest.sql` và `20261214000100_ai_limits_and_digests.sql` (hàm `review_digest_people`).
2. Tạo bí mật: `openssl rand -hex 32`. Lưu **băm** vào DB (SQL editor):
   `insert into public.private_config (key, value) values ('digest_token_sha256', encode(sha256(convert_to('BÍ-MẬT', 'utf8')), 'hex'));`
3. [Resend](https://resend.com): tạo tài khoản và API key. Chưa xác minh tên miền thì **chỉ gửi được tới email của chính tài khoản Resend** (người gửi `onboarding@resend.dev`): đủ cho một mình chủ site, **không đủ cho người được mời**. Muốn gửi cho họ: xác minh một tên miền trong Resend rồi đặt `REVIEW_EMAIL_FROM` (vd. `DevNotes <reminders@ten-mien-cua-ban>`). Gói free: 100 email mỗi ngày. Trong lúc chưa cấu hình xong, email của chủ site vẫn tới bình thường; email của người khác (nếu họ đã bật ở Account) bị **Resend từ chối**, cron ghi lỗi và trả `502` mỗi ngày nhưng không ảnh hưởng ai. Cấu hình Resend chuẩn xong là tự gửi được, không cần đổi code.
4. Vercel → Environment Variables (Production), rồi redeploy: `CRON_SECRET` (đúng bí mật ở bước 2), `RESEND_API_KEY`, `REVIEW_EMAIL_FROM` (cần khi gửi cho người khác), và `REVIEW_EMAIL_TO` (tuỳ chọn: địa chỉ **chỉ dành cho chủ site**, dùng khi tên miền chưa xác minh; nếu bỏ trống, email của chủ site đi tới email đăng nhập của chủ site).
5. Thử: `curl -H "Authorization: Bearer $CRON_SECRET" "https://SITE/api/cron/review-digest?dry=1"` cho biết số bài đến hạn mà không gửi; bỏ `?dry=1` thì gửi thật.

Cron chạy 01:00 UTC mỗi ngày (`vercel.json`) = khoảng 08:00 giờ Việt Nam. Ai không có bài đến hạn thì không nhận email. Một email lỗi (vd. Resend từ chối địa chỉ) **không chặn** những người khác; cron trả `502` kèm số gửi được và số lỗi để bạn thấy trong log Vercel. Chuẩn bị gửi nhiều người thì mỗi email cách nhau khoảng 0,6 giây.

## 3. Tính năng AI (tuỳ chọn)

1. Áp lên cloud **trước** khi deploy, theo thứ tự: `20261207000100_snapshot_note.sql` (một hàm), `20261208000100_note_quiz.sql` (hai bảng và hai hàm cho Quiz me), `20261209000100_quiz_limits.sql` (nâng trần: bộ tới 40 câu, một quiz tới 20 câu) và `20261210000100_quiz_source.sql` (cột `source`: đoạn nguồn của từng câu hỏi). Tất cả chỉ thêm hoặc nới. Thiếu `quiz_source` thì **mọi** thao tác quiz báo lỗi (mọi route đọc cột này); thiếu `quiz_limits` thì bộ trên 30 câu và quiz trên 8 câu báo "Could not read or save". Sau đó còn `20261221000100_quiz_kinds.sql` (thêm cột `kind`, `data` và hàm `replace_quiz_kind` cho câu điền chỗ trống và chọn đáp án; cũng chỉ thêm, áp **trước** khi deploy).
2. Tạo khoá ở platform.openai.com, đặt hạn mức chi tiêu, thêm `OPENAI_API_KEY` (và nếu cần `OPENAI_MODEL`) vào Vercel, rồi redeploy.
3. Model, mức suy luận, giới hạn, thời gian chờ và bảng lỗi: [ai/README.md](ai/README.md) mục 4 và 6.
4. **Restructure cho note dài (30.000 – 60.000 ký tự):** được cắt thành phần và gọi AI **tối đa 3 lần cùng lúc**, nên một lượt dùng của người dùng có thể tốn gấp 3-4 lần token của note ngắn (hạn mức tính theo *lượt*, không theo token; xem token đã dùng ở hộp thoại và ở trang People). Route đặt `maxDuration = 120` giây (gọi model bị cắt sau 110 giây). **Chưa đo với OpenAI thật**: nếu bạn thấy "The AI took too long" với note lớn, kiểm tra giới hạn thời gian của function theo **gói Vercel** của bạn (gói Hobby có thể thấp hơn 120 giây), rồi cân nhắc `OPENAI_REASONING_EFFORT=low`, hoặc đổi `PART_CONCURRENCY` / `PART_TARGET_CHARS` trong `src/lib/restructure.ts`.

5. **Chi phí OpenAI và cache prompt:** mặc định mỗi lần gọi yêu cầu OpenAI **không ghi** prompt vào cache của nó (`OPENAI_PROMPT_CACHE`, mặc định đã đúng; chỉ đặt `auto` nếu cố ý muốn bật lại). Lý do: GPT-5.6+ tính phí ghi 1,25× mà app không bao giờ đọc lại, tức khoảng 5 đến 7% chi phí bỏ đi. Sau khi deploy, xem trang Usage của OpenAI vài ngày: số token "cache write" phải về 0. Muốn xem chi tiết từng lần gọi, đặt `OPENAI_LOG_USAGE=1` (log server, không có nội dung ghi chú). Không có migration cho thay đổi này. Chi tiết: [ai/prompt-caching.md](ai/prompt-caching.md).

## 3b. Mời và quản lý người dùng (trang People)

Chỉ **chủ site** thấy mục **People** (biểu tượng nhóm người ở thanh bên). Cần `SUPABASE_SERVICE_ROLE_KEY` trên Vercel (bí mật, Production) rồi redeploy.

- **Mời một người:** People → **Add person** → nhập email → **Generate** một mật khẩu tạm (hoặc tự gõ) → Create account → **gửi email và mật khẩu cho họ qua kênh riêng** (ứng dụng không gửi email). Người đó đăng nhập, bị đưa thẳng tới trang đổi mật khẩu và phải chọn mật khẩu của riêng mình trước khi làm gì khác. Họ có một sổ trống của riêng họ.
- **Quên mật khẩu:** Manage → **Set new password**: họ bị đăng xuất khỏi mọi thiết bị và lại phải tự chọn mật khẩu ở lần đăng nhập tới.
- **Gõ sai email:** Manage → **Change email** (không mất ghi chú; họ bị đăng xuất).
- **Xoá người:** Manage → gõ lại đúng email → **Delete account permanently**. Mất vĩnh viễn: mọi bài, lịch sử, lịch ôn, quiz và ảnh của họ. Bạn **không** đọc được các thứ đó trước khi xoá. Trang People ghi lại việc xoá (không ghi nội dung).
- **Không làm được từ web (có chủ đích):** đổi hay xoá chủ site, xoá chính mình. Việc đó làm trong database.
- **AI cho người được mời:** khoá OpenAI là của bạn, nên mỗi người có **hạn mức mỗi ngày** (Manage → AI → "AI uses per day"). Người mới có **0** (AI tắt). Bạn tính theo số lần *dùng*: Restructure, Suggest details, viết bộ câu hỏi của một quiz và chấm quiz bằng AI mỗi việc là 1 lần; bắt đầu một quiz từ câu đã lưu, xem đáp án, tự chấm thì miễn phí. Lần gọi lỗi được hoàn lại. Hết lượt thì họ nhận câu "đã dùng hết, mai có lại" (giờ Việt Nam). Trang Manage cho thấy hôm nay họ đã dùng bao nhiêu và 7 ngày gần nhất tốn bao nhiêu token; chủ site không bị giới hạn.
- **Email nhắc ôn riêng từng người:** mỗi người tự bật ở Account. Xem mục 2.
- Lỗi nên gặp: người đó báo "AI is not turned on for your account" → hạn mức đang là 0; báo "used your N AI uses" → đã hết lượt hôm nay.

## 4. Nhập hàng loạt từ thư mục `.md`

```bash
npm run import:notes -- ~/notes --dry-run     # chỉ báo sẽ làm gì, không ghi
npm run import:notes -- ~/notes               # trạng thái lấy từ front matter (`published` hay `draft: false` vẫn vào private), không có thì private
npm run import:notes -- ~/notes --status unlisted   # chia sẻ bằng liên kết; --status private là mặc định
npm run import:notes -- ~/notes --owner someone@example.com   # bài thuộc người này (mặc định: chủ site)
```

Cần `SUPABASE_SERVICE_ROLE_KEY`. Front matter đọc như trong trình soạn thảo; không có thì tên tệp thành tiêu đề. Ảnh `![alt](./img/a.png)` được tải lên và thay bằng URL công khai (đặt tên theo **băm nội dung** nên chạy lần hai không nhân đôi ảnh); ảnh thiếu thì báo và để nguyên. Bài trùng slug thì **được cập nhật**, nên sửa tệp rồi nhập lại được. Chưa chuyển `![[ảnh]]` của Obsidian.

## 5. Sao lưu

```bash
npm run backup                  # backups/devnotes-<ngày-giờ>/ (đã nằm trong .gitignore)
npm run backup -- --images      # kèm ảnh của bucket note-images
npm run backup -- --out <thư-mục>
```

Kết quả: `notes-md/<slug>.md` (mọi bài, **kể cả private và unlisted**, nhập lại được bằng `import:notes`), mỗi bảng một `<bảng>.jsonl.gz` (bài, lịch sử, lịch ôn, dấu tô, admin), `auth-users.jsonl.gz` và `manifest.json` (số dòng và từng phần có thành công không). Lệnh thoát mã 1 và nêu phần hỏng nếu có gì không đọc được; không bao giờ xoá bản sao cũ (tự xoá thư mục cũ). Có thể đặt cron tuần: `0 9 * * 1 cd /đường/dẫn/devnotes && npm run backup -- --images`.
**Không có trong bản sao:** mật khẩu, các đối tượng DB (đã nằm trong `supabase/migrations`) và `private_config` (sau khi khôi phục phải đặt lại bí mật email). `--images` cần Storage nên dùng với dự án cloud, không dùng với stack local mặc định. Giữ kết quả riêng tư. Khôi phục đầy đủ DB: `pg_dump` hoặc bản sao lưu của Supabase.

## 6. Gợi ý việc tiếp theo

1. **Thử Restructure với OpenAI thật** trên một note ~50.000 ký tự: thời gian trong giới hạn của function, chất lượng cấp heading, và mức báo nhầm của khung "May be new" trên văn bản thật (nhất là tên riêng tiếng Việt). Phần chia phần và các kiểm tra mới mới chỉ được thử với máy chủ OpenAI giả.
2. Các kiểm tra còn thiếu cho Restructure (đã cân nhắc, chưa làm): từ phủ định (đếm `không/chưa/not/never/only` hai bên), số một chữ số kèm đơn vị, danh sách câu có thể đã bị rơi, và chế độ "chỉ sắp xếp" (AI chỉ trả thứ tự đoạn, code ghép lại nguyên văn).
3. Bookmark: nút trong trình soạn thảo, và đưa dấu bookmark vào file export `.md`.
4. Mục lục của bài chỉ hiện `##` và `###`: mở rộng lên `####` nếu note lồng sâu.
5. Bật MFA cho tài khoản admin.
6. Đo hiệu năng thật (Speed Insights / Lighthouse) và kiểm tra vùng Supabase so với Vercel.
7. Nếu số bài lên hàng nghìn: làm mới cache có chọn lọc khi lưu bài (thay `revalidatePath("/", "layout")`) và bảng liên kết dựng lúc lưu thay cho `list_wikilink_sources`.
