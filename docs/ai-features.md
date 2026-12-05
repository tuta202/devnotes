# Tính năng AI

Ba tính năng AI trong trình soạn thảo và trang ôn tập của DevNotes: **Restructure with AI**, **Suggest details** và **Quiz me**. Trang này giải thích
*vì sao* chúng có, *người dùng đi qua những bước nào*, *code chạy ra sao*, dữ liệu nằm ở đâu, cấu hình thế nào và khi lỗi thì làm gì. Đọc từ trên xuống là
hiểu trọn luồng; mỗi tính năng có phần "nghiệp vụ" (cho người dùng) và phần "kỹ thuật" (cho người sửa code).

Tài liệu liên quan: [architecture.md](architecture.md) (trình soạn thảo), [data-model.md](data-model.md) (bảng quiz), [security.md](security.md) mục 2.6,
[operations.md](operations.md) mục 4b (cài đặt và biến môi trường).

## 1. Tóm tắt

| Tính năng | Nút ở đâu | Làm gì | Khi nào gọi AI | Ghi gì vào DB |
|---|---|---|---|---|
| **Restructure with AI** | Trình soạn thảo, thanh nút trên cùng | Biến chữ dán thô thành một bài có cấu trúc: cùng ý, sắp xếp lại, thêm tiêu đề mục, danh sách, bảng, code block | Mỗi lần bấm "Restructure" trong hộp thoại | Không gì cả. Chỉ khi bạn bấm "Use this version" thì **bản đã lưu cũ** được chép vào lịch sử (`snapshot_note`); chữ mới vẫn phải bấm Save |
| **Suggest details** | Trình soạn thảo, cạnh Restructure | Đề xuất tiêu đề, tóm tắt, tag và (nếu rõ ràng) một series có sẵn | Mỗi lần bấm "Suggest" trong hộp thoại | Không gì cả (điền vào ô, vẫn phải Save) |
| **Quiz me** | Trang "Read again" (nhắc ôn), và trình soạn thảo cho bài đã lưu | Hiện **bộ câu hỏi đã lưu** của bài (hoặc nói rõ là chưa có); bạn chọn câu hoặc số câu (có thể ngẫu nhiên), trả lời từ trí nhớ, rồi chấm | Khi bạn bấm **"Write questions with AI"** (viết bộ câu hỏi, có ghi chi phí trước) và mỗi lần **"Check with AI"** (chấm); **không** gọi khi mở quiz, khi bắt đầu quiz, hay khi dùng "Show answers" | Bộ câu hỏi của bài và kết quả mỗi lần làm (`note_quiz_questions`, `note_quiz_attempts`) |

Cả ba dùng chung một lõi gọi OpenAI và cùng cấu hình (mục 8). Khi chưa có `OPENAI_API_KEY`, các nút hiện nhưng bị khoá kèm lời giải thích.

## 2. Vì sao có, và nguyên tắc thiết kế

**Vấn đề nghiệp vụ.** Chủ site vừa đọc bài ở nơi khác vừa dán kiến thức vào một note `private`. Note nhiều lên, nội dung phần lớn **đúng** nhưng
là chữ dán thô: chưa có Markdown chuẩn, chưa thành bài, thiếu tiêu đề/tóm tắt/tag, và ghi xong rồi ít khi được nhớ lại.

| Nhu cầu | Tính năng |
|---|---|
| Biến chữ thô thành bài chuẩn mà không đổi ý | Restructure |
| Điền nhanh tiêu đề, tóm tắt, tag, series | Suggest details |
| Kiểm tra mình có nhớ thật không, thay vì chỉ "đọc lại" | Quiz me (nối vào tính năng nhắc ôn có sẵn) |

**Nguyên tắc chung (áp dụng cho cả ba):**

1. **AI đề xuất, người duyệt.** Không có gì tự lưu. Kết quả hiện ra để xem; chỉ khi bấm "Use this version" / "Fill in the ticked fields" mới đổi vào ô, và vẫn phải bấm Save.
2. **Chỉ chạy khi bấm.** Không có tác vụ nền, không tự gọi khi mở trang. Chữ của note (kể cả note private) chỉ rời hệ thống tới OpenAI lúc bạn bấm.
3. **Không "sửa" sự thật.** Prompt cấm thêm sự kiện, ví dụ, lệnh, link không có trong note; chỗ nghi sai thì giữ nguyên và báo trong "Notes for you".
4. **Gửi càng ít càng tốt.** Mỗi tính năng chỉ gửi đúng thứ cần cho việc của nó (Restructure chỉ gửi chữ và yêu cầu của bạn, không gửi tiêu đề hay tag) để model ít có cơ hội sai và rẻ hơn.
5. **Việc nào không cần AI thì không dùng AI.** Kiểm tra mất code/link/ảnh/số, chọn câu hỏi, phát hiện câu lỗi thời, tính điểm, câu bỏ trống, "Show answers" đều là code thường.
6. **Luôn có đường quay lại.** Undo AI, lịch sử phiên bản, và cảnh báo khi dữ liệu đã cũ.

## 3. Bức tranh kỹ thuật

```mermaid
flowchart LR
  subgraph Browser[Trình duyệt - chỉ admin]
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
| `src/lib/ai-route.ts` | **Việc chung của route:** `aiGuard` (JSON-only, `requireAdmin`, có khoá), `aiSettings` (model, reasoning, base URL từ biến môi trường), `aiError` (mã lỗi → HTTP + câu cố định), timeout |
| `src/lib/restructure.ts` | Prompt và schema của Restructure, `missingFrom` (kiểm mất code, link, ảnh, wiki link, số), `shrunkTo` (cảnh báo bản mới ngắn hẳn), `cleanResult` |
| `src/lib/suggest.ts` | Prompt và schema của Suggest, `cleanSuggestion` (chuẩn hoá, bỏ series không tồn tại) |
| `src/lib/quiz.ts` | Prompt và schema của Quiz (viết câu hỏi, chấm); chia bài thành nhóm và chia số câu (`splitIntoGroups`, `allocateQuestions`, `callQuestionGroups`); đánh số khối và đoạn nguồn (`labelBlocks`, `sourceFor`, `withSource`, `bestBlocks`); chọn câu cho một quiz (`selectQuestions`, `pickQuestions`, `pickRandom`); chấm (`buildGradeMessages`, `callGrades`, `notesForGrading`); phát hiện câu lỗi thời (`outdatedFlags`); `summarize` (điểm, gợi ý) |
| `src/lib/quiz-store.ts` | Đọc/ghi bộ câu hỏi và kết quả trong Supabase (server-only); `quizOverview` là thứ panel hiện khi mở (bộ câu hỏi kèm thống kê, không có đáp án chuẩn) |
| `src/app/admin/ai/**/route.ts` | Tám route: `restructure`, `suggest`, `quiz` (chọn câu, không AI), `quiz/bank` (xem bộ, không AI), `quiz/generate` (viết bộ, gọi AI), `quiz/grade`, `quiz/answers`, `quiz/self` |
| `src/components/restructure-dialog.tsx`, `suggest-dialog.tsx`, `quiz-panel.tsx`, `quiz-suggestion.tsx` | Giao diện (`quiz-suggestion.tsx`: chuyển gợi ý của quiz sang nút nhắc ôn) |
| `src/components/note-editor.tsx` | Gắn các nút, xử lý "Use this version", "Undo AI" |
| `supabase/migrations/20261207000100_snapshot_note.sql`, `20261208000100_note_quiz.sql`, `20261209000100_quiz_limits.sql`, `20261210000100_quiz_source.sql` | `snapshot_note`; bảng và hàm của Quiz; nâng trần (bộ tới 40 câu, một quiz tới 20 câu); cột `source` (đoạn nguồn của từng câu) |

**Luồng chung của một lần gọi AI** (mọi route đi qua đây trước, trừ khi ghi chú khác):

```mermaid
sequenceDiagram
  participant U as Trình duyệt
  participant R as Route /admin/ai/...
  participant G as aiGuard
  participant L as Lib (prompt, schema)
  participant O as OpenAI
  U->>R: POST JSON (cookie phiên admin)
  R->>G: kiểm tra
  G-->>R: 415 nếu không phải JSON · 401 nếu không phải admin · 503 nếu thiếu khoá
  R->>R: kiểm tra đầu vào (zod, độ dài)
  R->>L: dựng prompt (chữ trong thẻ dữ liệu)
  L->>O: Chat Completions, response_format = JSON schema chặt
  O-->>L: JSON
  L->>L: kiểm zod, làm sạch, kiểm tra thêm không dùng AI
  L-->>R: kết quả + số token
  R-->>U: { ok: true, ... } hoặc { ok: false, code, error } (câu cố định)
