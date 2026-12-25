# Kiến trúc

## 1. Bức tranh tổng thể

```mermaid
flowchart LR
  V[Người nhận liên kết] -->|HTML cache| E[Vercel edge / cache]
  E -.->|miss hoặc làm mới| N[Next.js server]
  A[Người dùng] -->|/admin: phiên đăng nhập| N
  N -->|client công khai: role anon, không cookie| S[(Supabase Postgres)]
  N -->|client theo phiên: role authenticated| S
  A -->|tải ảnh trực tiếp bằng phiên của mình| ST[(Storage: note-images)]
  C[Vercel Cron 01:00 UTC] -->|Bearer CRON_SECRET| N
  N -->|email nhắc ôn| R[Resend]
```

- **Hai kiểu client Supabase ở server**, chọn theo việc cần làm (`src/lib/supabase/`):
  - `public.ts`: role `anon`, **không đọc cookie**, nên trang chia sẻ dựng được một lần rồi cache. Việc duy nhất nó làm được là hỏi `get_shared_note(mã)` (bài `unlisted`); `anon` không còn quyền đọc bảng `notes`.
  - `server.ts`: client theo phiên đăng nhập của người gọi; dùng trong `/admin` và server action. RLS cho mỗi người đọc/ghi **bài của chính họ**.
  - `client.ts` (trình duyệt): chỉ dùng để tải ảnh lên bucket (vào thư mục `<user id>/`) bằng phiên của người dùng; `proxy.ts`: làm mới phiên.
- **Service-role key: chỉ để quản lý người.** Mọi thứ khác chạy bằng phiên của người dùng hoặc role `anon`. Riêng trang **People** cần key này (Auth Admin API: tạo tài khoản, đặt lại mật khẩu, đổi email, xoá, xoá ảnh của người bị xoá). `lib/supabase/admin.ts` là **nơi duy nhất** tạo client đó, có `import "server-only"`, và `adminCall()` (`lib/admin-guard.ts`) chỉ tạo nó **sau khi** hỏi DB `is_admin()` bằng phiên của chính người gọi. Không đặt key thì trang People báo thiếu key và mọi thứ khác vẫn chạy. Cron nhắc ôn **không** dùng nó (xem [security.md](security.md) mục 3). `create-owner`, `import:notes`, `backup`, `check:security` đọc nó từ `.env.local` ở máy cá nhân.

## 2. Chiến lược render và cache

| Loại trang | Cách render | Làm mới |
|---|---|---|
| Trang chia sẻ `/p/[token]` và ảnh xem trước `p/[token]/opengraph-image` | **Cache theo yêu cầu**: `export const revalidate = 86400` (1 ngày); dựng ở lần xem đầu rồi cache. Lưu hoặc xoá bài gọi `revalidatePath("/", "layout")` và dừng chia sẻ / đổi liên kết cũng gọi nó, nên liên kết cũ ngừng mở ngay (đã thử với trang đã cache). | Khi lưu/xoá bài, hoặc sau 1 ngày |
| `/` | Chuyển hướng tới `/admin` (người chưa đăng nhập được `proxy` đưa tiếp tới `/login`) | Mỗi lần |
| `/admin/**`, `/login` | Động, có `proxy` làm mới phiên và chặn người chưa đăng nhập | Mỗi lần |

`src/proxy.ts` có `matcher: ["/admin/:path*", "/login"]`: **trang chia sẻ không đi qua proxy**, đó là điều kiện để nó cache được. Đừng mở rộng matcher ra toàn site.

Trong một lần render: `getSharedNote` bọc `React.cache`, vì `generateMetadata` và trang cùng hỏi một bài; lần hỏi thứ hai lấy từ lần đầu, không gọi DB.

## 3. Các trang (route)

