# Nhật ký phiên bản (Changelog)

## v0.4.2 — Thử nghiệm · Hiện tại (2027-01-01)

### Tiếng Việt
- **Đại tu giao diện Sổ tay Ghi chú & Bảng tính (`Times New Roman`):** Gom các mục **01–05** (*Giống nhãn, Lịch chăm sóc, Bệnh cây nhãn, Sổ vườn cá nhân, Soạn thảo Ghi chú Word `.doc`*) vào nhóm **Ghi chú**, tách riêng **Bảng tính (Excel `.xlsx`/`.csv`)** thành mục độc lập trên menu chính và thanh truy cập nhanh di động; đồng bộ dùng phông chữ **Times New Roman** trên toàn bộ Ghi chú, Sổ vườn, Soạn thảo Word và Bảng tính để không bị lỗi chữ khi xuất sang nền tảng khác.
- **Hợp nhất mục `03. Bệnh cây nhãn` với Trợ lý AI tìm kiếm kiểu Google:** Nâng cấp mục `03` thành cẩm nang 5 nhóm bệnh & sâu hại thường gặp trên cây nhãn, gắn **Trợ lý AI hỗ trợ ngay bên trong mục** (gỡ bỏ nút tròn nổi và không tách trang AI riêng để khỏi che màn hình), hỗ trợ ô tìm kiếm kiểu Google, **Tổng quan AI** kèm thẻ nguồn bấm mở an toàn khi có mạng (ưu tiên kiến thức cây nhãn và mở rộng mọi chủ đề khi trực tuyến), cùng ngăn kéo **Lịch sử** trượt gọn khi cần.
- **Thuật toán phân tích dữ liệu & Tip khi đang trả lời:** Bổ sung cụm thuật toán phân tích dữ liệu Sổ vườn & Bảng tính (thống kê tóm tắt, phát hiện điểm bất thường bằng IQR, xếp hạng, phân cụm và dự báo xu hướng) đồng bộ cho Trợ lý AI; thêm dòng **Tip** ngắn hữu ích luân phiên hiển thị trong lúc AI xử lý câu trả lời; mở rộng bộ kiểm thử lên **75 bài tự động**.

### English
- **Field Journal Notes & Spreadsheets UI overhaul (`Times New Roman`):** Consolidated sections **01–05** (*Cultivars, Care Calendar, Longan Diseases, Personal Orchard Logbook, Word `.doc` Notes Editor*) under **Notes**, separated **Spreadsheets (`.xlsx`/`.csv`)** into its own top-level navigation section and mobile quick action, and standardized **Times New Roman** across Notes, Logbook, Word exports, and Spreadsheets for cross-platform font fidelity.
- **Merged `03. Longan Diseases` with embedded Google-style AI helper:** Expanded Chapter `03` into a 5-disease/pest field guide with an **on-demand docked AI helper panel** directly inside the chapter (removing the floating circular overlay and standalone AI page), featuring a Google-style search bar, **AI Overview**, clickable safe search result cards (prioritizing longan care while answering broader online topics), and an optional slide-over chat history drawer.
- **Analytics algorithms & answering Tips:** Added orchard/spreadsheet analytics algorithms (descriptive stats, IQR outlier detection, ranking, clustering, and trend forecasting) synced with the AI helper, rotating practical **Tip** prompts while answers stream, and expanded the automated test suite to **75 tests**.

---

## v0.4.1 — Thử nghiệm (2026-12-28)

