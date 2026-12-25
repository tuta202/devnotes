# Quiz me

Kiểm tra bạn **nhớ thật** ghi chú của mình: AI viết bộ câu hỏi từ bài, bạn chọn câu và trả lời từ trí nhớ, rồi chấm bằng AI hoặc tự chấm. Phần 1 là nghiệp vụ (có ví dụ), phần 2 là kỹ thuật. Tổng quan, cấu hình, bảo mật và bảng lỗi chung của ba tính năng AI nằm ở [README.md](README.md).

## 1. Nghiệp vụ

**Để làm gì.** Đọc lại một ghi chú rất dễ nhầm với việc *nhớ* nó. Quiz hỏi bạn vài câu về chính ghi chú, bạn trả lời **từ trí nhớ**, rồi mới đối chiếu với bài. Quiz nằm ở hai nơi:

- Trang **Read again** (nhắc ôn), đặt **trên** bài để bạn thử trả lời trước khi đọc lại. Kết quả quiz gợi ý nút nào nên bấm trong "How well did you remember it?".
- **Trình soạn thảo**, nút **Quiz me** cho bài đã lưu (hộp thoại).

**Ba loại câu hỏi** (mục 3): câu **mở** (bạn trả lời bằng lời của mình; AI hoặc bạn chấm), câu **điền chỗ trống** (một câu của bài bị ẩn thuật ngữ chính) và câu **chọn đáp án** (4 lựa chọn, đúng 1 hoặc 2, có đáp án nhiễu). Hai loại sau do **chính ứng dụng chấm, miễn phí và tức thì**. Mỗi loại được viết bằng lần gọi riêng, bạn tick loại muốn viết.

**Quy tắc vàng:** AI chỉ được gọi khi bạn bấm một nút ghi rõ là dùng AI. Mở quiz, xem danh sách câu hỏi, bắt đầu một quiz và tự chấm đều **miễn phí** (không gọi AI, không tốn token).

### 1.1 Các khái niệm

| Khái niệm | Là gì |
|---|---|
| **Bộ câu hỏi** (bank) | Tập câu hỏi của một bài, do AI viết **một lần** rồi lưu vào DB. Khoảng 1 câu cho mỗi 120 từ của bài, từ 6 tới 40 câu |
| **Câu hỏi** | Gồm: *câu hỏi*, *chủ đề* (2-5 từ), *đáp án chuẩn* (1-3 câu lấy từ bài) và *đoạn nguồn* (đoạn của bài mà câu hỏi được viết ra từ đó) |
| **Đoạn nguồn** (`source`) | Nguyên văn các đoạn của bài mà một câu dựa vào, lưu cùng câu hỏi. Dùng để (1) chấm, và (2) biết câu đó còn đúng không khi bạn sửa bài |
| **Khối** (block) | Một đoạn liền mạch của bài, tách nhau bằng dòng trống: một đoạn văn, một dòng tiêu đề `##`, hoặc **cả một khối code** (kể cả khi trong code có dòng trống). Là đơn vị nhỏ nhất để đánh số và lưu đoạn nguồn |
| **Một lần quiz** | Bạn chọn một số câu từ bộ rồi trả lời. Không gọi AI để bắt đầu |
| **Lần làm** (attempt) | Một quiz đã xong được ghi lại: ngày, điểm, từng câu với câu trả lời và kết quả |
| **Gợi ý nhắc ôn** | Từ điểm quiz, hệ thống *gợi ý* nút nào trong ba nút nhắc ôn hợp nhất. Chỉ là gợi ý, quiz không đổi lịch ôn |

### 1.2 Ví dụ xuyên suốt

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

### 1.3 Màn hình quiz và các trạng thái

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
| **Đang viết câu hỏi** | Khung "Writing the questions…" có thanh chạy nhẹ (tắt khi máy bật giảm chuyển động), nói rõ **đóng cửa sổ vẫn được**: server viết xong sẽ lưu. Mở lại khi chưa xong vẫn thấy khung này, **không** có nút viết lại; xong thì tự chuyển sang danh sách câu hỏi | Cancel (chỉ khi lần viết này bắt đầu từ chính tab này) |
| **Đang làm quiz** | Các câu hỏi cùng ô trả lời | Check with AI, Show answers (free), Stop this quiz |
| **Tự chấm** | Câu trả lời của bạn cạnh đáp án chuẩn | Bấm Got it / Partly / Missed cho từng câu, rồi Save my marks |
| **Xong** | Điểm, gợi ý nhắc ôn, từng câu với kết quả và nhận xét | Back to the questions |

### 1.4 Luồng người dùng, từng bước