| Route | Vai trò |
|---|---|
| `/p/[token]` | **Bài được chia sẻ bằng liên kết** (mã ngẫu nhiên, chỉ bài `unlisted`; mã sai định dạng là 404 mà không hỏi database): Markdown dựng ở server (Shiki tô màu code, mục lục, thời gian đọc), `noindex`, ảnh chia sẻ 1200×630. Không có tên tác giả, thẻ hay liên kết sang bài khác; thuộc series thì chỉ có một dòng chữ "Part n of m · tên series" (không liên kết); `[[…]]` chỉ hiện chữ. Công cụ đọc: mục lục tô sáng mục đang đọc, thanh tiến độ, về đầu trang, phóng to ảnh, nhớ vị trí đọc theo thiết bị, cỡ chữ A−/A+, menu Aa, tô sáng, chế độ tập trung, in. |
| `/robots.txt` | Cấm toàn bộ. Không có `sitemap.xml`, `rss.xml`, tìm kiếm hay trang thẻ công khai. |
| `/login` | Đăng nhập (không có đăng ký; tài khoản do chủ site tạo). |
| `/admin` | Danh sách mọi bài (mọi trạng thái), 20 bài mỗi trang. Bộ lọc kết hợp được qua địa chỉ: `?tag=`, `?status=` (chỉ hiện khi có bài chia sẻ), `?bookmarked=1` (chỉ các bài đã bookmark, mới đánh dấu nhất trước; chip chỉ hiện khi có ít nhất một bookmark), `?q=` (tìm trong tiêu đề, slug và nội dung bằng `search_my_notes`, kèm đoạn trích). Số trên mỗi chip chỉ đếm, không đọc dòng; mỗi bài có liên kết "Series: tên · #n". |
| `/admin/new`, `/admin/[id]` | Trình soạn thảo (mục 6). |
| `/admin/[id]/read` | Trang đọc của chủ bài, mọi trạng thái (kể cả private), dùng chung `NoteReader` **và** khung `ReaderFrame` với `/p/[token]`. Cần đăng nhập, id của người khác là 404. |
| `/admin/series`, `/admin/series/[slug]` | **Quản lý series**: danh sách series của bạn (số bài, lần sửa gần nhất) và trang sắp xếp thứ tự (kéo thả hoặc nút lên/xuống, một nút **Save order**), cùng **Rename**, chọn nhiều bài để **Move to series…** hoặc **Remove from series** (server action trong `series/actions.ts`, không cần migration). Xem mục 5. |
| `/admin/review`, `/admin/review/[id]` | Hàng đợi ôn bài đến hạn (badge ở menu) và trang đọc lại với ba nút chấm điểm. |
| `/admin/export` | `GET ?id=` tải một bài thành `.md` (kèm front matter); `POST` với `ids` tải các bài đã chọn thành `.zip`. Tự kiểm tra phiên và chỉ xuất bài của người gọi. |
| `/admin/users`, `/admin/users/new`, `/admin/users/[id]` | **People** (chỉ chủ site): danh sách tài khoản và nhật ký thao tác, mời người (email + mật khẩu tạm), và trên trang từng người: đổi email, đặt lại mật khẩu, xoá, đặt hạn mức AI mỗi ngày. Người không phải chủ site thấy 404. Dùng service-role key (xem mục 1 và [security.md](security.md) mục 2.5). |
| `/admin/account` | Trang của chính người dùng: đổi mật khẩu (bắt buộc ở lần đăng nhập đầu), bật email nhắc ôn, xem còn mấy lượt AI hôm nay. |
| `/admin/ai/restructure`, `/suggest`, `/quiz`, `/quiz/bank`, `/quiz/generate`, `/quiz/grade`, `/quiz/answers`, `/quiz/self` | Route AI (JSON, `POST`), mỗi route chỉ chạy khi người dùng bấm nút. Xem [ai/README.md](ai/README.md). |
| `/api/cron/review-digest` | Cron hằng ngày: gửi email các bài đến hạn ôn (mục 7). |

## 4. Cấu trúc thư mục