### Tiếng Việt
- **Thu gọn kho hỏi đáp thành Tổ hợp câu hỏi:** Ẩn toàn bộ nhãn số lớn, thay thế thống nhất bằng **Tổ hợp câu hỏi** gọn nhẹ trên thanh bên, thanh điều hướng, bảng hỏi đáp offline và dòng trạng thái mất mạng.
- **Báo lỗi & đánh giá ẩn danh đơn giản (không cần đăng nhập):** Người dùng có thể gửi góp ý/báo lỗi nhanh chỉ với loại phản hồi, sao đánh giá và nội dung (tối đa 600 ký tự) mà không cần đăng nhập hay thu thập email; hộp thư nhận riêng tư trong **Dev Mode** được bảo vệ bởi `/admins/{uid}` trong `firestore.rules`, hỗ trợ cập nhật trạng thái, ghi chú an toàn và xuất CSV chống công thức.
- **Đưa Tự luyện hỏi đáp & quy trình 3 bước vào Dev Mode:** Chuyển công cụ Tự luyện hỏi đáp (Self-Play Q&A) và công cụ nạp ảnh 3 bước (`Giống -> Tình trạng -> Vị trí`) vào **Dev Mode**, bổ sung tạo liên kết thử nghiệm **Dev / Chia sẻ** và nút đặt lại mật khẩu beta ở môi trường thử nghiệm.
- **Cầu nối Google AI bật/tắt thủ công & dòng trạng thái cập nhật:** Cho phép bật/tắt cầu nối Google AI (kèm Google Search & URL Context với nguồn bấm xem trực tiếp) và hiển thị dòng trạng thái cập nhật phiên bản mới ngay đầu giao diện.

### English
- **Simplified offline Q&A to Question Combos:** Removed large-number branding across navigation, chat welcome screen, offline banner, and the Q&A drawer in favor of concise **Question Combos**.
- **Simplified Anonymous Bug Reports & Ratings (no login):** Users can submit quick bug reports or ratings with category, star score, and message (up to 600 chars) without signing in or exposing any email; the private receiver inbox in **Dev Mode** is guarded by `/admins/{uid}` in `firestore.rules` with status updates, sanitized notes, and formula-safe CSV export.
- **Self-Play Q&A & 3-step photo prep inside Dev Mode:** Moved Self-Play Q&A Training and the 3-step dataset flow into **Dev Mode**, plus quick **Dev / Share** link generation and non-production beta passcode reset.
- **Manual Google AI bridge & release status strip:** Added manual toggle for Google Search & URL Context with clickable citations, alongside a dismissible update status strip on the main screen.

---

## v0.4.0 — Thử nghiệm (2026-12-27)

### Tiếng Việt
- **Hợp nhất sang 1 AI cục bộ trên trình duyệt:** Thay thế cả 2 luồng AI máy chủ cũ bằng 1 lõi cục bộ hợp nhất (không cần khóa API đám mây trên máy chủ, `$0`), kết hợp chỉ mục đảo song ngữ `VI | EN` tra cứu tức thì trên 6 tài liệu chuẩn, 10.000 câu hỏi gốc và tổ hợp câu hỏi tích hợp.
- **Rào chắn an toàn hóa chất chạy đầu tiên:** Chặn sớm mọi câu hỏi kê liều/pha thuốc bảo vệ thực vật trước khi sinh câu trả lời và luôn hướng dẫn liên hệ cán bộ khuyến nông địa phương.
- **Minh bạch nguồn 6 ảnh minh họa chổi rồng:** Làm rõ chú thích đây là ảnh minh họa tạm từ loài cây khác, không dùng để huấn luyện mô hình chính thức.

### English
- **Unified local browser AI engine:** Replaced both previous server AIs with 1 unified on-device engine (`0` server AI keys required, `$0`), backed by a fast `VI | EN` inverted index over 6 verified guides, 10,000 base Q&As, and question combos.
- **Chemical safety guardrail first:** Intercepts pesticide dosage or mixing requests before response generation and directs users to local agricultural extension staff.
- **Clearer sample photo attribution:** Clarified that the 6 witches' broom illustrations are temporary cross-species placeholders excluded from official training.

---

## v0.3.0 — Thử nghiệm (2026-12-24 · cập nhật 2026-12-27)

