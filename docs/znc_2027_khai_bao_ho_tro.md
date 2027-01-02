# Bản Khai báo hỗ trợ, Công cụ AI & Bản quyền dữ liệu — Nhãn Xanh

**Cuộc thi:** Giải vô địch Zenius National Championship 2026–2027 (VSAR)  
**Bảng thi:** Bảng A (THPT) — Vòng Loại (Tháng 01/2027)  
**Phiên bản:** `v0.4.2` (Thử nghiệm) — **Kho mã nguồn mở (MIT):** [https://github.com/hk212z89zzz-create/Green-longan-](https://github.com/hk212z89zzz-create/Green-longan-)  
**Ghi chú triển khai:** Các đường dẫn `/`, `/de-dung/` và `/gioi-thieu/` chạy trực tiếp từ cùng mã nguồn này.  
**Căn cứ thể lệ:** Mục I.6 (*Minh bạch, khai báo hỗ trợ và xác minh sản phẩm của học sinh*) và Mục IV (*Quy định chung về an toàn và kỹ thuật*).

> *Ghi chú dành cho đội thi:* Bổ sung tên thật và phần việc cụ thể của từng thành viên vào Mục 1 trước khi nộp lên hệ thống `znc.zenius.edu.vn`.

---

## 1. Phân công và mức độ làm chủ của học sinh

| STT | Họ và tên | Lớp | Vai trò & phần việc trực tiếp thực hiện |
| --- | --- | --- | --- |
| 1 | `[Đội tự điền]` | `[Lớp]` | `[Xác định vấn đề, thiết kế quy chuẩn dữ liệu STEM, kiểm thử...]` |
| 2 | `[Đội tự điền]` | `[Lớp]` | `[Xây dựng nội dung khuyến nông an toàn, kiểm thử giao diện...]` |
| 3 | `[Đội tự điền — nếu có]` | `[Lớp]` | `[Thu thập ảnh thực địa, đánh giá kết quả AI...]` |

Đội cam kết hiểu rõ luồng hoạt động **Đầu vào → Tiền xử lý → AI xử lý & kiểm tra ngưỡng → Đầu ra**, chịu trách nhiệm kiểm chứng toàn bộ nội dung, dữ liệu và kết quả thử nghiệm của sản phẩm.

---

## 2. Khai báo công cụ AI & nền tảng hỗ trợ

### 2.1. Công cụ AI hoạt động thực tế bên trong sản phẩm (AI runtime)
| Tên dịch vụ / mô hình | Vai trò trong sản phẩm | Ghi chú an toàn & bảo mật |
| --- | --- | --- |
| **Google Gemini API (`gemini-3.5-flash-lite`, dự phòng `gemini-helium`)** | Phân tích hình ảnh lá/chồi nhãn kết hợp ngữ cảnh cuộc trò chuyện (trả JSON 3 lớp, độ tin cậy %, nhận xét quan sát và giải thích 3 phần); hỗ trợ hỏi đáp song ngữ dạng chữ và giải thích ngắn AI 2 (`/api/explain`) | Gọi qua máy chủ trung gian `server.ts`, không lộ API key phía trình duyệt; bật `store: false`; tự chuyển đổi sang mô hình dự phòng nếu quá hạn hoặc lỗi cấu hình `400/404` |
| **API ngoài chuẩn OpenAI *(tùy chọn `$0`, vd. OpenRouter `openrouter/free`)*** | Chạy thay thế hoặc ưu tiên trước Gemini (`AI_PROVIDER=openai_compat` / `AI_PREFER_EXTERNAL=true`) cho hỏi đáp chữ, giải thích ngắn AI 2 và lệnh web an toàn | Khóa `OPENAI_COMPAT_API_KEY` chỉ lưu trên máy chủ; kiểm tra URL HTTPS hợp lệ và danh sách lệnh web cho phép |
| **TensorFlow.js / MobileNetV2 *(tùy chọn cục bộ)*** | Vai trò AI 1 trên trình duyệt: phân loại trực tiếp 3 lớp lá nhãn trên máy và chuyển JSON gọn cho AI 2 giải thích ngắn | Kích hoạt trong Dev Mode khi đội nạp tệp mô hình đã huấn luyện |
| **Web Speech API (trình duyệt)** | Chuyển giọng nói thành văn bản tiếng Việt / tiếng Anh trong ô Trò chuyện | Chạy qua cơ chế xin quyền micro rõ ràng của trình duyệt |

### 2.2. Công cụ AI hỗ trợ quá trình phát triển
| Công cụ | Mức độ & mục đích sử dụng |
| --- | --- |
| **GitHub Copilot** | Hỗ trợ ý tưởng ban đầu |
| **DuckDuckGo** | Hỗ trợ tạo lõi phân tích đơn giản qua Python |
| **Claude** | Tư vấn, cải tiến cách AI tư duy và thêm giao diện cơ bản |
| **ChatGPT** | Tư vấn và phân tích |
| **Google AI Studio** | Cải tiến trang web |
| **Kho câu hỏi lai (offline)** | **10.000 câu hỏi gốc có cấu trúc** (`public/data/faq_10000/` tạo từ `scripts/generate-faq-10000.mjs`) kết hợp công cụ ghép biến thể **1.000.000 tổ hợp** (`src/shared/millionQa.ts`); **1.000.000 là số tổ hợp tham khảo sinh theo mẫu, không phải 1.000.000 câu đã kiểm duyệt độc lập** — cần cán bộ khuyến nông rà soát bộ câu gốc |

---

## 3. Thư viện mã nguồn mở & nền tảng lưu trữ

Tất cả thư viện sử dụng đều theo giấy phép mã nguồn mở hợp pháp (chủ yếu MIT / Apache-2.0):

| Nhóm | Thư viện / Dịch vụ | Công dụng |
| --- | --- | --- |
| Giao diện & build | `react`, `react-dom`, `vite`, `typescript`, `tailwindcss`, `lucide-react` | Giao diện mobile-first, PWA thích ứng đa kích thước màn hình |
| PWA & Offline | `vite-plugin-pwa` (Workbox) | Lưu đệm vỏ ứng dụng, phông chữ và kho 10.000 câu hỏi gốc để dùng khi mất mạng |
| Máy chủ trung gian | `express`, `dotenv`, `tsx` | API bảo mật `/api/analyze`, `/api/explain`, `/api/chat`, `/api/weather`, `/api/dev/*`, `/api/health` |
| Nguồn dữ liệu & thời tiết | **Open-Meteo** (CC BY 4.0, không khóa API) + **6 tài liệu kiểm duyệt tĩnh** (`src/shared/references.ts`) | Thời tiết vùng (tự làm tròn tâm vùng tỉnh, không lưu GPS) và tư liệu SOFRI, Cục BVTV / Khuyến nông Quốc gia, VAAS, *Dimocarpus longan* kèm trích dẫn trong app |
| SDK AI | `@google/genai` + `fetch` chuẩn OpenAI | Kết nối Gemini và API ngoài chuẩn OpenAI (OpenRouter/Groq...) ở phía máy chủ |
| Cơ sở dữ liệu | `firebase` (Firestore) & `IndexedDB` (trình duyệt) | Firestore chỉ-ghi cho mẫu đóng góp ẩn danh (đã bật quy tắc bảo mật nghiêm ngặt); IndexedDB lưu thư viện ảnh kiểm thử offline trên máy tester |
| Học máy cục bộ | `@tensorflow/tfjs` | Nạp và chạy thử mô hình MobileNetV2 trên trình duyệt |
| Font chữ | Google Fonts (`Plus Jakarta Sans`, `Source Serif 4`) | Hỗ trợ hiển thị tiếng Việt có dấu rõ nét |

---

## 4. Nguồn gốc & bản quyền toàn bộ 18 ảnh mẫu / ảnh thử

Nhãn Xanh **không** sử dụng ảnh do AI vẽ làm mẫu kiểm tra. Toàn bộ 18 ảnh dưới đây được tải từ **Wikimedia Commons** (nén cục bộ tối đa 640 px trong `public/samples/`) với giấy phép mở hợp lệ.

### 4.1. Tập 15 ảnh mẫu tham chiếu (5 ảnh × 3 lớp)

| Mã ảnh | Nhóm | Nội dung & ghi chú thực vật | Tác giả / Nguồn Wikimedia Commons | Giấy phép |
| --- | --- | --- | --- | --- |
| `cr_01.jpg` | `choi_rong` *(tạm)* | Chổi rồng do phytoplasma trên *Parthenium hysterophorus* | Amityadav8 | CC BY-SA 4.0 |
| `cr_02.jpg` | `choi_rong` *(tạm)* | Triệu chứng chổi rồng vàng lá (*Ash Yellows*) | William Jacobi, CSU (Bugwood.org) | CC BY 3.0 us |
| `cr_03.jpg` | `choi_rong` *(tạm)* | Chồi mọc chụm dày trên cây táo (*Hexenbesen-Apfel*) | Wikimedia Commons | Giấy phép mở Wikimedia |
| `cr_04.jpg` | `choi_rong` *(tạm)* | Bệnh chổi rồng do phytoplasma trên tre (*Bamboo Phytoplasma*) | Wikimedia Commons | Giấy phép mở Wikimedia |
| `cr_05.jpg` | `choi_rong` *(tạm)* | Chồi non biến dạng tụ chùm trên cây ô liu | Wikimedia Commons | Giấy phép mở Wikimedia |
| `he_01.jpg` | `healthy` | Tán lá nhãn khỏe mạnh (*Dimocarpus longan*) | Gihan Jayaweera | CC BY-SA 3.0 |
| `he_02.jpg` | `healthy` | Lộc non nhãn đỏ hồng tự nhiên tại Periya | Wikimedia Commons | Giấy phép mở Wikimedia |
| `he_03.jpg` | `healthy` | Cành lá nhãn trưởng thành thuôn dài | Wikimedia Commons | Giấy phép mở Wikimedia |
| `he_04.jpg` | `healthy` | Lá nhãn khỏe ngoài vườn dưới nắng (`Starr 070910-9467`) | Forest & Kim Starr | CC BY 3.0 us |
| `he_05.jpg` | `healthy` | Cận cảnh lá non và cuống nhãn bình thường (`Starr 080117-2181`) | Forest & Kim Starr | CC BY 3.0 us |
| `nl_01.jpg` | `khong_phai_la_nhan` | Chùm quả nhãn tươi trên cây | Dinkum | CC0 |
| `nl_02.jpg` | `khong_phai_la_nhan` | Quả nhãn bóc vỏ và chùm quả trên tay | Zenyrgarden | CC BY-SA 4.0 |
| `nl_03.jpg` | `khong_phai_la_nhan` | Các quả nhãn tròn trên nền sáng (`Dimocarpus longan (2)`) | Dinkun Chen | CC BY-SA 4.0 |
| `nl_04.jpg` | `khong_phai_la_nhan` | Hạt nhãn nâu bóng trên nền vải tối (`Dimocarpus longan-3`) | Yercaud-elango | CC BY-SA 4.0 |
| `nl_05.jpg` | `khong_phai_la_nhan` | Gốc và vỏ thân cây nhãn | Wikimedia Commons | Giấy phép mở Wikimedia |

### 4.2. Tập 3 ảnh thử nghiệm tách biệt (không trùng 15 ảnh trên)

| Mã ảnh | Mục tiêu thử | Nội dung & ghi chú thực vật | Tác giả / Nguồn Wikimedia Commons | Giấy phép |
| --- | --- | --- | --- | --- |
| `test_01_choi_rong.jpg` | `choi_rong` *(tạm)* | Chổi rồng trên cây thông (*Candidatus Phytoplasma pini*) | jacilluch | CC BY-SA 2.0 |
| `test_02_healthy.jpg` | `healthy` | Cành lá nhãn khỏe mạnh ở vườn ươm (`Starr 070906-8565`) | Forest & Kim Starr | CC BY 3.0 us |
| `test_03_not_leaf.jpg` | `khong_phai_la_nhan` | Ảnh cận một quả nhãn đơn lẻ (`Dimocarpus longan (4)`) | Dinkun Chen | CC BY-SA 4.0 |

> **Minh bạch học thuật:** 6 ảnh `choi_rong` nêu trên là **ảnh minh họa tạm thời triệu chứng chổi rồng từ các loài cây khác** do chưa đủ ảnh nhãn chổi rồng mở trên Wikimedia Commons. Đội sẽ thay thế bằng ảnh thực địa vườn nhãn địa phương ở các vòng tiếp theo.

---

## 5. Cam kết an toàn thông tin, quyền riêng tư & bảo mật

- **Không thu thập dữ liệu cá nhân hay GPS gốc:** Ứng dụng không yêu cầu đăng nhập, họ tên, số điện thoại hay địa chỉ. Nếu người dùng tự cấp quyền **Vị trí** để xem thời tiết vùng, tọa độ gốc được làm tròn ngay trên thiết bị về tâm vùng (~11 km+) và hủy tức thì — không bao giờ lưu vào `localStorage`, gửi lên Firestore hay ghi log trên máy chủ.
- **Bảo vệ khóa API & mật khẩu:** `GEMINI_API_KEY`, `OPENAI_COMPAT_API_KEY` và `DEV_MODE_PASSCODE` chỉ được cấu hình ở phía máy chủ qua biến môi trường (không đưa vào mã nguồn giao diện, không commit tệp `.env`).
- **Quyền kiểm soát của người dùng:** Hộp giải thích **4 quyền (`Vị trí · Mic · Ảnh · Camera`)** chỉ hiện khi người dùng bấm dùng tính năng liên quan; ảnh người dùng chỉ gửi lên Firestore (ẩn danh, nén nhẹ ≤ ~78 KB) khi bật công tắc đồng ý; mọi ảnh mẫu và ảnh từ thư viện tester đều bị loại trừ.
- **Nguyên tắc an toàn nông nghiệp:** Không kê liều thuốc hóa học; luôn khuyến nghị bạn tham khảo cán bộ khuyến nông địa phương trước khi cắt tỉa hoặc xử lý vườn.