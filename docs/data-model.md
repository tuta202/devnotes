# Mô hình dữ liệu

Tất cả nằm trong schema `public` của Supabase Postgres, tạo bởi 26 migration trong `supabase/migrations/` (áp theo thứ tự tên tệp). Mọi hàm có `set search_path = ''` và quyền `execute` được thu hồi rồi cấp lại đúng role cần.

## 1. Bảng

```mermaid
erDiagram
  auth_users ||--o| admins : "là chủ site"
  auth_users ||--o{ notes : "sở hữu"
  notes ||--o{ note_revisions : "lịch sử"
  notes ||--o| note_reviews : "lịch ôn"
  notes ||--o| note_highlights : "dấu tô"
  notes ||--o| note_reads : "đã đọc"
```

| Bảng | Nội dung | Ai đọc / ghi |
|---|---|---|
| `admins` | `user_id` của tài khoản admin. Thêm **bằng tay** (SQL editor hoặc `create-owner.mjs`), không từ app. | Không ai qua API (đã `revoke all`); chỉ `is_admin()` đọc. |
| `notes` | Một bài: `owner_id` (**người sở hữu**, mặc định là người đang đăng nhập), `slug` (duy nhất **trong sổ của mỗi người**, không cần khác nhau giữa những người), `share_token` (32 ký tự hex ngẫu nhiên, **có đúng khi bài là `unlisted`**, do trigger đặt và xoá; client không chọn được), `title`, `content_md` (nguồn sự thật), `excerpt`, `status` (`private` / `unlisted`; **`published` bị ràng buộc `notes_never_public` từ chối**), `tags text[]`, `search tsvector`, `created_at`, `updated_at`, `bookmarked_at` (lúc người sở hữu đánh dấu bài; `null` = không đánh dấu; chỉ là dữ liệu riêng của chủ bài, **không** nằm trong `get_shared_note`), và 3 cột series. (`excerpt` luôn do app tính từ chữ khi lưu; cột `published_at` cũ đã bị xoá.) | **`anon` không đọc được bảng này**; mỗi người đọc và ghi **bài của chính mình** (`owner_id = auth.uid()`) và không chuyển được bài cho người khác. Bài `unlisted` chỉ mở được qua `get_shared_note(mã)`. |
| `note_revisions` | Trạng thái của bài **trước** một lần đổi nội dung (tiêu đề, văn bản, tóm tắt tự sinh, tag) cùng `content_length`. | Chủ của bài đọc; chỉ trigger ghi. |
| `note_reviews` | Lịch ôn của một bài: `step` (0..20), `due_on`, `last_reviewed_on`, `review_count`. Khoá chính `note_id`, xoá theo bài. | Chủ của bài (cả đọc lẫn ghi); role `anon` không có quyền gì. Mỗi bài thuộc một người nên **lịch ôn tự tách theo người**. |
| `note_highlights` | Dấu tô của một bài (`items jsonb`: danh sách `{id, quote, prefix, suffix, t, n?, note?}`, tối đa 200, ≤ 700 KB; `n` là số bản sao của đoạn trích đứng trước nó trong bài lúc tô, để phân biệt các bản sao giống hệt nhau; `note` là ghi chú của người đọc, ≤ 1.000 ký tự, bỏ trống thì không có trường này). Khoá chính `note_id`, xoá theo bài. | Chủ của bài **chỉ đọc**; **không ai ghi trực tiếp** (không có quyền insert/update/delete): chỉ ba hàm `add_note_highlights`, `remove_note_highlights` và `set_note_highlight_note` ghi. `anon` không có quyền gì. |
| `note_reads` | Dấu **đã đọc** của một bài: có dòng = chủ bài đã đọc, không có dòng = chưa đọc. Cột `note_id` (khoá chính, xoá theo bài) và `read_at` (lúc đánh dấu lần đầu, mặc định `now()`). Không có cột người dùng: chủ là chủ của bài. Là bảng riêng nên đánh dấu **không phải là sửa bài** (không đổi ngày "updated" hay cột `search`). | Chủ của bài **đọc, thêm và xoá** qua RLS (policy kiểm `notes.owner_id = auth.uid()`); **không ai sửa** một dòng (không có quyền update) và client chỉ được đặt cột `note_id` (không chọn được `read_at`). `anon` không có quyền gì. |
| `user_settings` | Mỗi người: `ai_per_day` (0..500, mặc định 0 = AI tắt; chủ site không bị giới hạn) và `review_email` (có muốn email nhắc ôn không; chủ site hiện có được bật sẵn). | Không ai qua API; chỉ các hàm `my_account`, `set_my_review_email`, `admin_set_ai_limit`. |
| `ai_usage` | Mỗi người mỗi ngày (giờ Việt Nam): số lần dùng AI và số token. Giữ 60 ngày. | Không ai qua API; chỉ `ai_spend`, `ai_refund`, `ai_add_tokens`, `admin_ai_overview`. |
| `admin_audit` | Ai tạo / đặt lại mật khẩu / đổi email / xoá tài khoản nào, lúc nào (`action` chỉ nhận bốn giá trị). **Không khoá ngoại** nên còn lại sau khi tài khoản bị xoá. | Không ai qua API (không policy, không grant); chỉ `admin_log` (ghi) và `admin_list_audit` (đọc), cả hai chỉ chủ site. |
| `private_config` | Cặp khoá–giá trị bí mật của server (hiện chỉ `digest_token_sha256`: **băm SHA-256** của token cron). Bật RLS, **không có policy nào**. | Không ai qua API. |

