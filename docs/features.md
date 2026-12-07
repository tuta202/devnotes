# Tính năng

Danh sách đầy đủ những gì DevNotes làm được, gom theo việc bạn muốn làm. Trang này nói **có gì và dùng thế nào**; vì sao và chạy ra sao nằm ở
[architecture.md](architecture.md), [data-model.md](data-model.md) và [ai/README.md](ai/README.md).

## 1. Viết và chỉnh sửa (`/admin`)

- **Trình soạn thảo Markdown** có xem trước trực tiếp và thanh công cụ nhỏ. **Nguồn sự thật là cột `content_md`**; HTML không bao giờ được lưu. Một bài được chia sẻ bằng liên kết được dựng ở server (Shiki tô màu code, mục lục, thời gian đọc) rồi cache; lưu bài thì trang được làm mới.
- **Trợ giúp khi gõ:** Enter nối tiếp danh sách, số, checkbox hoặc trích dẫn (Enter trên mục trống thì kết thúc); Tab / Shift+Tab thụt lề mục danh sách hoặc các dòng đang chọn (ở chỗ khác Tab vẫn chuyển tiêu điểm); ngoặc, dấu huyền và dấu nháy tự đóng, gõ đè lên đoạn đang chọn thì bao quanh nó (`*`, `_`, `$`, `~` cũng vậy); gõ `[[` hiện danh sách bài đã đăng để chọn; Ctrl+K tạo liên kết, dán một địa chỉ lên đoạn đang chọn thì biến nó thành liên kết; có nút cho danh sách việc, callout, bảng và sơ đồ; số từ và thời gian đọc dưới ô soạn. Gõ tiếng Việt (Telex, VNI) không bị ngắt, và mọi chỉnh sửa đi qua lệnh soạn thảo của chính trình duyệt nên Ctrl+Z hoàn tác từng bước.
- **Dán hoặc nhập tệp `.md`:** dán nguyên một tệp vào bài trống, thả tệp lên trình soạn thảo, hoặc nút "Import .md file". Front matter (`title`, `tags`, `slug`) điền các ô (`description` và `status` không dùng ở đây: tóm tắt tự lấy từ chữ, và chia sẻ có khung riêng; riêng `npm run import:notes` vẫn đọc cả hai); không có thì `# Heading` đầu tiên thành tiêu đề.
- **Ảnh:** dán ảnh chụp màn hình, thả tệp ảnh, hoặc nút "Image". Ảnh vào bucket công khai `note-images` (PNG, JPG, WebP, GIF, tối đa 5 MB; SVG bị từ chối) và Markdown nhận `![alt](url)`. Ảnh được nén ngay trong trình duyệt.
- **Bản nháp:** chữ chưa lưu được chép vào trình duyệt (local storage) sau khi bạn ngừng gõ một lát. Sau khi trình duyệt sập, mất mạng hay đóng tab, mở lại bài sẽ hỏi "Restore draft" hoặc "Discard"; không có gì tự áp dụng và chưa lưu gì cho tới khi bấm Save. Bản nháp bị xoá khi lưu và bị bỏ sau 30 ngày.
- **Lịch sử:** mỗi lần đổi chữ của bài, bản trước được giữ lại (tối đa một bản mỗi 5 phút, 50 bản mới nhất mỗi bài). "History" trong trình soạn thảo xem trước một bản; "Restore this version" nạp nó vào trình soạn thảo, chưa đổi gì cho tới khi bạn lưu.
- **Hai trạng thái:** `private` (chỉ bạn) và `unlisted` (ai có liên kết xem được mà không cần đăng nhập, không bao giờ nằm trong danh sách, có `noindex`; liên kết chứa **mã ngẫu nhiên**, không phải tiêu đề hay slug). **Không còn đăng công khai**: DevNotes là sổ ghi chú cá nhân, và cơ sở dữ liệu từ chối trạng thái `published`.