### Tiếng Việt
- **Cập nhật 2026-12-27 — Chế độ 2 AI ($0 tùy chọn), nguồn tham khảo, thời tiết vùng & 4 quyền:**
  - Bổ sung chế độ **2 AI phối hợp** (`Ảnh → AI 1 MobileNetV2 JSON → AI 2 giải thích ngắn` qua `POST /api/explain`), chọn nhanh 3 chế độ AI & **Đối chiếu 2 AI** ngay trong chat, hỗ trợ **AI ngoài chuẩn OpenAI (OpenRouter `$0`)** qua `AI_PROVIDER=openai_compat` / `AI_PREFER_EXTERNAL` và **lệnh web an toàn** (`[[CMD:{...}]]` theo danh sách cho phép).
  - Thêm nút **Nguồn** theo từng đoạn chat (6 tài liệu kiểm duyệt offline từ SOFRI, Cục BVTV / Khuyến nông Quốc gia, VAAS, *Dimocarpus longan*), **thời tiết vùng Open-Meteo (CC BY 4.0, không khóa API)** qua `GET /api/weather` (chọn tỉnh thủ công hoặc làm tròn tọa độ về tâm vùng ngay trên thiết bị, hủy GPS gốc), hộp thoại **4 quyền đồng nhất** (`Vị trí · Mic · Ảnh · Camera`) và **trích dẫn kiểm chứng** bấm xem trích đoạn ngay trong ứng dụng.
  - Chuyển mặc định Gemini sang `gemini-3.5-flash-lite` (dự phòng `gemini-helium`), minh bạch **10.000 câu gốc** vs **1.000.000 tổ hợp sinh theo mẫu**, và nâng tổng số bài kiểm tra tự động lên **28 bài** (`scripts/test-two-ai.ts`, `scripts/test-references.ts`).
- **Đại tu giao diện một trang kiểu Zalo (3 cột thu gọn linh hoạt):** Hợp nhất luồng Sàng lọc & Trò chuyện vào một không gian duy nhất với thanh điều hướng dọc có nhãn gọn (`Chat`, `1M câu`, `DEV`), thanh lịch sử cuộc trò chuyện có thể thu gọn/mở rộng mượt mà (lưu tùy chọn cục bộ), và thanh công cụ chat tinh gọn (**Nguồn**, **Camera**, **Ảnh từ tệp**, **Micro**).
- **10.000 câu hỏi gốc + ma trận sinh biến thể 1.000.000 tổ hợp song ngữ offline:** Nâng cấp kho hỏi đáp với ma trận **1.000.000 tổ hợp** siêu nhẹ chạy trực tiếp trên trình duyệt (lọc theo 6 chiều, nút **Câu khó ngẫu nhiên**, bộ suy luận câu hỏi khó/giả định/so sánh/an toàn thuốc và từ chối trung thực khi ngoài phạm vi), kết hợp tab **10.000 câu gốc** và tích hợp thẳng vào `/api/chat` lẫn chế độ offline/429.
- **Tự động nhận diện ngôn ngữ thiết bị:** Tự chọn **Tiếng Việt** khi máy để `vi*`, **English** khi máy để `en*`, và tự chuyển mặc định sang **English** với các ngôn ngữ chưa hỗ trợ (nút chuyển thủ công `VI | EN` vẫn được ưu tiên).
- **Hợp nhất Huấn luyện & STEM vào Dev Mode:** Gỡ bỏ nút STEM/Training rời khỏi giao diện người dùng thường, gộp thành trung tâm 5 tab trong Dev Mode (6 giống nhãn ẩn danh `HC`, `DP`, `CV`, `MT`, `SN`, `T1`, không chứa tên cá nhân), tự động lưu ảnh thật từ chat vào kho huấn luyện cục bộ **IndexedDB** (chống trùng bằng SHA-256), nạp dữ liệu hàng loạt (ZIP/thư mục/nhiều ảnh), huấn luyện CNN cục bộ (TF.js) và bảng tự kiểm tra ma trận nhầm lẫn.
- **Làm rõ chế độ chia sẻ ẩn danh:** Đổi tên công tắc thành **Đóng góp mẫu ẩn danh** kèm nút **`!`** giải thích trực quan sự khác biệt giữa dữ liệu đám mây chỉ-ghi (không kèm tên/vị trí) và kho lưu cục bộ trên máy bạn.

