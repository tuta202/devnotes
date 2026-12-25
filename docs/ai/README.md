# Tính năng AI: tổng quan

Ba tính năng AI trong trình soạn thảo và trang ôn tập của DevNotes: **Restructure with AI**, **Suggest details** và **Quiz me**. Trang này là **tổng quan chung**:
vì sao chúng có, nguyên tắc thiết kế, bức tranh kỹ thuật dùng chung, cấu hình, bảo mật, bảng lỗi và cách mở rộng. Chi tiết từng tính năng (người dùng đi qua những bước
nào, code chạy ra sao, dữ liệu nằm ở đâu) nằm ở hai trang riêng:

| Trang | Nội dung |
|---|---|
| [restructure-and-suggest.md](restructure-and-suggest.md) | Restructure with AI và Suggest details: làm việc trên chữ của một bài |
| [quiz.md](quiz.md) | Quiz me: bộ câu hỏi, đoạn nguồn, chọn câu, chấm, cảnh báo khi bài đổi (nghiệp vụ kèm ví dụ, rồi kỹ thuật) |
| [prompt-caching.md](prompt-caching.md) | Cache prompt của OpenAI (GPT-5.6+): các thí nghiệm đã đo, đối chiếu với tài liệu, vì sao app không dựa vào cache |

Tài liệu liên quan: [../architecture.md](../architecture.md) (trình soạn thảo), [../data-model.md](../data-model.md) (bảng quiz), [../security.md](../security.md) mục 2.6,
[../getting-started.md](../getting-started.md) (biến môi trường), [../operations.md](../operations.md) (áp migration và deploy tính năng AI).

## 1. Tóm tắt

| Tính năng | Nút ở đâu | Làm gì | Khi nào gọi AI | Ghi gì vào DB |
|---|---|---|---|---|
| **[Restructure with AI](restructure-and-suggest.md)** | Trình soạn thảo, thanh nút trên cùng | Biến chữ dán thô thành một bài có cấu trúc: cùng ý, sắp xếp lại, thêm tiêu đề mục, danh sách, bảng, code block | Mỗi lần bấm "Restructure" trong hộp thoại | Không gì cả. Chỉ khi bạn bấm "Use this version" thì **bản đã lưu cũ** được chép vào lịch sử (`snapshot_note`); chữ mới vẫn phải bấm Save |
| **[Suggest details](restructure-and-suggest.md)** | Trình soạn thảo, cạnh Restructure | Đề xuất tiêu đề, tag và (nếu rõ ràng) một series có sẵn | Mỗi lần bấm "Suggest" trong hộp thoại | Không gì cả (điền vào ô, vẫn phải Save) |
| **[Quiz me](quiz.md)** (ba loại: mở, điền chỗ trống, chọn đáp án) | Trang "Read again" (nhắc ôn), và trình soạn thảo cho bài đã lưu | Hiện **bộ câu hỏi đã lưu** của bài (hoặc nói rõ là chưa có); bạn chọn câu hoặc số câu (có thể ngẫu nhiên), trả lời từ trí nhớ, rồi chấm | Khi bạn bấm **"Write questions with AI"** (viết bộ câu hỏi, có ghi chi phí trước) và mỗi lần **"Check with AI"** (chấm); **không** gọi khi mở quiz, khi bắt đầu quiz, hay khi dùng "Show answers" | Bộ câu hỏi của bài và kết quả mỗi lần làm (`note_quiz_questions`, `note_quiz_attempts`) |

Cả ba dùng chung một lõi gọi OpenAI và cùng cấu hình (mục 4). Khi chưa có `OPENAI_API_KEY`, các nút hiện nhưng bị khoá kèm lời giải thích.

## 2. Vì sao có, và nguyên tắc thiết kế

**Vấn đề nghiệp vụ.** Chủ site vừa đọc bài ở nơi khác vừa dán kiến thức vào một note `private`. Note nhiều lên, nội dung phần lớn **đúng** nhưng
là chữ dán thô: chưa có Markdown chuẩn, chưa thành bài, thiếu tiêu đề/tag, và ghi xong rồi ít khi được nhớ lại.

| Nhu cầu | Tính năng |
|---|---|
| Biến chữ thô thành bài chuẩn mà không đổi ý | Restructure |
| Điền nhanh tiêu đề, tag, series | Suggest details |
| Kiểm tra mình có nhớ thật không, thay vì chỉ "đọc lại" | Quiz me (nối vào tính năng nhắc ôn có sẵn) |