## 2. Cú pháp mở rộng trong bài

- **Công thức (KaTeX):** `$2^{10}$` trong dòng và `$$\frac{a}{b}$$` thành khối căn giữa, kể cả khi `$$` viết trên một dòng hoặc nằm trong mục danh sách (đáp án dán vào). Công thức hỏng hiện chữ nguồn màu đỏ, không làm hỏng trang. Gõ `\$` cho dấu đô-la thật.
- **Callout:** `> [!TIP]`, `> [!NOTE]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]` (tuỳ chọn `> [!TIP] Tiêu đề riêng`) tạo hộp màu.
- **Tiêu đề và tô dòng cho code:** ```` ```ts title="app/page.tsx" {2,4-6} ```` hiện tên tệp phía trên khối code và tô các dòng 2 và 4 tới 6 (bản xem trước trong trình soạn thảo chỉ hiện tiêu đề, màu dòng chỉ có ở site).
- **Sơ đồ:** khối ```` ```mermaid ```` được vẽ thành sơ đồ trong trình duyệt của người đọc (thư viện chỉ được tải bởi trang có sơ đồ; trong lúc chờ hiện chữ nguồn, và lỗi cú pháp hiện thông báo cùng chữ nguồn).
- **Liên kết giữa các bài:** `[[Tiêu đề]]`, `[[slug]]` hoặc `[[slug|chữ hiện]]` (nút "[[ ]]" chèn sẵn; gõ `[[` hiện danh sách **bài của bạn**); không phân biệt dấu và hoa thường. Trong ứng dụng liên kết mở thẳng bài đó (xem trước mở trình soạn thảo; trang ôn tập và trang đọc mở trang đọc); xem trước giữ nguyên chữ `[[…]]` khi chưa khớp bài nào để bạn phát hiện. Trong một bài được chia sẻ bằng liên kết, `[[…]]` chỉ hiện chữ thường, để người nhận không biết tên các bài khác của bạn.
- **Series:** cho các bài cùng một tên series (trình soạn thảo gợi ý tên bạn đã dùng) và một vị trí; không đặt vị trí thì xếp cuối. Series là cách **bạn** sắp bài theo thứ tự đọc. Trang đọc của bạn có dòng "Part 2 of 5 · tên series" trên tiêu đề và, dưới bài, khung series (bài trước, bài sau, danh sách; mọi bài mở để đọc). Trang chia sẻ chỉ nói **bằng chữ** "Part 2 of 5 · tên series", không có liên kết hay tiêu đề của bài khác.
  **Trang quản lý series** (`/admin/series`): liệt kê các series của bạn; mở một series thì thấy mọi bài của nó để xếp thứ tự bằng kéo thả hoặc nút lên/xuống, rồi một nút **Save order** (đánh lại 1, 2, 3…). Lưu thứ tự không đổi ngày "updated" của bài và không dựng lại chỉ mục tìm kiếm. Trên trang đó còn có **Rename** (đổi tên và slug cho mọi bài của series; tên trùng một series khác thì bị từ chối), checkbox để chọn bài rồi **Move to series…** (thêm vào cuối series khác, tạo mới nếu chưa có, giữ thứ tự đang hiện) hoặc **Remove from series** (chọn hết thì series biến mất). Phải lưu thứ tự trước khi chuyển hoặc gỡ.

## 3. Đọc một bài

