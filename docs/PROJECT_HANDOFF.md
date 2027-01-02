# Tài liệu Nền tảng & Bàn giao Dự án — Nhãn Xanh (`v0.4.2` · Thử nghiệm)

Tài liệu này gom toàn bộ bối cảnh sản phẩm, kiến trúc, quyết định đã chốt, dữ liệu kiểm thử thật, hồ sơ cuộc thi **Zenius National Championship 2026–2027** và hướng dẫn tiếp tục phát triển trên **VS Code + Google Antigravity + GitHub**.

- Quy tắc ngắn gọn dành riêng cho AI coding agent: [`../AGENTS.md`](../AGENTS.md)
- Chính sách bảo mật: [`../SECURITY.md`](../SECURITY.md)
- Nhật ký thay đổi chi tiết: [`../CHANGELOG.md`](../CHANGELOG.md)
- Hồ sơ Vòng Loại ZNC 2026–2027: [`znc_2027_ho_so_vong_loai.md`](znc_2027_ho_so_vong_loai.md)
- Bản khai báo AI & bảng ghi công đủ 18 ảnh Wikimedia: [`znc_2027_khai_bao_ho_tro.md`](znc_2027_khai_bao_ho_tro.md)
- Notebook huấn luyện MobileNetV2 trên Google Colab miễn phí: [`nhan_xanh_colab_mobilenetv2.ipynb`](nhan_xanh_colab_mobilenetv2.ipynb) (mẫu nhãn: [`labels.template.json`](labels.template.json))

---

## 1. Tóm tắt nhanh dự án

| Hạng mục | Thông tin hiện tại |
| --- | --- |
| **Tên sản phẩm** | **Nhãn Xanh** — Hỗ trợ xác định một số bệnh trên cây nhãn (*Dimocarpus longan*) & cung cấp thông tin tham khảo song ngữ |
| **Phiên bản** | **`v0.4.2` (Thử nghiệm)** *(xem bảng lịch sử ở Mục 5)* |
| **Mục tiêu** | Xác định (sàng lọc sớm) một số bệnh trên cây nhãn (hiện ưu tiên chổi rồng) và cung cấp thông tin tham khảo cho các bên ngoài dự án |
| **Giấy phép** | Mã nguồn mở **MIT** (`LICENSE`) |
| **Ngôn ngữ giao diện & AI** | Song ngữ đồng bộ **Tiếng Việt / English (`VI | EN`)** |
| **Đăng nhập** | Không cần đăng nhập (không thu thập tên, SĐT, địa chỉ; tọa độ GPS nếu cấp chỉ làm tròn về tâm vùng rồi hủy) |
| **Đường dẫn ứng dụng** | `/` (gốc), `/de-dung/` (hướng dẫn 5 bước) và `/gioi-thieu/` (`docs/index.html`) |
| **Kho GitHub** | `https://github.com/hk212z89zzz-create/Green-longan-.git` *(lưu trữ mã nguồn chính)* |
| **Cơ sở dữ liệu Firestore** | `ai-studio-nhnxanh-7db26b8b-3d61-4e36-bb85-1925011b4979` *(chỉ-ghi `screening_submissions`)* |

### Người dùng mục tiêu
1. **Người trồng nhãn:** Dùng điện thoại phổ thông/cũ, màn hình nhỏ hoặc gập (280–320 px kiểu Samsung Fold 1), thao tác một tay ngoài vườn, mạng 4G chập chờn.
2. **Học sinh STEM & cộng tác viên khuyến nông:** Cần quản lý ảnh theo quy chuẩn STEM, kiểm thử offline trong Dev Mode và đối chiếu dữ liệu trước khi huấn luyện mô hình riêng.

---

## 2. Kiến trúc hệ thống & Bản đồ mô-đun