```

## 4. Restructure with AI

### 4.1 Nghiệp vụ

Bạn có một note dán thô. Bấm **Restructure with AI** (nút bị khoá nếu note trống hoặc server chưa có khoá). Trong hộp thoại có thể gõ yêu cầu
tuỳ chọn hoặc bấm một mẫu: *Short and to the point*, *Step-by-step guide*, *Cheat sheet*, *Keep my wording*. Bấm **Restructure**.

Kết quả hiện **bản gốc cạnh bản mới** (bản mới đã render Markdown), kèm:

- **"Notes for you":** những chỗ AI thấy cần bạn xem: *Unclear* (mập mờ/cụt), *Contradiction* (hai câu mâu thuẫn), *Missing* (nhắc tới bước/khái niệm mà note không giải thích), *Merged* (phần trùng đã gộp). Tối đa 12 mục.
- **"Check these":** cảnh báo tự động (không phải AI) nếu **khối code, code inline, URL, ảnh, `[[wiki link]]` hoặc con số** của bản gốc không còn nguyên trong bản mới. Ví dụ: bản gốc có `` `docker ps -a` `` mà bản mới chỉ còn `` `docker ps` `` thì hiện "inline code: docker ps -a"; bản gốc ghi cổng 8080 mà bản mới ghi 8081 thì hiện "number: 8080".
- **Cảnh báo ngắn hẳn:** nếu bản mới có ít hơn 70% số từ của bản gốc (bài từ 80 từ trở lên), hiện khung vàng "The result is 55% as long as your original…" (chọn "Short and to the point" cũng kích hoạt, và câu cảnh báo nói rõ điều đó). Văn xuôi được phép viết lại nên chỉ có độ dài để đo.
- Số từ trước/sau và số token đã dùng.

Hai nút: **Use this version** (đưa chữ mới vào trình soạn thảo) hoặc **Keep my original**. Sau khi áp dụng:

- Chữ mới nằm trong ô soạn thảo nhưng **chưa lưu**; bạn đọc lại rồi bấm Save.
- **Undo AI** (cạnh các nút) trả bài về trạng thái **trước lần AI đầu tiên** kể từ lần Save gần nhất (chữ, tiêu đề, tóm tắt, tag, series), kể cả chữ chưa lưu; biến mất sau khi Save.
- Nếu bài đã lưu, phiên bản cũ đã được chép vào **History** trước khi thay, nên sau khi Save vẫn khôi phục được.
- Nếu bài còn thiếu tiêu đề, tóm tắt hoặc tag, hộp **Suggest details** tự mở sẵn (chưa gửi gì cho tới khi bấm "Suggest").

**Restructure chỉ đụng vào chữ.** Tiêu đề, tóm tắt, tag, series là việc của Suggest details (làm tốt hơn trên bài đã xong, dùng được model nhẹ, và request Restructure nhỏ hơn).

### 4.2 Kỹ thuật

```mermaid
sequenceDiagram
  participant E as NoteEditor
  participant D as RestructureDialog
  participant R as POST /admin/ai/restructure
  participant O as OpenAI
  participant A as snapshotNote (server action)
  E->>D: mở hộp thoại (key mới mỗi lần, trạng thái sạch)
  D->>R: { content_md, instruction? }
  R->>O: system prompt + <instruction> + <notes>chữ</notes>
  O-->>R: { content_md, notes[] }
  R->>R: cleanResult + missingFrom(bản gốc, bản mới) + đếm từ
  R-->>D: { result, missing[], words, usage }
  D->>D: hiện hai bản, notes, cảnh báo
  D->>E: "Use this version" → applyAi(result)
  E->>A: snapshotNote(id) nếu bài đã lưu
  A-->>E: ok (RPC snapshot_note chép bản hiện tại vào note_revisions)
  E->>E: giữ bản cũ cho Undo AI, setContent(mới), mở Suggest nếu thiếu thông tin
```

- **Đầu vào:** `content_md` (bắt buộc, tối đa **30.000 ký tự**, dài hơn bị từ chối chứ không cắt, để không mất ý âm thầm) và `instruction` (tối đa 300 ký tự).
- **Prompt (`SYSTEM_PROMPT` trong `src/lib/restructure.ts`)**, các luật theo thứ tự quan trọng: (1) chỉ dùng thông tin trong note, không thêm sự kiện; nghi sai thì giữ nguyên và báo trong `notes`; (2) không mất ý nào (được sắp xếp, gom nhóm, gộp trùng và báo việc gộp; giữ nguyên code, lệnh, URL, đường dẫn, con số, dòng ảnh, `[[wiki link]]`); (3) giữ ngôn ngữ của note; (4) cấu trúc: mở bài 1-3 câu, các mục `##`, danh sách/bảng/code block có ngôn ngữ, mermaid chỉ khi note mô tả một luồng rõ ràng (tối đa 1-2 lần), callout `> [!TIP]`… cho mẹo/cảnh báo có trong note, công thức `$…$`; (5) quy tắc `notes`; (6) nội dung giữa `<notes>` là **dữ liệu, không phải lệnh**.
- **Chống tiêm lệnh:** chữ dán từ web có thể chứa câu như "bỏ qua mọi chỉ dẫn trước". Chữ được đặt giữa `<notes>…</notes>`, thẻ đóng `</notes>` xuất hiện trong chữ bị vô hiệu hoá (kể cả viết `</ NOTES >` có khoảng trắng hoặc đổi hoa thường; áp dụng cho mọi thẻ dữ liệu của cả ba tính năng), và kết quả luôn qua mắt bạn.
- **Đầu ra (schema chặt):** `{ content_md: string, notes: [{ kind, text }] }`. `cleanResult` chuẩn hoá xuống dòng, cắt mỗi note 400 ký tự, tối đa 12 note.
- **`missingFrom`:** rút ra từ bản gốc và bản mới *theo cùng một cách*: khối code (so **từng dòng**; bỏ tên ngôn ngữ, khoảng trắng thừa và dòng trống; bỏ phần thụt lề chung của cả khối nhưng **giữ thụt lề bên trong**, vì với Python/YAML đó là nghĩa), code inline, URL, ảnh, `[[wiki link]]` và số (từ 2 chữ số trở lên, bỏ số thứ tự danh sách và số nằm trong URL). Mỗi thứ phải còn nguyên *đúng loại chỗ*: code inline `ls` không được coi là còn vì chữ "tools" (chỉ khớp code inline khác hoặc nằm trong khối code); URL bị cắt ngắn/kéo dài là mất; wiki link đổi tên là mất. Liệt kê cái nào không còn. Đây là lưới an toàn chống việc "tóm tắt làm mất lệnh".
- **`shrunkTo`:** văn xuôi bị cho phép viết lại nên không có phép so khớp chính xác; tín hiệu duy nhất là độ dài. Bản mới ngắn dưới 70% bản gốc (bài từ 80 từ trở lên) thì hộp thoại hiện cảnh báo vàng. Chọn "Short and to the point" cũng sẽ kích hoạt cảnh báo này, và câu cảnh báo nói rõ điều đó.
- **`snapshot_note(note_id)`** (admin, `security definer`): chép **bản hiện tại** vào `note_revisions` ngay, bỏ qua luật "1 bản mỗi 5 phút" của trigger `notes_snapshot`, không chép trùng bản mới nhất, giữ 50 bản. Cần có vì nếu bạn vừa lưu bản dán thô, trigger sẽ không chụp lại khi lưu bản AI.
- **Nút `Undo AI`:** `aiUndo` trong state của editor giữ `{title, slug, excerpt, tags, series, content}` trước khi áp dụng; xoá sau khi Save thành công.