**Nguyên tắc chung (áp dụng cho cả ba):**

1. **AI đề xuất, người duyệt.** Không có gì tự lưu. Kết quả hiện ra để xem; chỉ khi bấm "Use this version" / "Fill in the ticked fields" mới đổi vào ô, và vẫn phải bấm Save.
2. **Chỉ chạy khi bấm.** Không có tác vụ nền, không tự gọi khi mở trang. Chữ của note (kể cả note private) chỉ rời hệ thống tới OpenAI lúc bạn bấm.
3. **Không "sửa" sự thật.** Prompt cấm thêm sự kiện, ví dụ, lệnh, link không có trong note; chỗ nghi sai thì giữ nguyên và báo trong "Notes for you".
4. **Gửi càng ít càng tốt.** Mỗi tính năng chỉ gửi đúng thứ cần cho việc của nó (Restructure chỉ gửi chữ và yêu cầu của bạn, không gửi tiêu đề hay tag) để model ít có cơ hội sai và rẻ hơn.
5. **Việc nào không cần AI thì không dùng AI.** Kiểm tra mất code/link/ảnh/số và cái mới xuất hiện, so sánh và sửa cấp heading, chọn câu hỏi, phát hiện câu lỗi thời, tính điểm, câu bỏ trống, "Show answers" đều là code thường.
6. **Luôn có đường quay lại.** Undo AI, lịch sử phiên bản, và cảnh báo khi dữ liệu đã cũ.

## 3. Bức tranh kỹ thuật

```mermaid
flowchart LR
  subgraph Browser[Trình duyệt - người đã đăng nhập]
    RD[RestructureDialog]
    SD[SuggestDialog]
    QP[QuizPanel]
    ED[NoteEditor]
  end
  subgraph Server[Next.js server - route handlers]
    RR["/admin/ai/restructure"]
    RS["/admin/ai/suggest"]
    RQ["/admin/ai/quiz · bank · generate · grade · answers · self"]
    G[aiGuard + aiSettings]
  end
  subgraph Lib[src/lib]
    AI[ai.ts - callStructured]
    RE[restructure.ts]
    SU[suggest.ts]
    QZ[quiz.ts]
    QS[quiz-store.ts]
  end
  ED --- RD & SD & QP
  RD --> RR
  SD --> RS
  QP --> RQ
  RR & RS & RQ --> G
  RR --> RE --> AI
  RS --> SU --> AI
  RQ --> QZ --> AI
  RQ --> QS --> DB[(Supabase)]
  AI -->|"Chat Completions, JSON schema chặt"| OAI[OpenAI]
```

