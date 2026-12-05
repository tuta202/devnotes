# Tính năng

Danh sách đầy đủ những gì DevNotes làm được, gom theo việc bạn muốn làm. Trang này nói **có gì và dùng thế nào**; vì sao và chạy ra sao nằm ở
[architecture.md](architecture.md), [data-model.md](data-model.md) và [ai/README.md](ai/README.md).

## 1. Viết và chỉnh sửa (`/admin`)

- **Trình soạn thảo Markdown** có xem trước trực tiếp và thanh công cụ nhỏ. **Nguồn sự thật là cột `content_md`**; HTML không bao giờ được lưu. Trang công khai được dựng ở server (Shiki tô màu code, mục lục, thời gian đọc) rồi cache (ISR); lưu bài thì trang được làm mới.
- **Trợ giúp khi gõ:** Enter nối tiếp danh sách, số, checkbox hoặc trích dẫn (Enter trên mục trống thì kết thúc); Tab / Shift+Tab thụt lề mục danh sách hoặc các dòng đang chọn (ở chỗ khác Tab vẫn chuyển tiêu điểm); ngoặc, dấu huyền và dấu nháy tự đóng, gõ đè lên đoạn đang chọn thì bao quanh nó (`*`, `_`, `$`, `~` cũng vậy); gõ `[[` hiện danh sách bài đã đăng để chọn; Ctrl+K tạo liên kết, dán một địa chỉ lên đoạn đang chọn thì biến nó thành liên kết; có nút cho danh sách việc, callout, bảng và sơ đồ; số từ và thời gian đọc dưới ô soạn. Gõ tiếng Việt (Telex, VNI) không bị ngắt, và mọi chỉnh sửa đi qua lệnh soạn thảo của chính trình duyệt nên Ctrl+Z hoàn tác từng bước.
- **Dán hoặc nhập tệp `.md`:** dán nguyên một tệp vào bài trống, thả tệp lên trình soạn thảo, hoặc nút "Import .md file". Front matter (`title`, `tags`, `description`, `slug`, `draft`/`status`) điền các ô; không có thì `# Heading` đầu tiên thành tiêu đề.
- **Ảnh:** dán ảnh chụp màn hình, thả tệp ảnh, hoặc nút "Image". Ảnh vào bucket công khai `note-images` (PNG, JPG, WebP, GIF, tối đa 5 MB; SVG bị từ chối) và Markdown nhận `![alt](url)`. Ảnh được nén ngay trong trình duyệt.
- **Bản nháp:** chữ chưa lưu được chép vào trình duyệt (local storage) sau khi bạn ngừng gõ một lát. Sau khi trình duyệt sập, mất mạng hay đóng tab, mở lại bài sẽ hỏi "Restore draft" hoặc "Discard"; không có gì tự áp dụng và chưa lưu gì cho tới khi bấm Save. Bản nháp bị xoá khi lưu và bị bỏ sau 30 ngày.
- **Lịch sử:** mỗi lần đổi chữ của bài, bản trước được giữ lại (tối đa một bản mỗi 5 phút, 50 bản mới nhất mỗi bài). "History" trong trình soạn thảo xem trước một bản; "Restore this version" nạp nó vào trình soạn thảo, chưa đổi gì cho tới khi bạn lưu.
- **Ba trạng thái:** `private` (chỉ bạn), `unlisted` (ai có liên kết xem được, không bao giờ nằm trong danh sách, có `noindex`), `published` (có trong danh sách, tìm kiếm, RSS và sitemap).

## 2. Cú pháp mở rộng trong bài

