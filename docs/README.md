# DevNotes — tài liệu hệ thống

> Cập nhật lần cuối: 2026-12-07. Đây là điểm bắt đầu: đọc trang này trước, rồi vào từng tài liệu chi tiết. Hướng dẫn ngắn bằng tiếng Anh ở [`../README.md`](../README.md).

DevNotes là **sổ ghi chú cá nhân**: mỗi người có tài khoản (do chủ site tạo) viết ghi chú bằng **Markdown** ngay trên website, và chỉ người đó đọc được
bài của mình. Muốn cho ai xem một bài thì chia sẻ bằng liên kết (`unlisted`); không còn đăng công khai. Dự án chị em của `cloud-cert-prep` (cùng bộ thiết kế, cùng bộ UI, cùng cách tổ chức tài liệu).

Giao diện bằng tiếng Anh; tài liệu này bằng tiếng Việt, giữ nguyên thuật ngữ kỹ thuật.

## Bản chất của hệ thống (một đoạn)

Next.js 16 (App Router) trên Vercel, nói chuyện trực tiếp với Supabase (Postgres + Auth + Storage). **Nguồn sự thật duy nhất của một bài là cột
`content_md`**; HTML không bao giờ được lưu; trang chia sẻ được dựng ở server rồi cache và làm mới khi bài được lưu. Mỗi bài có **chủ** (`owner_id`);
quyền đọc/ghi do RLS và các hàm trong database quyết định, không dựa vào việc giấu nút trên giao diện.

## Bạn muốn làm gì, nên đọc gì

| Bạn muốn | Đọc |
|---|---|
| Chạy thử ở máy, biết các biến môi trường | [getting-started.md](getting-started.md) |
| Biết hệ thống làm được gì | [features.md](features.md) |
| Hiểu các thành phần ghép với nhau, các trang, cách cache | [architecture.md](architecture.md) |
| Biết bảng nào, hàm nào, tìm kiếm không dấu và series hoạt động ra sao | [data-model.md](data-model.md) |
| Hiểu ai xem được gì, và vì sao an toàn | [security.md](security.md) |
| Xem những gì đã tối ưu và đã đo | [performance.md](performance.md) |
| Hiểu ba tính năng AI (Restructure, Suggest details, Quiz me) | [ai/README.md](ai/README.md) rồi [ai/restructure-and-suggest.md](ai/restructure-and-suggest.md) hoặc [ai/quiz.md](ai/quiz.md) |
| Deploy, email nhắc ôn, nhập dữ liệu, sao lưu | [operations.md](operations.md) |
| Sửa code: kiểm thử, quy ước, các bẫy đã gặp | [development.md](development.md), [../CONTRIBUTING.md](../CONTRIBUTING.md) |
| Báo một lỗ hổng bảo mật | [../SECURITY.md](../SECURITY.md) |

## Những điểm hay đáng nhớ