| Tệp | Việc |
|---|---|
| `src/lib/ai.ts` | **Lõi chung:** `callStructured` gọi OpenAI Chat Completions bắt trả JSON đúng schema chặt, kiểm bằng zod, đổi mọi lỗi thành `AiError` có mã. Thử lại không kèm `reasoning_effort` nếu model từ chối tham số đó |
| `src/lib/ai-route.ts` | **Việc chung của route:** `aiGuard` (JSON-only, `requireUser`, có khoá), `aiSpend` (trừ hạn mức theo người ở database trước khi gọi model), `aiSettings` (model, reasoning, base URL từ biến môi trường), `aiError` (mã lỗi → HTTP + câu cố định), timeout |
| `src/lib/restructure.ts` | Prompt và schema của Restructure, `missingFrom` (kiểm mất code, link, ảnh, wiki link, số), `addedIn` (chiều ngược lại: cái mới xuất hiện), `shrunkTo` (cảnh báo bản mới ngắn hẳn), `splitForRestructure` / `restructureNote` (note dài: chia phần, gọi song song, ghép), `cleanResult` |
| `src/lib/suggest.ts` | Prompt và schema của Suggest, `cleanSuggestion` (chuẩn hoá, bỏ series không tồn tại) |
| `src/lib/quiz.ts` | Prompt và schema của Quiz (viết câu hỏi, chấm); chia bài thành nhóm và chia số câu (`splitIntoGroups`, `allocateQuestions`, `callQuestionGroups`); đánh số khối và đoạn nguồn (`labelBlocks`, `sourceFor`, `withSource`, `bestBlocks`); chọn câu cho một quiz (`selectQuestions`, `pickQuestions`, `pickRandom`); chấm (`buildGradeMessages`, `callGrades`, `notesForGrading`); phát hiện câu lỗi thời (`outdatedFlags`); `summarize` (điểm, gợi ý) |
| `src/lib/quiz-check.ts` | Kiểm đáp án AI viết (câu mở, câu chọn đáp án) bằng model nhẹ, theo đoạn nguồn, trước khi lưu: `CHECK_PROMPT`, `confirmAnswers` (giữ `supported`/`partly`, bỏ phần còn lại), `askedWithCheck` (xin dư câu). Xem [quiz.md](quiz.md) mục 2.4b |
| `src/lib/quiz-store.ts` | Đọc/ghi bộ câu hỏi và kết quả trong Supabase (server-only); `quizOverview` là thứ panel hiện khi mở (bộ câu hỏi kèm thống kê, không có đáp án chuẩn) |
| `src/app/admin/ai/**/route.ts` | Tám route: `restructure`, `suggest`, `quiz` (chọn câu, không AI), `quiz/bank` (xem bộ, không AI), `quiz/generate` (viết bộ, gọi AI), `quiz/grade`, `quiz/answers`, `quiz/self` |
| `src/components/restructure-dialog.tsx`, `suggest-dialog.tsx`, `quiz-panel.tsx`, `quiz/*`, `quiz-suggestion.tsx` | Giao diện (`quiz-suggestion.tsx`: chuyển gợi ý của quiz sang nút nhắc ôn) |
| `src/lib/outline.ts`, `src/lib/heading-levels.ts`, `src/components/outline-compare.tsx`, `src/components/fix-headings-dialog.tsx` | **Không dùng AI.** Dàn ý heading mọi cấp và so sánh trước/sau (hiện trong kết quả Restructure), và nút **Fix heading levels** đặt lại cấp heading bằng code (xem [../features.md](../features.md) mục 1) |
| `src/components/note-editor.tsx`, `editor/use-ai-tools.ts` | Trình soạn thảo gắn các nút; `use-ai-tools.ts` xử lý "Use this version", "Undo AI" |
| `supabase/migrations/20261207000100_snapshot_note.sql`, `20261208000100_note_quiz.sql`, `20261209000100_quiz_limits.sql`, `20261210000100_quiz_source.sql`, `20261221000100_quiz_kinds.sql` | `snapshot_note`; bảng và hàm của Quiz; nâng trần (bộ tới 40 câu, một quiz tới 20 câu); cột `source` (đoạn nguồn của từng câu) |

**Luồng chung của một lần gọi AI** (mọi route đi qua đây trước, trừ khi ghi chú khác):

```mermaid
sequenceDiagram
  participant U as Trình duyệt
  participant R as Route /admin/ai/...
  participant G as aiGuard
  participant L as Lib (prompt, schema)
  participant O as OpenAI
  U->>R: POST JSON (cookie phiên của người dùng)
  R->>G: kiểm tra
  G-->>R: 415 nếu không phải JSON · 401 nếu chưa đăng nhập · 503 nếu thiếu khoá (rồi 429 nếu hết lượt hôm nay: aiSpend)
  R->>R: kiểm tra đầu vào (zod, độ dài)
  R->>L: dựng prompt (chữ trong thẻ dữ liệu)
  L->>O: Chat Completions, response_format = JSON schema chặt
  O-->>L: JSON
  L->>L: kiểm zod, làm sạch, kiểm tra thêm không dùng AI
  L-->>R: kết quả + số token
  R-->>U: { ok: true, ... } hoặc { ok: false, code, error } (câu cố định)
```

## 4. Cấu hình (biến môi trường)

Đặt trên **Vercel (Production)** và `.env.local` khi chạy ở máy. Đổi biến rồi **Redeploy** (biến chỉ có hiệu lực với bản deploy mới). Không cần sửa code để đổi model.

