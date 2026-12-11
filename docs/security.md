# Bảo mật

Mô hình: **mỗi người có sổ ghi chú riêng** (người được chủ site mời, không có đăng ký công khai), cộng **một chủ site** (`admins`) và người đọc ẩn danh. Điều cần bảo vệ là
(a) bài `private` và `unlisted` không lộ ra, và **bài của người này không đọc, sửa, xoá được bởi người khác** (kể cả chủ site), (b) chỉ chủ của bài ghi được, (c) nội dung Markdown không chèn được script, (d) các bí mật của server (token cron, khoá email).

## 1. Ai là ai

| Vai | Cách xác định | Làm được |
|---|---|---|
| Khách (chưa đăng nhập) | Khoá công khai (`anon`) | Chỉ mở được bài `unlisted` **nếu có mã trong liên kết** (qua `get_shared_note`); không đọc được bảng `notes` |
| Người dùng | Đăng nhập email + mật khẩu | Đọc/ghi **bài của chính mình** cùng lịch sử, lịch ôn, quiz, ảnh trong thư mục của mình |
| Chủ site | Như người dùng, và có dòng trong `admins` | Thêm: quản lý người dùng ở trang People; dùng AI **không bị giới hạn lượt** (mọi người khác có hạn mức mỗi ngày do chủ site đặt, mặc định 0); email nhắc ôn của chủ site mặc định bật; **không** đọc được bài của người khác |
| Vercel Cron | `Authorization: Bearer CRON_SECRET` | Gọi `/api/cron/review-digest` |

Tài khoản chủ site tạo **một lần** bằng `scripts/create-owner.mjs`, việc đặt cờ admin là một dòng SQL chạy tay. Tài khoản của người được mời do chủ site tạo trong trang **People** (`/admin/users`): email + mật khẩu tạm; người đó **bắt buộc tự đặt mật khẩu mới** ở lần đăng nhập đầu (cờ `must_change_password` nằm trong `app_metadata`, chỉ service key ghi được; proxy chỉ cho vào `/admin/account` cho tới khi xong). Đăng ký công khai tắt ở cả cloud lẫn local (`enable_signup = false`): người ngoài không tự tạo được tài khoản.

## 2. Các lớp bảo vệ

### 2.1 RLS và quyền bảng (lớp chính)
- `notes`: **không còn bài nào đọc được công khai**. `anon` bị `revoke select`; chủ bài có policy SELECT/INSERT/UPDATE/DELETE dùng `owner_id = (select auth.uid())`, thêm `with check` để **không chuyển được bài cho người khác**. Ràng buộc `notes_never_public` khiến chính DB từ chối `published`, kể cả với chủ site hay khi ai đó viết nhầm code.
- **Bài `unlisted` chỉ mở được qua hàm `get_shared_note(mã)`** (security definer, kiểm `status = 'unlisted'`). Hệ quả: API (REST/GraphQL) **không liệt kê được** chúng; ai không có liên kết thì không thấy. Trang của chúng có `noindex`, `referrer: no-referrer`, `robots.txt` cấm toàn bộ, và không nằm trong danh sách hay tìm kiếm nào.
- **Mã trong liên kết là bí mật thật, không phải slug.** 32 ký tự hex từ `gen_random_uuid()` (122 bit ngẫu nhiên, không đoán được), do **trigger** đặt: client không chọn, không giữ lại sau khi ngừng chia sẻ và không sao chép được sang bài khác (cái gì client gửi cho `share_token` cũng bị bỏ qua). Trang chỉ nhận đúng định dạng và hàm chỉ trả tiêu đề, nội dung, tóm tắt, ngày và, nếu bài thuộc series, **tên series cùng vị trí và số bài** (không id, slug, thẻ, và không bao giờ tiêu đề hay mã của bài khác: một mã không được đưa cho người chỉ có mã khác). Vì slug không còn là một phần của liên kết nên slug **không cần khác nhau giữa những người**: trước đây ràng buộc đó khiến thông báo "slug đã dùng" làm lộ việc người khác đang chia sẻ bài với slug ấy. Ai có liên kết vẫn gửi lại cho người khác được: dùng **Make a new link** khi lỡ gửi nhầm, **Stop sharing** để thu hồi.
- `admins`, `private_config`: `revoke all` khỏi `anon`/`authenticated` (và RLS bật, `private_config` không có policy).
- `note_revisions`: chỉ chủ của bài đọc (policy kiểm qua bảng `notes`), **chỉ trigger ghi** (security definer); không có policy INSERT/UPDATE/DELETE cho role API.
- `note_reads` (dấu đã đọc): chủ của bài đọc, thêm và xoá được qua RLS (policy kiểm bài **thuộc người gọi**); không ai sửa được một dòng, client chỉ đặt được `note_id`; `anon` không có quyền nào.
- `note_reviews`, `note_quiz_questions`, `note_quiz_attempts`, `note_highlights`: mọi policy kiểm bài **thuộc người gọi**; `anon` không có quyền nào. `note_highlights` còn **không cho ai ghi trực tiếp**: ba hàm security definer (`add_note_highlights`, `remove_note_highlights`, `set_note_highlight_note`) kiểm chủ bài, lọc trường, từ chối dấu tô thiếu trường hoặc sai dạng và giới hạn kích thước.
- `notes.bookmarked_at` (bookmark): chỉ là một cột của bài nên **chịu đúng policy của `notes`** (chỉ chủ bài đọc và sửa), không có hàm security definer riêng. Trigger `notes_before_write` coi nó như đổi series hay chia sẻ: không đổi `updated_at`, không dựng lại `search`. `get_shared_note` **không trả** nó, nên khách có liên kết không thấy gì về bookmark. `check:security` kiểm cả bốn điều này.
- Bucket `note-images`: công khai để đọc, mỗi người chỉ thêm / thay / xoá trong thư mục `<user id>/` của mình (thư mục ngày cũ chỉ chủ site); bucket tự từ chối mọi thứ trừ PNG/JPG/WebP/GIF và tệp > 5 MB. **SVG bị loại có chủ đích** (mở trực tiếp, SVG có thể chạy script).