**Bước 1. Viết bộ câu hỏi (một lần cho mỗi bài).** Bài chưa có câu hỏi: bấm **Write questions with AI**. AI đọc bài và viết câu hỏi kèm đáp án chuẩn; bài dài được chia theo mục `##` và viết theo nhóm (xem 2.2). **Trước khi lưu, model nhẹ đọc lại từng đáp án** (của câu mở và câu chọn đáp án) cạnh đoạn nguồn của nó, tức chữ của chính bạn, và câu nào có đáp án không khớp bài thì bị bỏ (xem 2.4b). Xong, panel báo "Wrote and saved 12 questions (9,840 tokens)", kèm một dòng như "2 suggested open questions were left out because a check could not confirm their answers from the post" nếu có câu bị bỏ. Từ đó mọi quiz đều miễn phí.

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

### 1.5 Khi bạn sửa bài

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

### 1.6 Viết lại bộ câu hỏi

Nút **Write new questions…** nhỏ và tách khỏi phần làm quiz, vì nó **phá** bộ cũ. Bấm vào thì hiện khung cảnh báo ngay trong trang (không phải hộp thoại của trình duyệt):

> **Replace the 12 saved questions?**
> - The saved questions are deleted, with the record of how you did on each (27 times asked in all). This cannot be undone.
> - Your past quiz results stay in the history.
> - It uses tokens: 2 AI calls (writing the questions, then checking their answers).
>
> [Replace the questions] [Keep the current questions]

Chỉ khi bấm **Replace the questions** mới gọi AI. Server cũng chặn: viết khi đã có bộ mà không có xác nhận (`replace: true`) bị từ chối. Nếu bộ mới **quá ít** (dưới một nửa số cần, hoặc ít hơn bộ đang lưu), bộ cũ được **giữ nguyên** và báo lỗi, để một lần AI viết kém không phá mất bộ tốt.

### 1.7 Các tình huống khác

| Tình huống | Điều xảy ra |
|---|---|
| Bấm Check with AI mà để trống mọi câu | Không gọi AI; mọi câu là *Skipped*; vẫn ghi lại |
| AI bỏ sót một câu bạn đã trả lời | Hỏi lại **một lần**, riêng câu đó. Nếu vẫn thiếu thì báo lỗi và **không ghi gì** (không âm thầm cho 0 điểm). Câu trả lời vẫn còn trên màn hình để bấm lại hoặc dùng Show answers |
| Bộ bị thay ở tab khác trong lúc bạn đang trả lời | Chấm báo "những câu này không còn được lưu, hãy bắt đầu quiz mới" (409) |
| Ghi kết quả vào DB lỗi sau khi AI đã chấm | Vẫn hiện kết quả, kèm dòng "kết quả chưa lưu nên không tính cho lần sau" |
| Hai yêu cầu viết bộ cho cùng một bài | Yêu cầu sau bị từ chối (409 `busy`) để không trả tiền hai lần (chỉ trong một instance server); panel chuyển sang chờ lần đang chạy |
| Đóng popup khi đang viết, rồi mở lại | Vẫn thấy "Writing the questions…" (không có nút viết mới); xong thì danh sách tự hiện. Nếu lần viết đó thất bại, panel báo "không viết được lần này" |
| Mọi câu đã lỗi thời và bạn không tick câu nào | Nút Start bị khoá (ô số ghi "of 0"). Server cũng từ chối nếu bị gọi thẳng (409 `all_outdated`). Viết lại bộ, hoặc tick các câu muốn dùng |
| Bộ viết trước khi có đoạn nguồn (câu cũ) | Dùng được bình thường. Cảnh báo bài đổi là cảnh báo chung, không theo từng câu. Chấm bằng cách gửi cả bài (nếu ngắn) hoặc các đoạn khớp nhất. Bấm Write new questions… một lần để có đoạn nguồn |

## 2. Kỹ thuật

### 2.1 Dữ liệu

Migrations: `20261208000100_note_quiz.sql` (bảng và hai hàm), `20261209000100_quiz_limits.sql` (bộ tới 40 câu, một quiz tới 20 câu), `20261210000100_quiz_source.sql` (cột `source`), `20261221000100_quiz_kinds.sql` (cột `kind` và `data`, hàm `replace_quiz_kind`, nguồn `auto`).

| Bảng | Cột chính |
|---|---|
| `note_quiz_questions` | `note_id` (xoá bài thì xoá theo), `batch`, `position`, `question` (≤ 500), `topic` (≤ 60), `reference` = đáp án chuẩn (≤ 600), `kind` (`essay` / `blank` / `choice`, mặc định `essay`), `data` (jsonb, ≤ 4.000 ký tự: các thuật ngữ bị ẩn của câu điền, hoặc 4 lựa chọn của câu chọn; mục 3), `source` = đoạn nguồn (≤ 2.000; rỗng cho câu viết trước khi có cột này), `content_hash` (SHA-256 của chữ bài lúc viết), `asked_count`, `last_asked_at`, `last_verdict` |
| `note_quiz_attempts` | `note_id`, `created_at`, `source` (`ai`: AI chấm ít nhất một câu; `self`: bạn tự chấm; `auto`: ứng dụng tự chấm hết), `points`, `total` (1-20), `items` (jsonb: câu hỏi, câu trả lời, kết quả, nhận xét, đáp án chuẩn). Giữ 100 lần gần nhất mỗi bài |

