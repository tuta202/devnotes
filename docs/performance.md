# Hiệu năng

Tài liệu này ghi **những gì đã làm để nhanh/nhẹ** và lý do, kèm **số đo khi có**. Mục nào ghi "chưa đo" nghĩa là chỉ có lập luận thiết kế, chưa có số liệu; đừng trích như số đo.
Nguyên tắc chung của dự án: đưa việc nặng về **lúc lưu** (hiếm, một người) thay vì **lúc đọc** (thường, nhiều người), và đừng ghi/đọc nhiều hơn mức cần.

## 1. Tóm tắt

| Nhóm | Kỹ thuật | Mục |
|---|---|---|
| Trang công khai | ISR + làm mới khi lưu; client không cookie; proxy không chạy ở trang công khai; `generateStaticParams` | 2 |
| Quản lý series | Một câu lệnh, chỉ ghi dòng đổi chỗ; trigger bỏ qua đổi vị trí; khoá; làm mới có chọn lọc | 3 |
| Truy vấn | RPC gộp / nhẹ thay vì tải dữ liệu rồi lọc ở app; chỉ đếm khi chỉ cần số; `limit(1)` khi chỉ cần dòng cuối | 4 |
| Tìm kiếm | Bỏ dấu lúc lưu, một chỉ mục GIN | 5 |
| Tài nguyên | Nén ảnh ở trình duyệt, font, JS client tối thiểu | 6 |

## 2. Trang công khai: gần như không tính toán lúc đọc

- **ISR:** các trang công khai khai báo `export const revalidate = 86400` và `generateStaticParams` (mọi bài `published`, các trang `/page/[n]`, `/tag/[tag]`, `/series/[slug]`). Người đọc nhận HTML đã dựng sẵn từ cache; Markdown, Shiki và mục lục chỉ chạy một lần mỗi lần bài đổi.
- **Làm mới ngay khi lưu, không cần đợi một ngày:** server action gọi `revalidatePath`. Lưu/xoá bài làm mới cả layout (`"/"`, `"layout"`), vì một bài đổi ảnh hưởng trang chủ, thẻ, series, RSS, sitemap. Lưu thứ tự series thì làm mới **đúng** trang cần (mục 3).
- **Client công khai không đọc cookie** (`lib/supabase/public.ts`): nếu trang đọc cookie, Next phải dựng lại mỗi request và mất cache.
- **`proxy.ts` chỉ chạy ở `/admin` và `/login`** (`matcher`): mỗi request tới trang công khai không phải qua bước làm mới phiên.
- **Một bài, một lần hỏi DB:** `getPublicNote` bọc `React.cache`; `generateMetadata` và trang dùng chung kết quả (trước đó hai lần gọi).
- **Danh sách phân trang:** 12 bài mỗi trang công khai, 25 mỗi trang admin; `select … count: "exact"` kèm `range`, nên một trang không bao giờ tải cả danh sách. Trang quá cuối trả "không có dòng" (PGRST103) thay vì ném lỗi.
- **Chưa đo:** TTFB, LCP/FCP/CLS thật và dung lượng JS từng trang. Bật Vercel Speed Insights hoặc chạy Lighthouse để lấy số.

## 3. Quản lý thứ tự series (đã đo)

Mục tiêu: sắp xếp lại series phải **nhanh, rẻ và không có tác dụng phụ**. Đã tìm ra và sửa một lỗi hiệu năng có sẵn trong trigger.

**Lỗi có sẵn.** `notes_before_write` coi **mọi** UPDATE là một lần sửa bài: đặt `updated_at = now()` và **dựng lại vector tìm kiếm**, việc này đọc toàn bộ `content_md` (tối đa 200.000 ký tự, hai lần vì bỏ dấu). Chỉ đổi vị trí một bài trong series cũng phải trả giá đó, và còn làm "Edited" nhảy sang hôm nay (kể cả `lastmod` trong sitemap), điều sai về mặt nội dung.

**Đã làm (migration `20261206000100_series_admin.sql` + code):**