```text
┌────────────────────────────────────────────────────────────────────┐
│  TRÌNH DUYỆT / PWA (React 19 · Vite 8 · Tailwind v4 · Workbox)     │
│   ├── Giao diện 1 trang kiểu Zalo (3 cột thu gọn linh hoạt):          │
│   │     ├── Rail trái: Chat · 1M câu · DEV · VI/EN · Thu gọn sidebar │
│   │     ├── Thanh bên: Lịch sử chat · Đóng góp mẫu ẩn danh (!)       │
│   │     └── Khung chat: Nguồn · Camera · Ảnh · Micro · 4 câu hỏi     │
│   ├── 6 tài liệu kiểm duyệt (references.ts) + Trích dẫn trong app    │
│   ├── Kho hỏi đáp lai: 10.000 câu gốc + 1.000.000 tổ hợp mẫu         │
│   ├── Chế độ 2 AI: MobileNetV2 cục bộ + AI 2 + Đối chiếu 2 AI        │
│   ├── Dev Mode (7 lần nhấn logo + mật khẩu máy chủ):                 │
│   │     ├── Trung tâm Huấn luyện, STEM (6 giống ẩn danh) & Mô hình   │
│   │     ├── Tự động lưu ảnh chat vào IndexedDB (SHA-256) + ZIP/folder│
│   │     └── Bộ mô phỏng 15+3 + ma trận nhầm lẫn + TF.js MobileNetV2  │
│   └── Lưu đệm offline: App shell + fonts + public/data/faq_10000/    │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTP / SSE (JSON, ảnh nén)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│  MÁY CHỦ EXPRESS (server.ts · cổng 3000 · giữ bí mật env vars)     │
│   ├── GET  /api/health        (health check cho Docker/Cloud Run)  │
│   ├── GET  /api/weather       (Open-Meteo CC BY 4.0, đệm 30 phút)  │
│   ├── POST /api/analyze       (phân tích 3 lớp + tối đa 12 tin chat│
│   │                            -> nhãn, %, quan sát, giải thích 3p)│
│   ├── POST /api/explain       (AI 2: JSON gọn -> giải thích ngắn   │
│   │                            kèm nguồn trích dẫn, không gửi ảnh) │
│   ├── POST /api/chat          (SSE stream song ngữ, nhớ 24 tin,    │
│   │                            kèm lệnh web an toàn & citations)   │
│   └── /api/dev/{config,setup,verify,status,logout}                 │
│                                                                    │
│  Lưu ý dev: Tắt an toàn WebSocket HMR (/@vite/client: connect,     │
│  disconnect, send, ws.send) khi chạy sau proxy Cloud Run (.run.app)│
└──────────────────┬───────────────────────────┬─────────────────────┘
                   ▼                           ▼
      ┌────────────────────────┐   ┌───────────────────────────┐
      │ AI phía máy chủ        │   │ Firebase Firestore        │
      │ OpenRouter ($0) /      │   │ (chỉ-ghi, có consent)     │
      │ Gemini (store: false)  │   │ screening_submissions     │
      │                        │   │ previewDataUrl <= ~78 KB  │
      └────────────────────────┘   └───────────────────────────┘
```