- **Công thức (KaTeX):** `$2^{10}$` trong dòng và `$$\frac{a}{b}$$` thành khối căn giữa, kể cả khi `$$` viết trên một dòng hoặc nằm trong mục danh sách (đáp án dán vào). Công thức hỏng hiện chữ nguồn màu đỏ, không làm hỏng trang. Gõ `\$` cho dấu đô-la thật.
- **Callout:** `> [!TIP]`, `> [!NOTE]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]` (tuỳ chọn `> [!TIP] Tiêu đề riêng`) tạo hộp màu.
- **Tiêu đề và tô dòng cho code:** ```` ```ts title="app/page.tsx" {2,4-6} ```` hiện tên tệp phía trên khối code và tô các dòng 2 và 4 tới 6 (bản xem trước trong trình soạn thảo chỉ hiện tiêu đề, màu dòng chỉ có ở site).
- **Sơ đồ:** khối ```` ```mermaid ```` được vẽ thành sơ đồ trong trình duyệt của người đọc (thư viện chỉ được tải bởi trang có sơ đồ; trong lúc chờ hiện chữ nguồn, và lỗi cú pháp hiện thông báo cùng chữ nguồn).
- **Liên kết giữa các bài:** `[[Tiêu đề]]`, `[[slug]]` hoặc `[[slug|chữ hiện]]` (nút "[[ ]]" chèn sẵn); không phân biệt dấu và hoa thường. Liên kết tới bài chưa đăng hiện dạng chữ thường (xem trước trong trình soạn thảo giữ nguyên như gõ để bạn phát hiện). Bài được liên kết có mục **Mentioned in** (liên kết ngược).
- **Series:** cho các bài cùng một tên series (trình soạn thảo gợi ý tên đã có) và một vị trí; mỗi bài hiện "post 2/5", cả danh sách và liên kết trước/sau; `/series` liệt kê mọi series. Không đặt vị trí thì xếp cuối.
  **Trang quản lý series** (`/admin/series`): liệt kê mọi series và số bài đã đăng; mở một series thì thấy mọi bài của nó, kể cả private và unlisted, để xếp thứ tự bằng kéo thả hoặc nút lên/xuống, rồi một nút **Save order** (đánh lại 1, 2, 3…). Lưu thứ tự không đổi ngày "updated" của bài, không dựng lại chỉ mục tìm kiếm, và chỉ làm mới các trang có hiện series đó.

## 3. Đọc

- **Keep reading** dưới mỗi bài: tối đa 3 bài cùng thẻ (không lặp những bài đã được liên kết trên trang). Rê chuột lên liên kết tới bài khác hiện tiêu đề, tóm tắt và thẻ của bài đó (chỉ với chuột).
- **Menu Aa:** chọn font (không chân hay có chân), độ rộng cột và giãn dòng, cạnh nút cỡ chữ A− / A+; lưu theo thiết bị. Vị trí đọc, thanh tiến độ và mục lục tô sáng mục đang đọc cũng có.
- **Tô sáng (Highlights) và danh sách đọc** (chỉ lưu trong trình duyệt này, không đồng bộ): chọn chữ trong bài rồi bấm **Highlight** (hoặc phím `H`) để tô vàng; lần sau mở lại vẫn còn (đoạn trích được tìm lại bằng chính chữ và các từ xung quanh; tác giả viết lại đoạn đó thì dấu tô biến mất), bấm vào dấu tô để bỏ. Nút đánh dấu cạnh **Aa** thêm bài vào danh sách đọc. `/saved` hiện danh sách đọc kèm mức đã đọc của mỗi bài, và mọi highlight với nút "Copy as Markdown". Dấu tô dùng CSS Custom Highlight API (Chrome, Edge, Safari 17.2+, Firefox 140+); trình duyệt cũ hơn không hiện dấu tô.
- **Chế độ tập trung:** phím `F` (hoặc nút mũi tên góc trong thanh công cụ phía trên bài) ẩn header, mục lục, hộp series, bài liên quan và footer, để đọc trong một cột hẹp yên tĩnh; `Esc` hoặc nút "Exit focus" thoát. Không được nhớ: mỗi bài mở ra đều ở dạng bình thường.
- **In / PDF:** Ctrl/⌘+P (hoặc nút máy in trong thanh công cụ, không hiện trên điện thoại) in riêng bài viết, đen trên trắng, ghi rõ địa chỉ của liên kết ngoài, địa chỉ của bài ở đầu trang, và khối code được xuống dòng thay vì bị cắt.
- **Đọc ngoại tuyến và cài đặt** (`public/sw.js`, `src/app/manifest.ts`): ở production có thể cài site lên điện thoại hoặc máy tính, và các bài đã mở vẫn đọc được khi mất mạng (60 trang gần nhất; có mạng thì luôn lấy trang mới). Chỉ trang công khai được lưu; admin, đăng nhập, tìm kiếm và API không bao giờ bị đụng tới. Muốn làm mới những gì đã cache, đổi `VERSION` trong `public/sw.js`.
- **Phân trang:** trang chủ và từng thẻ liệt kê 12 bài mỗi trang với Previous / Next (`/page/2`, `/tag/x/page/2`, cache như phần còn lại); danh sách admin 25 bài mỗi trang và giữ bộ lọc trạng thái. Tìm kiếm hiện 30 kết quả tốt nhất.
- **Thẻ, tìm kiếm toàn văn** (`/search`), **RSS** (`/rss.xml`), sitemap, giao diện tối. Tìm kiếm không dấu: "lap trinh" tìm ra "lập trình" (mỗi từ được lập chỉ mục như đã viết và cả không dấu; truy vấn có dấu thì chỉ khớp đúng dấu). Phím `/` hoặc Ctrl/⌘+K nhảy tới tìm kiếm.