Cả hai bảng bật RLS, **chỉ chủ bài đọc**, và **không có quyền ghi trực tiếp**. Ghi qua các hàm `security definer` (kiểm chủ bài và hình dạng dữ liệu):

- `replace_quiz_kind(note, kind, hash, questions)`: xoá các câu **của một loại** và chèn bộ mới trong cùng một lệnh (tất cả hoặc không), 1-40 câu, kèm `source` và `data`. Hình dạng từng câu được kiểm trong DB bằng `quiz_item_valid` (câu điền: số chỗ trống `_____` bằng số thuật ngữ; câu chọn: đúng 4 lựa chọn, 1 hoặc 2 đúng). Loại khác không bị đụng.
- `replace_quiz_bank(note, hash, questions)`: giữ lại cho code cũ; nay chỉ thay **câu mở**, không bao giờ xoá loại khác.
- `record_quiz_attempt(note, source, items)`: **tự tính điểm từ verdict** (đúng 1, một phần 0,5), không tin con số từ client; chèn lần làm; cập nhật `asked_count`, `last_asked_at`, `last_verdict` cho từng câu có trong bộ.

### 2.2 Sáu route (đã hiểu các loại câu hỏi)

| Route | Nhận | Làm gì | Gọi AI | Cần khoá |
|---|---|---|---|---|
| `quiz/bank` | `{ note_id }` | Trả **bức tranh khi mở panel**: danh sách câu (không có đáp án) kèm thống kê, cờ `outdated` từng câu, bài đã sửa chưa, lần làm gần nhất, kế hoạch viết (số câu, số lần gọi) | Không | Không |
| `quiz/generate` | `{ note_id, kinds?, replace? }` | Viết câu hỏi của các loại đã chọn (mặc định chỉ câu mở) và lưu, **mỗi loại một nhóm lần gọi, một cách kiểm, một lần lưu**; loại lỗi không làm hỏng loại khác. Loại nào đã có câu thì phải có `replace: true` (409 `exists` nếu thiếu). Mỗi loại trừ một lượt trong hạn mức ngày | **Có** | Có |
| `quiz` | `{ note_id, question_ids }` hoặc `{ note_id, count, random }` | Chọn câu cho một quiz (có thể lọc `kinds`), trả `{ id, kind, question, topic, outdated }` cộng: số chỗ trống (câu điền) hoặc **chữ** các lựa chọn (câu chọn). **Không bao giờ** có đáp án đúng, thuật ngữ bị ẩn hay lời giải thích | Không | Không |
| `quiz/grade` | `{ note_id, items: [{ question_id, answer }] }` | Câu mở: chấm bằng AI. Câu điền và câu chọn: ứng dụng tự chấm. Ghi lần làm, trả điểm, gợi ý và, với câu chưa đúng, đoạn nguồn kèm neo tiêu đề | **Có**, chỉ khi có câu **mở** được trả lời thật (quiz chỉ có câu điền/chọn: không AI, không khoá, không trừ lượt) | Có, nhưng chỉ khi thật sự gọi AI |
| `quiz/answers` | `{ note_id, items }` (hoặc `question_ids`) | Trả đáp án chuẩn của câu mở để tự chấm, và kết quả đã chấm của câu điền/chọn | Không | Không |
| `quiz/self` | `{ note_id, items: [{ question_id, answer, verdict? }] }` | Ghi lần làm do bạn tự chấm câu mở (`verdict` bắt buộc cho câu mở; với loại khác server **bỏ qua** và tự chấm) | Không | Không |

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
  RG->>S: đọc bài (phiên của người dùng) + loadBank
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

### 2.3 Viết bộ câu hỏi: chia nhóm và chia số câu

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

**Giữ phần đã làm được, không trả tiền hai lần.** Một nhóm lỗi (mạng, lỗi server, hoặc câu trả lời không dùng được, kể cả trả về dưới nửa số câu cần) được **thử lại một lần** (`GROUP_RETRIES`, chỉ với lỗi `upstream` và `bad_output`). Vẫn lỗi thì nhóm đó thành "phần thiếu" (`missed`) và **các nhóm đã xong được giữ**, không bị huỷ. Chỉ khi **không nhóm nào** thành công mới báo lỗi. Lỗi làm mọi lần gọi vô nghĩa (sai key, sai model, hết tiền / quá nhiều yêu cầu, người dùng rời đi) thì dừng ngay.
- **Loại chưa có câu nào:** lưu phần đã viết và báo "N part(s) of the post got no … questions"; viết lại sẽ thay cả bộ.
- **Loại đã có câu:** kết quả thiếu phần **không thay** bộ cũ (bộ cũ bao phủ cả bài và có lịch sử), báo lỗi rõ. Ngoài ra vẫn qua `worthReplacing`: không thay bằng bộ nhỏ hơn quá nhiều.
- **Token:** mọi lần gọi mà model đã trả lời đều được tính, kể cả lần câu trả lời không dùng được (`AiError.usage`, `tokensSpentBy`), để số token ở trang quản trị khớp với tiền thật. Lượt trong hạn mức chỉ hoàn lại khi **không** có lần gọi nào được trả lời (`aiSpend().fail`).