### Bản đồ nhóm tệp chính
| Khu vực | Tệp tiêu biểu | Vai trò |
| --- | --- | --- |
| **Máy chủ & bảo mật** | `server.ts`, `firestore.rules`, `firebase-blueprint.json`, `firebase-applet-config.json`, `security_spec.md` | API trung gian giữ bí mật khóa, xác thực Dev Mode, quy tắc Firestore mặc định từ chối |
| **Giao diện chính** | `src/App.tsx`, `src/components/NavShell.tsx`, `src/components/ScreeningView.tsx`, `src/components/ChatView.tsx` | Điều hướng thích ứng màn hình gập, badge tin chưa đọc bên Trò chuyện, luồng đồng bộ Chụp ảnh ↔ Trò chuyện |
| **Dev Mode & Kiểm thử** | `src/components/DeveloperModeModal.tsx`, `src/components/DevTestingWorkbench.tsx`, `src/components/TesterImageLibrary.tsx`, `src/components/SampleSimulationPanel.tsx` | Khóa xác thực 7 lần nhấn logo, quản lý ảnh tester IndexedDB, chạy mô phỏng 15+3 |
| **PWA, Offline & Nguồn** | `src/components/SourcesContextSheet.tsx`, `src/components/CitationPreviewModal.tsx`, `src/components/FaqBankModal.tsx`, `src/components/PWAInstallButton.tsx`, `src/components/OfflineIndicator.tsx`, `src/components/PermissionPromptCard.tsx`, `src/hooks/useOnlineStatus.ts`, `src/hooks/usePWAInstall.ts` | Nguồn tài liệu theo từng đoạn chat, thời tiết vùng, xem trước trích dẫn trong app, kho 10.000 câu gốc / 1M tổ hợp offline, cài đặt Android/iOS, **4 quyền (`Vị trí · Mic · Ảnh · Camera`)** |
| **Logic dùng chung** | `src/shared/longan.ts`, `src/shared/webCommands.ts`, `src/shared/references.ts`, `src/shared/sampleDataset.ts` | 3 lớp chuẩn (`ACTIVE_CLASSES`), lệnh web an toàn & hợp đồng 2 AI, 6 tài liệu kiểm duyệt + 14 tâm vùng thời tiết + trích dẫn, quy chuẩn STEM, `decideStatus`, `evaluateFollowUp`, dữ liệu 15+3 |
| **Thư viện client** | `src/lib/i18n.ts`, `src/lib/testerLibraryDb.ts`, `src/lib/faqBank.ts`, `src/lib/tfjsClassifier.ts`, `src/lib/submissions.ts`, `src/lib/firebase.ts`, `src/lib/imageUtils.ts`, `src/lib/storage.ts` | Song ngữ VI/EN, IndexedDB (`nhan-xanh-tester-lib`), tìm FAQ không dấu, MobileNetV2 TF.js, nén ảnh & gửi ẩn danh |
| **Tài nguyên & Script** | `public/samples/ref/`, `public/samples/test/`, `public/data/faq_10000/`, `src/shared/millionQa.ts`, `scripts/test-two-ai.ts`, `scripts/test-references.ts`, `scripts/generate-faq-10000.mjs`, `scripts/generate-icons.mjs` | 18 ảnh Wikimedia thật, 10.000 câu gốc, ma trận 1.000.000 tổ hợp mẫu, kiểm thử tự động 2 AI & nguồn/thời tiết/trích dẫn, bộ icon PWA |
| **Triển khai** | `Dockerfile`, `.dockerignore`, `cloudbuild.yaml`, `.github/workflows/ci-verify.yml`, `package-lock.json`, `.env.example`, `.gitignore`, `README.md`, `CONTRIBUTING.md`, `LICENSE` | Cấu hình triển khai liên tục Cloud Run/Docker/GitHub và tài liệu mã nguồn mở |

---

## 3. Tính năng cốt lõi & Hợp đồng dữ liệu đang chạy

1. **Sàng lọc 3 lớp (`ACTIVE_CLASSES`):** `choi_rong` (*Nghi bệnh chổi rồng*), `healthy` (*Lá khỏe mạnh*), `khong_phai_la_nhan` (*Không phải lá nhãn* — cổng loại bỏ ảnh sai loài/mờ/quả).
2. **Đồng bộ Chụp ảnh ↔ Trò chuyện:**
   - Khi chụp/chọn ảnh ở Sàng lọc, ứng dụng giữ nguyên màn Sàng lọc, gửi kèm tối đa **12 tin nhắn gần nhất** bên Trò chuyện để điều chỉnh độ giống (%).
   - Tự đăng ảnh + **giải thích chi tiết 3 phần** (*dấu hiệu trên ảnh, đối chiếu lời kể, việc cần làm tiếp*) sang Trò chuyện và tăng **số tin chưa đọc** trên nút Trò chuyện.
   - Khi trò chuyện, AI nhớ tới **24 tin nhắn gần nhất** kèm tóm tắt chữ của kết quả quét gần nhất (không gửi lại file ảnh).