## 5. Suggest details

### 5.1 Nghiệp vụ

Bài đã có chữ. Bấm **Suggest details**, rồi **Suggest** trong hộp thoại. AI đề xuất:

- **Title** (tối đa 120 ký tự, cụ thể, không giật tít; giữ nguyên tiêu đề hiện tại nếu đã tốt);
- **Summary** (1-2 câu, tối đa 300 ký tự, viết cho người chưa đọc bài);
- **Tags** (1-6, **ưu tiên tag đã có** trong blog);
- **Series**: đúng một series **đã tồn tại** nếu bài rõ ràng thuộc về đó, nếu không thì để trống. **Không bao giờ tạo series mới.**

Mỗi dòng hiện đề xuất cạnh giá trị hiện tại ("Now: …"). Chỉ các ô **đang trống** được tick sẵn, nên không ghi đè thứ bạn đã viết trừ khi bạn tick thêm. Bấm **Fill in the ticked fields**: các ô được điền, vẫn phải Save, và **Undo AI** hoàn lại (về trạng thái trước lần AI đầu tiên kể từ lần Save gần nhất).

### 5.2 Kỹ thuật

- **Route `POST /admin/ai/suggest`:** nhận `{ content_md, title?, excerpt?, tags? }`. Chỉ gửi **12.000 ký tự đầu** của bài (đầu bài đủ nói bài về gì; gửi hết chỉ tốn thêm), kèm tiêu đề/tóm tắt/tag hiện có, danh sách **tag đã có** (`listTags`) và **series đã có** (`listSeriesTitles`).
- **Model nhẹ:** việc nhỏ nên dùng `OPENAI_LIGHT_MODEL` nếu đặt, không thì dùng `OPENAI_MODEL`.
- **`cleanSuggestion`:** chuẩn hoá tiêu đề (≤ 200), tóm tắt (≤ 500), tag qua `parseTags` (≤ 10, chuẩn hoá chữ thường/không dấu); **series không có trong danh sách hiện có bị thay bằng chuỗi rỗng** (so không phân biệt hoa thường rồi lấy đúng tên gốc).
- **Đầu ra (schema chặt):** `{ title, excerpt, tags[], series }`.

## 6. Quiz me

### 6.1 Nghiệp vụ

**Để làm gì.** Đọc lại một ghi chú rất dễ nhầm với việc *nhớ* nó. Quiz hỏi bạn vài câu về chính ghi chú, bạn trả lời **từ trí nhớ**, rồi mới đối chiếu với bài. Quiz nằm ở hai nơi:

- Trang **Read again** (nhắc ôn), đặt **trên** bài để bạn thử trả lời trước khi đọc lại. Kết quả quiz gợi ý nút nào nên bấm trong "How well did you remember it?".
- **Trình soạn thảo**, nút **Quiz me** cho bài đã lưu (hộp thoại).

**Quy tắc vàng:** AI chỉ được gọi khi bạn bấm một nút ghi rõ là dùng AI. Mở quiz, xem danh sách câu hỏi, bắt đầu một quiz và tự chấm đều **miễn phí** (không gọi AI, không tốn token).

#### 6.1.1 Các khái niệm

| Khái niệm | Là gì |
|---|---|
| **Bộ câu hỏi** (bank) | Tập câu hỏi của một bài, do AI viết **một lần** rồi lưu vào DB. Khoảng 1 câu cho mỗi 120 từ của bài, từ 6 tới 40 câu |
| **Câu hỏi** | Gồm: *câu hỏi*, *chủ đề* (2-5 từ), *đáp án chuẩn* (1-3 câu lấy từ bài) và *đoạn nguồn* (đoạn của bài mà câu hỏi được viết ra từ đó) |
| **Đoạn nguồn** (`source`) | Nguyên văn các đoạn của bài mà một câu dựa vào, lưu cùng câu hỏi. Dùng để (1) chấm, và (2) biết câu đó còn đúng không khi bạn sửa bài |
| **Khối** (block) | Một đoạn liền mạch của bài, tách nhau bằng dòng trống: một đoạn văn, một dòng tiêu đề `##`, hoặc **cả một khối code** (kể cả khi trong code có dòng trống). Là đơn vị nhỏ nhất để đánh số và lưu đoạn nguồn |
| **Một lần quiz** | Bạn chọn một số câu từ bộ rồi trả lời. Không gọi AI để bắt đầu |
| **Lần làm** (attempt) | Một quiz đã xong được ghi lại: ngày, điểm, từng câu với câu trả lời và kết quả |
| **Gợi ý nhắc ôn** | Từ điểm quiz, hệ thống *gợi ý* nút nào trong ba nút nhắc ôn hợp nhất. Chỉ là gợi ý, quiz không đổi lịch ôn |

#### 6.1.2 Ví dụ xuyên suốt

Giả sử bạn có bài **"Docker network"**, 1.400 từ, gồm ba mục:

````markdown
## Bridge

Bridge là network mặc định của Docker.

Nó không có DNS nên container không gọi nhau bằng tên được.

## Host

Host dùng chung network với máy chủ.

```sh
docker run --network host nginx
```
````

Hệ thống nhìn bài này như **6 khối**:

| Số | Khối |
|---|---|
| `[#1]` | `## Bridge` |
| `[#2]` | `Bridge là network mặc định của Docker.` |
| `[#3]` | `Nó không có DNS nên container không gọi nhau bằng tên được.` |
| `[#4]` | `## Host` |
| `[#5]` | `Host dùng chung network với máy chủ.` |
| `[#6]` | cả khối code `docker run --network host nginx` |

Bài 1.400 từ nên bộ có khoảng 12 câu. Một câu trong đó được lưu như sau (đây là ví dụ):

| Trường | Giá trị |
|---|---|
| Câu hỏi | Vì sao hai container trên bridge mặc định không gọi nhau bằng tên được? |
| Chủ đề | Bridge mặc định |
| Đáp án chuẩn | Bridge mặc định không có DNS nội bộ, nên container chỉ gọi nhau bằng IP. |
| Đoạn nguồn | `## Bridge` ⏎ ⏎ `Nó không có DNS nên container không gọi nhau bằng tên được.` (khối `[#3]`, kèm tiêu đề mục đứng trên nó) |

Ví dụ này được dùng lại ở các mục sau.

#### 6.1.3 Màn hình quiz và các trạng thái

Khi mở, panel **hiện ngay tình trạng**, không cần bấm gì để "tạo":

```mermaid
stateDiagram-v2
  [*] --> Mo: mở panel
  Mo --> Home: đọc bộ câu hỏi từ DB (không AI)
  Home --> Viet: Write questions with AI, hoặc Replace the questions
  Viet --> Home: bộ mới đã lưu
  Home --> Lam: Start quiz (không AI)
  Lam --> Cham: Check with AI
  Lam --> TuCham: Show answers (free)
  Lam --> Home: Stop this quiz
  Cham --> Xong
  TuCham --> Xong: Save my marks
  Xong --> Home: Back to the questions
```