## 4. Chia sẻ

Mỗi bài có ảnh xem trước riêng 1200×630 (tiêu đề, thẻ, ngày; tiếng Việt hiển thị đúng), thẻ Open Graph/Twitter, dữ liệu JSON-LD `Article`, địa chỉ chuẩn (canonical) và có trong `sitemap.xml`. Bài `unlisted` có `noindex`.

## 5. Ôn lại và tự kiểm tra

- **Nhắc ôn bài:** bật "Remind me to read this again" trong một bài, bài sẽ quay lại mục **Review** (có badge ở menu admin) sau 1, 3, 7, 14, 30, 60 rồi mỗi 120 ngày. Sau khi đọc lại bạn chọn "Remembered well" (lên một bậc), "Vaguely" (giữ nguyên khoảng cách) hoặc "Forgot" (lùi hai bậc). Lịch nằm ở bảng chỉ admin đọc nên không bao giờ công khai và không làm đổi ngày "updated" của bài.
- **Email nhắc hằng ngày** (tuỳ chọn, qua Resend): mỗi sáng (khoảng 08:00 giờ Việt Nam) một email liệt kê các bài đến hạn kèm liên kết tới trang ôn; không có bài đến hạn thì không gửi. Cài đặt: [operations.md](operations.md) mục 2.
- **Quiz me** (cần khoá AI): trên trang "Read again" (đặt trên bài để thử trước khi đọc) và trong trình soạn thảo cho bài đã lưu. AI viết bộ câu hỏi từ bài **một lần** (khoảng 1 câu cho mỗi 120 từ, từ 6 tới 40, mỗi câu kèm đáp án chuẩn và đoạn nguồn của bài); mở quiz là thấy ngay bộ đã lưu (hoặc nói rõ là chưa có) và bạn chọn câu (tick từng câu, hoặc chọn số câu có thể ngẫu nhiên); bắt đầu quiz không tốn token. Trả lời từ trí nhớ rồi "Check with AI" hoặc "Show answers (free)" và tự chấm. Sửa bài sau đó thì câu nào dựa trên đoạn đã đổi được gắn nhãn "Out of date". Chi tiết: [ai/quiz.md](ai/quiz.md).

## 6. Tính năng AI hỗ trợ viết (tuỳ chọn, cần `OPENAI_API_KEY`)

Chỉ chạy khi bạn bấm nút; chữ của bài được gửi tới OpenAI lúc đó và không lúc nào khác. Không có gì tự lưu.

- **Restructure with AI:** biến chữ dán thô thành bài có cấu trúc (cùng ý, sắp xếp lại, thêm tiêu đề mục, danh sách, bảng, khối code), không bao giờ "sửa" chữ của bạn. Bạn thấy bản gốc cạnh bản mới, danh sách chỗ nên xem lại, cảnh báo nếu mất code, liên kết, ảnh hay con số, và cảnh báo nếu bản mới ngắn hẳn. Chưa đổi gì cho tới khi bấm "Use this version" và Save; "Undo AI" và History đưa chữ cũ về. Chỉ sắp xếp chữ: tiêu đề, tóm tắt, tag, series là việc của Suggest details, hộp này tự mở sau đó khi còn thiếu.
- **Suggest details:** một cú bấm đề xuất tiêu đề, tóm tắt, tag và (khi thật sự khớp) một series đã có, từ chữ của bài. Bạn tick cái muốn dùng; chữ của bài không bị đụng tới; "Undo AI" trả giá trị cũ.

Chi tiết nghiệp vụ, luồng kỹ thuật, cấu hình và lỗi: [ai/README.md](ai/README.md).

## 7. Dữ liệu: xuất, nhập và sao lưu

- **Xuất:** "Download .md" trong trình soạn thảo tải một bài kèm front matter; "Export all (.zip)" trên danh sách tải mọi bài thành tệp `.md` (ảnh vẫn là liên kết tới bucket). Các tệp nhập lại được, hoặc dùng với Hugo, Astro, Obsidian.
- **Nhập hàng loạt** một thư mục `.md` kèm ảnh nằm cạnh: `npm run import:notes`. Xem [operations.md](operations.md) mục 4.
- **Sao lưu đầy đủ** một lệnh: `npm run backup`. Xem [operations.md](operations.md) mục 5.