3. **4 câu hỏi xác nhận triệu chứng (`evaluateFollowUp`):** Tự kích hoạt khi độ tin cậy `< 70%` (hoặc ngưỡng Dev Mode), cập nhật xác suất kiểu Bayesian nhẹ và đề xuất hành động (`conclude` | `request_photo` | `escalate`).
4. **Kho hỏi đáp lai 1.000.000 tổ hợp + 10.000 câu gốc offline (`0đ`):** Ma trận 6 chiều tất định `src/shared/millionQa.ts` (suy luận câu hỏi khó, giả định, so sánh, cảnh báo thuốc, ngoài phạm vi) kết hợp 10 chủ đề × 1.000 câu song ngữ gốc, tìm không dấu, gửi nhanh vào chat, xuất **CSV (UTF-8 BOM)** hoặc **JSON**.
5. **Quy chuẩn đặt tên ảnh STEM (`parseStemFilename`):** `Giống_TìnhTrạng_BộPhận_STT.jpg` (ví dụ `DP_K_LA_0025.jpg`).
   - Giống: `HC` (Hương chi), `DP` (Đường phèn), `CV` (Cùi vân/cùi cổ), `MT` (Miền thiết), `SN` (Siêu ngọt), `T1` (Nhãn T1).
   - Tình trạng: `K` (Khỏe mạnh, STT `0001–0050`), `CR` (Chổi rồng, STT `0051–0100`).
   - Bộ phận: `LA` (Lá), `CH` (Chồi/ngọn), `HO` (Chùm hoa), `TO` (Toàn cây).
   - Tiêu chuẩn bài tập: mỗi giống 50 khỏe + 50 chổi rồng; ≥ 50% ảnh thực địa vườn nhãn; kiểm tra chéo 2 người trước khi huấn luyện.
6. **Phân tầng lưu trữ & `firestore.rules`:**
   - **IndexedDB (`nhan-xanh-tester-lib`):** ảnh tester nội bộ (nén ≤ 800 px), không bao giờ đẩy lên Firestore.
   - **localStorage:** lịch sử trò chuyện văn bản và tùy chọn ngôn ngữ/ngưỡng.
   - **Firestore (`screening_submissions`):** chỉ cho phép `create` khi đúng schema, `consentGiven == true`, `isSample == false`, `createdAt == request.time`, ảnh JPEG nén `<= 105000` ký tự; chặn hoàn toàn `get`, `list`, `update`, `delete`.

---

## 4. Dữ liệu ảnh mẫu 15+3 & Kết quả kiểm thử thật

Toàn bộ 18 ảnh đều lấy từ **Wikimedia Commons** (không dùng ảnh AI vẽ). Chi tiết tác giả và giấy phép nằm trong [`znc_2027_khai_bao_ho_tro.md`](znc_2027_khai_bao_ho_tro.md).

- **15 ảnh mẫu tham chiếu (`public/samples/ref/`):** 5 `choi_rong` *(tạm, chéo loài)* · 5 `healthy` (*Dimocarpus longan*, gồm cả đọt non đỏ) · 5 `khong_phai_la_nhan` (chùm quả, quả bóc vỏ, quả rời, hạt, thân cây).
- **3 ảnh thử tách biệt (`public/samples/test/`) — kết quả chạy thật:**

| Mã ảnh | Mô tả | Kỳ vọng | Kết quả AI | Độ tin cậy | Độ trễ | Nhận xét |
| --- | --- | --- | --- | ---: | ---: | --- |
| `test_01_choi_rong` | Chổi rồng cây thông | `choi_rong` *(tạm)* | `khong_phai_la_nhan` | **94%** | ~6,7s | Từ chối đúng loài vì là cây lá kim, nhưng vẫn nhận ra lá kim mọc chụm dạng chổi rồng |
| `test_02_healthy` | Cành lá nhãn khỏe | `healthy` | `healthy` | **94%** | ~24,1s | Khớp đúng, mô tả rõ phiến lá thuôn dài, gân rõ |
| `test_03_not_leaf` | Chụp cận 1 quả nhãn | `khong_phai_la_nhan` | `khong_phai_la_nhan` | **99%** | ~6,7s | Khớp đúng, xác nhận không có lá/chồi nhãn |

> **Hạn chế dữ liệu cần lưu ý:** 6 ảnh `choi_rong` (`cr_01`–`cr_05` và `test_01`) hiện là **ảnh minh họa tạm từ loài cây khác** do Wikimedia Commons chưa đủ ảnh bệnh chổi rồng thật trên cây nhãn. Phải thay bằng ảnh thực địa vườn nhãn trước khi huấn luyện MobileNetV2 chính thức.