| Biến | Mặc định | Việc |
|---|---|---|
| `OPENAI_API_KEY` | (không có) | Bắt buộc để dùng AI. Chỉ ở server. Thiếu thì các nút bị khoá |
| `OPENAI_MODEL` | `gpt-6-luna` | Model chính (Restructure, Quiz). Tên mặc định **chưa kiểm chứng** trên tài khoản thật: nếu không tồn tại, hộp thoại báo lỗi `bad_model` (xem bảng lỗi) và log server có chi tiết |
| `OPENAI_LIGHT_MODEL` | = `OPENAI_MODEL` | Model nhẹ hơn cho việc nhỏ (Suggest details, và kiểm đáp án của Quiz trước khi lưu) |
| `OPENAI_REASONING_EFFORT` | `low` | `minimal` / `low` / `medium` / `high` hoặc `off` (không gửi). Thấp hơn = nhanh và rẻ hơn. Model không nhận tham số (trả 400 nhắc tới `reasoning`) được gọi lại không kèm nó |
| `OPENAI_PROMPT_CACHE` | (không đặt) | Mặc định mỗi lần gọi gửi `prompt_cache_options: {mode: "explicit"}` để OpenAI **không ghi** prompt vào cache (GPT-5.6+ tính phí ghi 1,25× mà app không bao giờ đọc lại). `auto` = trả về mặc định của OpenAI. Model không nhận tham số (400 nhắc tới `prompt_cache`) được gọi lại không kèm nó. Chi tiết và số đo: [prompt-caching.md](prompt-caching.md) |
| `OPENAI_LOG_USAGE` | (không đặt) | `1` = server ghi mỗi lần gọi model một dòng chi tiết token (gồm số token đọc/ghi cache), không ghi nội dung ghi chú |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Endpoint tương thích OpenAI khác (proxy, hoặc máy chủ giả khi thử) |

Đặt **hạn mức chi tiêu hằng tháng** ở platform.openai.com. Mỗi hộp thoại hiện **số token đã dùng** để bạn thấy chi phí.

**Chi phí và cache prompt (GPT-5.6+).** Với GPT-5.6 trở lên, OpenAI tự ghi mọi prompt dài vào cache và tính **1,25×** giá input cho lần ghi; chỉ khi chính phần đầu đó được gửi lại thì mới đọc được với giá 0,1×. App này không bao giờ gửi lại cùng một phần đầu (mỗi lần là một ghi chú, một phần hoặc một schema khác, và đổi schema là mất cache), nên phí ghi là tiền bỏ đi, khoảng 5 đến 7% tổng chi phí. Vì vậy `callStructured` gửi `prompt_cache_options: {mode: "explicit"}` để **không ghi cache** (biến `OPENAI_PROMPT_CACHE=auto` bật lại). Phần lớn chi phí còn lại là **token đầu ra** (khoảng 70% ở bài đo viết bộ câu hỏi, tới 80% với bài dài), nên đòn bẩy lớn hơn nằm ở độ dài câu trả lời, không phải ở cache. Số đo, bảng đối chiếu với tài liệu OpenAI và cách chạy lại: [prompt-caching.md](prompt-caching.md).

**Giới hạn đang áp dụng**

| Giới hạn | Giá trị |
|---|---|
| Restructure: chữ vào | ≤ 60.000 ký tự (dài hơn bị từ chối); từ 30.000 trở lên được **cắt thành phần** và gọi AI song song (xem [restructure-and-suggest.md](restructure-and-suggest.md) mục 1.3); yêu cầu thêm ≤ 300 ký tự |
| Suggest: chữ gửi đi | 12.000 ký tự đầu |
| Quiz: bài | từ khoảng 120 tới 60.000 ký tự (bài trên 8.000 ký tự được viết câu hỏi theo nhóm, xem "Bài dài") |
| Quiz: bộ câu hỏi / mỗi lần hỏi | 6-40 câu / 1-20 câu do bạn chọn (hoặc tick từng câu) |
| Quiz: câu trả lời | ≤ 2.000 ký tự mỗi câu |
| Quiz: lịch sử | 100 lần gần nhất mỗi bài |
| Thời gian một lần gọi | Mỗi route tự cắt cuộc gọi tới model **10 giây trước** `maxDuration` của chính nó (Restructure và viết câu hỏi Quiz 120 s → 110 s, chấm Quiz 90 s → 80 s, Suggest 60 s → 50 s), để người dùng nhận câu "took too long" thay vì lỗi trống của nền tảng; **gói Vercel có thể giới hạn thấp hơn** |
| Token đầu ra tối đa | Restructure **tính theo độ dài bài** (`restructureMaxTokens`: 0,6 × số ký tự + 12.000, từ 16.000 tới 60.000; đủ chứa lại cả bài tiếng Việt cùng phần model "nghĩ"), viết câu hỏi 10.000 mỗi nhóm, chấm 12.000, Suggest 4.000. Đây là trần, chỉ token thực sự viết ra mới tính tiền |