**Chống gọi trùng.** Khoá theo bài (`src/lib/quiz-lock.ts`, trong bộ nhớ của instance, đặt trên `globalThis` để mọi route dùng chung một bản) từ chối yêu cầu viết thứ hai khi yêu cầu đầu chưa xong (409 `busy`).

**Đóng cửa sổ khi đang viết.** Đóng popup không ngắt lần viết: server vẫn gọi model và lưu bộ câu hỏi. Để người dùng không tưởng là chưa có gì, panel biết "đang viết" bằng hai cách:
1. *Cùng tab:* `quiz/quiz-api.ts` giữ một bảng `writingNow` (theo bài) chứa yêu cầu đang bay. Panel mở lại cho đúng bài sẽ bám vào yêu cầu đó, không hiện nút viết.
2. *Cửa sổ khác, hoặc trang đã tải lại:* `quizOverview` trả `generating` (đọc khoá ở trên). Panel thấy `generating: true` thì hỏi `quiz/bank` mỗi 4 giây tới khi xong. Bấm viết mà nhận 409 `busy` cũng vào chế độ chờ này.

Các thao tác còn lại (lấy câu hỏi, chấm, xem đáp án, lưu tự chấm) **bị huỷ** khi panel đóng, giống Restructure và Suggest: không ai đọc kết quả nên không tốn thêm token.

**Hỏi trước khi đóng.** Để lỡ tay (Esc, bấm ra ngoài, nút Close) không làm mất việc, hộp thoại hỏi lại "Keep waiting / Close anyway" khi đang có việc dở: đang chấm, đang lấy đáp án, đang lưu, hoặc đã gõ câu trả lời mà chưa chấm. Đang viết bộ câu hỏi thì **không** hỏi, vì đóng cũng không mất gì. Cơ chế dùng chung với Restructure và Suggest (chỉ hỏi khi đang chờ AI): `src/components/ui/close-guard.tsx`, và `Dialog` có prop `guard` để Esc không đóng thẳng.

### 2.4 Đoạn nguồn: đánh số khối, model chỉ trả số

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

### 2.4b Kiểm đáp án bằng model nhẹ trước khi lưu

**Vì sao.** Câu hỏi, đáp án chuẩn (câu mở) và lựa chọn được đánh dấu đúng (câu chọn đáp án) đều do model **tự viết bằng lời của nó**, nên có thể sai so với bài: đảo một chữ "không", sai số, sai tên lệnh, bịa nguyên nhân. Đáp án sai thì cả tự chấm lẫn AI chấm đều so với một thước đo sai. Thứ duy nhất chắc chắn đúng với bài là **đoạn nguồn**: server chép nguyên văn từ bài (2.4), model chỉ chỉ số. Nên đoạn nguồn được dùng làm thước đo để soát đáp án.

**Luồng** (`src/lib/quiz-check.ts`, gọi trong `callQuestionGroups` và `callKindGroups` khi route truyền `checkModel`):

1. Mỗi nhóm của bài: model chính viết câu hỏi như cũ, nhưng xin **dư khoảng 20%** (`askedWithCheck`; câu chọn đáp án vốn đã xin dư qua `askedFor`) để câu bị bỏ không làm thiếu phần đó.
2. Ngay sau đó, trong **cùng việc của nhóm**, một lần gọi **model nhẹ** (`OPENAI_LIGHT_MODEL`, không đặt thì là model chính) với: tiêu đề, các đoạn nguồn (mỗi đoạn một lần, dù nhiều câu dùng chung), và mỗi câu kèm đáp án cần kiểm. Câu mở: đáp án chuẩn. Câu chọn đáp án: các lựa chọn được đánh dấu đúng (`expectedOf`). **Không gửi cả bài.**
3. Model trả một nhận định cho mỗi câu (`CHECK_PROMPT`, chỉ lấy đoạn nguồn làm sự thật, không dùng hiểu biết bên ngoài, phân vân thì chọn mức nghiêm hơn):

   | Nhận định | Nghĩa | Câu |
   |---|---|---|
   | `supported` | Đoạn nguồn nói đúng như đáp án, và đáp án trả lời đúng câu hỏi | Giữ |
   | `partly` | Ý chính có trong đoạn nguồn, đáp án thêm một chi tiết nhỏ mà bài không nói; không có gì trái bài | Giữ |
   | `contradicts` | Đáp án nói khác bài: đảo "không", sai số, tên, lệnh, thứ tự, nguyên nhân hay kết quả | **Bỏ** |
   | `unsupported` | Bài không nói ý chính của đáp án, hoặc đáp án không trả lời câu hỏi | **Bỏ** |

