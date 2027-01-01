# Nhãn Xanh — Bản thử nghiệm (`v0.4.1`)

Đây là một **dự án tập sự** mã nguồn mở (**MIT**) dùng để **hỗ trợ tham khảo ban đầu một số dấu hiệu trên cây nhãn** (*Dimocarpus longan*), song ngữ **Việt – Anh (`VI | EN`)**, không cần đăng nhập.

Dự án vẫn còn nhiều thiếu sót và đang được sửa dần từng bước. Nếu bạn thử dùng và gặp lỗi hoặc thấy thông tin chưa ổn, rất mong nhận được góp ý để nhóm hoàn thiện hơn.

> **Cập nhật gần đây (`v0.4.1` · `2026-12-28` & `v0.4.0` · `2026-12-27`):**
> - **`v0.4.1` (Hiện tại · Thử nghiệm):** Thu gọn kho hỏi đáp thành **Tổ hợp câu hỏi** offline, thêm hộp thoại **Báo lỗi & đánh giá ẩn danh đơn giản (không cần đăng nhập)**, đưa **Tự luyện hỏi đáp** cùng quy trình **nạp ảnh mẫu 3 bước** vào **Dev Mode**, thêm khoảng **khựng 3 giây** khi hỏi liên tục để tránh lỗi kết nối, tăng lưu lịch sử lên **260 tin nhắn** (hơn 120 cặp hỏi – đáp), bổ sung tab **Nhánh kỹ năng**, **cầu nối Google AI** bật/tắt thủ công kèm nguồn bấm xem và chính sách bảo mật **`SECURITY.md`**.
> - **`v0.4.0` (Thử nghiệm):** Chuyển lõi dữ liệu sang **AI cục bộ** chạy trên trình duyệt (chỉ mục đảo song ngữ `VI | EN`, không bắt buộc API key đám mây), ưu tiên lớp chặn liều thuốc hóa học và ghi rõ nguồn 6 ảnh minh họa tạm.
>
> **Về cách chạy bản web:** Dự án chạy trực tiếp từ kho mã nguồn này (trên máy cá nhân, Docker, Cloud Run hoặc đường dẫn `/de-dung/` và `/gioi-thieu/` khi triển khai).
>
> **Phạm vi thử nghiệm:** Toàn bộ các phiên bản từ `v0.1.0` đến `v0.4.1` đều đang ở mức **Thử nghiệm**. Mô hình hiện mới tập trung trước tiên vào 3 nhóm cơ bản (`choi_rong`, `healthy`, `khong_phai_la_nhan`) để kiểm tra quy trình; **6 ảnh `choi_rong` hiện chỉ là ảnh minh họa tạm từ loài cây khác**, chưa phải ảnh thực địa vườn nhãn thật để huấn luyện chính thức.
>
> **Lưu ý an toàn:** Mọi kết quả ảnh và câu trả lời chỉ là **thông tin tham khảo / sàng lọc ban đầu**, không thay thế chẩn đoán chuyên môn. Ứng dụng không tự kê liều thuốc hóa học hay hướng dẫn pha chế thuốc bảo vệ thực vật. Khi nghi cây có dấu hiệu bệnh lạ hoặc lan rộng, bạn vui lòng liên hệ cán bộ **khuyến nông** địa phương để kiểm tra trực tiếp.