Ràng buộc đáng chú ý trên `notes`: `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` và ≤ 100 ký tự; tiêu đề 1..200; tóm tắt ≤ 500; **`content_md` ≤ 200.000 ký tự** (giữ vector tìm kiếm xa giới hạn 1 MB của `tsvector`); tối đa 10 thẻ; cột series hoặc có cả `series_title` và `series_slug` hoặc không có cái nào; `series_order` trong 0..9999. Luật ở form (`note-schema.ts`, zod) khớp với các ràng buộc này, nên lỗi hiện ra ở form trước khi DB phải từ chối.

Chỉ mục: `notes(owner_id, updated_at desc)` (danh sách của mỗi người), unique `(owner_id, slug)`, unique `share_token where share_token is not null`, GIN trên `tags` và trên `search` (dùng cho `search_my_notes`), `notes(series_slug, series_order) where series_slug is not null` (series), `notes(owner_id, bookmarked_at desc) where bookmarked_at is not null` (danh sách bookmark của mỗi người; một phần nên rất nhỏ), `note_revisions(note_id, created_at desc)`, `note_reviews(due_on)`.

## 2. Hàm (RPC)

| Hàm | Kiểu | Việc |
|---|---|---|
| `is_admin()` | security definer | Người gọi có trong `admins` không. Dùng trong policy (viết `(select public.is_admin())` để Postgres tính một lần). |
| `get_shared_note(token)` | security definer | Bài **`unlisted`** có mã đó, chỉ trả `title, content_md, excerpt, updated_at` và `series_title, series_position, series_count` (không id, slug, thẻ; về series chỉ có tên và chỗ đứng: vị trí tính trong **mọi** bài của series của cùng chủ, theo thứ tự trang series; không bao giờ có tiêu đề hay mã của bài khác): cửa duy nhất cho người chưa đăng nhập. Security definer **vì `anon` không có policy SELECT** nào. |
| `renew_share_link(note_id)` | security invoker | Mã mới cho bài đang chia sẻ **của người gọi** (đặt về private rồi unlisted trong một giao dịch); bài của người khác, bài private hoặc không tồn tại cho `null`. |
| `admin_series_summary()` | security invoker | Một dòng cho mỗi series **của người gọi**: số bài, lần sửa gần nhất. Hai người có thể cùng có series "react"; mỗi người chỉ thấy của mình. |
| `reorder_series(series_slug, ids[])` | security invoker | Đặt thứ tự một series **của người gọi** (mục 5); không trả gì (app tự làm mới trang chia sẻ sau khi lưu thứ tự). |
| `admin_list_users()`, `admin_get_user(id)` | security definer | Ai có tài khoản (email, ngày tạo, lần hoạt động cuối, có phải chủ site không). **Không** số bài hay nội dung. Chỉ chủ site. |
| `ai_spend()`, `ai_refund()`, `ai_add_tokens(n)` | security definer | Lấy **một** lượt AI của người gọi nếu còn (nguyên tử); hoàn lại một lượt; cộng token. Người gọi luôn là `auth.uid()`. |
| `my_account()`, `set_my_review_email(on)` | security definer | Cái người dùng thấy về chính mình (hạn mức, đã dùng, có bật email không) và công tắc email của họ. |
| `admin_set_ai_limit(id, n)`, `admin_ai_overview()` | security definer | Chủ site đặt hạn mức (0..500; từ chối chủ site) và xem lượt/token của từng người. Chỉ chủ site. |
| `review_digest_people(token, today)` | security definer | Bài đến hạn **gom theo người** cho email hằng ngày, chỉ cho người đã bật (và chủ site); tối đa 50 bài mỗi người, 200 người. Chỉ trả lời khi token đúng. |
| `admin_revoke_sessions(id)` | security definer | Xoá mọi phiên của một người (sau đặt lại mật khẩu, đổi email, xoá). Từ chối chủ site. Chỉ chủ site gọi. |
| `admin_log(...)`, `admin_list_audit(limit)` | security definer | Ghi / đọc nhật ký hoạt động. Người ghi luôn là người gọi, không phải tham số. Chỉ chủ site. |
| `review_digest(token, today)` | security definer | Danh sách bài đến hạn ôn cho email hằng ngày, **chỉ bài của chủ site** (email gửi tới địa chỉ của chủ site); **chỉ trả lời khi token đúng** (mục 6). |
| `search_my_notes(query, status, tag, limit, offset, bookmarked)` | security definer | Tìm trong tiêu đề, slug **và nội dung** bài **của người gọi** (kiểm `owner_id = auth.uid()` ngay trong hàm vì nó bỏ qua RLS để gọi `fold_accents`; `anon` không được gọi). Dùng cột `search` (từ nguyên dạng và đã bỏ dấu), nên "lap trinh" ra "lập trình"; tiêu đề/slug khớp một phần (ký tự `%` `_` `\` được escape). Trả thêm `snippet` (đoạn khớp, từ khớp nằm giữa `chr(1)` và `chr(2)`, chỉ cắt cho các dòng của trang), `total` (tổng số khớp) và `bookmarked_at`. `bookmarked = true` chỉ giữ các bài đã đánh dấu (`null` hoặc `false` = không thu hẹp). Xếp: khớp tên, độ khớp, ngày sửa. |
| `add_note_highlights(note, items)`, `remove_note_highlights(note, ids[])` | security definer | Cách **duy nhất** ghi `note_highlights`. Kiểm bài **thuộc người gọi** (`P0002` nếu không), chỉ giữ các trường đã biết của mỗi dấu tô, từ chối dấu tô sai dạng hoặc **thiếu trường** (`22023`; `n` nếu có phải là số nguyên 0 đến 9999), bỏ qua dấu tô đã có (cùng id, hoặc cùng đoạn trích và ngữ cảnh trước và cùng `n`; dấu tô cũ không có `n` thì chỉ cần cùng đoạn trích và ngữ cảnh trước), giữ 200 dấu: dấu **có ghi chú** ở lại trước, rồi đến các dấu mới nhất. `note` nếu có phải là chuỗi ≤ 1.000 ký tự (khác thì `22023`; chỉ toàn khoảng trắng thì bỏ). Sửa danh sách trong **một câu lệnh** nên hai thiết bị cùng thêm không ghi đè nhau. |
| `set_note_highlight_note(note, id, text)` | security definer | Đặt, đổi hoặc (text rỗng/null) bỏ ghi chú của **một** dấu tô đã có. Kiểm bài **thuộc người gọi** và dấu tô **có tồn tại** (`P0002` nếu không), text ≤ 1.000 ký tự và id 1 đến 40 ký tự (`22023`). Thu hồi quyền của `public`, `anon`; `authenticated` được chạy. |
| `fold_accents(text)`, `notes_search_vector(...)` | hàm nội bộ | Tính vector tìm kiếm; `revoke` khỏi mọi role API. |

Các hàm đọc dùng **security invoker** nên RLS vẫn quyết định thấy gì; chỉ những hàm buộc phải vượt RLS (bài unlisted, token cron) mới là security definer và chúng kiểm tra điều kiện bên trong.

## 3. Trigger trên `notes`

- **`notes_before_write`** (BEFORE INSERT OR UPDATE, security definer): đặt `share_token` theo trạng thái (có đúng khi `unlisted`, client không chọn được), đặt `updated_at = now()` và dựng lại `search`. **Trường hợp đặc biệt:** nếu một UPDATE chỉ đổi `series_order`, trạng thái, `share_token` hoặc `bookmarked_at` (chữ của bài y nguyên) thì giữ nguyên `updated_at` và `search` rồi thoát luôn. Lý do: dựng lại vector đọc toàn bộ văn bản (≤ 200.000 ký tự, hai lần vì bỏ dấu); đổi vị trí trong series không phải là sửa bài, không được làm "Edited" nhảy sang hôm nay (kể cả `lastmod` trong sitemap). Mọi cập nhật khác hành xử như cũ.
- **`notes_snapshot`** (BEFORE UPDATE, security definer): khi **tiêu đề / văn bản / tóm tắt / tag** đổi và chưa có bản nào trong 5 phút gần nhất thì chép trạng thái cũ vào `note_revisions`, rồi chỉ giữ 50 bản mới nhất của bài. Nhờ vậy một loạt Ctrl+S liên tiếp giữ lại trạng thái *trước* loạt đó, và đổi thứ tự series không tạo bản lịch sử.

## 4. Tìm kiếm không dấu

Cấu hình `simple` của Postgres (không stemming) để chữ Việt và thuật ngữ code khớp đúng như viết. Vector của một bài = tiêu đề (trọng số A), thẻ (B), nội dung (C); **mỗi từ có dấu được lưu hai lần: nguyên dạng và đã bỏ dấu** (`unaccent`: ă â ê ô ơ ư và dấu thanh bị bỏ, `đ` thành `d`). Từ không dấu giống nhau ở hai dạng nên văn bản tiếng Anh không phình ra.

| Truy vấn | Kết quả |
|---|---|
| `lap trinh` | khớp dạng bỏ dấu của "lập trình" |
| `lập trình` | khớp dạng nguyên (và chỉ chữ đúng dấu đó) |
| `lập trinh` | mỗi từ khớp một trong hai dạng |

Việc nặng làm **lúc lưu**; `search_my_notes()` dùng lại vector đó, nên tìm vẫn là một lần quét chỉ mục GIN (cộng đoạn trích cho tối đa 20 dòng của trang). Migration `20261205000100_search_without_accents.sql` cũng dựng lại vector của bài đã có, **tắt trigger đúng một câu lệnh đó** để không đụng `updated_at` và lịch sử.
`fold_accents` gọi `unaccent` bằng dạng hai tham số (chỉ rõ từ điển) vì hàm chạy với `search_path` rỗng.

## 5. Quản lý thứ tự series: `reorder_series`

Đầu vào: slug series và **danh sách id của MỌI bài trong series**, từ đầu đến cuối. Thứ tự các bước (một giao dịch):

1. Phải đăng nhập (`42501`); chỉ xét bài của chính người gọi; từ chối danh sách rỗng / quá 500 bài (`22023`) hoặc có id lặp.
2. `perform 1 … for update`: **khoá mọi bài của series** (sắp theo `id` để tránh khoá chéo), nên hai lần lưu cùng lúc xếp hàng chứ không xen kẽ.
3. Đếm: số bài của series phải **bằng** số id gửi lên và **mọi** id phải thuộc series. Sai một chút (thiếu, thừa, id lạ) là từ chối cả lần gọi với `the series has changed`, không ghi gì. Đây là hàng rào chống "trang cũ": một tab mở từ trước không thể làm xáo trộn series đã đổi từ chỗ khác.
4. **Một câu `UPDATE … FROM unnest(ids) WITH ORDINALITY`** đặt `series_order = vị trí`, kèm `series_order is distinct from vị trí`: **chỉ ghi các dòng thật sự đổi chỗ** (đổi chỗ hai bài ghi hai dòng, không ghi cả series). Nhờ trigger ở mục 3, mỗi dòng ghi rất rẻ.
5. Không trả gì (kiểu `void`).

Ứng dụng ánh xạ thông báo lỗi của DB sang câu cố định (`SERIES_ERRORS` trong `lib/series-order.ts`), không in nguyên văn lỗi.

## 6. Lịch ôn và khoá cron

`note_reviews` tách khỏi `notes` có chủ đích: lịch không đọc được qua API công khai và lưu một lần ôn không bao giờ làm đổi "updated" của bài. `private_config` giữ `digest_token_sha256`; hàm `review_digest` so **băm** của token người gọi với giá trị đó (và đòi token ≥ 16 ký tự). Token sai hay thiếu nhận về **kết quả rỗng, không phải lỗi**, để không dò ra được gì. Hàm chỉ trả `note_id`, tiêu đề, ngày đến hạn, tối đa 50 dòng.

## 7. Lịch sử migration

| Migration | Việc |
|---|---|
| `20261201000000_notes` | Bảng `notes`, `admins`, RLS, trigger, hàm đọc công khai |
| `20261201000100_note_images` | Bucket `note-images` (PNG/JPG/WebP/GIF, ≤ 5 MB), quyền chỉ admin ghi |
| `20261201000200_series_revisions` | Series (3 cột, `get_series`, `list_series`), `note_revisions` + trigger |
| `20261201000300_note_reviews` | Bảng lịch ôn |
| `20261202000100_review_digest` | `private_config`, `review_digest` |
| `20261204000100_wikilink_sources` | `list_wikilink_sources` (backlinks nhẹ) |
| `20261205000100_search_without_accents` | Tìm không dấu + dựng lại vector |
| `20261206000100_series_admin` | Trigger bỏ qua đổi vị trí thuần, `admin_series_summary`, `reorder_series` |
| `20261208000100_note_quiz` | `note_quiz_questions` (bộ câu hỏi của một bài + thống kê từng câu), `note_quiz_attempts` (mỗi lần quiz), `replace_quiz_bank`, `record_quiz_attempt`. Cả hai bảng chỉ **chủ của bài** đọc được và **không có quyền ghi trực tiếp**: ghi qua hai hàm (kiểm bài **thuộc người gọi** và hình dạng dữ liệu; điểm do DB tính từ verdict, không tin client). Xoá bài thì xoá theo (cascade). |
| `20261209000100_quiz_limits` | Nâng trần của Quiz, **không đổi dữ liệu**: `replace_quiz_bank` nhận 1 tới **40** câu (trước 30), `record_quiz_attempt` nhận 1 tới **20** câu (trước 8) và ràng buộc `total` của `note_quiz_attempts` rộng ra 1 tới 20. Hai hàm được tạo lại cùng thân, chỉ đổi con số. Áp lên cloud **trước** khi deploy code cần các trần mới. |
| `20261210000100_quiz_source` | Thêm cột `source text not null default ''` (≤ 2.000 ký tự) vào `note_quiz_questions`: **đoạn của bài mà câu hỏi được viết ra từ đó**, server lấy nguyên văn theo số khối model chỉ ra. Dùng khi chấm thay cho cả bài. Hàm `replace_quiz_bank` được tạo lại cùng thân, thêm trường `source`. Chỉ thêm: câu cũ có `source` rỗng và vẫn dùng được. Áp **trước** khi deploy code đọc cột này (mọi route quiz đọc `source`). |
| `20261221000100_quiz_kinds` | Quiz có thêm **loại câu hỏi** (điền chỗ trống, chọn đáp án): `note_quiz_questions.kind` (mặc định `essay`) và `data` (jsonb ≤ 4.000), hàm `replace_quiz_kind(note, kind, hash, questions)` (thay **một loại**, kiểm hình dạng bằng `quiz_item_valid`, chỉ chủ bài), `replace_quiz_bank` nay chỉ thay câu mở, `record_quiz_attempt` nhận nguồn `auto`. Cộng thêm: **áp TRƯỚC khi deploy** (code cũ vẫn chạy). `check:security` kiểm và đã chạy ngược (bỏ kiểm hình dạng hoặc cho `replace_quiz_bank` xoá hết thì đỏ). |
| `20261211000100_note_owner` | **Mỗi bài thuộc một người.** Thêm `notes.owner_id` (bài hiện có được gán cho admin duy nhất; nếu có số admin khác 1 thì migration dừng, không đoán), đổi chỉ mục slug (duy nhất theo người; duy nhất toàn site cho bài public/unlisted), thay mọi policy "admin" bằng "chủ bài" cho `notes`, `note_revisions`, `note_reviews`, hai bảng quiz; `replace_quiz_bank`, `record_quiz_attempt`, `snapshot_note` kiểm bài thuộc người gọi (chúng là security definer nên **phải** kiểm); `reorder_series`, `admin_series_summary` chỉ xét bài của người gọi; `review_digest` chỉ liệt kê bài của admin (email gửi tới admin, không lộ tiêu đề của người khác); ảnh mới nằm dưới thư mục `<user id>/`, thư mục ngày cũ vẫn mở cho admin. Có policy SELECT trên ảnh của mình để Storage API cho phép thay/xoá. |
| `20261212000100_no_public_notes` | **Bỏ đăng công khai.** Bài `published` thành `unlisted` (giữ nguyên `updated_at`, liên kết cũ vẫn mở), thêm `notes_never_public` (`status <> 'published'`), bỏ policy "published notes are public" và `revoke select` của `anon`, `get_public_note` chỉ trả bài `unlisted`. Tương thích với code cũ (trang công khai của nó chỉ còn trống). |
| `20261212000200_drop_public_functions` | Xoá `search_notes`, `list_tags`, `get_series`, `list_series`, `list_wikilink_sources` và bỏ cột `published_count` của `admin_series_summary`. **Áp SAU khi deploy code mới** (code cũ còn gọi các hàm này). |
| `20261213000100_user_management` | **Trang People.** `admin_audit` + `admin_log`, `admin_list_audit`, `admin_list_users`, `admin_get_user`, `admin_revoke_sessions` (xem mục 1 và 2). Chỉ thêm, nên áp **trước** khi deploy code dùng chúng. |
| `20261219000100_note_highlights` | Bảng `note_highlights` + `add_note_highlights` / `remove_note_highlights` (dấu tô đồng bộ giữa thiết bị). **Chỉ thêm**: áp **trước** khi deploy. |
| `20261223000100_highlight_occurrence` | `add_note_highlights` nhớ thêm `n` (bản sao thứ mấy của đoạn trích) và từ chối dấu tô thiếu trường (trước đây thiếu trường vẫn lọt qua vì `jsonb_typeof(null) <> 'string'` ra null). Cùng tên và tham số, dấu tô cũ không có `n` vẫn chạy như trước. **Chỉ thêm**: áp **trước** khi deploy (áp sau thì `n` bị bỏ khi lưu, chỉ mất khả năng phân biệt bản sao giống hệt). |
| `20261224000100_highlight_notes` | Dấu tô mang được ghi chú (`note`, ≤ 500 ký tự): `add_note_highlights` giữ `note` và khi quá 200 thì bỏ dấu trơn cũ nhất trước dấu có ghi chú; hàm mới `set_note_highlight_note`. `add_note_highlights` cùng tên và tham số. **Chỉ thêm**: áp **trước** khi deploy (code gọi hàm mới; áp sau thì lưu ghi chú báo lỗi). |
| `20261225000100_note_reads` | Bảng `note_reads` (dấu đã đọc của từng bài, RLS theo chủ bài, không có hàm RPC). **Chỉ thêm**: áp **trước** khi deploy (code đọc và ghi bảng mới; áp sau thì danh sách vẫn hiện nhưng không có dấu, và nút "Mark as read" báo lỗi). |
| `20261226000100_longer_highlight_notes` | Ghi chú trên dấu tô dài tối đa **1.000** ký tự (trước là 500): `add_note_highlights` và `set_note_highlight_note` được định nghĩa lại, chỉ đổi giới hạn. **Áp trước** khi deploy (code mới cho phép ghi chú mà hàm cũ từ chối; code cũ vẫn chạy với hàm mới). |
| `20261228000100_search_snippet` | `search_my_notes` không còn cắt lại đoạn trích đã cắt (trước đây Postgres gộp truy vấn con nên mỗi đoạn bị cắt thêm một lần): khớp đúng chữ đã viết nhanh hơn khoảng 45%, chỉ khớp khi bỏ dấu khoảng 30%. Kết quả không đổi. Cùng tên, tham số và cột nên áp **trước hoặc sau** khi deploy. |
| `20261227000100_note_counts` | Thêm `my_note_counts()` và `my_tag_counts()` (security invoker): số đếm của trang danh sách và số bài theo tag do database tính, không còn bị cắt ở 1000 dòng. **Áp trước** khi deploy (chỉ thêm). |
| `20261220000100_shared_note_series` | `get_shared_note` thêm ba cột `series_title`, `series_position`, `series_count` (drop rồi tạo lại vì đổi kiểu kết quả). Cộng thêm cho code cũ (nó bỏ qua cột lạ): **áp TRƯỚC khi deploy**. Chỉ đếm bài của cùng chủ. `check:security` kiểm: khoá chặn chéo chủ, vị trí đổi ngay khi sắp lại, không lộ gì của bài khác; đã chạy ngược (bỏ ràng buộc chủ thì hai phép thử đỏ). |
| `20261218000100_reorder_series_void` | `reorder_series` không còn trả về gì (xoá và tạo lại hàm, quyền như cũ). Áp trước hoặc sau khi deploy đều được: app chỉ nhìn lỗi. |
| `20261217000100_drop_published_at` | Xoá cột `notes.published_at` (ngày đăng công khai, không còn dùng) và chỉ mục `notes_published_idx`. Không hàm nào dùng nó nên áp **trước hoặc sau** khi deploy. |
| `20261216000100_search_my_notes` | `search_my_notes(...)`: tìm toàn văn trong bài của chính người gọi, kèm đoạn trích. **Chỉ thêm**: áp **trước** khi deploy. |
| `20261215000100_share_links` | **Liên kết chia sẻ bằng mã ngẫu nhiên.** Thêm `notes.share_token` (kiểm định dạng, unique, bắt buộc khớp trạng thái: có đúng khi `unlisted`), viết lại `notes_before_write` (trigger đặt/giữ/xoá mã; chia sẻ hay đổi series_order không phải là sửa bài nên không đổi `updated_at`), cấp mã cho các bài `unlisted` hiện có, thêm `get_shared_note` và `renew_share_link`. **Chỉ thêm**: áp **trước** khi deploy. |
| `20261215000200_drop_slug_links` | Xoá `get_public_note(slug)` và chỉ mục `notes_shared_slug_key`. Áp **sau** khi deploy; từ đó liên kết kiểu `/p/<slug>` ngừng mở. |
| `20261214000100_ai_limits_and_digests` | **Hạn mức AI và email theo người.** `user_settings`, `ai_usage`, `ai_spend`, `ai_refund`, `ai_add_tokens`, `my_account`, `set_my_review_email`, `admin_set_ai_limit`, `admin_ai_overview`, `review_digest_people`; thêm `ai_limit_changed` vào nhật ký. Chủ site hiện có được đặt `review_email = true` (không đổi hành vi). Chỉ thêm, áp **trước** khi deploy. `review_digest` cũ vẫn còn cho code cũ. |
| `20261207000100_snapshot_note` | `snapshot_note(note)`: chép **bản hiện tại** của một bài vào lịch sử ngay, bất kể luật 5 phút (chỉ bài của người gọi; không chép trùng bản mới nhất). "Restructure with AI" gọi nó trước khi thay chữ. |
| `20261222000100_bookmarks` | **Bookmark.** Thêm `notes.bookmarked_at` (+ chỉ mục một phần theo chủ bài), mở rộng điều kiện "không phải sửa bài" của `notes_before_write` (đánh dấu không đổi `updated_at`, không dựng lại `search`), và thay `search_my_notes` bằng bản có tham số `p_bookmarked` và cột `bookmarked_at` (xoá rồi tạo lại vì kiểu kết quả đổi; cách gọi cũ 5 đối số vẫn chạy). Không cần hàm mới: quyền sửa đã do policy "owner updates own notes" quyết định. **Áp TRƯỚC khi deploy** (code cũ vẫn chạy). `check:security` kiểm (người khác không đánh dấu hay đọc được, trang chia sẻ không lộ, không đổi `updated_at`) và đã chạy ngược (bỏ `bookmarked_at` khỏi điều kiện trigger thì đỏ). |

**Thứ tự áp lên cloud:** `20261211000100_note_owner` và `20261212000100_no_public_notes` **trước** khi deploy code tương ứng (code cũ vẫn chạy với chúng: bài đều của admin, `owner_id` mặc định theo người gọi, thư mục ảnh cũ còn mở cho admin, trang công khai cũ chỉ còn trống); `20261212000200_drop_public_functions` **sau** khi deploy. Cũng vậy với bước liên kết chia sẻ: `20261215000100_share_links` **trước**, `20261215000200_drop_slug_links` **sau**. `20261220000100_shared_note_series` **trước** khi deploy (code cũ bỏ qua ba cột mới). Sau mỗi migration chạy `npm run check:security` trên Supabase local.

**Hai migration trước đó chỉ thêm** (hoặc không đổi chữ ký hàm app đang gọi), nên áp lên cloud **trước** khi deploy code dùng chúng. Migration series giả định migration tìm không dấu đã có (trigger mới gọi `notes_search_vector`).