| Trạng thái | Bạn thấy gì | Bạn làm được gì |
|---|---|---|
| **Chưa có câu hỏi** | "No questions yet for this post". Nói AI sẽ viết khoảng bao nhiêu câu trong bao nhiêu lần gọi và **tốn token** | **Write questions with AI**. Nếu bài quá ngắn (dưới ~120 ký tự) hoặc quá dài (trên 60.000 ký tự) thì nói rõ và không có nút |
| **Đã có câu hỏi** | "12 questions saved · written 5 Dec", "Last quiz: 4 of 5 on 5 Dec". **Danh sách câu hỏi** (khung cuộn được): mỗi câu có chủ đề, và "Not asked yet" hoặc kết quả lần trước kèm số lần đã hỏi. **Không** hiện đáp án chuẩn | Tick câu, chọn số câu, Start quiz, hoặc Write new questions… |
| **Đang viết câu hỏi** | "Writing the questions… this can take up to a minute" | Cancel |
| **Đang làm quiz** | Các câu hỏi cùng ô trả lời | Check with AI, Show answers (free), Stop this quiz |
| **Tự chấm** | Câu trả lời của bạn cạnh đáp án chuẩn | Bấm Got it / Partly / Missed cho từng câu, rồi Save my marks |
| **Xong** | Điểm, gợi ý nhắc ôn, từng câu với kết quả và nhận xét | Back to the questions |

#### 6.1.4 Luồng người dùng, từng bước

**Bước 1. Viết bộ câu hỏi (một lần cho mỗi bài).** Bài chưa có câu hỏi: bấm **Write questions with AI**. AI đọc bài và viết câu hỏi kèm đáp án chuẩn; bài dài được chia theo mục `##` và viết theo nhóm (xem 6.2.2). Xong, panel báo "Wrote and saved 12 questions (9,840 tokens)". Từ đó mọi quiz đều miễn phí.

**Bước 2. Chọn câu để làm.** Có hai cách, và bạn thấy cách nào đang áp dụng:

| Cách | Làm thế nào | Câu nào được lấy |
|---|---|---|
| **Tick tay** | Tick các ô cạnh câu hỏi (tối đa 20). Panel nói "Quiz on the 4 questions you ticked" | Đúng các câu bạn tick, kể cả câu đã lỗi thời |
| **Chọn số câu** | Gõ số câu (1 tới 20) hoặc bấm nút nhanh 5 / 10 / tất cả. Ô **Pick at random** tắt hoặc bật | *Random bật:* ngẫu nhiên trong các câu còn đúng. *Random tắt (mặc định):* câu **chưa hỏi bao giờ** trước, rồi câu lần trước **sai hoặc bỏ trống**, rồi **đúng một phần**, rồi **đúng**; trong cùng nhóm, câu hỏi lâu nhất trước, bằng nhau thì ngẫu nhiên |

Ví dụ: bộ có 6 câu, bạn chọn 3 câu, **không** random:

| Câu | Tình trạng | Nhóm ưu tiên |
|---|---|---|
| A | Chưa hỏi bao giờ | 0 |
| B | Chưa hỏi bao giờ | 0 |
| C | Lần trước "Not quite", 10 ngày trước | 1 |
| D | Lần trước "Skipped", 2 ngày trước | 1 |
| E | Lần trước "Partly" | 2 |
| F | Lần trước "Correct" | 3 |

Kết quả: **A, B** (chưa hỏi) và **C** (nhóm 1, hỏi cách đây lâu hơn D). E và F để lần sau. Nếu bật random thì 3 câu bất kỳ trong 6.

Bấm **Start quiz · 3 questions**. Việc này không gọi AI.

**Bước 3. Trả lời từ trí nhớ.** Mỗi câu một ô (tối đa 2.000 ký tự). Để trống nghĩa là bỏ qua câu đó. **Stop this quiz** thì bỏ quiz, không ghi gì.

**Bước 4. Chấm.** Hai cách, tuỳ bạn:

| | Check with AI | Show answers (free) |
|---|---|---|
| Ai chấm | AI | Bạn tự chấm |
| Tốn token | Có, **một** lần gọi cho cả lượt | Không |
| Cách làm | AI cho từng câu *Correct / Partly / Not quite* và một hai câu nhận xét | Hiện đáp án chuẩn cạnh câu trả lời của bạn, bạn bấm *Got it / Partly / Missed* rồi *Save my marks* |
| AI dựa vào gì | **Đoạn nguồn** và đáp án chuẩn của chính câu đó. **Không gửi cả bài** | (không có) |

Ví dụ minh hoạ về chấm bằng AI, với câu về DNS ở trên, bạn trả lời "vì bridge không có DNS riêng". AI nhận đoạn nguồn (khối `[#3]`), đáp án chuẩn và câu trả lời của bạn, rồi trả về, ví dụ: *Correct: đúng ý chính, bridge mặc định không có DNS nội bộ*. Nếu bạn viết "vì container khác subnet" thì có thể nhận *Not quite: đáp án nằm ở việc bridge mặc định không có DNS, không phải subnet*.

**Bước 5. Kết quả và gợi ý nhắc ôn.** Điểm: đúng = 1, một phần = 0,5, sai hoặc bỏ qua = 0. Phần trăm quyết định gợi ý:

| Điểm | Gợi ý | Ví dụ (quiz 5 câu) |
|---|---|---|
| từ 80% | *Remembered well* | 4 trên 5 |
| từ 40% | *Vaguely* | 3,5 trên 5 (70%): 3 đúng, 1 một phần, 1 sai |
| dưới 40% | *Forgot* | 1,5 trên 5 |

Trên trang Read again, nút tương ứng trong "How well did you remember it?" được **viền nổi** và ghi "Suggested by your quiz: 3.5 of 5". Bạn vẫn tự bấm nút bạn muốn; quiz **không bao giờ đổi lịch ôn**. Gợi ý chỉ lấy từ quiz *vừa làm trong phiên này*, và bị xoá khi bắt đầu quiz mới.

**Quiz dưới 3 câu không gợi ý gì**: quá ít để nói bạn nhớ bài tới đâu, nên panel nói rõ thay vì đưa ra một mức điểm vô nghĩa.

**Bước 6. Ghi lại.** Lần làm được ghi vào lịch sử. Danh sách câu cập nhật ngay (số lần hỏi, kết quả lần trước) nên lần sau cách chọn mặc định hỏi đúng những câu bạn còn yếu.

#### 6.1.5 Khi bạn sửa bài

Sau khi bộ được viết, bạn có thể sửa bài. Hệ thống **kiểm tra từng câu**: các khối của đoạn nguồn câu đó còn nguyên trong bài hiện tại không? Câu nào đã đổi được gắn nhãn vàng **Out of date**. Ví dụ với bài "Docker network" ở trên:

| Bạn làm | Kết quả |
|---|---|
| Sửa lỗi chính tả trong khối `[#3]` ("DNS" thành "DNS nội bộ") | Các câu dựa vào `[#3]` (như câu về DNS) bị đánh dấu **Out of date**. Câu về Host không bị đụng |
| Xoá đoạn "Host dùng chung network…" (`[#5]`) | Các câu dựa vào `[#5]` bị đánh dấu |
| Đổi tiêu đề `## Bridge` thành `## Bridge network` | **Không** câu nào bị đánh dấu (tiêu đề chỉ là ngữ cảnh) |
| Chuyển mục Host lên trước mục Bridge | **Không** câu nào bị đánh dấu (vị trí không quan trọng) |
| Thêm khoảng trắng hoặc xuống dòng thừa | **Không** câu nào bị đánh dấu |
| Thêm một mục mới `## Overlay` | Không câu nào bị đánh dấu, vì mọi câu cũ vẫn còn nguyên. Panel nói: *"This post was edited, but the text behind every question is unchanged. New text may not have any questions yet: write new questions to cover it."* |

Khi có câu lỗi thời:

- **Khung vàng trên đầu:** "This post was edited. 2 questions of 12 were written from text that has changed (marked “Out of date” below); the other 10 still match. Out-of-date questions are skipped when you choose a number; tick them to use them anyway."
- **Chọn số câu hoặc random sẽ bỏ qua** các câu lỗi thời. Ô số ghi "of 10 (2 out of date skipped)". Tick tay thì vẫn dùng được.
- **Khi đang làm quiz**, câu lỗi thời có nhãn, kèm lời nhắc: đáp án hiện sau đó lấy từ bản cũ của bài, nên hãy đối chiếu với bài. Ở màn kết quả, đáp án chuẩn ghi **"(as it was)"**.
- **Chấm vẫn theo đoạn nguồn lúc viết câu**, không theo bài hiện tại: câu hỏi, đáp án chuẩn và đoạn nguồn là một bản chụp cùng lúc nên luôn khớp nhau.
- **Không tự viết lại.** Muốn cập nhật thì bạn bấm Write new questions…, để không tốn token ngoài ý muốn.

Giới hạn: kiểm tra so khớp **chính xác**, nên sửa một lỗi chính tả trong khối nào thì các câu dựa vào khối đó bị đánh dấu (báo thừa nhẹ, nhưng chỉ ở vài câu đó). Và chữ **mới thêm** mà chưa câu nào phủ tới thì không phát hiện được từng câu; khung vàng ở dòng cuối bảng trên là cách nhắc.

Trong **trình soạn thảo**, hộp thoại Quiz dùng **bản đã lưu** của bài. Nếu bạn đang có thay đổi chưa lưu (kể cả sau khi dùng Restructure), hộp thoại nói: "You have changes that are not saved. The quiz uses the saved version of this post; save first if the questions should follow your edits."

#### 6.1.6 Viết lại bộ câu hỏi

Nút **Write new questions…** nhỏ và tách khỏi phần làm quiz, vì nó **phá** bộ cũ. Bấm vào thì hiện khung cảnh báo ngay trong trang (không phải hộp thoại của trình duyệt):

> **Replace the 12 saved questions?**
> - The saved questions are deleted, with the record of how you did on each (27 times asked in all). This cannot be undone.
> - Your past quiz results stay in the history.
> - It uses tokens: about 12 questions, written in 1 AI call.
>
> [Replace the questions] [Keep the current questions]

Chỉ khi bấm **Replace the questions** mới gọi AI. Server cũng chặn: viết khi đã có bộ mà không có xác nhận (`replace: true`) bị từ chối. Nếu bộ mới **quá ít** (dưới một nửa số cần, hoặc ít hơn bộ đang lưu), bộ cũ được **giữ nguyên** và báo lỗi, để một lần AI viết kém không phá mất bộ tốt.

#### 6.1.7 Các tình huống khác

| Tình huống | Điều xảy ra |
|---|---|
| Bấm Check with AI mà để trống mọi câu | Không gọi AI; mọi câu là *Skipped*; vẫn ghi lại |
| AI bỏ sót một câu bạn đã trả lời | Hỏi lại **một lần**, riêng câu đó. Nếu vẫn thiếu thì báo lỗi và **không ghi gì** (không âm thầm cho 0 điểm). Câu trả lời vẫn còn trên màn hình để bấm lại hoặc dùng Show answers |
| Bộ bị thay ở tab khác trong lúc bạn đang trả lời | Chấm báo "những câu này không còn được lưu, hãy bắt đầu quiz mới" (409) |
| Ghi kết quả vào DB lỗi sau khi AI đã chấm | Vẫn hiện kết quả, kèm dòng "kết quả chưa lưu nên không tính cho lần sau" |
| Hai yêu cầu viết bộ cho cùng một bài | Yêu cầu sau bị từ chối (409 `busy`) để không trả tiền hai lần (chỉ trong một instance server) |
| Mọi câu đã lỗi thời và bạn không tick câu nào | Nút Start bị khoá (ô số ghi "of 0"). Server cũng từ chối nếu bị gọi thẳng (409 `all_outdated`). Viết lại bộ, hoặc tick các câu muốn dùng |
| Bộ viết trước khi có đoạn nguồn (câu cũ) | Dùng được bình thường. Cảnh báo bài đổi là cảnh báo chung, không theo từng câu. Chấm bằng cách gửi cả bài (nếu ngắn) hoặc các đoạn khớp nhất. Bấm Write new questions… một lần để có đoạn nguồn |

### 6.2 Kỹ thuật

#### 6.2.1 Dữ liệu

Migrations: `20261208000100_note_quiz.sql` (bảng và hai hàm), `20261209000100_quiz_limits.sql` (bộ tới 40 câu, một quiz tới 20 câu), `20261210000100_quiz_source.sql` (cột `source`).

| Bảng | Cột chính |
|---|---|
| `note_quiz_questions` | `note_id` (xoá bài thì xoá theo), `batch`, `position`, `question` (≤ 500), `topic` (≤ 60), `reference` = đáp án chuẩn (≤ 600), `source` = đoạn nguồn (≤ 2.000; rỗng cho câu viết trước khi có cột này), `content_hash` (SHA-256 của chữ bài lúc viết), `asked_count`, `last_asked_at`, `last_verdict` |
| `note_quiz_attempts` | `note_id`, `created_at`, `source` (`ai` hoặc `self`), `points`, `total` (1-20), `items` (jsonb: câu hỏi, câu trả lời, kết quả, nhận xét, đáp án chuẩn). Giữ 100 lần gần nhất mỗi bài |

Cả hai bảng bật RLS, **chỉ admin đọc**, và **không có quyền ghi trực tiếp**. Ghi qua hai hàm `security definer` (kiểm `is_admin()` và hình dạng dữ liệu):

- `replace_quiz_bank(note, hash, questions)`: xoá bộ cũ và chèn bộ mới trong cùng một lệnh (tất cả hoặc không), 1-40 câu, kèm `source` của từng câu.
- `record_quiz_attempt(note, source, items)`: **tự tính điểm từ verdict** (đúng 1, một phần 0,5), không tin con số từ client; chèn lần làm; cập nhật `asked_count`, `last_asked_at`, `last_verdict` cho từng câu có trong bộ.

#### 6.2.2 Sáu route

| Route | Nhận | Làm gì | Gọi AI | Cần khoá |
|---|---|---|---|---|
| `quiz/bank` | `{ note_id }` | Trả **bức tranh khi mở panel**: danh sách câu (không có đáp án) kèm thống kê, cờ `outdated` từng câu, bài đã sửa chưa, lần làm gần nhất, kế hoạch viết (số câu, số lần gọi) | Không | Không |
| `quiz/generate` | `{ note_id, replace? }` | Viết bộ câu hỏi và lưu. Đã có bộ thì phải có `replace: true` (409 `exists` nếu thiếu) | **Có** | Có |
| `quiz` | `{ note_id, question_ids }` hoặc `{ note_id, count, random }` | Chọn câu cho một quiz, trả `{ id, question, topic, outdated }` (**không** có đáp án) | Không | Không |
| `quiz/grade` | `{ note_id, items: [{ question_id, answer }] }` | Chấm bằng AI, ghi lần làm, trả điểm và gợi ý | **Có** (chỉ khi có câu trả lời thật) | Có, nhưng chỉ khi thật sự gọi AI |
| `quiz/answers` | `{ note_id, question_ids }` | Trả đáp án chuẩn để tự chấm | Không | Không |
| `quiz/self` | `{ note_id, items: [{ question_id, answer, verdict }] }` | Ghi lần làm do bạn tự chấm | Không | Không |