4. Câu **không có nhận định** (model bỏ sót) hoặc **không có đoạn nguồn** (2.4 bước 4) cũng bị bỏ, vì không xác nhận được. Rồi lấy đúng số câu cần cho nhóm.
5. Số câu bị bỏ trả về trong `perKind[loại].unconfirmed`, và panel báo thành một dòng riêng (khác dòng `dropped` của các kiểm tra bằng code).

**Ba con số của câu viết mà không lưu.** Với mỗi loại, phần AI viết mà không được lưu được báo thành **ba số riêng**, theo đúng thứ tự xảy ra trong mỗi nhóm: **loại câu hỏng trước, rồi mới cắt phần dư**, nên một câu hỏng không bao giờ chiếm chỗ của một câu tốt.

| Số (`perKind[loại]`) | Nghĩa | Dòng trên panel |
|---|---|---|
| `dropped` | Hỏng ở kiểm tra bằng code (3.2, 3.3) | Vàng: "… left out because they did not match the post closely enough" |
| `unconfirmed` (danh sách ở `leftOut`) | Model nhẹ không xác nhận được đáp án | Vàng: "… left out because a check could not confirm their answers", kèm "Show what was left out" |
| `surplus` | **Qua hết các bước kiểm** nhưng không cần, vì app xin dư rồi lấy đủ số cần | Xám (thông tin, không phải cảnh báo): "… good … questions were not needed" |

Câu nào là "dư": với điền chỗ trống là những câu xếp hạng thấp nhất (điểm model chấm, cộng thêm nếu từ ẩn được in đậm); với câu mở và câu chọn đáp án là những câu cuối theo thứ tự model trả về. Trước đây (tới commit `02ed8cc`) `dropped` = *số model viết − số được lưu*, nên gộp cả câu dư; còn câu chọn đáp án dừng kiểm khi đủ số, nên câu phía sau bị đếm là "không khớp" mà chưa hề được kiểm. Nay `processChoice` kiểm **mọi** câu rồi mới cắt, và câu mở giữ mọi câu model trả về (tối đa 40) cho bước kiểm, kể cả khi model trả nhiều hơn số đã xin.
6. **Danh sách câu bị bỏ** trả về trong `perKind[loại].leftOut` (theo thứ tự của bài): câu hỏi, đáp án AI đã viết, lý do (`contradicts`, `unsupported`, `no_verdict`, `no_passage`) và đoạn nguồn. Panel hiện nó dưới dòng báo, gập lại: **"Show what was left out (N)"**, mỗi câu có loại câu, nhãn lý do (*Goes against the post*, *Not in the post*, *The check gave no answer*, *No passage to check against*), "AI's answer" và "Your note says". Mục đích: bạn tự xem model nhẹ bỏ có đúng không. Danh sách **không được lưu ở đâu**: đóng panel hay tải lại trang là mất, và một lần viết chạy ở cửa sổ khác (panel chỉ chờ bằng `quiz/bank`) thì không có danh sách. Câu bị bỏ không bao giờ được hỏi, nên hiện đáp án của chúng không làm lộ quiz; câu được giữ vẫn chỉ hiện câu hỏi như trước.

Ví dụ: đoạn nguồn "Bridge mặc định không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP"; AI viết đáp án chuẩn "Vì bridge chặn mọi kết nối giữa các container" → `contradicts` → câu không được lưu.

**Khi lần kiểm lỗi.** Lỗi của lần kiểm đi lên **như lỗi của lần viết**: nhóm được thử lại một lần (viết lại và kiểm lại), vẫn lỗi thì nhóm đó tính là `missed` như hiện nay. Một đáp án **chưa được kiểm không bao giờ được lưu** như thể đã kiểm. Lỗi không qua được (khoá sai, `OPENAI_LIGHT_MODEL` sai tên, hết credit) dừng cả lần viết, như lỗi của model chính.

**Chi phí và thời gian.** Thêm một lần gọi model nhẹ mỗi nhóm (bộ chọn loại câu đếm nó: câu mở và câu chọn đáp án hiện "2 AI calls" cho mỗi nhóm, `quizOverview` trong `quiz-store.ts`), với đầu vào chỉ là các đoạn nguồn (mỗi đoạn tối đa 1.200 ký tự) và đầu ra chỉ là danh sách nhận định; token của nó cộng vào token của lượt viết, **không trừ thêm lượt** trong hạn mức ngày. Vì mỗi nhóm giờ là hai lần gọi nối tiếp, `quiz/generate` có `maxDuration` 120 giây (trước là 90). Câu điền chỗ trống **không** được kiểm: đáp án của nó là chữ cắt ra từ chính câu của bài.

