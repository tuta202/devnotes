# Kiến trúc

## 1. Bức tranh tổng thể

```mermaid
flowchart LR
  V[Người đọc] -->|HTML cache| E[Vercel edge / ISR cache]
  E -.->|miss hoặc làm mới| N[Next.js server]
  A[Chủ site / admin] -->|/admin: phiên đăng nhập| N
  N -->|client công khai: role anon, không cookie| S[(Supabase Postgres)]
  N -->|client theo phiên: role authenticated| S
  A -->|tải ảnh trực tiếp bằng phiên của mình| ST[(Storage: note-images)]
  C[Vercel Cron 01:00 UTC] -->|Bearer CRON_SECRET| N
  N -->|email nhắc ôn| R[Resend]
```

- **Hai kiểu client Supabase ở server**, chọn theo việc cần làm (`src/lib/supabase/`):
  - `public.ts`: role `anon`, **không đọc cookie**, nên trang dùng nó dựng được một lần rồi cache. RLS chỉ cho thấy bài `published`.
  - `server.ts`: client theo phiên đăng nhập của người gọi (admin); dùng trong `/admin` và server action. RLS cho admin đọc/ghi mọi thứ.
  - `client.ts` (trình duyệt): chỉ dùng để tải ảnh lên bucket bằng phiên của admin; `proxy.ts`: làm mới phiên.
- **Không có service-role key trên Vercel.** Ứng dụng không cần: mọi thao tác đều chạy bằng phiên của admin hoặc role `anon`. Key đó chỉ dùng ở máy cá nhân cho `create-admin`, `import:notes`, `backup`.

## 2. Chiến lược render và cache

| Loại trang | Cách render | Làm mới |
|---|---|---|
| Trang công khai: `/`, `/page/[n]`, `/p/[slug]`, `/tag/[tag]` (+ `/page/[n]`), `/tags`, `/series`, `/series/[slug]`, `rss.xml`, `sitemap.xml`, ảnh chia sẻ `p/[slug]/opengraph-image` | **ISR**: `export const revalidate = 86400` (1 ngày) và `generateStaticParams` dựng sẵn mọi bài đã `published`. Bài `unlisted` hoặc bài mới thì dựng ở lần xem đầu rồi cache. | Lưu / xoá bài gọi `revalidatePath("/", "layout")` (làm mới tất cả); lưu thứ tự series chỉ làm mới đúng các trang liên quan (mục 5). |
| `/search` | Động (phụ thuộc `?q=`) | Mỗi lần |
| `/admin/**`, `/login` | Động, có `proxy` làm mới phiên và chặn người chưa đăng nhập | Mỗi lần |

`src/proxy.ts` có `matcher: ["/admin/:path*", "/login"]`: **mọi trang công khai không đi qua proxy**, đó là điều kiện để chúng cache được. Đừng mở rộng matcher ra toàn site.

Trong một lần render: `getPublicNote` bọc `React.cache`, vì `generateMetadata` và trang cùng hỏi một bài; lần hỏi thứ hai lấy từ lần đầu, không gọi DB.

## 3. Các trang (route)