---

## 5. Quyết định đã chốt, Ràng buộc & Lịch sử phiên bản

### Quyết định sản phẩm & kỹ thuật đã thống nhất
- **An toàn nông nghiệp:** Không kê liều thuốc hóa học; luôn dùng thuật ngữ **`khuyến` / `khuyến nghị` / `khuyến nông`**.
- **Giao diện tối giản cho người dùng:** Màn hình chính chỉ hiện 2 ảnh mẫu nhanh; mọi công cụ tester (15+3 ảnh, IndexedDB, ngưỡng, MobileNetV2) đều nằm sau Dev Mode (7 lần nhấn logo + mật khẩu máy chủ).
- **Chính sách kho GitHub:** Giữ kho ở chế độ **Private** đến gần ngày thi đấu; chỉ mời thành viên đội và giáo viên hướng dẫn làm Collaborator.
- **Lựa chọn nơi chạy web ổn định nhất:** GitHub Pages chỉ chạy được tệp tĩnh (không chạy được `/api/analyze` và `/api/chat`). Có thể chạy trực tiếp qua **Publish (Cloud Run)** hoặc **Docker (`Dockerfile`)** kết hợp **GitHub** để lưu mã nguồn.
- **Giữ nguyên ngôn ngữ `TypeScript + Python` (không chuyển sang Rattle/Rust):** Rattle (Anthropic, tháng 12/2026) là research preview cho mã hệ thống x86-64 Linux, chưa phù hợp Web/PWA/AI SDK và không giải quyết điểm nghẽn dữ liệu thực địa của ZNC 2027. Áp dụng tư duy hợp đồng chặt của Rattle thông qua `tsc --noEmit`, `npm test`, schema AI, `firestore.rules` và bản vá **`scripts/stem_data.py`** (sửa nhận chữ hoa/thường `.JPG`, chặn khoảng trắng `cay_id`, bỏ qua file rác OS và thống nhất `da_xac_minh` giữa `check` và `split`).
- **Khắc phục lỗi xem trước đám mây:** `server.ts` tắt WebSocket HMR khi chạy dưới `.run.app` (hoặc `DISABLE_HMR=true`) và vá an toàn `connect`, `disconnect`, `send`, `ws.send` của `/@vite/client` để `vite-plugin-pwa` không ném lỗi khi gửi thông báo dev.