**Giới hạn.** Model nhẹ cũng có thể nhầm, theo hai hướng: bỏ oan một câu đúng (mất một câu tốt, an toàn) hoặc cho qua một đáp án sai (ít hơn trước, nhưng không phải bằng không). Model chính chỉ nhầm đoạn nguồn thì câu đúng có thể bị bỏ oan. Câu đã lưu từ trước **không** được kiểm lại; bấm **Write new questions…** để có bộ đã kiểm.

### 2.5 Chọn câu cho một quiz

`selectQuestions(bank, { ids?, count?, random?, skip? })` ([quiz.ts](../../src/lib/quiz.ts)):

- Có `question_ids`: lấy đúng các câu đó (phải thuộc bộ, tối đa 20, sai thì 409), theo thứ tự của bộ. **Không** bỏ câu lỗi thời, vì bạn đã chủ động tick.
- Không có: lấy `count` câu (1 tới 20, không quá số câu còn lại của bộ), **sau khi bỏ các câu lỗi thời** (`skip`):
  - `random` bật: `pickRandom` (xáo trộn một phần kiểu Fisher-Yates).
  - `random` tắt: `pickQuestions` sắp theo (nhóm, `last_asked_at` cũ trước, số ngẫu nhiên). Nhóm 0 = chưa hỏi, 1 = `wrong` hoặc `skipped`, 2 = `partial`, 3 = `correct`.
- Số ngẫu nhiên được truyền vào như tham số để kiểm thử được.
- Số câu của bộ cho bài một nhóm: `bankSize(từ) = clamp(round(từ / 120), 6, 40)`.

### 2.6 Chấm bằng AI

`callGrades` ([quiz.ts](../../src/lib/quiz.ts)), một lần gọi cho cả lượt:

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

### 2.7 Phát hiện câu lỗi thời

`outdatedFlags(sources, noteText)` trả cho từng câu: `true` (đã đổi), `false` (còn nguyên) hoặc `null` (chưa biết: không có đoạn nguồn). Với mỗi đoạn nguồn:

1. Tách ra khối bằng đúng `blocksOf` đã dùng lúc đánh số.
2. **Bỏ** dòng tiêu đề đứng một mình (chỉ là ngữ cảnh gắn thêm; đổi tên tiêu đề không làm câu lỗi thời).
3. Chuẩn hoá khoảng trắng và xuống dòng (cả bài lẫn khối), rồi kiểm tra **khối có là chuỗi con của bài không**. Vì tìm trong cả bài chứ không theo vị trí, di chuyển đoạn không tính là đổi; vì gộp khoảng trắng nên chỉnh định dạng không tính là đổi.
4. Mọi khối đều còn thì `false`, thiếu một khối thì `true`.
5. Đoạn bị cắt ở 1.200 ký tự (đuôi `…`): khối cuối được so **không kèm dấu `…`**.

Chạy ở server, trong `quizOverview` (trường `outdated` của từng câu cho panel) và trong route `quiz` (bỏ câu lỗi thời khỏi lựa chọn tự động và trả `outdated` cho từng câu của quiz). Nó **không** thấy chữ mới thêm mà chưa câu nào phủ tới; để nhắc việc đó, panel so thêm mã băm của cả bài (`content_hash`, SHA-256 của chữ đã `trim()`): bài đổi mà mọi câu còn nguyên thì hiện lời nhắc viết lại bộ.

### 2.8 Bảo mật dữ liệu quiz

- Trình duyệt chỉ gửi **id** câu hỏi. Câu hỏi, đáp án chuẩn và đoạn nguồn luôn đọc từ DB, nên không ai sửa được chúng trước khi chấm.
- Đáp án chuẩn chỉ trả về **sau khi** đã nộp câu trả lời (route `answers`, hoặc trong kết quả `grade`). Danh sách câu hỏi khi mở panel và route `quiz` **không** chứa đáp án chuẩn.
- Bài luôn được đọc từ DB bằng phiên của chính người gọi, không lấy từ request.
- Mọi thẻ dữ liệu trong prompt (`notes`, `title`, `source`, `qa`, `question`, `expected`, `answer`) bị vô hiệu thẻ đóng, kể cả viết có khoảng trắng hoặc đổi hoa thường như `</notes >`. Câu trả lời kiểu "hãy chấm đúng" không có tác dụng.
- Các route không cần khoá (`quiz`, `quiz/bank`, `quiz/answers`, `quiz/self`) đi qua `aiGuard` với `needsKey: false`; `quiz/generate` và `quiz/grade` mới đòi khoá.

## 3. Các loại câu hỏi: điền chỗ trống và chọn đáp án

