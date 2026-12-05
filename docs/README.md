# DevNotes — tài liệu hệ thống

> Cập nhật lần cuối: 2026-12-05. Đây là điểm bắt đầu: đọc trang này trước, rồi vào từng tài liệu chi tiết. Hướng dẫn ngắn bằng tiếng Anh ở [`../README.md`](../README.md).

DevNotes là blog + sổ tay kỹ thuật của một người dùng (chủ site). Chủ site viết ghi chú bằng **Markdown** ngay trên website; người đọc xem các bài
công khai. Dự án chị em của `cloud-cert-prep` (cùng bộ thiết kế, cùng bộ UI, cùng cách tổ chức tài liệu).

Giao diện bằng tiếng Anh; tài liệu này bằng tiếng Việt, giữ nguyên thuật ngữ kỹ thuật.

## Bản chất của hệ thống (một đoạn)

Next.js 16 (App Router) trên Vercel, nói chuyện trực tiếp với Supabase (Postgres + Auth + Storage). **Nguồn sự thật duy nhất của một bài là cột
`content_md`**; HTML không bao giờ được lưu, trang công khai được dựng ở server rồi cache (ISR) và chỉ làm mới khi chủ site lưu. Chỉ có **một tài
khoản (admin)**; quyền đọc/ghi do RLS và các hàm trong database quyết định, không dựa vào việc giấu nút trên giao diện.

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
| 1 | **Ba trạng thái bài** `private` / `unlisted` / `published`. Bài `unlisted` **không có policy SELECT**: chỉ mở được qua hàm `get_public_note(slug)`, nên API không liệt kê được và không ai đoán ra danh sách, trang có `noindex`. | [data-model.md](data-model.md), [security.md](security.md) |
| 2 | **Trang công khai gần như tĩnh:** ISR (`revalidate` 1 ngày) + làm mới ngay khi lưu; client công khai không đọc cookie nên trang cache được; `proxy` chỉ chạy ở `/admin` và `/login`, không đụng vào trang công khai. | [architecture.md](architecture.md), [performance.md](performance.md) |
| 3 | **Tìm kiếm tiếng Việt không dấu:** gõ "lap trinh" tìm ra "lập trình". Việc "bỏ dấu" làm **lúc lưu bài** (vector tìm kiếm chứa mỗi từ hai lần), nên truy vấn vẫn là một lần dùng chỉ mục GIN, không tốn thêm lúc tìm. | [data-model.md](data-model.md) mục 4 |
| 4 | **Series có trang quản lý thứ tự**, thiết kế để rẻ: lưu **một câu lệnh, chỉ ghi các bài thật sự đổi chỗ**, có khoá chống hai lần lưu đè nhau, từ chối khi trang đã cũ, và **không** làm đổi ngày "Edited" hay dựng lại chỉ mục tìm kiếm. Đảo cả series 40 bài: ~114 ms (trước đó ~1.130 ms). | [performance.md](performance.md) mục 3, [data-model.md](data-model.md) mục 5 |
| 5 | **"Mentioned in" (backlinks) không tải văn bản:** một hàm trả về chỉ các đích `[[link]]` (vài byte mỗi bài); văn bản đầy đủ chỉ đọc cho vài bài khớp để bỏ qua liên kết nằm trong khối code. | [performance.md](performance.md) mục 4 |
| 6 | **Không mất chữ:** bản nháp chưa lưu được giữ trong trình duyệt và chỉ *đề nghị* khôi phục, không tự áp; lịch sử sửa (50 bản, tối đa 1 bản / 5 phút, chỉ đọc qua trigger); ảnh nén ngay ở trình duyệt. | [architecture.md](architecture.md) mục 6 |
| 7 | **Nhắc ôn bài (spaced repetition):** 1, 3, 7, 14, 30, 60 rồi mỗi 120 ngày, chấm "nhớ tốt / mơ hồ / quên"; lịch nằm ở bảng riêng chỉ admin đọc; email nhắc hằng ngày qua Resend mà **không cần service-role key trên Vercel** (hàm database chỉ trả lời khi đúng token). | [security.md](security.md) mục 3, [operations.md](operations.md) |
| 8 | **Bộ UI dùng chung với cloud-cert-prep** và script `check:ui-sync` để hai bản không lệch nhau. | [development.md](development.md) mục 2 |
| 9 | **Tính năng AI có người duyệt, không tự lưu:** *Restructure* biến chữ dán thô thành bài chuẩn (chỉ sắp xếp, không thêm/sửa sự thật, có kiểm tra mất code/link/ảnh và lịch sử để hoàn tác), *Suggest details* đề xuất tiêu đề/tóm tắt/tag/series, *Quiz me* hỏi lại chính ghi chú: bộ câu hỏi viết **một lần** rồi dùng lại (bắt đầu quiz không tốn token), có chế độ tự chấm miễn phí. Chỉ chạy khi bấm nút. | [ai/README.md](ai/README.md) |
| 10 | **Sao lưu đầy đủ một lệnh:** `npm run backup` xuất mọi bài (kể cả private/unlisted) ra `.md`, mọi bảng ra `.jsonl.gz`, tài khoản và manifest; lệnh lỗi thì thoát mã 1 và nêu phần nào hỏng. | [operations.md](operations.md) |

## Mục lục

| Tệp | Nội dung |
|---|---|
| [getting-started.md](getting-started.md) | Cài đặt, chạy ở máy cá nhân, biến môi trường |
| [features.md](features.md) | Danh sách đầy đủ tính năng, gom theo việc người dùng làm |
| [architecture.md](architecture.md) | Kiến trúc, chiến lược render/cache, các trang, cấu trúc thư mục, trình soạn thảo |
| [data-model.md](data-model.md) | Bảng, trigger, hàm RPC, tìm kiếm không dấu, series, lịch sử, nhắc ôn, lịch sử migration |
| [security.md](security.md) | Mô hình mối đe doạ, RLS, ranh giới admin, các quyết định bảo mật và cách kiểm chứng |
| [performance.md](performance.md) | Những gì đã tối ưu (kèm số đo khi có), cách đo lại, việc còn mở |
| [ai/README.md](ai/README.md) | Tổng quan ba tính năng AI: nguyên tắc, kỹ thuật dùng chung, cấu hình, bảo mật, bảng lỗi |
| [ai/restructure-and-suggest.md](ai/restructure-and-suggest.md) | Restructure with AI và Suggest details: nghiệp vụ và kỹ thuật |
| [ai/quiz.md](ai/quiz.md) | Quiz me: nghiệp vụ kèm ví dụ, rồi kỹ thuật (chia nhóm, đoạn nguồn, chọn câu, chấm, cảnh báo khi bài đổi) |
| [operations.md](operations.md) | Deploy đúng thứ tự, email nhắc ôn, tính năng AI trên production, nhập hàng loạt, sao lưu, việc tiếp theo |
| [development.md](development.md) | Kiểm thử, bộ UI dùng chung, bẫy khi sửa code, quy ước migration |

## Số liệu nhanh (thời điểm viết)

- Một tài khoản admin; không có đăng ký công khai.
- Số migration SQL: xem `supabase/migrations/` và bảng lịch sử ở [data-model.md](data-model.md) mục 7. Số test: chạy `npm test`.

## Lưu ý cho người (hoặc AI) sửa code

`AGENTS.md` ở gốc repo nhắc: phiên bản Next.js này khác kiến thức cũ, hãy đọc `node_modules/next/dist/docs/` trước khi viết code mới. Những bẫy riêng
của dự án nằm ở [development.md](development.md) mục 3.