| # | Điểm hay | Ở đâu |
|---|---|---|
| 1 | **Hai trạng thái bài** `private` / `unlisted`; `published` bị chính database từ chối. Bài `unlisted` **không có policy SELECT**: chỉ mở được qua hàm `get_shared_note(mã)` với **mã ngẫu nhiên 32 ký tự** (không phải slug), nên API không liệt kê được và không ai đoán ra; chủ bài có thể thu hồi hoặc đổi liên kết bất cứ lúc nào; trang có `noindex`. | [data-model.md](data-model.md), [security.md](security.md) |
| 2 | **Mỗi người một sổ, do database bảo vệ:** chủ bài đọc/ghi bài của mình, và lịch sử, lịch ôn, quiz, ảnh đi theo chủ của bài. Có bộ kiểm thử tấn công hai người dùng (`npm run check:security`). | [architecture.md](architecture.md), [performance.md](performance.md) |
| 3 | **Trang chia sẻ gần như tĩnh:** `/p/<mã>` được cache (`revalidate` 1 ngày) và làm mới ngay khi lưu; client công khai không đọc cookie; `proxy` chỉ chạy ở `/admin` và `/login`. | [architecture.md](architecture.md), [performance.md](performance.md) |
| 4 | **Series có trang quản lý thứ tự**, thiết kế để rẻ: lưu **một câu lệnh, chỉ ghi các bài thật sự đổi chỗ**, có khoá chống hai lần lưu đè nhau, từ chối khi trang đã cũ, và **không** làm đổi ngày "Edited" hay dựng lại chỉ mục tìm kiếm. Đảo cả series 40 bài: ~114 ms (trước đó ~1.130 ms). | [performance.md](performance.md) mục 3, [data-model.md](data-model.md) mục 5 |
| 5 | **`[[liên kết]]` giữa các bài của bạn:** gõ `[[` để chọn bài; trong ứng dụng mở thẳng bài đó, còn trong bài được chia sẻ chỉ hiện chữ để không lộ tên các bài khác. | [features.md](features.md) |
| 6 | **Không mất chữ:** bản nháp chưa lưu được giữ trong trình duyệt và chỉ *đề nghị* khôi phục, không tự áp; lịch sử sửa (50 bản, tối đa 1 bản / 5 phút, chỉ đọc qua trigger); ảnh nén ngay ở trình duyệt. | [architecture.md](architecture.md) mục 6 |
| 7 | **Nhắc ôn bài (spaced repetition):** 1, 3, 7, 14, 30, 60 rồi mỗi 120 ngày, chấm "nhớ tốt / mơ hồ / quên"; lịch nằm ở bảng riêng chỉ chủ bài đọc; email nhắc hằng ngày qua Resend mà **không cần service-role key trên Vercel** (hàm database chỉ trả lời khi đúng token). | [security.md](security.md) mục 3, [operations.md](operations.md) |
| 8 | **Một ít mã dùng chung với cloud-cert-prep** (không gồm giao diện) và script `check:ui-sync` để hai bản không lệch nhau. | [development.md](development.md) mục 2 |
| 9 | **Tính năng AI có người duyệt, không tự lưu:** *Restructure* biến chữ dán thô thành bài chuẩn (chỉ sắp xếp, không thêm/sửa sự thật, có kiểm tra **hai chiều** không dùng AI: cái gì mất (code/link/ảnh/số) và cái gì mới xuất hiện, so sánh dàn ý heading trước/sau, nhận note tới 60.000 ký tự bằng cách chia phần gọi song song, và lịch sử để hoàn tác), *Suggest details* đề xuất tiêu đề/tag/series, *Quiz me* hỏi lại chính ghi chú: bộ câu hỏi viết **một lần** rồi dùng lại (bắt đầu quiz không tốn token), có chế độ tự chấm miễn phí. Chỉ chạy khi bấm nút. | [ai/README.md](ai/README.md) |
| 10 | **Sao lưu đầy đủ một lệnh:** `npm run backup` xuất mọi bài (kể cả private/unlisted) ra `.md`, mọi bảng ra `.jsonl.gz`, tài khoản và manifest; lệnh lỗi thì thoát mã 1 và nêu phần nào hỏng. | [operations.md](operations.md) |
| 11 | **Làm nhiều bài cùng lúc, không cần migration:** checkbox, "select all N matching" (kể cả trang khác, tối đa 500), Shift để chọn dải; thêm/bớt tag, bật/tắt nhắc, thêm vào hoặc gỡ khỏi series, xuất `.zip`, ngừng chia sẻ, xoá. Mọi thao tác chạy bằng phiên của người gọi nên RLS vẫn là chốt chặn. | [features.md](features.md) |
| 12 | **Bookmark:** đánh dấu bài để tìm lại nhanh (nút trên mỗi dòng và trên trang đọc, chip "Bookmarked N", làm hàng loạt). Lưu ở database nên giống nhau trên mọi thiết bị; **không phải là sửa bài** (không đổi ngày "Edited", không dựng lại chỉ mục tìm kiếm) và không bao giờ hiện trên trang chia sẻ. | [features.md](features.md), [data-model.md](data-model.md) |
| 13 | **Fix heading levels (không AI):** đặt lại cấp heading của note thô bằng code, **chỉ đổi dấu `#`**, có xem trước dàn ý trước/sau và nút Undo riêng. Giải quyết mục lục lộn xộn vì heading sai cấp. | [features.md](features.md) |

## Số liệu nhanh (thời điểm viết)

- Tài khoản do chủ site tạo ở trang **People** (xem [operations.md](operations.md) mục 3b); không có đăng ký công khai.
- Số migration SQL: xem `supabase/migrations/` và bảng lịch sử ở [data-model.md](data-model.md) mục 7. Số test: chạy `npm test`.

## Lưu ý cho người (hoặc AI) sửa code

`AGENTS.md` ở gốc repo nhắc: phiên bản Next.js này khác kiến thức cũ, hãy đọc `node_modules/next/dist/docs/` trước khi viết code mới. Những bẫy riêng
của dự án nằm ở [development.md](development.md) mục 3.