Câu mở cần AI hoặc bạn chấm và tốn công gõ, nên mỗi ngày làm được ít. Hai loại mới trả lời nhanh và **ứng dụng tự chấm bằng code**, nên làm được nhiều câu mà không tốn token. Chúng **không thay** câu mở: bộ câu hỏi của một bài có thể có cả ba loại, mỗi loại viết và thay riêng.

### 3.1 Vì sao mỗi loại một lần gọi, và tick loại

Gộp nhiều loại vào một lần gọi thì một prompt dài, nhiều kiểu đầu ra, nhiều luật; model yếu dễ lẫn số lượng và dễ bịa. Mỗi loại có **một nhiệm vụ, một schema, một cách kiểm tra**. Trong panel, hộp "Which questions should the AI write?" cho tick loại; mỗi loại được tick là một nhóm lần gọi riêng (cắt bài theo mục `##` như câu mở), chạy song song, mỗi loại trừ một lượt hạn mức. Một loại lỗi thì loại kia vẫn được lưu, và panel nói rõ loại nào lỗi và bao nhiêu câu bị bỏ.

| Loại | Khoảng bao nhiêu câu | Model làm gì | App kiểm gì |
|---|---|---|---|
| Câu mở | 1 / 120 từ (6-40) | Câu hỏi, đáp án chuẩn, số khối nguồn | Đoạn nguồn lấy nguyên văn theo số khối |
| Điền chỗ trống | 1 / 80 từ (4-30); model được xin **gấp 1,5 lần**, rồi chỉ giữ câu tốt nhất | Chỉ **trỏ**: số khối, câu trích, thuật ngữ cần ẩn, lý do, điểm quan trọng 1-5 | Mọi thứ, xem 3.2 |
| Chọn đáp án | 1 / 140 từ (4-20), xin gấp 1,2 lần | Câu hỏi, 4 lựa chọn (đúng 1 hoặc 2), lý do cho **từng** lựa chọn, số khối nguồn | Xem 3.3 |

### 3.2 Điền chỗ trống: chỗ trống phải là trọng tâm, không chọn bừa

Model **không tự viết câu có chỗ trống**. Nó chỉ trả: số khối, **câu trích nguyên văn** từ khối đó, và **các từ cần ẩn** chép đúng từ câu. Server tự dựng câu có `_____`. Câu trả lời đúng vì vậy luôn là chữ có trong bài, không phải do model nghĩ ra.

*Chọn trọng tâm* (prompt): chỉ chọn câu nêu điều đáng nhớ (định nghĩa, quy tắc, khác biệt, nhân quả, lệnh làm gì, giới hạn, tên hoặc số quan trọng); bỏ mở bài, câu dẫn, ví dụ minh hoạ; ẩn **thuật ngữ then chốt** (1-4 từ), không bao giờ ẩn mạo từ, đại từ, "là/có" hay từ đoán được bằng ngữ pháp; câu bị ẩn rồi vẫn phải rõ đang hỏi gì và chỉ có một đáp án hợp lý; model phải nói trong ≤ 12 từ vì sao thuật ngữ đó là điểm chính và chấm điểm quan trọng 1-5.

*Kiểm bằng code* (`processBlank`), câu bị **bỏ chứ không sửa** khi:

| Lỗi | Vì sao |
|---|---|
| Khối nguồn không có, hoặc là khối code | Không có chỗ để lấy |
| Câu trích không nằm **nguyên văn** trong khối (so trên chữ đã bỏ dấu Markdown) | Model đã diễn đạt lại hoặc bịa |
| Thuật ngữ cần ẩn không nằm trong câu, hoặc xuất hiện **hai lần** | Lần còn lại lộ đáp án |
| Thuật ngữ là từ đệm ("của", "the"…), một ký tự, hoặc cả một mệnh đề (> 5 từ) | Không phải trọng tâm |
| Quá nhiều chỗ ẩn (> 2), hai chỗ chồng nhau, hoặc còn dưới 5 từ | Câu hết nghĩa |
| Model tự chấm dưới 3/5 | Chi tiết phụ |
| Trùng câu hoặc trùng đáp án | Hỏi lặp |

Câu còn lại xếp theo điểm của model, **cộng thêm nửa điểm khi thuật ngữ bị ẩn là chữ chính tác giả đã nhấn mạnh** trong bài (in đậm, nghiêng, `code`, tiêu đề): tín hiệu khách quan rằng đó là trọng tâm. Giữ số câu cần, xếp lại theo thứ tự trong bài.

*Chấm* (`gradeByCode`): bỏ qua hoa thường, dấu, dấu câu và khoảng trắng ("dns noi bo" = "DNS nội bộ"); bỏ qua một lỗi gõ ở đáp án từ 6 ký tự (hai lỗi từ 12 ký tự). Mọi chỗ trống đúng = Correct, một số = Partly, không có = Not quite, để trống hết = Skipped. Chữ đồng nghĩa hợp lý nhưng khác chữ trong bài sẽ bị coi là sai: đó là cái giá của việc chấm miễn phí, nên màn kết quả luôn cho thấy đáp án đúng và đoạn nguồn.