| Route | Vai trò |
|---|---|
| `/` , `/page/[n]` | Danh sách bài mới nhất, 12 bài mỗi trang (`POSTS_PER_PAGE`); trang quá cuối là 404. |
| `/p/[slug]` | Bài viết: Markdown dựng ở server (Shiki tô màu code, mục lục, thời gian đọc), hộp series, "Mentioned in", JSON-LD `Article`, canonical, ảnh chia sẻ 1200×630. Bài `unlisted` có `noindex`. Công cụ đọc: mục lục tô sáng mục đang đọc, thanh tiến độ, về đầu trang, phóng to ảnh, nhớ vị trí đọc theo thiết bị, cỡ chữ A−/A+. |
| `/tag/[tag]` (+ `/page/[n]`), `/tags` | Bài theo thẻ; mọi thẻ kèm số bài (`list_tags`). |
| `/series`, `/series/[slug]` | Mọi series có ít nhất một bài public; danh sách bài của một series theo thứ tự đọc. |
| `/search` | Tìm toàn văn trong bài `published`, tối đa 30 kết quả. |
| `/rss.xml`, `/sitemap.xml`, `/robots.txt` | Chỉ bài `published`. |
| `/login` | Đăng nhập admin (không có đăng ký). |
| `/admin` | Danh sách mọi bài (mọi trạng thái), 25 bài mỗi trang, lọc theo trạng thái (số trên mỗi chip chỉ đếm, không đọc dòng), ô tìm theo tiêu đề / slug; mỗi bài có liên kết "Series: tên · #n". |
| `/admin/new`, `/admin/[id]` | Trình soạn thảo (mục 6). |
| `/admin/series`, `/admin/series/[slug]` | **Quản lý series**: danh sách series (số bài, số bài public, lần sửa gần nhất) và trang sắp xếp thứ tự (kéo thả hoặc nút lên/xuống, một nút **Save order**). Xem mục 5. |
| `/admin/review`, `/admin/review/[id]` | Hàng đợi ôn bài đến hạn (badge ở menu) và trang đọc lại với ba nút chấm điểm. |
| `/admin/export` | Route tải `.zip` mọi bài (`.md` kèm front matter); tự kiểm tra phiên admin. |
| `/api/cron/review-digest` | Cron hằng ngày: gửi email các bài đến hạn ôn (mục 7). |

## 4. Cấu trúc thư mục

```
supabase/migrations/   schema, RLS, trigger, hàm RPC, bucket ảnh (xem data-model.md)
scripts/               create-admin.mjs, import-notes.mts, backup.mts, check-ui-sync.mjs
src/
  proxy.ts             làm mới phiên; chỉ chạy ở /admin và /login
  app/
    (site)/            các trang công khai (layout có header, footer)
    admin/             danh sách, soạn, series/, review/, export; actions.ts = server action của admin
    api/cron/…         cron nhắc ôn
    error.tsx, not-found.tsx, opengraph-image.tsx, robots.ts, sitemap.ts, rss.xml/
  components/
    note-editor.tsx    trình soạn thảo Markdown (bản nháp, ảnh, lịch sử, nhập .md)
    series-order-editor.tsx   sắp xếp thứ tự series (client)
    admin-shell.tsx    khung admin (menu, breadcrumb)
    markdown*.tsx, toc-nav, reading-tools, series-box, note-card, post-list …
    ui/                bộ UI dùng chung với cloud-cert-prep (badge, button, dialog, toast, icons, pagination …)
  lib/
    notes.ts           mọi truy vấn đọc/ghi bài (công khai và admin)
    admin-guard.ts     requireAdmin(): kiểm tra phiên + is_admin() với phiên của chính người gọi
    series-order.ts    logic thuần của trang quản lý series (có test)
    review.ts, reviews.ts, review-email.ts, cron-auth.ts   nhắc ôn
    note-schema.ts     luật dữ liệu bài (zod) khớp với ràng buộc của DB
    note-draft.ts, images.ts, compress-image.ts, upload-image.ts, wikilinks.ts, toc.ts, frontmatter.ts, text.ts …
    supabase/          client công khai / theo phiên / trình duyệt / proxy
tests/                 vitest: slug, tag, front matter, ảnh, wikilink, mục lục, bản nháp, nhắc ôn, cron, series …
```

## 5. Series và trang quản lý thứ tự

Một bài thuộc tối đa một series. Tên series do người viết nhập (`series_title`); `series_slug` sinh từ tên và là thứ liên kết dùng; `series_order` (0..9999)
là vị trí. Người đọc thấy các bài `published` theo thứ tự của `get_series`: `series_order` (rỗng xếp cuối), rồi `published_at`, rồi `slug`.

Trang `/admin/series/[slug]` hiện **mọi bài của series, kể cả private và unlisted**, đúng thứ tự người đọc đang gặp, và với mỗi bài ghi "Readers see: post k/M"
hoặc "Not in the public list" (số thứ tự của người đọc chỉ đếm bài public, nên khác số thứ tự lúc soạn). Cách làm:

- **Chỉ ghi khi bấm Save order**; không ghi sau mỗi lần kéo. Danh sách đầy đủ gửi lên một lần, được **đánh lại 1, 2, 3…**.
- **Kéo thả** dùng HTML5 drag-and-drop thuần (không thêm thư viện, không tăng dung lượng JS); **nút lên/xuống** làm việc cho bàn phím và điện thoại, có vùng thông báo (`aria-live`) và trả tiêu điểm về đúng nút sau khi di chuyển.
- **Bảo vệ người dùng:** cảnh báo khi rời trang có thay đổi chưa lưu; nút Reset; trang "đã cũ" (series đổi từ chỗ khác) bị DB từ chối và giữ nguyên thứ tự bạn đã xếp trên màn hình kèm thông báo dễ hiểu; trang được `key` theo danh sách id đã lưu nên khi server đổi, trình soạn thảo bắt đầu lại từ trạng thái mới.
- **Phía server:** server action `saveSeriesOrder` (`admin/series/actions.ts`) kiểm tra admin, kiểm tra đầu vào bằng `parseOrderInput` (cùng luật với DB), gọi RPC `reorder_series`, rồi `revalidatePath` đúng các trang cần: mỗi bài public/unlisted của series (`/p/<slug>`, vì chúng hiện hộp series), `/series`, `/series/<slug>` và hai trang admin. Không dùng `revalidatePath("/", "layout")` như khi lưu bài, nên không làm nóng lại cả site.
- Chưa có: đổi tên series (tên nằm trong từng bài) và gỡ một bài khỏi series ngay trên trang này; hai việc đó làm trong trình soạn thảo của từng bài.

## 6. Trình soạn thảo (`note-editor.tsx`)