| Việc | Lý do |
|---|---|
| Trigger bỏ qua khi UPDATE **chỉ đổi `series_order`**: giữ `updated_at` và `search`, thoát ngay | Không dựng lại chỉ mục, không làm giả ngày sửa. Các cập nhật khác giữ nguyên hành vi. |
| `reorder_series`: **một câu `UPDATE … FROM unnest(ids) WITH ORDINALITY`** | Một lần đi–về mạng thay vì một lần mỗi bài; nguyên tử (hoặc cả danh sách, hoặc không gì cả). |
| Điều kiện `series_order is distinct from vị trí` | **Chỉ ghi các bài thật sự đổi chỗ**: đổi chỗ hai bài ghi 2 dòng; lưu lại đúng thứ tự cũ ghi 0 dòng. |
| `for update` trên các bài của series, sắp theo `id` | Hai lần lưu cùng lúc xếp hàng, không xen kẽ, không khoá chéo. |
| Trả về slug các bài public/unlisted; `revalidatePath` chỉ các trang đó + `/series`, `/series/<slug>` + hai trang admin | Không làm mới cả site (`revalidatePath("/", "layout")`) chỉ vì đổi vị trí. |
| `admin_series_summary()` đếm ở DB, **một dòng mỗi series** | Danh sách gợi ý tên series cho trình soạn thảo từng đọc tới 1.000 bài (kèm cả cột), nay là một dòng mỗi series. |
| `saveNote`: truy vấn "bài cuối của series" thêm `.limit(1)` | Chỉ cần dòng đầu của thứ tự đã sắp; trước đó tải mọi bài cùng series. |
| Kéo thả HTML5 thuần, không thư viện | Không thêm dung lượng JS cho trang admin. |
| Chỉ ghi khi bấm Save; danh sách gửi một lần | Không ghi theo từng lần kéo. |

**Số đo** (DB local, 40 bài, mỗi bài ~187.000 ký tự, dữ liệu giả đã xoá sau khi đo; thời gian phía DB):

| Thao tác | Trigger cũ | Sau thay đổi |
|---|---|---|
| Đảo ngược cả series (40 bài) | ~1.130 ms | ~114 ms (**~10×**) |
| Đổi chỗ hai bài | ~1.130 ms | ~4,7 ms (**~240×**) |
| Lưu lại đúng thứ tự cũ | ~1.130 ms | ~0,9 ms |

Ghi chú khi đọc số: cột "Trigger cũ" là một mốc chung (~1.130 ms): thời gian ghi lại cả 40 bài khi mỗi dòng đều đi qua trigger cũ và bị dựng lại vector; cách cũ không phân biệt bài nào thật sự đổi chỗ, nên mốc này áp cho cả ba thao tác. Cột sau là thời gian phía DB của `reorder_series`, trong đó chỉ các dòng đổi chỗ được ghi (40 dòng khi đảo ngược, 2 dòng khi đổi chỗ, 0 dòng khi giữ nguyên) và không dòng nào dựng lại vector. Với series thực tế (vài bài, bài ngắn hơn) mọi số đều nhỏ hơn nhiều. Chưa đo trên cloud: độ trễ mạng Vercel ↔ Supabase cộng thêm vào mỗi lượt gọi, nhưng chỉ còn **một** lượt.

## 4. Truy vấn: đừng tải dữ liệu để lọc ở ứng dụng