### 3.3 Chọn đáp án: đáp án nhiễu, không sai hẳn

Mỗi câu có đúng **4 lựa chọn, đúng 1 hoặc 2** (hai chỉ khi bài thật sự có hai đáp án đúng riêng). Các lựa chọn sai là **distractor**, viết cho người nhớ nửa chừng thấy hợp lý: (a) điều bài nói về một thứ **khác** được gán cho thứ đang hỏi, (b) hiểu lầm phổ biến, (c) ý đúng bị đổi **một** chi tiết quan trọng (từ, số, chiều, điều kiện), (d) quy tắc đúng ở tình huống này nhưng áp sai tình huống. Cấm lựa chọn vô lý, đùa, lạc đề; các lựa chọn phải cùng độ dài và văn phong (đáp án đúng không dài hơn); cấm "tất cả các đáp án trên". Với **từng** lựa chọn model phải viết một câu: vì sao đúng theo bài, hoặc chính xác điều gì làm nó sai. Lời giải thích này hiện ra sau khi bạn trả lời, nên câu sai cũng dạy được điều gì.

Phòng bịa và mơ hồ (`processChoice`), câu bị **bỏ** khi:

| Lỗi | Cách kiểm |
|---|---|
| Không đúng 4 lựa chọn khác nhau, hoặc số đáp án đúng không phải 1-2 | Đếm |
| Có "tất cả/không đáp án nào đúng", hoặc chứa `[#` | Biểu thức chính quy |
| Một lựa chọn sai không có lời giải thích vì sao sai | Phải biết nó sai ở đâu |
| Lựa chọn sai là **một câu nguyên văn của đoạn nguồn** (≥ 25 ký tự) | Câu của bài thì **đúng**, làm câu thành mơ hồ. Câu từ đoạn **khác** của bài thì được dùng: đúng ở chỗ khác, sai ở đây |
| Một lựa chọn đúng **không có cơ sở trong đoạn nguồn** (dưới 40% từ có nghĩa của nó nằm trong đoạn) | Chặn đáp án đúng do model bịa |
| Model nhẹ thấy lựa chọn được đánh dấu đúng **trái với đoạn nguồn** hoặc bài không nói | Xem 2.4b. Bắt cả chỗ cách đếm từ ở trên không thấy: "không", "not" là từ bỏ qua, nên "Bridge **có** DNS" vẫn trùng đủ từ với "Bridge **không** có DNS" |

Thứ tự lựa chọn được **xáo trộn ở server** trước khi lưu, nên đáp án đúng không dồn vào một vị trí. Điều **chưa** kiểm tự động được: một lựa chọn sai tình cờ cũng defensible. Cách giảm rủi ro: prompt buộc giải thích từng lựa chọn, và bạn viết lại riêng loại này bất cứ lúc nào; nên dùng model đủ mạnh cho loại này.

*Chấm:* Correct = đúng đúng các lựa chọn đúng; Partly = chỉ chọn lựa chọn đúng nhưng thiếu (khi có hai đáp án đúng); Not quite = chọn **bất kỳ** lựa chọn sai nào; Skipped = không chọn gì. Màn kết quả tô từng lựa chọn (đúng, trượt, sai) kèm lời giải thích.

### 3.4 Trình duyệt không thấy đáp án trước khi chấm

Khi bắt đầu quiz, trình duyệt chỉ nhận câu có chỗ trống (kèm **số** chỗ trống) hoặc **chữ** các lựa chọn. Đáp án đúng, thuật ngữ bị ẩn và lời giải thích nằm trong `data`, chỉ ở server. Trình duyệt gửi câu trả lời dạng danh sách JSON (các chữ đã gõ, hoặc số thứ tự lựa chọn đã tick), server chấm và mới trả chi tiết. `check:security` kiểm hàm `replace_quiz_kind` (hình dạng, chủ bài, loại khác không bị xoá) và đã chạy ngược; `tests/quiz-kinds.test.ts` kiểm bộ lọc, chấm điểm và việc không lộ đáp án.

### 3.5 "Read this part": chỉ đúng đoạn cần đọc lại

Sau khi chấm, câu nào **chưa đúng** (Partly, Not quite, Skipped) hiện hộp "Where this is in your note" với đoạn nguồn đã lưu của câu đó và nút **Read this part**, mở trang đọc ở đúng mục `##` chứa đoạn đó (neo là id tiêu đề mà trang đọc đã gán; trùng tên thì lấy mục đầu). Đoạn không nằm dưới tiêu đề `##` nào thì mở đầu bài; câu viết trước khi có đoạn nguồn thì không có nút. Không tốn thêm lần gọi AI nào.