- Markdown với xem trước trực tiếp và thanh công cụ nhỏ (kể cả nút chèn `[[ ]]`); dán nguyên một tệp `.md` vào bài trống, thả tệp lên, hoặc nút "Import .md file": front matter (`title`, `tags`, `description`, `slug`, `draft`/`status`) điền các ô; không có thì `# Heading` đầu tiên thành tiêu đề.
- **Ảnh:** dán ảnh chụp màn hình, thả tệp hoặc nút "Image". Ảnh được **nén ngay trong trình duyệt** (cạnh dài nhất ≤ 2000 px, WebP chất lượng 0,9, bỏ EXIF như toạ độ GPS; GIF giữ nguyên) rồi tải thẳng lên bucket `note-images` bằng **phiên của admin**; Markdown nhận `![alt](url)`. Tệp đặt tên ngẫu nhiên theo năm/tháng, `cache-control` 1 năm. SVG bị từ chối.
- **Bản nháp (`note-draft.ts`):** chữ chưa lưu được chép vào `localStorage` sau khi ngừng gõ một lát. Sau khi trình duyệt sập, mất mạng hay đóng tab, mở lại bài sẽ *đề nghị* "Restore draft" hoặc "Discard". **Không tự áp** (bài trên server có thể đã đổi: thiết bị khác, bản khôi phục) và chưa lưu gì cho tới khi bấm Save. Bản nháp bị xoá khi lưu và bị bỏ sau 30 ngày; bản hỏng, sai phiên hay quá lớn bị bỏ qua, không bao giờ ném lỗi.
- **Tính năng AI** (Restructure, Suggest details, Quiz me): mô tả đầy đủ nghiệp vụ và luồng ở [ai-features.md](ai-features.md); dưới đây là phần gắn vào trình soạn thảo.
- **Restructure with AI:** nút trong thanh thao tác của trình soạn thảo (`RestructureDialog`). Gửi chữ của bài tới route `POST /admin/ai/restructure`, route gọi OpenAI (Chat Completions, structured output theo JSON Schema chặt) và trả về **chỉ phần chữ** đã sắp xếp lại (Markdown dùng các cú pháp devnotes hỗ trợ: callout, mermaid, công thức) và danh sách "Notes for you" (chỗ mập mờ, mâu thuẫn, thiếu, đã gộp). **Không** sinh tiêu đề, tóm tắt, tag: đó là việc của "Suggest details", làm tốt hơn trên bài đã xong và có thể dùng model nhẹ; request cũng chỉ chứa chữ và yêu cầu của bạn (không gửi tag, tiêu đề hay ngữ cảnh khác) để model ít có cơ hội sai. Sau "Use this version", nếu bài còn thiếu tiêu đề / tóm tắt / tag thì hộp Suggest details tự mở sẵn (chưa gửi gì cho tới khi bấm "Suggest"). Hộp thoại hiện bản gốc cạnh bản mới; **chưa đổi gì** cho tới khi bấm "Use this version", và vẫn phải bấm Save. Trước khi thay, `snapshotNote` chép bản đã lưu vào lịch sử; "Undo AI" trả lại chữ cũ (kể cả chữ chưa lưu) cho tới lần Save kế tiếp. Lõi không phụ thuộc môi trường nằm ở `src/lib/restructure.ts` (prompt, schema, kiểm tra độ phủ, gọi API) nên kiểm thử được không cần mạng.
- **Suggest details:** nút trong thanh thao tác (`SuggestDialog`) gọi `POST /admin/ai/suggest`: gửi tối đa 12.000 ký tự đầu của bài kèm tag và series đã có, nhận về tiêu đề, tóm tắt, tag, series. Series không có trong danh sách hiện có bị bỏ (không bao giờ tạo series mới). Hộp thoại đặt sẵn dấu tick cho trường đang trống; chỉ điền những ô được tick, "Undo AI" hoàn lại. Việc nhỏ nên có thể dùng model nhẹ hơn (`OPENAI_LIGHT_MODEL`).
- **Quiz me:** `QuizPanel` (trang "Read again" đặt **trên** bài để thử trước khi đọc lại, và hộp thoại trong trình soạn thảo cho bài đã lưu). Câu hỏi được viết **một lần cho mỗi bài**, khi bạn bấm "Write questions with AI" (panel nói trước sẽ viết khoảng bao nhiêu câu và tốn bao nhiêu lần gọi), và lưu thành *bộ câu hỏi* (`note_quiz_questions`: câu, chủ đề, đáp án chuẩn lấy từ bài, mã băm nội dung lúc viết, và kết quả những lần hỏi trước); số câu ≈ 1 mỗi 120 từ, từ 6 tới 40 (bài dài được viết theo nhóm `##`, xem [ai-features.md](ai-features.md)). **Mở quiz không gọi AI**: panel hiện ngay bộ câu hỏi đã lưu (hoặc nói chưa có), cùng thống kê từng câu. Một lần quiz lấy câu từ bộ theo ý bạn: **tick từng câu**, hoặc chọn **số câu** (1 tới 20) có/không ngẫu nhiên (`selectQuestions`; không ngẫu nhiên thì ưu tiên câu chưa hỏi/làm sai), nên bắt đầu quiz không tốn token. Bộ chỉ được viết lại khi bạn bấm "Write new questions…" **và xác nhận** (bộ cũ cùng thống kê từng câu bị xoá). Nếu bài đã sửa sau khi viết bộ thì cảnh báo **theo từng câu** (đoạn nguồn của câu có còn nguyên trong bài không: nhãn "Out of date", các câu đó bị bỏ qua khi chọn số câu/random); không tự viết lại. Hộp thoại Quiz trong editor nhắc khi có thay đổi chưa lưu (quiz dùng bản đã lưu). Sáu route: `POST /admin/ai/quiz/bank` (đọc bộ + thống kê, không AI), `/admin/ai/quiz/generate` (viết bộ, gọi AI; thay bộ cũ chỉ khi gửi `replace: true`), `/admin/ai/quiz` (chọn câu cho một quiz, không AI; chỉ trả câu hỏi, không trả đáp án), `/admin/ai/quiz/grade` (nhận `id` câu hỏi, không nhận nội dung; AI chấm theo đoạn nguồn và đáp án chuẩn đã lưu của từng câu, không gửi cả bài; ghi kết quả), `/admin/ai/quiz/answers` (đáp án chuẩn, không AI) và `/admin/ai/quiz/self` (người dùng tự chấm sau khi xem đáp án, không AI; ghi kết quả). Chấm: đúng 1, một phần 0,5; ≥ 80% gợi ý "Remembered well", ≥ 40% "Vaguely", còn lại "Forgot", chỉ là gợi ý (quiz dưới 3 câu không gợi ý gì), lịch nhắc ôn vẫn do bạn bấm. Câu bỏ trống luôn là "skipped" do server quyết định. Mỗi lần làm được ghi vào `note_quiz_attempts` (tối đa 100 lần mỗi bài) để hiện "lần trước: 3/5" và để chọn câu lần sau. Lõi dùng chung: `src/lib/ai.ts` (một lệnh gọi trả JSON theo schema chặt, lỗi, thử lại không kèm reasoning), `src/lib/ai-route.ts` (JSON-only, quyền admin, khoá, cấu hình model) và `src/lib/quiz-store.ts` (đọc/ghi bộ câu hỏi và kết quả).
- **Lịch sử:** nút "History" xem trước một phiên bản và "Restore this version" nạp vào trình soạn thảo; chỉ đổi khi bạn lưu.
- **Liên kết giữa các bài:** `[[Tiêu đề]]`, `[[slug]]`, `[[slug|chữ hiện]]`; không phân biệt dấu và hoa thường. Liên kết tới bài chưa public hiện dạng chữ thường (xem trước trong trình soạn thảo giữ nguyên như gõ để bạn phát hiện).
- **Xuất:** "Download .md" (một bài, kèm front matter) và "Export all (.zip)" (mọi bài); tệp xuất nhập lại được và dùng được với Hugo, Astro, Obsidian.