- **"Mentioned in" (backlinks).** Cách cũ tải **toàn văn tới 200 bài** cho mỗi lần dựng một trang, chỉ để tìm `[[link]]` trong đó. Nay `list_wikilink_sources()` trả mỗi bài có liên kết kèm **chỉ mảng đích liên kết** (vài byte); ứng dụng so khớp tại chỗ, rồi chỉ đọc văn bản của **vài bài khớp** để loại các liên kết nằm trong khối code (DB không phân biệt được). Phần lớn trang không đọc văn bản nào. Chưa đo thời gian; lợi ích là bỏ tới hàng trăm KB mỗi lần dựng trang.
- **Số trên các chip trạng thái** (`countNotesByStatus`): `select id, count: "exact", head: true`, chạy song song cho từng trạng thái: **không đọc dòng nào**.
- **Danh sách admin** chỉ chọn cột cần cho bảng (không có `content_md`); `getAdminSeries` cũng không lấy văn bản, chỉ `id, slug, title, status, updated_at, series_title`.
- **Hàm đọc trả đúng cột cần:** `get_series`/`list_series`/`search_notes` không trả `content_md`.
- **Chỉ mục khớp với truy vấn** (xem [data-model.md](data-model.md) mục 1): `published_at desc` có điều kiện cho trang chủ; GIN cho thẻ và tìm kiếm; `(series_slug, series_order)` cho series.
- **Bỏ qua lịch sử không cần:** `notes_snapshot` chỉ chạy khi tiêu đề/văn bản/tóm tắt/tag thật sự đổi, tối đa 1 bản mỗi 5 phút, giữ 50 bản mới nhất; đổi thứ tự series không tạo bản.

## 5. Tìm kiếm

Làm việc nặng **lúc lưu**: vector chứa mỗi từ có dấu hai lần (nguyên dạng + đã bỏ dấu), nên "lap trinh" tìm ra "lập trình" mà `search_notes()` vẫn chỉ là một lần quét chỉ mục GIN, không bỏ dấu/so khớp mờ lúc tìm. Văn bản không dấu không phình ra vì hai dạng trùng nhau. Chi phí: vector của bài có nhiều chữ Việt lớn hơn (tối đa ~2 lần phần có dấu). Giới hạn `content_md` ≤ 200.000 ký tự giữ vector xa hạn mức 1 MB của `tsvector`. Chưa đo thời gian tìm.
Việc dựng lại vector cho bài cũ chạy một lần trong migration, **tắt trigger đúng cho câu lệnh đó** để không đụng `updated_at`/lịch sử.

## 6. Tài nguyên phía client

- **Nén ảnh ngay ở trình duyệt:** cạnh dài ≤ 2000 px, WebP 0,9, bỏ EXIF; chỉ dùng bản nén khi nó nhỏ hơn bản gốc; GIF giữ nguyên. Bucket có `cache-control` 1 năm. Chưa đo mức giảm trung bình (tuỳ ảnh).
- **Font:** Geist Mono không còn preload trên mọi trang, bỏ subset `latin-ext` thừa của font chính.
- **Trình soạn thảo:** bản nháp ghi `localStorage` sau khi ngừng gõ (không ghi mỗi phím).
- **Admin phân trang** 25 bài mỗi trang.

## 7. Cách đo lại

Truy vấn DB (thay `<uid>` bằng id admin):

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid>","role":"authenticated"}';
\timing on
select public.reorder_series('ten-series', array['<id1>','<id2>']::uuid[]);
rollback;  -- hoàn tác để không đổi dữ liệu
```

Tạo dữ liệu thử lớn (bài ~187.000 ký tự) trong giao dịch rồi `rollback`, không dùng dữ liệu thật. Số đo trang: `performance.getEntriesByType("navigation")` / `"resource"` trong trình duyệt, hoặc Lighthouse.

## 8. Chưa đo / việc còn mở

| Mức | Việc |
|---|---|
| Cần đo | LCP, FCP, CLS và TTFB thật trên bản deploy (Speed Insights hoặc Lighthouse). |
| Cần đo | `list_wikilink_sources()` khi có nhiều bài (giới hạn cứng 2.000 dòng; lúc đó "Mentioned in" cần cách khác, vd. bảng liên kết dựng lúc lưu). |
| Cần kiểm | Vùng đặt DB Supabase so với vùng Vercel của dự án (cùng khu vực châu Á là tốt nhất). |
| Thấp | `revalidatePath("/", "layout")` khi lưu bài làm mới cả site: ổn với blog một người; nếu số bài lên hàng nghìn thì chuyển sang làm mới có chọn lọc như đã làm cho series. |
| Thấp | Tìm kiếm trong danh sách admin dùng `ilike` trên tiêu đề / slug (quét tuần tự); đủ nhanh ở vài trăm bài, cân nhắc chỉ mục trigram nếu nhiều hơn. |