### English
- **2026-12-27 update — 2-AI mode ($0 option), curated references, regional weather & 4 permissions:**
  - Added **2-AI pipeline** (`Image → AI 1 MobileNetV2 JSON → AI 2 concise explanation` via `POST /api/explain`), 3-mode selector & side-by-side **Compare 2 AI** in chat, **OpenAI-compatible external AI (OpenRouter `$0`)** via `AI_PROVIDER=openai_compat` / `AI_PREFER_EXTERNAL`, and allowlisted **safe web commands** (`[[CMD:{...}]]`).
  - Added per-chat **Sources** sheet (6 curated offline documents from SOFRI, Plant Protection Dept / National Extension, VAAS, *Dimocarpus longan*), privacy-safe keyless **Open-Meteo (CC BY 4.0)** regional weather (`GET /api/weather`, manual province picker or immediate on-device centroid snapping with raw GPS discarded), unified **4-permission flow** (`Location · Mic · Photos · Camera`), and clickable inline **citations** with an in-app excerpt modal.
  - Set Gemini default to `gemini-3.5-flash-lite` (`gemini-helium` fallback), clarified **10,000 base Q&As** vs **1,000,000 template combinations**, and expanded automated verification to **28 tests** (`scripts/test-two-ai.ts`, `scripts/test-references.ts`).
- **Major single-page Zalo-style UI overhaul:** Unified screening and chat into a 3-column responsive layout with a micro-labeled side rail (`Chat`, `1M Q&A`, `DEV`), smoothly collapsible conversation sidebar (persisted locally), and a focused chat composer (**Sources**, **Camera**, **File**, **Mic**).
- **10,000 curated base Q&As + 1,000,000-combination offline template engine:** Added an instant, lightweight `10^6` matrix with 6-dimension filters, **Random hard Q**, multi-factor reasoning for tricky/what-if/comparison questions, strict chemical-dose guardrails, honest out-of-scope redirects, and live `/api/chat` + offline/429 integration while preserving all 10,000 base Q&As in a second tab.
- **Automatic device language detection:** Selects Vietnamese for `vi*`, English for `en*`, and defaults unsupported device locales to English while respecting manual `VI | EN` overrides.
- **Unified Dev Mode Training & STEM Hub:** Removed standalone STEM/Training controls from standard user UI and merged them into a 5-tab Dev Mode workbench covering 6 anonymized longan varieties (`HC`, `DP`, `CV`, `MT`, `SN`, `T1`), automatic SHA-256 deduplicated local saving of real chat photos (`IndexedDB`), bulk ZIP/folder/multi-image upload, local TF.js CNN training, and a confusion-matrix error review loop.
- **Clearer anonymous contribution UX:** Renamed the switch to **Contribute samples (anon)** with an inline **`!`** info modal explaining write-only cloud fields vs. local device storage.

## v0.2.2 — Thử nghiệm (2026-12-23)

### Tiếng Việt
- **Phiên bản thử nghiệm ngay trước đợt đại tu giao diện `v0.3.0` (nâng từ `v0.2.1`):**
  - Ẩn danh hóa hoàn toàn bảng theo dõi STEM sang 6 giống nhãn (`HC`, `DP`, `CV`, `MT`, `SN`, `T1`, mục tiêu 600 ảnh) và loại bỏ tên cá nhân khỏi mã nguồn/báo cáo.
  - Bổ sung nền tảng kho câu hỏi chia nhỏ **10.000 câu song ngữ** (`public/data/faq_10000/` gồm 10 tệp chủ đề × 1.000 câu) để tải nhanh trên 4G và dùng offline.
  - Hoàn thiện công cụ kiểm định cục bộ, nạp dữ liệu hàng loạt và khung đánh giá ảnh STEM trước khi hợp nhất hoàn toàn vào giao diện mới của `v0.3.0`.

### English
- **Experimental pre-UI-overhaul release preceding `v0.3.0` (succeeding `v0.2.1`):**
  - Anonymized STEM tracking to 6 longan variety codes (`HC`, `DP`, `CV`, `MT`, `SN`, `T1`, 600-photo target) with zero personal names.
  - Introduced the sharded **10,000 bilingual Q&A bank** (`public/data/faq_10000/`, 10 topic shards × 1,000 entries) for fast mobile loading and offline caching.
  - Built out bulk dataset ingestion and STEM cross-checking foundations ahead of the full `v0.3.0` layout consolidation.

## v0.2.1 — Thử nghiệm (2026-12-21)