## 5. Bảo mật và riêng tư (tóm tắt, chi tiết ở [security.md](../security.md) mục 2.6)

- **Chỉ người đã đăng nhập còn hạn mức:** mọi route kiểm `requireUser()` bằng phiên của chính người gọi, rồi `aiSpend` trừ một lượt trong hạn mức mỗi ngày của người đó (chủ site không bị giới hạn) (proxy cũng chặn `/admin`) và đòi `Content-Type: application/json` (form từ site khác không gửi được JSON nếu không qua preflight).
- **Khoá API chỉ ở server.** Lỗi trả cho người dùng là câu cố định theo mã lỗi, không bao giờ là nguyên văn phản hồi của API (có thể chứa một phần nội dung gửi đi).
- **Dữ liệu rời hệ thống:** chữ của note (kể cả note private) được gửi tới OpenAI **chỉ khi bấm nút**. Nếu note chứa bí mật, đừng bấm.
- **Đóng hộp thoại giữa chừng:** Restructure và Suggest bị huỷ khi đóng (kết quả không lưu ở đâu), nên đang chờ AI mà đóng thì có hỏi lại "Keep waiting / Close anyway". Restructure còn hỏi cả khi đã có kết quả mà chưa dùng ("Keep my original" là cách bỏ có chủ ý). Riêng viết bộ câu hỏi của Quiz vẫn chạy tiếp ở server; xem [quiz.md](quiz.md).
- **Tiêm lệnh:** chữ của note, đáp án người dùng và câu hỏi đều nằm trong thẻ dữ liệu; thẻ đóng trong nội dung bị vô hiệu; kết quả không bao giờ tự lưu.
- **Bảng quiz:** RLS chỉ **chủ bài** đọc, không ghi trực tiếp, điểm do DB tính.

## 6. Khi có lỗi

Lỗi hiện trong hộp thoại là **một câu cố định**. Chi tiết thật nằm trong **log của Vercel** (Deployments → Runtime Logs), tìm dòng bắt đầu bằng `ai (` (lỗi gọi API) hoặc `quiz store` (lỗi DB).

| Hiện ra | Mã | Thường do | Làm gì |
|---|---|---|---|
| AI is not set up on this server | `not_configured` (503) | Thiếu `OPENAI_API_KEY` | Thêm biến trên Vercel, Redeploy |
| The AI service rejected the API key | `auth` (503) | Khoá sai/hết hạn | Kiểm tra khoá |
| …too many requests or no credit left | `rate_limited` (429) | Hết hạn mức/credit hoặc gọi quá nhanh | Xem tài khoản OpenAI, thử lại sau |
| The AI service does not accept the configured model… | `bad_model` (503) | API trả 404 / `model_not_found` / "invalid model": tên model sai, tài khoản không có quyền, hoặc `OPENAI_BASE_URL` sai | Đặt lại `OPENAI_MODEL` / `OPENAI_LIGHT_MODEL` (và kiểm tra `OPENAI_BASE_URL`) |
| The AI service could not be reached or returned an error | `upstream` (502) | Mạng lỗi hoặc API lỗi | Xem log `ai (` |
| The AI took too long | `timeout` (504) | Bài dài, model suy luận lâu, hoặc gói Vercel cắt sớm | Thử bài ngắn hơn; `OPENAI_REASONING_EFFORT=low`; model nhanh hơn |
| The result did not fit in one answer | `too_long_output` (502) | Bài quá dài so với giới hạn đầu ra | Tách bài làm hai |
| The AI returned an answer that could not be used | `bad_output` (502) | Model trả sai hình dạng JSON | Bấm lại; nếu lặp lại, xem log |
| The AI declined to process this text | `refused` (502) | Model từ chối nội dung | Đổi nội dung |
| This note is N characters; the limit is 60,000 (hoặc "the limit for a quiz is 60,000"; hoặc "A part of this note … cannot be split" khi một khối không có heading/dòng trống nào dài quá 30.000) | `too_long` (413) | Quá giới hạn | Tách bài |
| This post is too short to ask questions about | `too_short` (422) | Bài dưới ~120 ký tự | Viết thêm |
| These questions are no longer saved | `stale_questions` (409) | Bộ câu hỏi vừa bị thay | Bắt đầu quiz mới |
| Every question was written from text that has changed since | `all_outdated` (409) | Mọi câu đều lỗi thời, mà bạn không tick câu nào | Viết lại bộ, hoặc tick các câu muốn dùng |
| Could not read or save the questions | `store` (500) | Lỗi DB, hoặc **chưa chạy migration quiz** (bộ trên 30 câu hoặc quiz trên 8 câu cần `20261209000100_quiz_limits.sql`; mọi thao tác quiz cần `20261210000100_quiz_source.sql` vì đều đọc cột `source`) | Áp các migration quiz trên Supabase, theo thứ tự |
| The questions for this post are already being written | `busy` (409) | Hai yêu cầu viết bộ cùng lúc cho một bài | Chờ yêu cầu đầu xong |
| This post already has saved questions… | `exists` (409) | Viết câu hỏi khi đã có bộ mà không xác nhận thay thế | Bấm **Write new questions…** rồi xác nhận |
| No questions are saved for this post yet | `no_questions` (409) | Bắt đầu quiz khi chưa có bộ | Bấm **Write questions with AI** |
| Could not keep the current version in the history | (từ `snapshotNote`) | Chưa chạy `snapshot_note` | Áp `20261207000100_snapshot_note.sql` |