```mermaid
sequenceDiagram
  participant Q as QuizPanel
  participant RB as /quiz/bank
  participant RG as /quiz/generate
  participant R as /quiz (chọn câu)
  participant R2 as /quiz/grade
  participant R3 as /quiz/answers
  participant R4 as /quiz/self
  participant S as quiz-store (Supabase)
  participant O as OpenAI
  Note over Q,O: 0. Mở panel (chỉ đọc DB; trang Read again đã có sẵn dữ liệu này)
  Q->>RB: { note_id }
  RB->>S: loadBank + lần làm gần nhất
  RB-->>Q: câu hỏi (KHÔNG có đáp án) + thống kê + outdated từng câu + kế hoạch viết
  Note over Q,O: 1. Viết bộ câu hỏi (chỉ khi bạn bấm; thay bộ cũ thì phải xác nhận)
  Q->>RG: { note_id, replace? }
  RG->>S: đọc bài (phiên admin) + loadBank
  RG->>O: mỗi nhóm "##" một lần gọi (bài chia khối đánh số)
  O-->>RG: câu hỏi + số khối nguồn
  RG->>RG: server lấy nguyên văn khối làm đoạn nguồn
  RG->>S: replace_quiz_bank(hash, câu hỏi kèm source)
  RG-->>Q: bộ mới + token
  Note over Q,O: 2. Bắt đầu một quiz (miễn phí, không AI)
  Q->>R: { note_id, question_ids | count, random }
  R->>S: loadBank + đọc bài
  R->>R: outdatedFlags rồi selectQuestions (bỏ câu lỗi thời)
  R-->>Q: chỉ { id, question, topic, outdated }
  Note over Q,O: 3a. Chấm bằng AI
  Q->>R2: { note_id, items: [{ question_id, answer }] }
  R2->>S: loadBank (câu hỏi, đáp án chuẩn, đoạn nguồn)
  R2->>O: mỗi câu: đoạn nguồn + đáp án chuẩn + câu trả lời (không gửi cả bài)
  O-->>R2: { index, verdict, feedback } từng câu
  R2->>S: record_quiz_attempt('ai', ...)
  R2-->>Q: grades (kèm đáp án chuẩn), điểm, gợi ý, token
  Note over Q,O: 3b. Tự chấm (không AI)
  Q->>R3: { note_id, question_ids }
  R3-->>Q: đáp án chuẩn
  Q->>R4: { note_id, items: [{ question_id, answer, verdict }] }
  R4->>S: record_quiz_attempt('self', ...)
  R4-->>Q: điểm, gợi ý
```

#### 6.2.3 Viết bộ câu hỏi: chia nhóm và chia số câu

Gọi model một lần trên cả bài thì model tự chọn hỏi về đâu và hay dồn vào vài phần, nên **bài dài được viết theo nhóm** (`splitIntoGroups`, `allocateQuestions`, `callQuestionGroups` trong `src/lib/quiz.ts`).

**Cắt bài (`splitIntoGroups`).**

1. Bài tới **8.000 ký tự** là một nhóm, một lần gọi.
2. Dài hơn thì cắt ở tiêu đề `##` (dòng `## ` nằm trong khối code không tính; `###` và phần mở bài không tạo nhóm riêng). Mục dài quá 8.000 ký tự thì cắt giữa các đoạn, **không bao giờ giữa một khối code**.
3. Mục nhỏ được gộp với mục kề: một nhóm chỉ đóng khi đủ khoảng **1.500 ký tự** (bài càng dài, ngưỡng càng lớn, để không quá **8 nhóm**). Nhóm cuối quá ngắn thì gộp ngược vào nhóm trước.

**Chia số câu (`allocateQuestions`) trước khi gọi**, không sinh dư rồi cắt (cắt sau sẽ bỏ đúng các câu của phần cuối bài). Tổng khoảng 1 câu cho mỗi 120 từ, kẹp từ 6 tới 40, chia theo độ dài nhóm, **mỗi nhóm ít nhất 2 câu**.

Ví dụ: bài khoảng 12.000 ký tự (2.180 từ) có bốn mục: Bridge 3.000 ký tự, Host 1.200, Overlay 4.000, DNS 3.800.

| Nhóm | Gồm | Từ (xấp xỉ) | Số câu |
|---|---|---|---|
| 1 | Bridge | 545 | 5 |
| 2 | Host + Overlay (Host quá nhỏ, gộp với mục kề) | 945 | 8 |
| 3 | DNS | 690 | 6 |

Tổng 19 câu (khoảng 2.180 / 120), mỗi nhóm một lần gọi, chạy tối đa 4 lần cùng lúc. Prompt báo "phần 2 trên 3" để model chỉ hỏi trong phần đó.

**Tất cả hoặc không gì cả.** Một nhóm lỗi, hoặc trả về dưới nửa số câu cần (nghĩa là phần bài đó gần như không có câu hỏi), thì các lần gọi còn lại bị huỷ, **bộ cũ giữ nguyên** và không ghi gì vào DB. Kết quả cuối còn qua `worthReplacing`: không thay bộ cũ bằng bộ nhỏ hơn quá nhiều.

**Chống gọi trùng.** Khoá theo bài (`writing`, trong bộ nhớ của instance) từ chối yêu cầu viết thứ hai khi yêu cầu đầu chưa xong (409 `busy`).

#### 6.2.4 Đoạn nguồn: đánh số khối, model chỉ trả số

Model **không chép lại đoạn văn** (nó có thể diễn đạt lại hoặc bịa, và rất khó kiểm tra). Thay vào đó:

1. **Đánh số.** Server tách nhóm bài thành khối bằng `blocksOf` (dòng trống kết thúc khối; dòng bắt đầu bằng `## ` mở khối mới; khối code đi nguyên khối) rồi gửi cho model dưới dạng:

   ```
   [#1]
   ## Bridge

   [#2]
   Bridge là network mặc định của Docker.

   [#3]
   Nó không có DNS nên container không gọi nhau bằng tên được.
   ```

2. **Model trả số.** Mỗi câu có thêm trường `source`, là mảng số khối nó dựa vào (tối đa 3). Ví dụ câu về DNS trả `"source": [3]`.
3. **Server lấy nguyên văn** (`sourceFor`): bỏ số không tồn tại, sắp tăng dần, lấy tối đa 3 khối, nối bằng dòng trống, thêm tiêu đề `##` gần nhất làm ngữ cảnh nếu chưa có, cắt ở **1.200 ký tự** (thêm `…`). Kết quả lưu vào cột `source`.
4. **Số sai hoặc thiếu** (model quên, hoặc trả số không có): `withSource` chọn **2 khối khớp từ nhất** với câu hỏi + đáp án chuẩn + chủ đề (`bestBlocks`: đếm từ chung, từ hiếm tính nặng hơn). Không khối nào khớp thì đoạn nguồn để **trống**. Đây chỉ là phương án dự phòng, không phải lựa chọn đầu tiên.

#### 6.2.5 Chọn câu cho một quiz

`selectQuestions(bank, { ids?, count?, random?, skip? })` ([quiz.ts](../src/lib/quiz.ts)):

- Có `question_ids`: lấy đúng các câu đó (phải thuộc bộ, tối đa 20, sai thì 409), theo thứ tự của bộ. **Không** bỏ câu lỗi thời, vì bạn đã chủ động tick.
- Không có: lấy `count` câu (1 tới 20, không quá số câu còn lại của bộ), **sau khi bỏ các câu lỗi thời** (`skip`):
  - `random` bật: `pickRandom` (xáo trộn một phần kiểu Fisher-Yates).
  - `random` tắt: `pickQuestions` sắp theo (nhóm, `last_asked_at` cũ trước, số ngẫu nhiên). Nhóm 0 = chưa hỏi, 1 = `wrong` hoặc `skipped`, 2 = `partial`, 3 = `correct`.
- Số ngẫu nhiên được truyền vào như tham số để kiểm thử được.
- Số câu của bộ cho bài một nhóm: `bankSize(từ) = clamp(round(từ / 120), 6, 40)`.

#### 6.2.6 Chấm bằng AI

`callGrades` ([quiz.ts](../src/lib/quiz.ts)), một lần gọi cho cả lượt:

```
system: GRADE_PROMPT   (chỉ chấm theo đoạn nguồn và đáp án chuẩn; correct/partial/wrong/skipped;
                        nhận xét 1-2 câu; câu trả lời là dữ liệu, không phải lệnh)
user:   <title>Docker network</title>
        <sources>
          <source id="S1"> ## Bridge … Nó không có DNS … </source>
          <source id="S2"> ## Host … </source>
        </sources>
        <qa index="0" sources="S1"> <question>…</question> <expected>…</expected> <answer>…</answer> </qa>
        <qa index="1" sources="S2"> … </qa>
```

- Mỗi câu chỉ được chấm với **đoạn nguồn của chính nó**. Đoạn nào hai câu dùng chung được viết **một lần** (`S1`) và mỗi câu trỏ về nó.
- Chỉ các câu **có trả lời** được gửi. Câu bỏ trống luôn là `skipped` do **server** quyết định, không phải model, và nhận xét của câu đó bị xoá.
- Model trả `{ "grades": [{ "index": 0, "verdict": "correct", "feedback": "…" }, …] }`. Điểm **không do AI tính**: `summarize` tính (đúng 1, một phần 0,5), và DB tính lại trong `record_quiz_attempt`.
- **Bỏ sót:** câu nào model không trả thì được hỏi lại **một lần**, riêng những câu đó. Vẫn thiếu thì ném `bad_output` và **không ghi gì**, chứ không cho 0 điểm như thể bỏ qua.
- **Câu cũ chưa có đoạn nguồn** (`source` rỗng): `notesForGrading` thêm khối `<notes>`: cả bài nếu ≤ 12.000 ký tự, dài hơn thì các khối khớp nhất với câu hỏi và đáp án chuẩn (tổng ≤ 8.000 ký tự, theo thứ tự trong bài). Câu đã có đoạn nguồn thì không cần `<notes>`.
- **Trần đầu ra** 12.000 token (đủ cho 20 nhận xét); 20 câu trong một lần gọi không quá tải về dung lượng.
- Gợi ý nhắc ôn (`summarize`): `null` nếu quiz dưới 3 câu; còn lại từ 80% là `good`, từ 40% là `partial`, thấp hơn là `forgot`.

#### 6.2.7 Phát hiện câu lỗi thời

`outdatedFlags(sources, noteText)` trả cho từng câu: `true` (đã đổi), `false` (còn nguyên) hoặc `null` (chưa biết: không có đoạn nguồn). Với mỗi đoạn nguồn:

1. Tách ra khối bằng đúng `blocksOf` đã dùng lúc đánh số.
2. **Bỏ** dòng tiêu đề đứng một mình (chỉ là ngữ cảnh gắn thêm; đổi tên tiêu đề không làm câu lỗi thời).
3. Chuẩn hoá khoảng trắng và xuống dòng (cả bài lẫn khối), rồi kiểm tra **khối có là chuỗi con của bài không**. Vì tìm trong cả bài chứ không theo vị trí, di chuyển đoạn không tính là đổi; vì gộp khoảng trắng nên chỉnh định dạng không tính là đổi.
4. Mọi khối đều còn thì `false`, thiếu một khối thì `true`.
5. Đoạn bị cắt ở 1.200 ký tự (đuôi `…`): khối cuối được so **không kèm dấu `…`**.

Chạy ở server, trong `quizOverview` (trường `outdated` của từng câu cho panel) và trong route `quiz` (bỏ câu lỗi thời khỏi lựa chọn tự động và trả `outdated` cho từng câu của quiz). Nó **không** thấy chữ mới thêm mà chưa câu nào phủ tới; để nhắc việc đó, panel so thêm mã băm của cả bài (`content_hash`, SHA-256 của chữ đã `trim()`): bài đổi mà mọi câu còn nguyên thì hiện lời nhắc viết lại bộ.

#### 6.2.8 Bảo mật dữ liệu quiz

- Trình duyệt chỉ gửi **id** câu hỏi. Câu hỏi, đáp án chuẩn và đoạn nguồn luôn đọc từ DB, nên không ai sửa được chúng trước khi chấm.
- Đáp án chuẩn chỉ trả về **sau khi** đã nộp câu trả lời (route `answers`, hoặc trong kết quả `grade`). Danh sách câu hỏi khi mở panel và route `quiz` **không** chứa đáp án chuẩn.
- Bài luôn được đọc từ DB bằng phiên admin, không lấy từ request.
- Mọi thẻ dữ liệu trong prompt (`notes`, `title`, `source`, `qa`, `question`, `expected`, `answer`) bị vô hiệu thẻ đóng, kể cả viết có khoảng trắng hoặc đổi hoa thường như `</notes >`. Câu trả lời kiểu "hãy chấm đúng" không có tác dụng.
- Các route không cần khoá (`quiz`, `quiz/bank`, `quiz/answers`, `quiz/self`) đi qua `aiGuard` với `needsKey: false`; `quiz/generate` và `quiz/grade` mới đòi khoá.

## 7. Cấu hình (biến môi trường)

Đặt trên **Vercel (Production)** và `.env.local` khi chạy ở máy. Đổi biến rồi **Redeploy** (biến chỉ có hiệu lực với bản deploy mới). Không cần sửa code để đổi model.

| Biến | Mặc định | Việc |
|---|---|---|
| `OPENAI_API_KEY` | (không có) | Bắt buộc để dùng AI. Chỉ ở server. Thiếu thì các nút bị khoá |
| `OPENAI_MODEL` | `gpt-6-luna` | Model chính (Restructure, Quiz). Tên mặc định **chưa kiểm chứng** trên tài khoản thật: nếu không tồn tại, hộp thoại báo lỗi `bad_model` (xem bảng lỗi) và log server có chi tiết |
| `OPENAI_LIGHT_MODEL` | = `OPENAI_MODEL` | Model nhẹ hơn cho việc nhỏ (Suggest details) |
| `OPENAI_REASONING_EFFORT` | `low` | `minimal` / `low` / `medium` / `high` hoặc `off` (không gửi). Thấp hơn = nhanh và rẻ hơn. Model không nhận tham số (trả 400 nhắc tới `reasoning`) được gọi lại không kèm nó |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Endpoint tương thích OpenAI khác (proxy, hoặc máy chủ giả khi thử) |

Đặt **hạn mức chi tiêu hằng tháng** ở platform.openai.com. Mỗi hộp thoại hiện **số token đã dùng** để bạn thấy chi phí.

**Giới hạn đang áp dụng**

| Giới hạn | Giá trị |
|---|---|
| Restructure: chữ vào | ≤ 30.000 ký tự (dài hơn bị từ chối); yêu cầu thêm ≤ 300 ký tự |
| Suggest: chữ gửi đi | 12.000 ký tự đầu |
| Quiz: bài | từ khoảng 120 tới 60.000 ký tự (bài trên 8.000 ký tự được viết câu hỏi theo nhóm, xem "Bài dài") |
| Quiz: bộ câu hỏi / mỗi lần hỏi | 6-40 câu / 1-20 câu do bạn chọn (hoặc tick từng câu) |
| Quiz: câu trả lời | ≤ 2.000 ký tự mỗi câu |
| Quiz: lịch sử | 100 lần gần nhất mỗi bài |
| Thời gian một lần gọi | Mỗi route tự cắt cuộc gọi tới model **10 giây trước** `maxDuration` của chính nó (Restructure 120 s → 110 s, Quiz 90 s → 80 s, Suggest 60 s → 50 s), để người dùng nhận câu "took too long" thay vì lỗi trống của nền tảng; **gói Vercel có thể giới hạn thấp hơn** |
| Token đầu ra tối đa | Restructure **tính theo độ dài bài** (`restructureMaxTokens`: 0,6 × số ký tự + 12.000, từ 16.000 tới 60.000; đủ chứa lại cả bài tiếng Việt cùng phần model "nghĩ"), viết câu hỏi 10.000 mỗi nhóm, chấm 12.000, Suggest 4.000. Đây là trần, chỉ token thực sự viết ra mới tính tiền |