```
supabase/migrations/   schema, RLS, trigger, hàm RPC, bucket ảnh (xem data-model.md)
scripts/               create-owner.mjs, import-notes.mts, backup.mts, check-ui-sync.mjs, security-check.mjs
src/
  proxy.ts             làm mới phiên; chỉ chạy ở /admin và /login
  app/
    (site)/            chỉ trang chia sẻ /p/[token] (layout chỉ có header nhỏ)
    page.tsx           "/" chuyển tới /admin
    admin/             nhóm `(shell)/` (danh sách, soạn `new`/`[id]`, series/, review/, users/, account/: có khung quản trị) và nhóm `(reader)/` (`[id]/read`: trang đọc, khung của trang chia sẻ); ai/ (route AI); export; `actions.ts`, `bulk-actions.ts`, `bookmark-actions.ts`, `highlight-actions.ts` = server action
    api/cron/…         cron nhắc ôn
    error.tsx, not-found.tsx, robots.ts
  components/
    note-editor.tsx    trình soạn thảo Markdown (bản nháp, ảnh, lịch sử, nhập .md)
    editor/            các phần của trình soạn thảo: thanh thao tác, tiêu đề, "Details", và hook cho các ô, tệp, AI
    series-order-editor.tsx   sắp xếp thứ tự series, chọn bài để chuyển hoặc gỡ (client)
    admin/series-dialog.tsx, admin/rename-series.tsx   hộp thoại chuyển series và đổi tên series
    admin-shell.tsx    khung admin (menu, thanh trên; breadcrumb chỉ ở trang con, vì trang gốc đã có tiêu đề)
    markdown*.tsx, toc-nav, note-reader, reading-tools, highlight-tools …
    admin/post-list.tsx   danh sách bài: chọn nhiều bài, thao tác hàng loạt, nút bookmark mỗi dòng
    bookmark-button.tsx   nút bookmark (đổi ngay, lưu ngầm, tự hoàn lại khi lỗi)
    restructure-dialog.tsx, suggest-dialog.tsx, quiz-panel.tsx   hộp thoại và bảng AI
    quiz/              các màn của Quiz và hook cho bộ câu hỏi, chọn câu, lượt làm
    outline-compare.tsx, fix-headings-dialog.tsx   so sánh dàn ý heading trước/sau; nút Fix heading levels (không AI)
    ui/                bộ UI dùng chung với cloud-cert-prep (badge, button, dialog, toast, icons, pagination …)
  lib/
    notes.ts           truy vấn bài: của người dùng (lọc theo chủ) và `getSharedNote` cho trang chia sẻ
    admin-guard.ts     requireUser(): phiên của chính người gọi + id; requireAdmin(): thêm is_admin() (chủ site)
    series-order.ts    logic thuần của trang quản lý series (có test)
    review.ts, reviews.ts, review-email.ts, cron-auth.ts   nhắc ôn
    note-schema.ts     luật dữ liệu bài (zod) khớp với ràng buộc của DB
    note-draft.ts, images.ts, compress-image.ts, upload-image.ts, wikilinks.ts, toc.ts, frontmatter.ts, text.ts …
    restructure.ts, suggest.ts, quiz.ts, ai.ts, ai-route.ts   lõi các tính năng AI (xem ai/README.md)
    outline.ts, heading-levels.ts   dàn ý heading mọi cấp; đặt lại cấp heading (thuần, có test)
    bookmarks.ts, bulk.ts   tham số `?bookmarked=1`; luật làm hàng loạt
    supabase/          client công khai (chỉ get_shared_note) / theo phiên / trình duyệt / proxy
tests/                 vitest: slug, tag, front matter, ảnh, wikilink, mục lục, bản nháp, nhắc ôn, cron, series …
```

## 5. Series và trang quản lý thứ tự

Một bài thuộc tối đa một series, và series là của **một người** (hai người có thể cùng có series "react"). Tên series do người viết nhập (`series_title`); `series_slug` sinh từ tên và là khoá nhóm; `series_order` (0..9999)
là vị trí. Series chỉ để bạn sắp bài theo thứ tự đọc; trang chia sẻ không hiện gì về nó.

Trang `/admin/series/[slug]` hiện **mọi bài của series** (private và unlisted) theo thứ tự `series_order` (rỗng xếp cuối), rồi ngày tạo, rồi `slug`. Cách làm:

- **Chỉ ghi khi bấm Save order**; không ghi sau mỗi lần kéo. Danh sách đầy đủ gửi lên một lần, được **đánh lại 1, 2, 3…**.
- **Kéo thả** dùng HTML5 drag-and-drop thuần (không thêm thư viện, không tăng dung lượng JS); **nút lên/xuống** làm việc cho bàn phím và điện thoại, có vùng thông báo (`aria-live`) và trả tiêu điểm về đúng nút sau khi di chuyển.
- **Bảo vệ người dùng:** cảnh báo khi rời trang có thay đổi chưa lưu; nút Reset; trang "đã cũ" (series đổi từ chỗ khác) bị DB từ chối và giữ nguyên thứ tự bạn đã xếp trên màn hình kèm thông báo dễ hiểu; trang được `key` theo danh sách id đã lưu nên khi server đổi, trình soạn thảo bắt đầu lại từ trạng thái mới.
- **Phía server:** server action `saveSeriesOrder` (`admin/series/actions.ts`) kiểm tra phiên, kiểm tra đầu vào bằng `parseOrderInput` (cùng luật với DB), gọi RPC `reorder_series` (chỉ xét bài của người gọi), rồi `revalidatePath("/", "layout")` như khi lưu bài: trang chia sẻ nói "Part n of m" về series nên bản cache của nó phải được làm mới khi thứ tự, tên hoặc thành viên của series đổi (mọi action đổi series đều làm vậy).
- Trên cùng trang này còn có **Rename** (đổi tên và slug cho mọi bài của series; tên trùng series khác bị từ chối) và chọn nhiều bài để **Move to series…** hoặc **Remove from series**; hai việc đó phải lưu thứ tự trước (xem [features.md](features.md) mục 2). Chưa có: liên kết "Arrange the series" từ trình soạn thảo của từng bài.

## 6. Trình soạn thảo (`note-editor.tsx`)

- Markdown với xem trước trực tiếp và thanh công cụ nhỏ (kể cả nút chèn `[[ ]]`); dán nguyên một tệp `.md` vào bài trống, thả tệp lên, hoặc nút "Import .md file": front matter (`title`, `tags`, `slug`) điền các ô; không có thì `# Heading` đầu tiên thành tiêu đề.
- **Ảnh:** dán ảnh chụp màn hình, thả tệp hoặc nút "Image". Ảnh được **nén ngay trong trình duyệt** (cạnh dài nhất ≤ 2000 px, WebP chất lượng 0,9, bỏ EXIF như toạ độ GPS; GIF giữ nguyên) rồi tải thẳng lên bucket `note-images` (thư mục `<user id>/`) bằng **phiên của chính bạn**; Markdown nhận `![alt](url)`. Tệp đặt tên ngẫu nhiên theo năm/tháng, `cache-control` 1 năm. SVG bị từ chối.
- **Bản nháp (`note-draft.ts`):** chữ chưa lưu được chép vào `localStorage` sau khi ngừng gõ một lát. Sau khi trình duyệt sập, mất mạng hay đóng tab, mở lại bài sẽ *đề nghị* "Restore draft" hoặc "Discard". **Không tự áp** (bài trên server có thể đã đổi: thiết bị khác, bản khôi phục) và chưa lưu gì cho tới khi bấm Save. Bản nháp bị xoá khi lưu và bị bỏ sau 30 ngày; bản hỏng, sai phiên hay quá lớn bị bỏ qua, không bao giờ ném lỗi.
- **Tính năng AI** (Restructure with AI, Suggest details, Quiz me): ba nút trong thanh thao tác của trình soạn thảo (Quiz me cũng có ở trang "Read again"); mỗi nút mở một hộp thoại, chỉ gọi server khi bạn bấm, và không có gì tự lưu. Chúng đi qua các route `/admin/ai/*` (dùng chung `aiGuard`: JSON-only, `requireUser` tức người dùng đã đăng nhập, khoá chỉ ở server; ngay trước khi gọi model, `aiSpend` trừ **hạn mức theo người** ở database). Nghiệp vụ, luồng kỹ thuật, dữ liệu và cấu hình: [ai/README.md](ai/README.md), [ai/restructure-and-suggest.md](ai/restructure-and-suggest.md), [ai/quiz.md](ai/quiz.md). Trước khi áp bản của Restructure, trình soạn thảo gọi `snapshotNote` để chép bản đã lưu vào lịch sử, và "Undo AI" trả lại chữ cũ cho tới lần Save kế tiếp.
- **Fix heading levels (không AI):** nút cạnh Restructure; hộp thoại cho xem dàn ý trước/sau (`OutlineCompare`), bấm Apply mới sửa. Chỉ đổi dấu `#` đầu dòng heading theo quy tắc lồng của `lib/heading-levels.ts` (xem [features.md](features.md)). **Không** đưa vào lệnh soạn thảo của trình duyệt (`execCommand`): chữ có nhiều dòng bị chèn thành hàng chục thao tác riêng, ô soạn thảo (controlled) render lại giữa chừng và mất lịch sử hoàn tác, nên có nút **Undo heading fix** riêng, chỉ hiện khi chữ vẫn đúng là bản vừa sửa.
- **Bookmark:** `notes.bookmarked_at`; `BookmarkButton` dùng `useOptimistic`, server action `setBookmark` (một bài) và `bookmarkNotes` (hàng loạt) chỉ ghi khi có thay đổi và chỉ `revalidatePath("/admin", "layout")` (trang chia sẻ không hiện bookmark nên không làm mới cache của nó).
- **Lịch sử:** nút "History" xem trước một phiên bản và "Restore this version" nạp vào trình soạn thảo; chỉ đổi khi bạn lưu.
- **Liên kết giữa các bài:** `[[Tiêu đề]]`, `[[slug]]`, `[[slug|chữ hiện]]`; không phân biệt dấu và hoa thường; gõ `[[` gợi ý **bài của bạn** (`listOwnNoteIndex`). Trong ứng dụng liên kết mở `/admin/<id>` (xem trước giữ nguyên chữ khi chưa khớp bài nào); trên trang chia sẻ chỉ hiện chữ.
- **Xuất:** "Download .md" (một bài, kèm front matter) và **Export (.zip)** cho các bài đã chọn trong danh sách (không còn nút xuất tất cả; sao lưu cả kho dùng `npm run backup`); tệp xuất nhập lại được và dùng được với Hugo, Astro, Obsidian.