### Lịch sử phiên bản (quy ước gom bản cũ thành `0.1`)
- **`v0.4.2` *(Thử nghiệm · Hiện tại — 2027-01-01)*:** Đại tu giao diện Sổ tay (`FieldJournalShell`): gom nhóm **Ghi chú (`01–05` & Soạn thảo Word `.doc`)**, tách riêng **Bảng tính (`.xlsx`/`.csv`)** trên menu chính và thanh truy cập nhanh mobile, đồng bộ phông **Times New Roman** đa nền tảng; hợp nhất mục **`03. Bệnh cây nhãn`** (5 nhóm bệnh) với **Trợ lý AI tìm kiếm kiểu Google** gắn ngay trong mục (bỏ nút nổi tránh che màn hình), thêm thuật toán phân tích dữ liệu vườn/bảng tính, dòng Tip khi AI trả lời và **75 bài kiểm thử tự động**.
- **`v0.4.1` *(Thử nghiệm — 2026-12-28)*:** Thu gọn thành Tổ hợp câu hỏi offline, đơn giản hóa báo lỗi/đánh giá ẩn danh (không cần đăng nhập, hộp thư nhận bảo vệ bởi `/admins/{uid}`), đưa Tự luyện hỏi đáp và chuẩn bị ảnh 3 bước vào Dev Mode, cầu nối Google AI thủ công, tab Nhánh kỹ năng, bổ sung `SECURITY.md`, lõi Agent suy luận đúng/sai + trí nhớ vườn nhãn và tối ưu hiển thị chữ khi cuộn.
- **`v0.4.0` *(Thử nghiệm — 2026-12-27)*:** Chuyển lõi dữ liệu sang 1 AI cục bộ trên trình duyệt (`$0`), chỉ mục đảo song ngữ `VI | EN`, lớp chặn liều thuốc hóa học chạy đầu tiên và ghi chú nguồn 6 ảnh chổi rồng minh họa.
- **`v0.3.0` *(Thử nghiệm · cập nhật 2026-12-27)*:** Đại tu giao diện 1 trang kiểu Zalo, bổ sung **chế độ 2 AI** (`$0` OpenRouter + MobileNetV2 + `POST /api/explain` + **Đối chiếu 2 AI** + lệnh web an toàn), **nguồn tài liệu kiểm duyệt theo từng đoạn chat**, **thời tiết vùng Open-Meteo (CC BY 4.0)** bảo vệ riêng tư, **4 quyền đồng nhất**, **trích dẫn kiểm chứng**, đổi mặc định Gemini sang `gemini-3.5-flash-lite` (dự phòng `gemini-helium`), minh bạch **10.000 câu gốc** vs **1.000.000 tổ hợp mẫu** và mở rộng lên **28 bài kiểm tra tự động**.
- **`v0.2.2` *(Thử nghiệm · trước đại tu giao diện — 2026-12-23)*:** Ẩn danh hóa bảng STEM sang 6 giống nhãn (`HC`, `DP`, `CV`, `MT`, `SN`, `T1`), chia nhỏ **10.000 câu hỏi gốc** thành 10 tệp chủ đề offline và nền tảng nạp dữ liệu hàng loạt trước đợt đại tu giao diện `v0.3.0`.
- **`v0.2.1` *(Thử nghiệm — 2026-12-21)*:** Dev Mode xác thực máy chủ, thư viện ảnh tester offline (IndexedDB), bộ mô phỏng 15+3 ảnh, đồng bộ Chụp ảnh ↔ Trò chuyện, thích ứng màn hình gập Samsung Fold 1 & đa trình duyệt, chặn lỗi WebSocket dev, hồ sơ ZNC 2026–2027.
- **`v0.2.0` *(Thử nghiệm — 2026-12-21)*:** Song ngữ VI/EN hoàn chỉnh, khung chat kiểu Zalo (ảnh + micro), 3.000 FAQ offline, nhớ 24 tin nhắn, PWA, bộ triển khai Docker, ảnh mẫu Wikimedia thay ảnh AI, chuẩn hóa `khuyến nghị / khuyến nông`.
- **`v0.1.0` *(Thử nghiệm · gom mọi bản trước `0.2.0`)*:** Bản nền sàng lọc 3 lớp qua `server.ts`, 4 câu hỏi triệu chứng, MobileNetV2 cục bộ tùy chọn, quy chuẩn STEM và Firestore chỉ-ghi.

---

## 6. Hồ sơ cuộc thi ZNC 2026–2027 (trạng thái hiện tại)

- **Cuộc thi:** Zenius National Championship 2026–2027 (VSAR) — Chủ đề *"Công nghệ vì cộng đồng"*.
- **Lựa chọn của đội:** **Bảng A** (Ứng dụng AI thực tiễn) · Cấp học **THPT (lớp 10–12)** · Chuẩn bị **Vòng Loại (01/2027)**.
- **Việc đội cần tự điền trước khi nộp `znc.zenius.edu.vn`:** Tìm các ô `[Đội tự điền]` trong [`znc_2027_ho_so_vong_loai.md`](znc_2027_ho_so_vong_loai.md) và [`znc_2027_khai_bao_ho_tro.md`](znc_2027_khai_bao_ho_tro.md) (tên đội, thành viên 2–5 HS, trường, GVHD, phần việc từng bạn, link web đã Publish, link GitHub công khai khi gần hạn nộp).
- **Lộ trình tới Vòng Sơ khảo (03/2027) & Chung kết (04/2027):** Thu thập ảnh vườn nhãn thật theo chuẩn STEM bằng Thư viện tester IndexedDB → thay 6 ảnh chổi rồng tạm → kiểm tra chéo 2 người → huấn luyện & so sánh MobileNetV2 (TF.js) offline → mở rộng kiểm thử ≥ 30 ảnh thực địa và lập ma trận nhầm lẫn.