### 2.2 Mọi thao tác ghi kiểm tra lại người gọi
Mỗi server action gọi `requireUser()` (`lib/admin-guard.ts`; `requireAdmin()` cho việc chỉ chủ site làm: quản lý người ở trang People): lấy `getClaims()` bằng **phiên của chính người gọi**, rồi dùng client theo phiên đó. Quyền thật do RLS quyết định; các truy vấn liệt kê còn lọc thêm `owner_id` để không lẫn bài public của người khác vào danh sách quản lý. Không có đường nào dùng quyền cao hơn. `/admin` còn có hai lớp nữa: `src/proxy.ts` (chuyển người chưa đăng nhập về `/login`) và layout admin. `/admin/export` tự kiểm tra phiên trong route và chỉ xuất bài của người gọi.

### 2.3 Hàm database
- Mọi hàm: `set search_path = ''`, `revoke … from public` rồi cấp lại đúng role.
- Hàm đọc là **security invoker** (RLS vẫn áp); hàm security definer đều tự kiểm tra: `is_admin`, `search_my_notes` (chỉ bài `owner_id = auth.uid()`; `anon` không được gọi; kiểm tra tấn công gồm tìm bằng ký tự mẫu `%` `_` `\`), `get_shared_note` (chỉ trả bài `unlisted` đúng mã, và chỉ bốn cột), `review_digest` (token, chỉ bài của chủ site), `replace_quiz_bank` / `record_quiz_attempt` / `snapshot_note` (bài phải **thuộc người gọi**: vì chúng bỏ qua RLS nên nếu thiếu kiểm này, ai biết id bài là sửa được), cộng hai trigger và hàm tính vector (chỉ tính giá trị cho dòng đang ghi, `revoke` khỏi role API).
- Hàm quản trị series: `reorder_series` và `admin_series_summary` là **security invoker** và chỉ xét bài của chính người gọi. `reorder_series` ném `42501` với người chưa đăng nhập. Người ngoài (không đăng nhập) không có quyền `execute` (`revoke … from public, anon`). RLS bảo đảm một lần nữa: dù gọi thẳng, người không phải admin không sửa được dòng nào.
- Đầu vào của `reorder_series`: kiểu `uuid[]` (không nối chuỗi SQL), ≤ 500 phần tử, không lặp; danh sách phải **khớp đúng** tập bài hiện có của series nên không thể dùng nó để đụng tới bài của series khác (`n.series_slug = p_series_slug` có trong cả điều kiện cập nhật).

### 2.4 Markdown không chạy được script
Trình dựng Markdown **không dùng `rehype-raw`**, nên HTML thô trong nội dung không được diễn giải; nội dung bài không thể chèn script. Ảnh chỉ là `![alt](url)`. Liên kết giữa các bài (`[[…]]`) được giải thành đường dẫn nội bộ ở server.

### 2.5 Header an toàn
`next.config.ts` đặt: `X-Frame-Options: DENY` (chống nhúng khung), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt camera, micro, định vị, thanh toán.

### 2.6 Tính năng AI (`/admin/ai/*`)

Áp cho cả ba tính năng: Restructure with AI, Suggest details và Quiz me. Mô tả đầy đủ ở [ai/README.md](ai/README.md) mục 5 và [ai/quiz.md](ai/quiz.md) mục 2.8; tóm tắt:

- **Chỉ người đã đăng nhập và còn hạn mức gọi được:** mọi route đi qua `aiGuard`: kiểm `requireUser()` bằng phiên của chính người gọi (rồi `aiSpend`, mục 2.4b) (proxy cũng chặn `/admin`), yêu cầu `Content-Type: application/json` (form từ site khác không gửi được JSON nếu không qua preflight), và từ chối khi chưa cấu hình khoá (trừ các route quiz không gọi AI).
- **Khoá `OPENAI_API_KEY` chỉ ở server**, không bao giờ xuống trình duyệt. Lỗi trả cho người dùng là câu cố định, không bao giờ là nguyên văn phản hồi của API (có thể chứa một phần nội dung gửi đi); chi tiết chỉ ghi vào log server.
- **Dữ liệu rời hệ thống:** chữ của bài (kể cả bài `private`) được gửi tới OpenAI **chỉ khi bấm nút**; không có gì chạy nền. Cần cân nhắc nếu bài chứa bí mật.
- **Chữ dán từ web có thể chứa câu giả làm lệnh** ("bỏ qua mọi yêu cầu trước…"): mọi nội dung đưa cho model nằm trong thẻ dữ liệu và được dặn là dữ liệu, không phải chỉ thị; thẻ đóng xuất hiện trong nội dung bị vô hiệu (kể cả viết có khoảng trắng hoặc đổi hoa thường). Kết quả không bao giờ tự lưu và người dùng đọc nó trước khi áp dụng; hiển thị bằng cùng bộ render Markdown không cho HTML thô.
- **Chống mất chữ (Restructure):** kiểm tra không dùng AI (khối code, code inline, URL, ảnh, wiki link, con số phải còn nguyên; bản mới ngắn hẳn cũng có cảnh báo), cộng với `snapshot_note` giữ bản cũ trong lịch sử. **Chiều ngược lại** cũng được kiểm: số, link, ảnh, `[[wiki link]]`, code và thuật ngữ (từ viết tắt, định danh, tên riêng giữa câu) **có trong kết quả mà không có trong bản gốc** được liệt kê là "May be new" (`addedIn`), vì prompt cấm thêm kiến thức nhưng không gì khác phát hiện nếu nó lọt vào. Kiểm này **không** bắt được sự kiện mới viết bằng chữ thường hay câu đã đổi nghĩa (đảo phủ định, bỏ điều kiện, đổi thứ tự bước): người đọc vẫn phải đọc kết quả.
- **Quiz, các loại câu hỏi:** đáp án đúng, thuật ngữ bị ẩn và lời giải thích của câu điền/chọn nằm trong `note_quiz_questions.data`, chỉ ghi qua `replace_quiz_kind` (kiểm chủ bài và hình dạng, loại khác không bị đụng) và **không bao giờ gửi cho trình duyệt trước khi chấm**; việc chấm các loại này chạy ở server.
- **Quiz:** chữ của bài luôn đọc lại từ DB bằng phiên của chính người gọi, không lấy từ request; trình duyệt chỉ gửi **id** câu hỏi (câu hỏi, đáp án chuẩn và đoạn nguồn lấy từ DB, nên không ai sửa được chúng trước khi chấm; đoạn nguồn do server lấy nguyên văn theo số khối model chỉ ra); đáp án đúng chỉ trả về **sau khi** đã nộp câu trả lời; `note_quiz_questions` và `note_quiz_attempts` bật RLS, chỉ admin đọc, không có quyền ghi trực tiếp (chỉ qua `replace_quiz_bank` và `record_quiz_attempt`, hai hàm kiểm `is_admin()` và hình dạng dữ liệu, điểm tính trong DB); câu bỏ trống luôn là "skipped" do server quyết định.
- **Chi phí:** mỗi lần gọi tính vào hạn mức theo người (mục 2.4b) và có giới hạn kích thước và thời gian; hạn mức chi tiêu đặt ở phía OpenAI.

## 2.4b Hạn mức AI: tiền của chủ site

Khoá OpenAI là của chủ site, nên mỗi lần AI thật sự được gọi phải tính vào hạn mức của **người bấm**, ở nơi không thể bỏ qua:
- **Đếm ở database, không ở giao diện.** `ai_spend()` (security definer, lấy người gọi từ `auth.uid()`) kiểm và tăng bộ đếm trong **một câu lệnh**: nhiều yêu cầu cùng lúc cho lượt cuối chỉ một cái qua (phép thử: 8 yêu cầu song song, đúng 1 được). Chủ site không bị giới hạn. Người mới có 0.
- **Route AI gọi nó ngay trước khi gọi model** (`aiSpend` trong `lib/ai-route.ts`), sau khi đã kiểm tra đầu vào. Gọi thẳng API mà không qua nút cũng bị chặn (HTTP 429). Việc "tắt nút" trên giao diện chỉ là lịch sự.
- **Lần gọi lỗi được hoàn lại** (`ai_refund`); token thật được ghi (`ai_add_tokens`) để chủ site thấy ai tốn bao nhiêu. Hai bảng `user_settings`, `ai_usage` không có policy và không có grant: chỉ các hàm chạm tới chúng.
- Chủ site chỉ thấy **con số** (lượt, token, hạn mức) của từng người, không thấy nội dung họ gửi cho AI.
- Giới hạn mỗi lần gọi vẫn còn nguyên (độ dài đầu vào, `maxDuration`, số nhóm của quiz), nên chi phí tối đa của một người trong ngày = hạn mức × chi phí tối đa của một lần.

## 2.5 Service-role key trên server (trang People)

Key này **bỏ qua mọi quy tắc** (RLS, quyền bảng). Cách hạn chế rủi ro:
- Chỉ một file tạo client dùng nó (`src/lib/supabase/admin.ts`, `import "server-only"`: build lỗi nếu một component client import nó). Chỉ có server action của trang People và hành động đổi mật khẩu của chính người dùng (xoá cờ `must_change_password`) gọi tới.
- `adminCall()` hỏi `is_admin()` bằng **phiên của người gọi** rồi mới tạo client; người không phải chủ site không bao giờ chạm tới code dùng key.
- Không thể quản lý chủ site qua web (`loadManageableUser` từ chối), nên không ai khoá hay xoá được chủ site từ giao diện; không xoá được chính mình.
- Đặt lại mật khẩu và đổi email **ngắt mọi phiên** của người đó (`admin_revoke_sessions`); token đang dùng còn sống tối đa khoảng một giờ nhưng không gia hạn được. Xoá tài khoản cũng ngắt phiên trước.
- Mọi thao tác tạo/đặt lại/đổi email/xoá/đổi hạn mức AI được ghi vào `admin_audit` (không ai sửa hay xoá được qua API; không khoá ngoại nên bản ghi còn sau khi tài khoản bị xoá).
- **Chủ site không đọc được bài của người khác**: các hàm liệt kê người (`admin_list_users`, `admin_get_user`) không trả số bài hay nội dung. Có thể xoá một tài khoản (mất hết bài của họ), nhưng không xem được trước.
- Nếu key bị lộ: đổi (rotate) trong Supabase → Project Settings → API rồi cập nhật Vercel; sau đó xem `admin_audit` và danh sách tài khoản.

## 3. Nhắc ôn qua email mà không cần service-role key

Vercel cần biết bài nào đến hạn, nhưng lịch ôn là dữ liệu riêng của từng người (RLS). Cron không cần và **không dùng service-role key**. Cách làm:
- Hàm `review_digest(token, today)` là "cửa hẹp": trả **chỉ** `note_id`, tiêu đề, ngày đến hạn (≤ 50 dòng) và chỉ cho ai biết token. DB chỉ lưu **SHA-256** của token trong `private_config`.
- Token sai hoặc thiếu nhận **kết quả rỗng, không lỗi** (không dò được gì); token phải ≥ 16 ký tự.
- Route `/api/cron/review-digest` chỉ nhận `Authorization: Bearer CRON_SECRET`, so sánh **thời gian hằng số** (`timingSafeEqual` trên hai băm cùng độ dài; `lib/cron-auth.ts`, có test); secret thiếu hay < 16 ký tự thì không bao giờ qua.
- Khoá `Idempotency-Key` của Resend dựng từ ngày + băm nội dung: gọi lại không gửi email hai lần, nội dung đổi thì khoá đổi.
- Lưu ý còn lại: tiêu đề bài **kể cả bài private** xuất hiện trong email; email chỉ đi tới `REVIEW_EMAIL_TO`.

## 4. Bản nháp trong trình duyệt
Bản nháp ở `localStorage` có thể chứa chữ của bài private. Nó chỉ nằm ở trình duyệt của người dùng, quá 30 ngày bị bỏ, và không bao giờ tự đẩy lên server. Dùng máy chung thì xoá bằng nút Discard.

## 5. Kiểm chứng

- **Có bộ test tấn công tự động** `npm run check:security` (mục "Kiểm thử tấn công" bên dưới), chạy trên máy và trên GitHub Actions khi đổi `supabase/**`. Khi thêm hàm hay policy mới, thêm một phép thử vào đó (và chạy "ngược": làm yếu chỗ bảo vệ rồi xem phép thử có đỏ không) rồi thử thêm bằng `psql` (đặt role và `request.jwt.claims`).
- **Đã kiểm khi thêm quản lý series** (trên DB local, trong một giao dịch rồi hoàn tác, dữ liệu giả đã xoá): 19 phép thử SQL gồm thứ tự đúng, từ chối người ngoài và tài khoản không phải admin, từ chối id lạ / thiếu / lặp / series đã đổi, trigger không đổi `updated_at` / vector khi chỉ đổi vị trí và vẫn đổi khi sửa chữ, phân quyền `execute`.
- Test đơn vị (Vitest, chạy bằng `npm test`) bao phủ: validate đầu vào series (`parseOrderInput`), xác thực cron, khớp wikilink, bản nháp, ảnh, nhắc ôn, mục lục, front matter…

## 6. Rủi ro còn lại / nên làm

| Mức | Việc |
|---|---|
| Đã làm | Script kiểm tấn công (`scripts/security-check.mjs`, mô hình từ cloud-cert-prep): đọc, sửa, xoá bài của người khác, gọi hàm từ ngoài, liên kết chia sẻ, hạn mức AI, quản lý người, bookmark… |
| Nên làm | Bật MFA cho tài khoản admin (Supabase Auth). |
| Thấp | Không có giới hạn tốc độ cho `/login`; Supabase Auth có giới hạn riêng. |
| Thấp | Ai có liên kết đều xem được, kể cả khi người nhận chia sẻ lại: liên kết không gắn với một người. Thu hồi bằng "Make a new link" hoặc "Stop sharing". Mã nằm trong địa chỉ nên có thể còn trong lịch sử trình duyệt, tin nhắn và log của proxy của người nhận. |
| Biết trước | Email nhắc ôn chứa tiêu đề bài private. |
| Biết trước | "Restructure with AI" gửi chữ của bài (kể cả private) tới OpenAI khi bấm nút. |

## Kiểm thử tấn công giữa hai người dùng

`npm run check:security` (cần Supabase local đang chạy và đã áp mọi migration; nó từ chối chạy nếu `NEXT_PUBLIC_SUPABASE_URL` không phải localhost) tạo ba tài khoản thử (A chủ site, B và C là người được mời) rồi, từ phía B và khách chưa đăng nhập, thử đọc, sửa, xoá, chuyển giao bài của A; xem lịch sử, lịch ôn, quiz, dấu tô của A; gọi hàm quiz, `snapshot_note`, `reorder_series` lên bài của A; tìm trong bài của A (kể cả bằng ký tự mẫu `%` `_` `\`); đoán, chọn hay lấy lại mã chia sẻ; tải ảnh vào thư mục của A hoặc xoá ảnh của A; vượt hạn mức AI; quản lý người dùng không phải chủ site; bookmark bài của A; lấy tiêu đề của B qua email nhắc. Mọi thử nghiệm đều phải bị từ chối. Chạy sau **mọi** thay đổi migration (RLS, quyền, hàm). Script đã được thử ngược nhiều lần (mở cố ý một policy rò rỉ, bỏ luật của trigger thì nó báo FAIL đúng chỗ). **Trên máy local, 6 phép thử về ảnh báo đỏ** (lỗi 503 "name resolution failed") vì stack local khởi động không có Storage (`-x storage-api`); trên GitHub Actions thì chúng chạy và xanh. Job `.github/workflows/security.yml` chạy nó khi đổi `supabase/**`, chính script hoặc workflow đó.