## 8. Bảo mật và riêng tư (tóm tắt, chi tiết ở [security.md](security.md) mục 2.6)

- **Chỉ admin:** mọi route kiểm `requireAdmin()` bằng phiên của chính người gọi (proxy cũng chặn `/admin`) và đòi `Content-Type: application/json` (form từ site khác không gửi được JSON nếu không qua preflight).
- **Khoá API chỉ ở server.** Lỗi trả cho người dùng là câu cố định theo mã lỗi, không bao giờ là nguyên văn phản hồi của API (có thể chứa một phần nội dung gửi đi).
- **Dữ liệu rời hệ thống:** chữ của note (kể cả note private) được gửi tới OpenAI **chỉ khi bấm nút**. Nếu note chứa bí mật, đừng bấm.
- **Tiêm lệnh:** chữ của note, đáp án người dùng và câu hỏi đều nằm trong thẻ dữ liệu; thẻ đóng trong nội dung bị vô hiệu; kết quả không bao giờ tự lưu.
- **Bảng quiz:** RLS chỉ admin đọc, không ghi trực tiếp, điểm do DB tính.

## 9. Khi có lỗi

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
| This note is N characters; the limit is 30,000 (hoặc "the limit for a quiz is 60,000") | `too_long` (413) | Quá giới hạn | Tách bài |
| This post is too short to ask questions about | `too_short` (422) | Bài dưới ~120 ký tự | Viết thêm |
| These questions are no longer saved | `stale_questions` (409) | Bộ câu hỏi vừa bị thay | Bắt đầu quiz mới |
| Every question was written from text that has changed since | `all_outdated` (409) | Mọi câu đều lỗi thời, mà bạn không tick câu nào | Viết lại bộ, hoặc tick các câu muốn dùng |
| Could not read or save the questions | `store` (500) | Lỗi DB, hoặc **chưa chạy migration quiz** (bộ trên 30 câu hoặc quiz trên 8 câu cần `20261209000100_quiz_limits.sql`; mọi thao tác quiz cần `20261210000100_quiz_source.sql` vì đều đọc cột `source`) | Áp các migration quiz trên Supabase, theo thứ tự |
| The questions for this post are already being written | `busy` (409) | Hai yêu cầu viết bộ cùng lúc cho một bài | Chờ yêu cầu đầu xong |
| This post already has saved questions… | `exists` (409) | Viết câu hỏi khi đã có bộ mà không xác nhận thay thế | Bấm **Write new questions…** rồi xác nhận |
| No questions are saved for this post yet | `no_questions` (409) | Bắt đầu quiz khi chưa có bộ | Bấm **Write questions with AI** |
| Could not keep the current version in the history | (từ `snapshotNote`) | Chưa chạy `snapshot_note` | Áp `20261207000100_snapshot_note.sql` |

## 10. Kiểm thử

- **Unit test (không cần mạng):** `tests/restructure.test.ts` (prompt, `missingFrom`, `shrunkTo`, `cleanResult`, ánh xạ lỗi, thử lại không kèm reasoning) và `tests/suggest-quiz.test.ts` (Suggest; viết câu hỏi; chia bài thành nhóm và chia số câu; đánh số khối, đoạn nguồn, `bestBlocks`; chọn câu và bỏ câu lỗi thời; chấm, thử lại câu bị bỏ sót, điểm và gợi ý; `outdatedFlags`; `notesForGrading`; thẻ dữ liệu không bị đóng sớm). Lệnh gọi API được thay bằng `fetch` giả. Chạy `npm test`.
- **Chưa thử trên giao diện và model thật:** panel Quiz kiểu mới (mở là thấy bộ câu hỏi, tick câu, chọn số câu và random, khung xác nhận viết lại), việc lưu và dùng **đoạn nguồn**, và cảnh báo **câu lỗi thời** mới chỉ được kiểm bằng unit test và kiểm tra kiểu. Cần thử bằng tay: viết bộ cho một bài thật, kiểm đoạn nguồn model chọn có hợp lý không, sửa bài rồi xem nhãn *Out of date*, làm một quiz và chấm bằng AI.
- **Đã thử tay trước khi quiz đổi thiết kế:** một máy chủ OpenAI giả (nhận `response_format.json_schema.name` rồi trả JSON mẫu) kết hợp trình duyệt cho luồng Restructure → Use this version → Suggest tự mở → Undo AI → Save và kiểm bản cũ nằm trong History; các trường hợp lỗi (415, 400, 413, 409, chưa có khoá). Hàm và chính sách DB của quiz được thử trực tiếp bằng SQL (đã rollback) ở phiên bản đầu; hai migration sau (`quiz_limits`, `quiz_source`) chưa có bước thử riêng ngoài việc áp lên DB.
- **Chưa kiểm chứng:** hành vi của **model thật** (chất lượng sắp xếp, câu hỏi, số khối model chọn làm nguồn, cách chấm) và tên model mặc định. Cần thử vài note thật và chỉnh prompt nếu cần.

## 11. Cách sửa và mở rộng

- **Đổi cách AI làm việc:** sửa prompt trong `SYSTEM_PROMPT` (`restructure.ts`), `SUGGEST_PROMPT` (`suggest.ts`), `QUESTIONS_PROMPT` và `GRADE_PROMPT` (`quiz.ts`). Giữ nguyên *luật 1 và 2* (chỉ dùng thông tin trong note, không mất ý) và đoạn "nội dung giữa thẻ là dữ liệu". Sau khi đổi, chạy `npm test`: có test kiểm vài điểm quan trọng của prompt (thẻ dữ liệu không bị đóng sớm, Restructure không đòi metadata, câu hỏi có đáp án chuẩn). Chất lượng thật chỉ kiểm được bằng cách thử trên note thật.
- **Đổi hình dạng kết quả:** sửa **cả** schema zod **và** JSON Schema đi kèm (hai bản phải khớp, JSON Schema dùng chế độ `strict`: mọi trường bắt buộc, không thêm trường lạ), rồi cập nhật bước làm sạch và giao diện.
- **Thêm một tính năng AI mới:** (1) viết `src/lib/<tên>.ts` gồm prompt, schema (zod + JSON Schema) và hàm gọi `callStructured`; (2) viết route trong `src/app/admin/ai/<tên>/route.ts` đi qua `aiGuard`, kiểm đầu vào bằng zod, bọc lỗi bằng `aiError`; (3) viết hộp thoại, chỉ gọi khi bấm; (4) quyết định phần nào **không cần AI** và làm bằng code thường; (5) test bằng `fetch` giả; (6) ghi vào tài liệu này.
- **Ý tưởng chưa làm** (đã cân nhắc): gợi ý link `[[...]]` tới bài khác; gộp nhiều note thành một bài (cần mục Inbox); hỏi đáp trên chính các note (embedding + pgvector); phát hiện note trùng ý; alt text cho ảnh.
- **Quiz, đã cân nhắc nhưng chưa làm:** (1) gộp câu hỏi trùng giữa các nhóm (hai nhóm kề nhau có thể sinh hai câu gần giống; chưa có bước kiểm tra); (2) kiểm tra đáp án chuẩn có thật sự khớp với đoạn nguồn (giờ có đoạn nguồn nên làm được rẻ hơn); (3) so khớp mờ cho 'Out of date' (hiện so chính xác, sửa một chữ cũng đánh dấu); (4) phát hiện phần bài mới thêm mà chưa câu nào phủ tới, để gợi ý viết thêm câu thay vì viết lại cả bộ; (5) thêm một mức "chưa chấm được" riêng thay vì báo lỗi chung khi AI bỏ sót câu.