---

## 7. Checklist mở dự án trên VS Code + Google Antigravity + GitHub

1. **Đồng bộ từ AI Studio sang GitHub:** Dùng nút **GitHub** trong AI Studio để đẩy mã nguồn (`v0.4.2` · Thử nghiệm, kèm `AGENTS.md`, `SECURITY.md` và `docs/PROJECT_HANDOFF.md`) lên repo. Đặt chế độ **Private** và mời thành viên/GVHD làm Collaborator.
2. **Mở trên VS Code:**
   ```bash
   git clone https://github.com/hk212z89zzz-create/Green-longan-.git
   cd Green-longan-
   npm install
   cp .env.example .env
   ```
   Điền các biến môi trường trong `.env` (tệp này đã bị `.gitignore` chặn, tuyệt đối không commit):
   - `AI_PROVIDER`: đặt `openai_compat` nếu muốn dùng `$0` OpenRouter không phụ thuộc Gemini (mặc định `auto`).
   - `OPENAI_COMPAT_BASE_URL` / `OPENAI_COMPAT_API_KEY` / `OPENAI_COMPAT_MODEL` / `OPENAI_COMPAT_VISION_MODEL` / `OPENAI_COMPAT_FALLBACK_MODEL`: cấu hình AI ngoài chuẩn OpenAI.
   - `GEMINI_API_KEY`: khóa Gemini phía máy chủ (`GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_FALLBACK_MODEL=gemini-helium`).
   - `DEV_MODE_PASSCODE`: mật khẩu mở Dev Mode (**bắt buộc** ở production; `/api/dev/setup` trả `403` nếu thiếu).
   - `TRUST_PROXY_HOPS` *(tùy chọn)*: mặc định `1` khi `NODE_ENV=production`.
   - `AI_RATE_LIMIT_PER_10_MIN` *(tùy chọn)*: mặc định `60` lượt/IP/10 phút (có thể tăng khi demo cả lớp chung Wi-Fi).
   - `APP_URL` *(tùy chọn)*: URL công khai sau khi triển khai.
   - `PORT` *(tùy chọn)*: mặc định `3000`.
3. **Chạy thử & kiểm tra chất lượng:**
   ```bash
   npm run dev    # http://localhost:3000
   npm run verify # Kiểm định toàn diện: strict tsc + eslint firestore.rules + npm test + vite build
   npm run lint   # Kiểm tra TypeScript nghiêm ngặt (strict + noUncheckedIndexedAccess)
   npm test       # Kiểm thử đơn vị, hợp đồng requires/ensures, 2 AI, nguồn/thời tiết/trích dẫn (75 bài)
   npm run build  # Dựng bản production vào dist/
   ```
   *(Hợp đồng `Result<T, E>`, `requires` / `ensures` và kiểm chứng xác suất đặt tại `src/shared/contracts.ts`.)*
4. **Dùng extension Google Antigravity trên VS Code:**
   - Cài extension chính thức **Google Antigravity** từ Visual Studio Marketplace (có gói cá nhân miễn phí **$0/tháng**, đăng nhập Google).
   - Khi bắt đầu phiên mới, nhắc ngắn: *"Hãy đọc `AGENTS.md` và `docs/PROJECT_HANDOFF.md` trước khi sửa code."*
5. **Lưu ý khi triển khai production (Cloud Run + GitHub Continuous Deployment):**
   - Dùng `Dockerfile` (`npm ci` theo `package-lock.json`) và `cloudbuild.yaml` (tự động chạy `npm run verify`, dựng image 2 tầng và deploy Cloud Run bằng `--update-env-vars` để không ghi đè `DEV_MODE_PASSCODE` hay `GEMINI_API_KEY` cấu hình trên Cloud Run/Secret Manager).
   - Nhớ thêm tên miền Cloud Run mới vào **Firebase Console → Authentication → Settings → Authorized domains** cho tài khoản quản trị hộp thư Dev Mode.
   - `package.json` giữ tên `nhan-xanh`, dùng `start: node --max-old-space-size=320 dist-server/server.js` (hoặc `tsx server.ts` ở dev) và `clean` chạy được trên Windows.