## 7. Nhắc ôn bài

Trong bài, bật "Remind me to read this again": bài vào bảng `note_reviews`, nhắc lần đầu sau 1 ngày, rồi 3, 7, 14, 30, 60 và sau đó mỗi 120 ngày (`REVIEW_INTERVALS` ở `lib/review.ts`).
Sau khi đọc lại, bấm **Remembered well** (lên một bậc), **Vaguely** (giữ nguyên) hoặc **Forgot** (lùi hai bậc, không dưới bậc đầu). "Hôm nay" tính theo múi giờ Asia/Ho_Chi_Minh.
Lịch nằm ở bảng riêng nên không bao giờ làm đổi "updated" của bài và không đọc được qua API công khai.
Email hằng ngày: Vercel Cron gọi `/api/cron/review-digest` lúc 01:00 UTC (08:00 giờ Việt Nam); không có bài nào đến hạn thì không gửi gì. Chi tiết bảo mật ở [security.md](security.md) mục 3, cài đặt ở [operations.md](operations.md).

## 8. Giao diện

Cùng bộ token và component với cloud-cert-prep (chế độ Sáng / Tối / Hệ thống không nháy nhờ script đặt `data-theme` trước khi React chạy, font Plus Jakarta Sans, khung admin màu navy). Token tối được khai báo **hai lần giống hệt** trong `globals.css` (một cho `prefers-color-scheme`, một cho `data-theme="dark"`). Các tệp dùng chung được đồng bộ tay và kiểm bằng `npm run check:ui-sync` (xem [operations.md](operations.md)).
Ngoại lệ có chủ đích: `tint.ts` (màu theo thẻ/theo hãng), `zoom-image.tsx`, `sign-in-form.tsx`, `theme-menu.tsx` khác giữa hai dự án. Các biểu tượng riêng như tay nắm kéo (`Grip`) của trang series được vẽ ngay trong `series-order-editor.tsx` thay vì thêm vào `icons.tsx` (tệp dùng chung phải giống nhau ở cả hai repo).

Khung `/admin` có error boundary (`admin/error.tsx`) dùng `retry()` như tài liệu của Next.js phiên bản này nêu.