### Tiếng Việt
- **Chế độ nhà phát triển (Dev Mode) xác thực máy chủ:** Tách biệt hoàn toàn công cụ kỹ thuật bằng thao tác nhấn 7 lần vào logo Nhãn Xanh kèm mật khẩu qua biến `DEV_MODE_PASSCODE` phía máy chủ (không lưu cứng mật khẩu ở trình duyệt).
- **Thư viện ảnh tester offline (IndexedDB) & bộ mô phỏng 15+3:** Chuyển toàn bộ công cụ kiểm thử vào Dev Mode để giữ màn hình Sàng lọc của người dùng gọn gàng (chỉ giữ 2 ảnh mẫu nhỏ). Tester có thể nạp hàng loạt nhiều ảnh cùng lúc, tự gợi ý nhãn theo tên tệp STEM, đổi nhãn/nhóm `Mẫu / Thử`, lọc nhanh, xóa và chạy **Thử ngay** không đẩy ảnh thử lên Firestore.
- **Đồng bộ Chụp ảnh ↔ Trò chuyện:** Chụp ảnh ở Sàng lọc kết hợp tới 12 tin nhắn gần nhất bên Trò chuyện vào độ giống (%), giữ nguyên màn hình Sàng lọc kèm số tin chưa đọc trên nút Trò chuyện, và tự gửi bản phân tích chi tiết 3 phần sang Trò chuyện.
- **Thích ứng màn hình gập & đa trình duyệt:** Tối ưu cho màn hình phụ hẹp Samsung Fold 1 (280–320 px), màn hình trong 2 cột, chế độ ngang siêu thấp, các nhân Chromium/Gecko/WebKit và chặn lỗi WebSocket thừa của Vite khi chạy xem trước đám mây.
- **Hồ sơ Zenius National Championship 2026–2027 (Bảng A · THPT · Vòng Loại):** Bổ sung `docs/znc_2027_ho_so_vong_loai.md` và `docs/znc_2027_khai_bao_ho_tro.md` (sơ đồ AI, phân tích hạn chế/sai lệch và ghi công đủ 18 ảnh Wikimedia Commons).

### English
- **Server-verified Developer Mode:** Gated all diagnostics and testing tools behind 7 taps on the Nhãn Xanh logo and a server-side `DEV_MODE_PASSCODE`.
- **Offline Tester Image Library (IndexedDB) & 15+3 simulation set:** Moved test tools strictly inside Dev Mode so growers see only 2 clean sample cards. Supports batch upload, STEM filename auto-labeling, relabeling, `Ref / Test` split toggling, filtering, deletion, and direct screening without Firestore pollution.
- **Camera ↔ Chat dual-sync:** Blends up to 12 recent chat messages into Screening `%` scores, stays on Screen with an unread badge on Chat, and posts a 3-part detailed analysis to Chat.
- **Foldable & cross-engine polish:** Added Samsung Fold 1 cover/unfolded layouts, ultra-short landscape header tabs, Chromium/Gecko/WebKit fixes, and clean dev WebSocket suppression behind Cloud Run preview proxy.
- **ZNC 2026–2027 Round 1 docs:** Added Table A High School project dossier and AI support / 18-photo Wikimedia attribution records.

## v0.2.0 — Thử nghiệm (2026-12-21)