## 7. Kiểm thử

- **Unit test (không cần mạng):** `tests/restructure.test.ts` (prompt, `missingFrom`, `shrunkTo`, `cleanResult`, ánh xạ lỗi, thử lại không kèm reasoning) và `tests/suggest-quiz.test.ts` (Suggest; viết câu hỏi; chia bài thành nhóm và chia số câu; đánh số khối, đoạn nguồn, `bestBlocks`; chọn câu và bỏ câu lỗi thời; chấm, thử lại câu bị bỏ sót, điểm và gợi ý; `outdatedFlags`; `notesForGrading`; thẻ dữ liệu không bị đóng sớm). Lệnh gọi API được thay bằng `fetch` giả. Chạy `npm test`.
- **Chưa thử trên giao diện và model thật:** panel Quiz kiểu mới (mở là thấy bộ câu hỏi, tick câu, chọn số câu và random, khung xác nhận viết lại), việc lưu và dùng **đoạn nguồn**, cảnh báo **câu lỗi thời**, và **bước kiểm đáp án bằng model nhẹ** ([quiz.md](quiz.md) mục 2.4b: model nhẹ thật bỏ bao nhiêu câu, có bỏ oan không, thêm bao nhiêu giây) mới chỉ được kiểm bằng unit test và kiểm tra kiểu. Cần thử bằng tay: viết bộ cho một bài thật, kiểm đoạn nguồn model chọn có hợp lý không, sửa bài rồi xem nhãn *Out of date*, làm một quiz và chấm bằng AI.
- **Đã thử tay trước khi quiz đổi thiết kế:** một máy chủ OpenAI giả (nhận `response_format.json_schema.name` rồi trả JSON mẫu) kết hợp trình duyệt cho luồng Restructure → Use this version → Suggest tự mở → Undo AI → Save và kiểm bản cũ nằm trong History; các trường hợp lỗi (415, 400, 413, 409, chưa có khoá). Hàm và chính sách DB của quiz được thử trực tiếp bằng SQL (đã rollback) ở phiên bản đầu; hai migration sau (`quiz_limits`, `quiz_source`) chưa có bước thử riêng ngoài việc áp lên DB.
- **Đã thử với model thật (`gpt-6-luna`, cache prompt):** đường viết câu hỏi thật của app (2 nhóm, 25 câu hỏi) trước và sau khi tắt ghi cache (ghi 5.686 → 0 token, cùng số câu hỏi), 9 thí nghiệm về cách cache hoạt động (`npm run ai:cache-probe`, chạy hai lần cho cùng kết quả), và việc gọi lại không kèm `prompt_cache_options` khi model từ chối (`gpt-5.4-nano`). Chưa thử trên model thật: Restructure, Suggest và chấm bài qua giao diện (chúng dùng chung `callStructured` nên nhận cùng thay đổi, đã kiểm bằng unit test), chất lượng câu hỏi, và hoá đơn thật.
- **Chưa kiểm chứng:** hành vi của **model thật** (chất lượng sắp xếp, câu hỏi, số khối model chọn làm nguồn, cách chấm) và tên model mặc định. Cần thử vài note thật và chỉnh prompt nếu cần.