### Mục lục nhanh / Quick Navigation
1. [Giới thiệu dự án (Tiếng Việt)](#1-giới-thiệu-dự-án-tiếng-việt)
2. [Công cụ AI hỗ trợ quá trình làm dự án](#2-công-cụ-ai-hỗ-trợ-quá-trình-làm-dự-án)
3. [Hướng dẫn chạy & phát triển (Tiếng Việt)](#3-hướng-dẫn-chạy--phát-triển-tiếng-việt)
4. [Project Overview (English)](#4-project-overview-english)
5. [Developer Guide (English)](#5-developer-guide-english)

---

## 1. Giới thiệu dự án (Tiếng Việt)

### Mục tiêu dự án
- Tập làm một ứng dụng web dễ mở trên điện thoại giúp **gợi ý bước sàng lọc ban đầu** qua ảnh lá/chồi nhãn và câu hỏi mô tả triệu chứng.
- Gom lại một số **thông tin tham khảo cơ bản** (tài liệu công khai, cách chụp ảnh rõ hơn, câu hỏi thường gặp offline) để bạn, học sinh STEM hoặc người quan tâm có thể xem thử và góp ý chỉnh sửa.

### Những gì bản `v0.4.1` hiện có (và vẫn đang tiếp tục sửa)
- **Giao diện 1 trang & lối vào hướng dẫn (`/de-dung/`):** Dùng chung khung chat để hỏi đáp chữ và gửi ảnh, kèm hướng dẫn 5 bước có hỗ trợ `prefers-reduced-motion` cho người mới mở lần đầu.
- **Sàng lọc ảnh 3 nhóm cơ bản:** Kết hợp tối đa **12 tin nhắn gần nhất** để đưa ra nhận xét ban đầu (`choi_rong`, `healthy`, `khong_phai_la_nhan`). Khi độ tin cậy thấp, app hỏi thêm **4 câu xác nhận triệu chứng** để bạn tự rà lại thay vì kết luận vội.
- **Chống spam hỏi đáp & giữ mạch trò chuyện dài:** Tự thêm khoảng **khựng 3 giây** trước khi trả kết quả khi hỏi liên tục để tránh nghẽn/mất kết nối, giữ lại tới **260 tin nhắn** (trên 120 cặp hỏi – đáp) trên trình duyệt và chỉ ngắt cầu nối Google AI khi gặp lỗi nghiêm trọng hoặc lỗi liên tiếp nhiều lần.
- **Kho tài liệu tĩnh & Tổ hợp câu hỏi offline:** Gồm 6 tài liệu tham khảo tĩnh (SOFRI, Cục BVTV / Khuyến nông Quốc gia, VAAS, *Dimocarpus longan*), **10.000 câu hỏi gốc** chia 10 tệp và ma trận **1.000.000 tổ hợp sinh theo mẫu** *(lưu ý trung thực: đây là số tổ hợp ghép theo mẫu để tham khảo nhanh, không phải 1.000.000 câu đã được chuyên gia kiểm duyệt độc lập)*.
- **Thời tiết vùng & quyền riêng tư:** Tùy chọn lấy thời tiết từ **Open-Meteo (CC BY 4.0)** theo tỉnh bạn chọn thủ công hoặc tọa độ đã làm tròn ngay trên thiết bị về tâm vùng (~11 km+) rồi hủy GPS gốc; nếu tự đoán vùng theo IP thì gọi `ipwho.is` và chỉ lưu đệm mã băm SHA-256. Không hỏi tên, SĐT hay địa chỉ.
- **4 quyền rõ ràng (`Vị trí · Mic · Ảnh · Camera`):** Chỉ giải thích và xin quyền khi bạn bấm dùng tính năng tương ứng. Công tắc **Đóng góp mẫu ẩn danh** luôn có nút **`!`** để bạn tự quyết định trước khi gửi ảnh nén ẩn danh.
- **Cài đặt PWA & Dev Mode tách riêng:** Có thể cài lên màn hình chính điện thoại để xem lại lịch sử và kho offline. Các công cụ kỹ thuật (tự luyện hỏi đáp, nạp ảnh mẫu 3 bước, nhánh kỹ năng, bộ mô phỏng 15+3 ảnh, nạp MobileNetV2 TF.js) được ẩn sau **Dev Mode** (nhấn 7 lần logo + mật khẩu phía máy chủ).

### Nguồn ảnh mẫu & tài liệu kèm theo
Nhãn Xanh không dùng ảnh do AI tạo làm ảnh mẫu kiểm tra. Trên màn hình chính chỉ hiện 2 ảnh mẫu từ Wikimedia Commons (lá nhãn khỏe — Gihan Jayaweera · CC BY-SA 3.0; chùm quả nhãn — Dinkum · CC0). Trong Dev Mode có bộ 15 ảnh tham chiếu + 3 ảnh thử, trong đó 6 ảnh `choi_rong` là ảnh minh họa tạm từ loài cây khác và sẽ cần thay bằng ảnh vườn nhãn thật.

- **Trang giới thiệu tĩnh (`docs/index.html` / `/gioi-thieu/`):** Trang giới thiệu dự án tập sự (mục tiêu, ảnh mẫu, lịch sử phiên bản và khai báo 5 công cụ AI) — không chạy AI trực tiếp tại trang đó.
- **Hồ sơ dự án Vòng Loại ZNC 2026–2027:** [docs/znc_2027_ho_so_vong_loai.md](docs/znc_2027_ho_so_vong_loai.md)
- **Bản khai báo hỗ trợ & bản quyền dữ liệu:** [docs/znc_2027_khai_bao_ho_tro.md](docs/znc_2027_khai_bao_ho_tro.md)

---

## 2. Công cụ AI hỗ trợ quá trình làm dự án

Nhóm xin ghi rõ các công cụ AI đã hỗ trợ trong từng chặng để minh bạch với thầy cô, ban giám khảo và cộng đồng. Nhóm trực tiếp xem lại, thử nghiệm, sửa lỗi và chịu trách nhiệm về nội dung an toàn nông nghiệp của dự án:

| Công cụ AI | Vai trò hỗ trợ |
| --- | --- |
| **GitHub Copilot** | Hỗ trợ ý tưởng ban đầu. |
| **DuckDuckGo** | Hỗ trợ tạo lõi phân tích đơn giản qua Python. |
| **Claude** | Tư vấn, cải tiến cách AI tư duy và thêm giao diện cơ bản. |
| **ChatGPT** | Tư vấn và phân tích. |
| **Google AI Studio** | Cải tiến trang web. |

*(Lưu ý: Khi cần người dùng tự bật tra cứu trực tuyến ở runtime, ứng dụng hỗ trợ cầu nối tùy chọn qua máy chủ trung gian `server.ts` mà không để lộ API key ở trình duyệt.)*

---

## 3. Hướng dẫn chạy & phát triển (Tiếng Việt)

### Kiến trúc chính
- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, `vite-plugin-pwa` (Workbox).
- **Kho tri thức lai offline:** `src/shared/millionQa.ts` (tổ hợp mẫu song ngữ + bộ suy luận câu hỏi khó), `public/data/faq_10000/` (10.000 câu gốc chia 10 chủ đề), `src/shared/skillBranchEngine.ts` (nhánh kỹ năng học cục bộ).
- **Backend:** Express (`server.ts`, cổng `3000`) cung cấp `GET /api/health`, `GET /api/weather`, `POST /api/analyze`, `POST /api/explain`, `POST /api/chat`, `/api/bridge/*`, `/api/dev/*`, cùng các đường dẫn tải mã nguồn `/api/download-project` và báo cáo bảo mật `/api/download-security-report`. Mọi đường dẫn `/api/*` không tồn tại đều trả `404` JSON.
- **Lưu trữ:** `localStorage` (lịch sử chat tối đa 260 tin nhắn, ngôn ngữ), `IndexedDB` (thư viện ảnh tester & tri thức đã học), Firebase Firestore chỉ-ghi (`screening_submissions`, có quy tắc bảo mật `firestore.rules`).

### Chạy thử tại máy (Local)
```bash
git clone https://github.com/hk212z89zzz-create/Green-longan-.git
cd Green-longan-
npm install
cp .env.example .env
# Chỉ điền các biến bạn thực sự cần trong .env (không commit tệp .env)
npm run dev
```
Mở trình duyệt tại `http://localhost:3000` (hoặc `/de-dung/` cho hướng dẫn 5 bước, `/?tab=about` cho phần Giới thiệu tích hợp trong Sổ tay).

### Biến môi trường cơ bản
| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `DEV_MODE_PASSCODE` | Nên đặt khi chạy thật | Mật khẩu xác thực phía máy chủ để mở Dev Mode (khuyến nghị ≥ 12 ký tự gồm chữ và số/ký hiệu). |
| `GEMINI_API_KEY` | Tùy chọn | Khóa Gemini phía máy chủ nếu bạn muốn bật cầu nối tra cứu Google AI. |
| `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` | Tùy chọn | Mặc định `gemini-3.5-flash-lite` / `gemini-helium`. |
| `GOOGLE_AI_DAILY_LIMIT` | Tùy chọn | Giới hạn lượt tra cứu Google AI mỗi ngày theo UTC (mặc định `600`). |
| `AI_PROVIDER` / `AI_PREFER_EXTERNAL` / `OPENAI_COMPAT_*` | Tùy chọn | Cấu hình API ngoài chuẩn OpenAI nếu muốn dùng thay thế Gemini. |
| `BRIDGE_SYNC_TOKEN` | Tùy chọn | Token đồng bộ cho script `scripts/gemini-bridge.mjs` chạy ngoài web. |
| `ENABLE_FRAME_ANCESTORS` | Tùy chọn | Đặt `true` nếu tự chạy trên tên miền độc lập muốn chặn nhúng iframe bên ngoài (`frame-ancestors 'self'`). |
| `TRUST_PROXY_HOPS` / `APP_URL` / `PORT` | Tùy chọn | Cấu hình proxy, URL công khai và cổng (mặc định `3000`). |

### Triển khai đồng bộ trên Cloud Run + GitHub (khuyến nghị)
- **Cài đặt tự động hóa:** Kho đã kèm sẵn `package-lock.json` (dùng `npm ci`), `Dockerfile` 2 tầng, `cloudbuild.yaml` (tự động `npm run verify` → build Docker → đẩy Artifact Registry → deploy Cloud Run ở `asia-southeast1`) và `.github/workflows/ci-verify.yml`.
- **Thiết lập bảo mật trên Cloud Run:** Đặt sẵn biến `DEV_MODE_PASSCODE` (≥ 12 ký tự) trong cấu hình dịch vụ hoặc Secret Manager (quy trình `cloudbuild.yaml` dùng `--update-env-vars` nên không ghi đè mất bí mật khi cập nhật bản mới). Khi chạy bằng tên miền `*.run.app` mới, thêm tên miền đó vào **Firebase Console → Authentication → Settings → Authorized domains** cho hộp thư quản trị Dev Mode.

### Triển khai bằng Docker (tùy chọn)
```bash
docker build -t nhan-xanh:0.4.1 .
docker run -d -p 3000:3000 -e NODE_ENV=production -e DEV_MODE_PASSCODE="STRONG_PASSCODE" nhan-xanh:0.4.1
```

### Lệnh kiểm tra & tạo tài nguyên
```bash
npm run verify                        # Kiểm định: strict tsc + eslint firestore.rules + test + build
npm run lint                          # Kiểm tra kiểu TypeScript (tsc --noEmit)
npm test                              # Chạy bộ kiểm thử tự động (55 bài kiểm tra)
npm run build                         # Dựng bản production vào dist/
node scripts/generate-faq-10000.mjs   # Tạo lại public/data/faq_10000/ (10.000 câu gốc song ngữ)
node scripts/generate-icons.mjs       # Tạo lại bộ biểu tượng PNG PWA
```

---

## 4. Project Overview (English)

**Nhãn Xanh (`v0.4.1` · Experimental)** is a **practice project** (open source, **MIT**) offering **initial reference screening for a few longan leaf/shoot signs** (*Dimocarpus longan*) and **basic reference information** — **no login required**.

This project is still a work in progress with known limitations. Feedback and bug reports are always welcome.

> **Deployment note:** Run the app directly from this repository locally, via Docker, Cloud Run, or your own host serving `/` (with integrated Field Journal, `/de-dung/`, and `/?tab=about`).
>
> **Experimental scope & data notice:** All releases from `v0.1.0` to `v0.4.1` are **Experimental**. Current image screening covers 3 baseline classes (`choi_rong`, `healthy`, `khong_phai_la_nhan`). The 6 `choi_rong` sample images are **temporary cross-species illustrations** and must be replaced with real longan field photos before official training.
>
> **Safety notice:** Outputs are **initial screening and reference information only**, never an official diagnosis. Nhãn Xanh never prescribes chemical dosages. Please consult a local agricultural extension officer when disease is suspected.

### What It Currently Includes
- Single-page chat & photo workspace with a 5-step guided tour at `/de-dung/` (honoring `prefers-reduced-motion`).
- Context-aware 3-class photo screening using up to **12 recent chat messages**, plus **4 confirmation questions** when confidence is low.
- **3-second pacing delay** between rapid AI replies to avoid spam disconnects, and up to **260 saved chat messages** (120+ Q&A turns) on-device.
- Offline reference set: 6 curated static guides, **10,000 structured base Q&As**, and a **1,000,000 template-combination matrix** *(template combinations, not 1,000,000 independently reviewed answers)*.
- Privacy-conscious regional weather via **Open-Meteo (CC BY 4.0)** with rounded centroids (no raw GPS stored) and optional SHA-256-cached IP lookup via `ipwho.is`.
- Unified 4-permission prompts (`Location`, `Mic`, `Photos`, `Camera`), optional anonymous write-only Firestore sample contribution (`!`), PWA installability, and server-verified **Dev Mode** (7 logo taps).

### AI Tools Disclosure
To stay transparent with reviewers and the community, here are the 5 AI tools that assisted during development. Our team reviews, tests, and remains responsible for the project and its safety rules:

| AI Tool | Role |
| --- | --- |
| **GitHub Copilot** | Initial idea support. |
| **DuckDuckGo** | Helped create a simple Python analysis core prototype. |
| **Claude** | Consultation, improving the AI reasoning flow, and adding the basic UI. |
| **ChatGPT** | Consultation and analysis. |
| **Google AI Studio** | Improving and refining the web app. |

---

## 5. Developer Guide (English)

- **Stack:** React 19, Vite 8, TypeScript, Tailwind CSS v4, `vite-plugin-pwa`, Express (`server.ts`, port `3000`), optional TensorFlow.js MobileNetV2, and hardened write-only Firestore (`screening_submissions`).
- **Setup & checks:**
  ```bash
  git clone https://github.com/hk212z89zzz-create/Green-longan-.git
  cd Green-longan-
  npm install
  cp .env.example .env
  npm run dev
  ```
  ```bash
  npm run verify   # strict tsc + eslint firestore.rules + 55 tests + Vite/esbuild build
  ```
  ```bash
  docker build -t nhan-xanh:0.4.1 .
  docker run -d -p 3000:3000 -e NODE_ENV=production -e DEV_MODE_PASSCODE="STRONG_PASSCODE" nhan-xanh:0.4.1
  ```
- **Cloud Run + GitHub Continuous Deployment:** Connect your GitHub branch to Google Cloud Build using `cloudbuild.yaml` (runs `npm ci` + `npm run verify`, builds the 2-stage `Dockerfile`, and deploys to Cloud Run with `--update-env-vars` so `DEV_MODE_PASSCODE` and optional `GEMINI_API_KEY` stay preserved across updates). Add the deployed domain to Firebase Authorized Domains for Dev Mode admin login.

---

## Lịch sử phiên bản / Version History

| Phiên bản | Nội dung chính | Key Highlights |
| --- | --- | --- |
| **v0.4.1** *(Thử nghiệm · Hiện tại · 2026-12-28)* | Tổ hợp câu hỏi offline, báo lỗi & đánh giá ẩn danh đơn giản (không cần đăng nhập), Tự luyện hỏi đáp và chuẩn bị ảnh 3 bước trong Dev Mode, cầu nối Google AI thủ công, tab Nhánh kỹ năng, chống spam khựng 3 giây, lưu 260 tin nhắn (120+ cặp hỏi – đáp), bổ sung `SECURITY.md` và cập nhật khai báo 5 công cụ AI. | *(Experimental · Current)* Compact offline Question Combos, simplified anonymous bug reports & ratings (no login), Self-Play & 3-step photo prep in Dev Mode, manual Google AI bridge, Skill Branches tab, 3s anti-spam pacing, 260-message history (120+ Q&A turns), `SECURITY.md`, updated 5-tool AI disclosure. |
| **v0.4.0** *(Thử nghiệm · 2026-12-27)* | Chuyển lõi dữ liệu sang AI cục bộ chạy trên trình duyệt, chỉ mục đảo song ngữ `VI \| EN`, lớp chặn liều thuốc hóa học chạy đầu tiên và ghi chú nguồn 6 ảnh chổi rồng minh họa. | *(Experimental)* Unified local browser AI engine, bilingual `VI \| EN` inverted index, chemical-dosage guardrail first, and placeholder photo notes. |
| **v0.3.0** *(Thử nghiệm · 2026-12-27)* | Giao diện 1 trang kiểu Zalo, tài liệu kiểm duyệt theo từng đoạn chat (offline), thời tiết vùng Open-Meteo (CC BY 4.0), 4 quyền đồng nhất, trích dẫn trong app và tự chọn ngôn ngữ theo thiết bị. | *(Experimental)* Single-page Zalo-style UI, per-chat curated offline sources, privacy-safe Open-Meteo weather, unified 4-permission flow, inline citations, auto device language. |
| **v0.2.2** *(Thử nghiệm · 2026-12-23)* | Ẩn danh hóa bảng STEM sang 6 giống nhãn (`HC`, `DP`, `CV`, `MT`, `SN`, `T1`), chia nhỏ kho 10.000 câu hỏi gốc theo 10 chủ đề offline. | *(Experimental)* Anonymized 6-variety STEM tracking and sharded 10,000 base Q&A bank. |
| **v0.2.1** *(Thử nghiệm · 2026-12-21)* | Tách Dev Mode (7 lần nhấn logo + mật khẩu máy chủ), thư viện ảnh tester offline (IndexedDB), bộ mô phỏng 15+3 ảnh, đồng bộ Chụp ảnh ↔ Trò chuyện. | *(Experimental)* Server-verified Dev Mode, IndexedDB tester library, 15+3 simulation set, Camera ↔ Chat sync. |
| **v0.2.0** *(Thử nghiệm · 2026-12-21)* | Song ngữ `VI \| EN`, khung chat gọn có micro/ảnh, kho 3.000 câu offline ban đầu, PWA và chuẩn hóa thuật ngữ *khuyến nghị / khuyến nông*. | *(Experimental)* Bilingual VI/EN parity, chat composer, initial 3,000 offline Q&As, PWA, terminology cleanup. |
| **v0.1.0** *(Thử nghiệm)* | Bản nền đầu tiên: sàng lọc ảnh 3 nhóm, 4 câu hỏi xác nhận triệu chứng và lưu mẫu ẩn danh Firestore chỉ-ghi. | *(Experimental)* Initial 3-class screening, 4 follow-up questions, and write-only Firestore consent flow. |

## Giấy phép / License

Phát hành theo [MIT License](LICENSE). Xem thêm [CONTRIBUTING.md](CONTRIBUTING.md) và [CHANGELOG.md](CHANGELOG.md).