Có hai trang đọc, **cùng một bộ công cụ** (component `NoteReader`):
- **Trang đọc của bạn** `/admin/<id>/read`: mở được với **mọi** bài của bạn, kể cả `private` (bài private không có trang chia sẻ nên đây là nơi duy nhất đọc chúng cho dễ chịu). Cần đăng nhập; bài của người khác là 404. Bấm tiêu đề bài trong danh sách mở trang này (sửa bài thì bấm nút **Edit**); nút **Read** cũng có trong trình soạn thảo (mở tab mới, hiện bản đã lưu); có thêm nút Edit, và với bài unlisted có nút mở trang chia sẻ. `[[liên kết]]` tới bài khác của bạn mở thẳng trang đọc của bài đó. Trang này **không nằm trong khung quản trị** (không có thanh bên, ô tìm kiếm hay breadcrumb): nó dùng đúng khung của trang chia sẻ (thanh mỏng có tên site, nút sáng/tối, cột đọc rộng) và chỉ có nút **Posts** thay cho nút "Sign in": nếu bạn vào từ danh sách, nó quay lại đúng danh sách đó (giữ tag, từ tìm kiếm, trang và vị trí cuộn), còn nếu không thì mở danh sách. Với bài đang chia sẻ có thêm nút **Copy link** (chép địa chỉ chia sẻ, khỏi phải vào trình soạn thảo). Tab trình duyệt mang tên bài. Chế độ tập trung ẩn cả thanh trên.
- **Trang chia sẻ** `/p/<mã>` (mã gồm 32 ký tự ngẫu nhiên do database tạo) là trang **duy nhất** mở được mà không cần đăng nhập, và chỉ cho bài `unlisted`. Nó nhẹ có chủ đích: tiêu đề, nội dung, mục lục. Không có tên tác giả, thẻ, bài liên quan hay liên kết sang bài khác của bạn; nếu bài thuộc một series thì chỉ có dòng chữ "Part 2 of 5 · tên series" phía trên tiêu đề (số bài tính cả các bài private của series: ai có liên kết biết series có bao nhiêu bài, nhưng không biết tên hay liên kết của bài nào khác).

Công cụ đọc dưới đây dùng cho cả hai trang (dấu tô và vị trí đọc nhớ theo trình duyệt; trang đọc của bạn nhớ theo slug, trang chia sẻ nhớ theo mã, nên hai trang không dùng chung dấu tô):