- **Đã thử với máy chủ OpenAI giả + trình duyệt (Restructure, thêm gần đây):** note ngắn và note ~45.000 ký tự (3 phần song song, "3 parts · N tokens used"), so sánh dàn ý, khung "May be new", nút "Show all N", và nút **Fix heading levels** (Apply, Undo, gõ thêm thì nút Undo biến mất). Phần chia phần có test đơn vị (cắt không bao giờ trong khối code, heading không bị tách khỏi đoạn bên dưới, song song, thử lại một lần, cộng token khi lỗi, dừng khi trình duyệt rời đi). **Chưa thử với model thật:** thời gian một lần gọi ~20.000 ký tự trong giới hạn 120 giây, chất lượng cấp heading do model đặt, và mức báo nhầm của "May be new".

## 8. Cách sửa và mở rộng

- **Đổi cách AI làm việc:** sửa prompt trong `SYSTEM_PROMPT` (`restructure.ts`), `SUGGEST_PROMPT` (`suggest.ts`), `QUESTIONS_PROMPT` và `GRADE_PROMPT` (`quiz.ts`). Giữ nguyên *luật 1 và 2* (chỉ dùng thông tin trong note, không mất ý) và đoạn "nội dung giữa thẻ là dữ liệu". Sau khi đổi, chạy `npm test`: có test kiểm vài điểm quan trọng của prompt (thẻ dữ liệu không bị đóng sớm, Restructure không đòi metadata, câu hỏi có đáp án chuẩn). Chất lượng thật chỉ kiểm được bằng cách thử trên note thật.
- **Đổi hình dạng kết quả:** sửa **cả** schema zod **và** JSON Schema đi kèm (hai bản phải khớp, JSON Schema dùng chế độ `strict`: mọi trường bắt buộc, không thêm trường lạ), rồi cập nhật bước làm sạch và giao diện.
- **Thêm một tính năng AI mới:** (1) viết `src/lib/<tên>.ts` gồm prompt, schema (zod + JSON Schema) và hàm gọi `callStructured`; (2) viết route trong `src/app/admin/ai/<tên>/route.ts` đi qua `aiGuard`, kiểm đầu vào bằng zod, bọc lỗi bằng `aiError`; (3) viết hộp thoại, chỉ gọi khi bấm; (4) quyết định phần nào **không cần AI** và làm bằng code thường; (5) test bằng `fetch` giả; (6) ghi vào tài liệu này.
- **Độ tin cậy của Restructure, đã cân nhắc nhưng chưa làm:** kiểm từ phủ định (đếm `không/chưa/not/never/only` hai bên), số một chữ số kèm đơn vị, danh sách câu của bản gốc không còn trong kết quả, và chế độ "chỉ sắp xếp" (AI chỉ trả dàn ý và thứ tự đoạn, code ghép lại nguyên văn nên không còn nguy cơ sai nghĩa do viết lại).
- **Ý tưởng chưa làm** (đã cân nhắc): gợi ý link `[[...]]` tới bài khác; gộp nhiều note thành một bài (cần mục Inbox); hỏi đáp trên chính các note (embedding + pgvector); phát hiện note trùng ý; alt text cho ảnh.
- **Quiz, đã cân nhắc nhưng chưa làm:** (1) gộp câu hỏi trùng giữa các nhóm (hai nhóm kề nhau có thể sinh hai câu gần giống; chưa có bước kiểm tra); (2) ~~kiểm tra đáp án chuẩn có thật sự khớp với đoạn nguồn~~ (đã làm: [quiz.md](quiz.md) mục 2.4b); (3) so khớp mờ cho 'Out of date' (hiện so chính xác, sửa một chữ cũng đánh dấu); (4) phát hiện phần bài mới thêm mà chưa câu nào phủ tới, để gợi ý viết thêm câu thay vì viết lại cả bộ; (5) thêm một mức "chưa chấm được" riêng thay vì báo lỗi chung khi AI bỏ sót câu.