### Tiếng Việt
- **Phân tích ảnh & trợ lý song ngữ Việt – Anh:** Hoàn thiện chuyển đổi **VI | EN** đồng bộ trên giao diện, phân tích ảnh máy chủ & MobileNetV2, tin nhắn trò chuyện, nhận diện giọng nói micro và hộp xin quyền camera/micro/ảnh.
- **Thanh trò chuyện gọn kiểu Zalo:** Tích hợp chụp/chọn ảnh lá nhãn ngay trong khung chat, nút micro và nút gửi thông minh.
- **Ngân hàng 3.000 câu hỏi (0đ · Offline):** Tạo sẵn 3.000 câu hỏi – trả lời song ngữ (300 câu × 10 chủ đề), tìm kiếm không dấu, chèn nhanh vào chat, mở thẳng qua `/?tab=chat&faq=1`, xuất file **CSV (Excel UTF-8)** và **JSON**, đồng thời tự gợi ý câu trả lời gần nhất khi AI miễn phí tạm chạm hạn mức.
- **Kéo dài bộ nhớ trò chuyện:** Tăng từ 10 lên **24 tin nhắn gần nhất** và tự lưu lịch sử chat trên thiết bị (có nút **Cuộc mới**).
- **Ảnh mẫu thật có nguồn gốc rõ ràng:** Gỡ toàn bộ ảnh vẽ AI, chỉ giữ ảnh thật từ Wikimedia Commons (CC BY-SA 3.0 & CC0) và ô mở camera thực tế cho lá nghi chổi rồng.
- **Sẵn sàng mã nguồn mở đa hạ tầng & PWA:** Bổ sung `Dockerfile`, `.dockerignore`, `/api/health`, giấy phép `MIT`, `CONTRIBUTING.md`, cài đặt **PWA** (`vite-plugin-pwa`, bộ biểu tượng lá nhãn riêng cho Android/iOS) và thanh báo mất mạng.
- **Chuẩn hóa tiếng Việt:** Rà soát toàn bộ dự án để thống nhất dùng **khuyến** / **khuyến nghị** / **khuyến nông** chuẩn xác.
- **Tài liệu v0.2:** Viết lại `README.md` tách rõ phần giới thiệu cho người xem, hướng dẫn cho nhà phát triển và đầy đủ bản tiếng Anh tương ứng.

### English
- Full bilingual **VI | EN** parity across UI, server/local AI screening, chat streaming, voice dictation, and permission prompts.
- Compact Zalo-style chat composer with inline leaf camera/gallery scanning.
- **3,000 bilingual offline Q&A library** (10 topics × 300 entries) with diacritic-insensitive search, `/?tab=chat&faq=1` deep link, CSV/JSON export, and 429 rate-limit fallback.
- Extended chat memory (**24 recent messages**) with safe local history persistence and **New chat** reset.
- Replaced AI sample images with attributed real Wikimedia Commons photos plus a real camera slot.
- Added open-source deployment pack (`Dockerfile`, `.dockerignore`, `GET /api/health`, `LICENSE`, `CONTRIBUTING.md`) and offline-capable **PWA** install flow.
- Standardized Vietnamese agricultural terminology (`khuyến` / `khuyến nghị` / `khuyến nông`).
- Restructured `README.md` into separate Vietnamese user, Vietnamese developer, English user, and English developer sections for **v0.2.0**.

## v0.1.0 — Thử nghiệm (Các bản trước 0.2)

### Tiếng Việt
- **Phiên bản nền đầu tiên (gom toàn bộ các bản thử nghiệm trước `0.2.0`):**
  - Giao diện **Sàng lọc** & **Trò chuyện** tiếng Việt cơ bản cho điện thoại/máy tính bảng.
  - Phân loại ảnh lá nhãn 3 lớp (`choi_rong`, `healthy`, `khong_phai_la_nhan`) qua máy chủ trung gian `server.ts` để giữ bí mật khóa API.
  - Cơ chế **4 câu hỏi xác nhận triệu chứng** khi độ tin cậy thấp hơn ngưỡng, hỗ trợ quy chuẩn tên tệp STEM và tùy chọn nạp mô hình **MobileNetV2 (TF.js)** cục bộ.
  - Kết nối **Firebase Firestore** chỉ-ghi (`screening_submissions`) với công tắc đồng ý gửi mẫu ẩn danh rõ ràng (không thu thập thông tin cá nhân).

### English
- **Initial baseline (grouping all pre-`0.2.0` builds):**
  - Core Vietnamese **Screen** and **Chat** mobile-friendly interface.
  - 3-class longan leaf screening (`choi_rong`, `healthy`, `khong_phai_la_nhan`) via server-side proxy `server.ts` keeping API keys private.
  - **4 symptom confirmation questions** for low-confidence scans, STEM filename parsing, and optional local **MobileNetV2 (TF.js)** loading.
  - Write-only **Firebase Firestore** anonymous sample contribution (`screening_submissions`) guarded by an explicit consent switch and no PII.