- **Menu Aa:** chọn font (không chân hay có chân), độ rộng cột và giãn dòng, cạnh nút cỡ chữ A− / A+; lưu theo thiết bị của người đọc. Vị trí đọc, thanh tiến độ và mục lục tô sáng mục đang đọc cũng có.
- **Tô sáng (Highlights):** trên **trang đọc của bạn** dấu tô lưu trong database nên **giống nhau trên mọi thiết bị** (tô trên laptop, mở trên điện thoại vẫn thấy); dấu tô tô trước đây trong trình duyệt này được chuyển lên ở lần đọc đầu tiên rồi xoá bản local. Dấu tô hiện ngay và lưu ngầm; nếu lưu lỗi thì dấu tô biến mất và bạn được báo. Trên **trang chia sẻ**, dấu tô của người nhận chỉ lưu trong trình duyệt của họ. Cách dùng: chọn chữ rồi bấm **Highlight** (hoặc phím `H`) để tô vàng; lần sau mở lại vẫn còn, bấm vào dấu tô để bỏ. Dấu tô dùng CSS Custom Highlight API (Chrome, Edge, Safari 17.2+, Firefox 140+); trình duyệt cũ hơn không hiện dấu tô.
- **Chế độ tập trung:** phím `F` (hoặc nút mũi tên trong thanh công cụ phía trên bài) ẩn header và mục lục; `Esc` hoặc nút "Exit focus" thoát.
- **In / PDF:** Ctrl/⌘+P (hoặc nút máy in) in riêng bài viết, đen trên trắng, ghi rõ địa chỉ của liên kết ngoài, và khối code được xuống dòng thay vì bị cắt.
- **Danh sách bài của bạn** (`/admin`) phân trang 20 bài mỗi trang. Bấm tiêu đề mở trang đọc; mỗi bài có nút Read, Edit và (bài đang chia sẻ) nút mở trang chia sẻ.
- **Làm nhiều bài cùng lúc:** mỗi dòng có checkbox; chọn tất cả trên trang, hoặc "Select all N matching" để chọn mọi bài khớp bộ lọc (kể cả ở trang khác, tối đa 500), giữ Shift để chọn dải. Thanh hành động có: **Tags** (thêm hoặc bớt tag; bài sẽ vượt 10 tag thì giữ nguyên), **Series** (thêm các bài vào cuối một series theo thứ tự cũ nhất trước, hoặc gỡ khỏi series), **Reminders** (bật nhắc đọc lại, bài đã có lịch giữ nguyên lịch; hoặc tắt nhắc), **Export (.zip)**, **Stop sharing** (đưa về private, link ngừng hoạt động) và **Delete** (có hộp xác nhận). Cố ý không có chia sẻ hàng loạt (làm lộ nội dung, nên làm từng bài) và các việc AI (tốn lượt, cần xem lại từng bài).
- **Tìm kiếm trong ô trên cùng** tìm trong **tiêu đề, slug và nội dung** bài của bạn (không ai khác): gõ "lap trinh" vẫn ra "lập trình" và ngược lại; trong nội dung phải khớp **cả từ** ("service" ra "Service", "kube" không ra giữa chữ "kube-proxy"... nhưng ra tiêu đề "Kubernetes"), còn tiêu đề và slug khớp một phần được. Kết quả xếp bài khớp tên trước, rồi bài khớp tốt hơn, rồi bài mới sửa; mỗi kết quả hiện **đoạn trích** có từ khớp được tô sáng. Ký tự `%`, `_`, `\` và dấu ngoặc chỉ là ký tự thường.
- **Bookmark (đánh dấu bài để tìm lại nhanh):** mỗi dòng của danh sách có nút bookmark (biểu tượng cuốn sách đánh dấu; đặc = đã đánh dấu), và trang đọc của bạn có nút **Bookmark** cạnh Edit. Bấm là đổi ngay (lưu ngầm; lỗi thì tự hoàn lại và có thông báo). Chip **Bookmarked N** trên danh sách (chỉ hiện khi bạn đã đánh dấu ít nhất một bài) thu hẹp danh sách còn các bài đã đánh dấu, **bài mới đánh dấu nhất lên đầu**, và kết hợp được với tag, trạng thái và tìm kiếm. Trong thanh làm nhiều bài cùng lúc có menu **Bookmarks** (Bookmark them / Remove bookmarks; bài đã đúng trạng thái được giữ nguyên và báo là bỏ qua). Bookmark là dấu **riêng của bạn**, lưu trong database nên giống nhau trên mọi thiết bị; nó **không** đổi ngày "updated" của bài và **không bao giờ** hiện trên trang chia sẻ. (Danh sách đọc lưu trong trình duyệt của bản cũ đã bị bỏ cùng các trang công khai; bookmark thay thế nó.)
- **Lọc theo tag:** các tag của bạn hiện thành chip có số bài (14 tag dùng nhiều nhất, phần còn lại trong "+N more tags"); bấm một chip để lọc, bấm lại để bỏ. Tag trên mỗi dòng và trên trang đọc cũng bấm được. Tag, trạng thái và tìm kiếm **kết hợp được** và cùng giữ trong địa chỉ khi chuyển trang.
- **Lọc theo trạng thái** (All / Private / Anyone with the link) chỉ hiện khi bạn đã chia sẻ ít nhất một bài; trước đó mọi bài đều private nên bộ lọc vô nghĩa.
- **Giao diện tối** theo hệ thống hoặc chọn tay, không nháy khi tải trang.

## 3b. Nhiều người dùng (trang People)

Mỗi người có tài khoản và một sổ ghi chú **riêng**: bài, tag, series, lịch ôn, quiz và ảnh của ai thì người đó thấy; chủ site cũng không đọc được bài của người khác. **Chủ site** (tài khoản có dòng trong `admins`) thấy thêm mục **People**:
- **Add person:** email + mật khẩu tạm (có nút Generate và Copy). Người được mời **buộc phải tự đặt mật khẩu mới** ở lần đăng nhập đầu; chỉ trang đổi mật khẩu mở được cho tới khi xong.
- **Manage:** đổi email, đặt mật khẩu mới (người đó bị đăng xuất khỏi mọi thiết bị), xoá tài khoản (gõ lại email để xác nhận; mất mọi bài và ảnh của người đó).
- **Recent activity:** nhật ký ai làm gì với tài khoản nào. Ghi lại việc tạo, đặt lại mật khẩu, đổi email, xoá; không ghi nội dung bài.
- Ai cũng đổi được mật khẩu của chính mình ở menu tài khoản (Change password).
- **AI có hạn mức theo người** (Manage → AI): 0 = tắt (mặc định cho người mới), n lượt mỗi ngày. Chủ site không bị giới hạn. Người dùng thấy còn mấy lượt trong gợi ý của nút AI và trên trang Account; hết lượt thì nhận một câu giải thích, không phải lỗi chung.
- **Email nhắc ôn riêng**: mỗi người tự bật ở Account; email chỉ liệt kê bài của họ và gửi tới email tài khoản của họ.

## 4. Chia sẻ

Trong trình soạn thảo, khung **Share by link** (hiện sau khi bài đã được lưu lần đầu) làm việc **ngay**, không cần bấm Save, và Save không bao giờ đổi việc chia sẻ:
- **Create share link:** tạo liên kết `/p/<mã>`; ô liên kết có nút **Copy link** và **Open**. Người nhận mở được ngay, không cần tài khoản. Trang có `noindex`, `referrer: no-referrer` (liên kết ngoài trong bài không nhận được địa chỉ chứa mã) và `robots.txt` cấm toàn bộ. Mỗi bài có ảnh xem trước 1200×630 (tiêu đề, ngày) và thẻ Open Graph/Twitter; ảnh và thẻ không hiện thẻ tag hay slug.
- **Make a new link:** mã mới, **liên kết cũ ngừng mở ngay** (kể cả bản đã cache). Dùng khi lỡ gửi nhầm người.
- **Stop sharing:** bài về `private`, mã bị xoá, liên kết ngừng mở ngay. Chia sẻ lại sau đó tạo mã **khác**, liên kết cũ không bao giờ sống lại. Xoá bài cũng làm liên kết ngừng mở.
- Chia sẻ, dừng chia sẻ và đổi liên kết **không đổi ngày "updated"** của bài.
- **Slug** (tên dùng cho `[[…]]` và tên tệp xuất/nhập) tự sinh từ tiêu đề và **nằm trong mục thu gọn "Advanced: name for [[links]]"** của trình soạn thảo; mục này tự mở khi lưu bị từ chối vì slug (ví dụ đã dùng cho bài khác của bạn). Đổi slug **không** ảnh hưởng liên kết đã chia sẻ, nhưng làm hỏng `[[slug-cũ]]` ở các bài khác.
- **Tóm tắt** không còn là ô nhập: luôn là phần đầu của chữ (khoảng 200 ký tự, bỏ định dạng) và chỉ dùng làm mô tả khi dán link chia sẻ vào chat. Tóm tắt tự gõ trước đây bị thay bằng phần đầu của chữ ở lần Save kế tiếp.


## 5. Ôn lại và tự kiểm tra

- **Nhắc ôn bài:** bật "Remind me to read this again" trong một bài, bài sẽ quay lại mục **Review** (có badge ở menu admin) sau 1, 3, 7, 14, 30, 60 rồi mỗi 120 ngày. Sau khi đọc lại bạn chọn "Remembered well" (lên một bậc), "Vaguely" (giữ nguyên khoảng cách) hoặc "Forgot" (lùi hai bậc). Lịch nằm ở bảng chỉ admin đọc nên không bao giờ công khai và không làm đổi ngày "updated" của bài.
- **Email nhắc hằng ngày** (tuỳ chọn, qua Resend): mỗi sáng (khoảng 08:00 giờ Việt Nam) một email liệt kê các bài đến hạn kèm liên kết tới trang ôn; không có bài đến hạn thì không gửi. Cài đặt: [operations.md](operations.md) mục 2.
- **Quiz me, ba loại câu hỏi:** câu **mở** (bạn trả lời bằng lời; AI hoặc bạn chấm), câu **điền chỗ trống** (câu của bài bị ẩn thuật ngữ chính) và câu **chọn đáp án** (4 lựa chọn, đúng 1 hoặc 2, đáp án nhiễu có lý do). Hai loại sau do ứng dụng chấm, miễn phí và tức thì; mỗi loại viết bằng lần gọi riêng và bạn tick loại muốn viết (xem [ai/quiz.md](ai/quiz.md) mục 3). Câu chưa đúng có nút **Read this part** mở bài đúng mục.
- **Quiz me** (cần khoá AI): trên trang "Read again" (đặt trên bài để thử trước khi đọc) và trong trình soạn thảo cho bài đã lưu. AI viết bộ câu hỏi từ bài **một lần** (khoảng 1 câu cho mỗi 120 từ, từ 6 tới 40, mỗi câu kèm đáp án chuẩn và đoạn nguồn của bài); mở quiz là thấy ngay bộ đã lưu (hoặc nói rõ là chưa có) và bạn chọn câu (tick từng câu, hoặc chọn số câu có thể ngẫu nhiên); bắt đầu quiz không tốn token. Trả lời từ trí nhớ rồi "Check with AI" hoặc "Show answers (free)" và tự chấm. Sửa bài sau đó thì câu nào dựa trên đoạn đã đổi được gắn nhãn "Out of date". Chi tiết: [ai/quiz.md](ai/quiz.md).

## 6. Tính năng AI hỗ trợ viết (tuỳ chọn, cần `OPENAI_API_KEY`)

Chỉ chạy khi bạn bấm nút; chữ của bài được gửi tới OpenAI lúc đó và không lúc nào khác. Không có gì tự lưu.

- **Restructure with AI:** biến chữ dán thô thành bài có cấu trúc (cùng ý, sắp xếp lại, thêm tiêu đề mục, danh sách, bảng, khối code), không bao giờ "sửa" chữ của bạn. Bạn thấy bản gốc cạnh bản mới, danh sách chỗ nên xem lại, cảnh báo nếu mất code, liên kết, ảnh hay con số, và cảnh báo nếu bản mới ngắn hẳn. Chưa đổi gì cho tới khi bấm "Use this version" và Save; "Undo AI" và History đưa chữ cũ về. Chỉ sắp xếp chữ: tiêu đề, tóm tắt, tag, series là việc của Suggest details, hộp này tự mở sau đó khi còn thiếu.
- **Suggest details:** một cú bấm đề xuất tiêu đề, tag và (khi thật sự khớp) một series đã có, từ chữ của bài. Bạn tick cái muốn dùng; chữ của bài không bị đụng tới; "Undo AI" trả giá trị cũ.

Chi tiết nghiệp vụ, luồng kỹ thuật, cấu hình và lỗi: [ai/README.md](ai/README.md).

## 7. Dữ liệu: xuất, nhập và sao lưu

- **Xuất:** "Download .md" trong trình soạn thảo tải một bài kèm front matter; **Export (.zip)** trên danh sách tải các bài đã chọn thành tệp `.md` (ảnh vẫn là liên kết tới bucket; sao lưu cả kho dùng `npm run backup`). Các tệp nhập lại được, hoặc dùng với Hugo, Astro, Obsidian.
- **Nhập hàng loạt** một thư mục `.md` kèm ảnh nằm cạnh: `npm run import:notes`. Xem [operations.md](operations.md) mục 4.
- **Sao lưu đầy đủ** một lệnh: `npm run backup`. Xem [operations.md](operations.md) mục 5.