## 7. Nhắc ôn bài

Trong bài, bật "Remind me to read this again": bài vào bảng `note_reviews`, nhắc lần đầu sau 1 ngày, rồi 3, 7, 14, 30, 60 và sau đó mỗi 120 ngày (`REVIEW_INTERVALS` ở `lib/review.ts`).
Sau khi đọc lại, bấm **Remembered well** (lên một bậc), **Vaguely** (giữ nguyên) hoặc **Forgot** (lùi hai bậc, không dưới bậc đầu). "Hôm nay" tính theo múi giờ Asia/Ho_Chi_Minh.
Lịch nằm ở bảng riêng nên không bao giờ làm đổi "updated" của bài, không đọc được qua API công khai, và mỗi người chỉ thấy lịch của bài mình.
Email hằng ngày: Vercel Cron gọi `/api/cron/review-digest` lúc 01:00 UTC (08:00 giờ Việt Nam); không có bài nào đến hạn thì không gửi gì. Chi tiết bảo mật ở [security.md](security.md) mục 3, cài đặt ở [operations.md](operations.md).

## 8. Giao diện

Giao diện riêng (từ 2026-12-13, không còn phải giống cloud-cert-prep): nền trắng, màu chính xanh rêu, thanh bên sáng có chữ, tiêu đề và thân bài dùng Source Serif 4 (menu "Aa" đổi được sang Sans), phần khung dùng Plus Jakarta Sans. Chế độ Sáng / Tối / Hệ thống không nháy nhờ script đặt `data-theme` trước khi React chạy. Token tối được khai báo **hai lần giống hệt** trong `globals.css` (một cho `prefers-color-scheme`, một cho `data-theme="dark"`); `tests/theme-tokens.test.ts` canh điều này và độ tương phản. Vài tệp mã dùng chung vẫn đồng bộ tay, kiểm bằng `npm run check:ui-sync` (xem [development.md](development.md) mục 2).
Các biểu tượng riêng như tay nắm kéo (`Grip`) của trang series được vẽ ngay trong `series-order-editor.tsx`.

Khung `/admin` có error boundary (`admin/error.tsx`) dùng `retry()` như tài liệu của Next.js phiên bản này nêu.
