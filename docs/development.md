# Phát triển: kiểm thử, quy ước và bẫy khi sửa code

Dành cho người sửa code. Cài đặt và chạy local ở [getting-started.md](getting-started.md). Đóng góp (quy trình, danh sách kiểm trước khi gửi) ở [../CONTRIBUTING.md](../CONTRIBUTING.md).

## 1. Kiểm thử

```bash
npm test                 # Vitest
npm run lint && npx tsc --noEmit
npm run build            # tạo lại .next/types; xem bẫy bên dưới
npm run check:ui-sync    # mã dùng chung phải khớp ../cloud-cert-prep
npm run ai:cache-probe   # (tuỳ chọn, cần OPENAI_API_KEY) đo cache prompt của OpenAI, khoảng 17 lần gọi, chưa tới 1 cent; xem ai/prompt-caching.md
npm run check:security   # hai người dùng thử tấn công nhau (cần Supabase local, đã áp mọi migration)
npm run check:ui        # bấm thử giao diện bằng trình duyệt thật (Chromium, đổi đường dẫn bằng CHROMIUM_PATH); cần Supabase local và app đang chạy: `npm run build && OPENAI_API_KEY=local-fake OPENAI_BASE_URL=http://127.0.0.1:9 npx next start -p 3200`
```

Khi thêm hoặc sửa hàm / policy / trigger: thử trong `psql` trên DB local, trong một giao dịch rồi `rollback` (đặt `set local role authenticated; set local request.jwt.claims = '{"sub":"<uid>","role":"authenticated"}';` để giả làm admin; không đặt role để giả làm người ngoài bằng `set local role anon`). Dùng tài khoản thử tạo bằng Admin API và xoá sau khi xong, không dùng tài khoản thật.

## 2. Mã dùng chung với cloud-cert-prep

Hai dự án **sao chép tay** một ít mã: hook hành vi (`useLeaveWarning`, `useMenu`, `close-guard`), `lib/cn|paging|theme|theme-init` và `scripts/lib/*`. `scripts/check-ui-sync.mjs` (chính nó cũng là tệp dùng chung) so các tệp đó với repo kia và **báo lỗi nếu khác**; thư mục kia không tồn tại (vd. CI chỉ checkout một repo) thì bỏ qua và thoát 0. Sửa một tệp trong danh sách thì sửa cả bên kia rồi chạy script ở cả hai repo. **Giao diện không nằm trong danh sách:** màu (`globals.css`) và component mỗi app một kiểu.

## 3. Bẫy khi sửa code

- **Việc dở không được mất vì lỡ tay.** Ba công cụ dùng chung (nằm trong danh sách đồng bộ với cloud-cert-prep): `useCloseGuard` + `<CloseWarning>` (`components/ui/close-guard.tsx`, cùng prop `guard` của `Dialog` để Esc không đóng thẳng) hỏi "Keep waiting / Close anyway" khi đóng hộp thoại còn việc dở; `useLeaveWarning` (`components/use-leave-warning.ts`) hỏi khi bấm link trong app hoặc đóng tab lúc còn thay đổi chưa lưu (`beforeunload` một mình không bắt được việc bấm link nội bộ). Nút Back/Forward của trình duyệt giữa hai trang của app cũng được hỏi, nhờ **Navigation API** (huỷ được bước "traverse"; trình duyệt chưa có API này vẫn như cũ, và bước ra khỏi trang web thì do `beforeunload`). Form gọi server action thì tắt nút lúc đang chạy bằng `useFormStatus` (như `GradeButtons`). Nếu không, bấm đúp chạy action hai lần.
- **Next.js phiên bản này khác kiến thức cũ** (xem `AGENTS.md`): đọc `node_modules/next/dist/docs/` trước khi viết code mới (ví dụ `proxy.ts` thay `middleware.ts`, `PageProps<"/route">` có kiểu sinh sẵn).
- **`.next/types` cũ gây lỗi `tsc`** kiểu `AppRoutes` không có route mới: chạy `next build` (hoặc `next dev`) để sinh lại. Thêm route mới thì cần bước này trước khi `tsc` hết lỗi.
- **Dev server cũ gây cảnh báo hydration giả** sau khi đổi component/route: khởi động lại `next dev` trước khi tin vào cảnh báo.
- **Đừng thêm `proxy`/cookie vào trang chia sẻ `/p/[token]`**: đọc cookie làm trang mất cache (xem [performance.md](performance.md) mục 2). Trang đó chỉ dùng `createPublicClient()` và `get_shared_note`. Cũng đừng để `NoteReader` đọc cookie hay header (nó dùng cho cả trang này).
- **Mọi server action phải bắt đầu bằng `requireUser()`** (hay `requireAdmin()` cho việc chỉ chủ site làm). Một truy vấn về bài phải lọc theo chủ (`ownerOrFail` trong `lib/notes.ts`) **và** DB phải tự kiểm bài thuộc người gọi: hàm `security definer` bỏ qua RLS nên **phải** kiểm `owner_id = auth.uid()` bên trong, và phải có phép thử trong `scripts/security-check.mjs`; `revoke execute … from public, anon` rồi `grant` cho `authenticated`.
- **Hàm đổi kiểu kết quả không `create or replace` được**: phải `drop function` rồi tạo lại (đã làm cho `get_public_note` khi thêm cột series; hàm này nay đã được thay bằng `get_shared_note`).
- **Biến plpgsql tên `found` đụng với `FOUND` có sẵn**: đặt tên khác (đã gặp, hàm series dùng `matched`).
- **`row(s.*)` trong plpgsql/SQL thử có thể báo "record type has not been registered"**: ghép chuỗi thay vì dựng bản ghi tạm.
- **Thay đổi hàng loạt cột trên `notes` đi qua trigger `notes_before_write`** (dựng lại vector, đổi `updated_at`). Nếu cần cập nhật hàng loạt mà không muốn thế, phải tắt trigger đúng một câu lệnh như migration tìm không dấu đã làm, hoặc mở rộng điều kiện bỏ qua trong trigger.
- **Liên kết wiki `[[…]]`**: trong ứng dụng chỉ khớp **bài của chính người đó** (`listOwnNoteIndex`) và mở `/admin/<id>`; trên trang chia sẻ luôn hiện chữ thường (đừng truyền chỉ mục bài vào đó: người nhận sẽ biết tên các bài khác).
- **Sửa nhiều dòng vào ô soạn thảo bằng `execCommand("insertText")` làm mất lịch sử hoàn tác.** Chrome chèn chữ nhiều dòng thành hàng chục sự kiện `input` riêng, ô soạn thảo là *controlled* (React) nên render lại giữa chừng và xoá nhóm hoàn tác: Ctrl+Z hoàn tác **không làm gì** (đã gặp khi làm Fix heading levels; các nút nhỏ có sẵn chỉ chèn vài ký tự nên không gặp). Với chỉnh sửa lớn, đặt thẳng `setContent` và cho một nút Undo riêng, chỉ hiện khi chữ vẫn đúng là bản vừa sửa (như `headingUndo` trong `components/editor/use-ai-tools.ts`).
- **Hộp thoại modal (`<dialog>`) làm phần còn lại của trang không focus được.** Lệnh soạn thảo (`execCommand`) lên ô soạn thảo lúc hộp thoại còn mở sẽ thất bại âm thầm. `Dialog` đóng trong một `useEffect` sau khi render, nên đóng hộp thoại trước rồi mới áp (hoặc đặt thẳng giá trị).
- **`git pull` có thể kéo theo migration mới, và DB local sẽ tụt lại:** trang báo lỗi vì thiếu cột/hàm. Áp bằng `npx supabase migration up` (CLI dùng qua `npx`). Dump trước nếu dữ liệu local quan trọng.
- **`check:security` ở máy local luôn có 6 phép thử ảnh đỏ** (lỗi 503 "name resolution failed"): stack local khởi động với `-x storage-api` (xem README). Đó là hạn chế của môi trường, không phải lỗi; mọi phép thử còn lại phải xanh, và trên GitHub Actions tất cả xanh.
- **`pkill -f "next dev"` trong một lệnh shell tự giết chính lệnh đó** (dòng lệnh chứa chuỗi khớp). Tắt server theo cổng: `kill $(lsof -ti :3000)`.
- **Token dark mode khai báo hai lần** trong `globals.css`; `cn()` không gộp class Tailwind xung đột; class tuỳ ý phải viết nguyên văn (giống cloud-cert-prep).
- **Sửa `next.config.ts`** thì `next dev` tự khởi động lại; sửa `supabase/config.jsonc` thì phải khởi động lại stack Supabase local.

## 4. Quy ước khi thêm migration hoặc hàm database

- Migration **chỉ thêm** (bảng, cột, hàm mới; không đổi chữ ký những gì code đang chạy còn gọi) để áp lên cloud **trước** khi deploy code mà không làm hỏng bản đang chạy. Thứ tự và lý do: [operations.md](operations.md) mục 1.
- Bảng mới bật RLS. Hàm mới: `set search_path`, `revoke execute … from public, anon` rồi `grant` đúng role, và tự kiểm quyền bên trong: bài phải thuộc người gọi (`owner_id = auth.uid()`), hoặc `is_admin()` nếu là việc của chủ site.
- Đặt tên tệp `YYYYMMDDHHMMSS_mo_ta.sql` (xem thư mục `supabase/migrations/`), một tệp một thay đổi dễ hiểu, có chú thích đầu tệp nói vì sao.
- Sau khi thêm migration: ghi vào bảng lịch sử ở [data-model.md](data-model.md) mục 7 và `CHANGELOG.md`.

## 5. Tích hợp liên tục (CI)

`.github/workflows/ci.yml` chạy trên mọi push vào `main` và mọi pull request, một job duy nhất, ba bước sau `npm ci`: `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm test`. Không cần khoá hay database: unit test không nói chuyện với Supabase.

- **Vì sao có `next typegen`:** kiểu `PageProps` và `LayoutProps` do Next.js sinh ra (xem bẫy "`.next/types` cũ" ở mục 3). Trên máy sạch không có thư mục `.next`, nên thiếu bước này `tsc` báo "Cannot find name 'PageProps'".
- **Chạy lại đúng như CI ở máy bạn:** clone sạch rồi `npm ci && npm run lint && npx next typegen && npx tsc --noEmit && npm test`.
- **Job riêng `.github/workflows/security.yml`** chạy `check:security` trên một Supabase local dựng ngay trên runner (`supabase start`, áp mọi migration; không cần secret, khoá chỉ tồn tại trong job). Chỉ chạy khi đổi `supabase/**`, chính script hoặc workflow đó (và có nút chạy tay). Đã chạy thật trên GitHub và xanh (từ lần thêm bookmark, 2026-12-07). Trên máy local 6 phép thử về ảnh luôn đỏ vì stack local không có Storage (xem bẫy bên dưới); trên GitHub chúng chạy bình thường.
- **CI không chạy:** `npm run build` và `npm run check:ui-sync` (cần repo kia nằm cạnh; thiếu thì script bỏ qua). Hai việc đó tự chạy tay khi đổi route, cấu hình hay mã dùng chung.
