# Hồ sơ Dự án Vòng Loại — Nhãn Xanh (v0.4.2 · Thử nghiệm)

**Cuộc thi:** Giải vô địch Zenius National Championship 2026–2027 (VSAR)  
**Bảng thi:** Bảng A — Thiết kế giải pháp và xây dựng sản phẩm ứng dụng AI giải quyết vấn đề thực tiễn  
**Chủ đề mùa giải:** *"Công nghệ vì cộng đồng"*  
**Cấp học xét giải:** Trung học phổ thông (Lớp 10–12)  
**Vòng nộp:** Vòng Loại (Tháng 01/2027)

> *Ghi chú dành cho đội thi:* Điền bổ sung các ô `[Đội tự điền]` bằng thông tin thật của đội trước khi chuyển sang biểu mẫu chính thức tại `znc.zenius.edu.vn`.

---

## 1. Thông tin chung

| Mục | Nội dung |
| --- | --- |
| Tên sản phẩm | **Nhãn Xanh** — Dự án thử nghiệm hỗ trợ sàng lọc sớm một số bệnh trên cây nhãn & cung cấp thông tin tham khảo song ngữ |
| Lối vào hướng dẫn dễ dùng (`/de-dung/`) | Chạy trực tiếp từ cùng mã nguồn ứng dụng chính *(giữ hướng dẫn 5 bước có hỗ trợ giảm chuyển động)* |
| Trang giới thiệu tĩnh (`/gioi-thieu/`) | Mã nguồn tại `docs/index.html` *(thuần thông tin, không chạy AI trực tiếp tại đó, kèm công bố minh bạch 5 công cụ AI hỗ trợ)* |
| Kho mã nguồn mở (MIT) | [https://github.com/hk212z89zzz-create/Green-longan-](https://github.com/hk212z89zzz-create/Green-longan-) |
| Tên đội thi | `[Đội tự điền]` |
| Thành viên đội (02–05 HS THPT) | `[Họ tên – Lớp – Vai trò của từng thành viên]` |
| Trường THPT | `[Đội tự điền]` |
| Giáo viên hướng dẫn (nếu có) | `[Đội tự điền]` |

---

## 2. Vấn đề thực tiễn, người dùng mục tiêu & giá trị giải pháp

### 2.1. Vấn đề cần giải quyết
Bệnh **chổi rồng** (còn gọi là bệnh chùn ngọn / chổi sể trên cây nhãn *Dimocarpus longan*) là một trong những bệnh nguy hiểm nhất tại các vùng trồng nhãn ở Việt Nam. Dấu hiệu ban đầu ở lá non và chồi non (lá nhỏ, hẹp, xoăn lại, tụ thành chùm dày như bó chổi, vàng xanh nhạt) dễ bị bỏ qua hoặc nhầm với đọt non bị sâu/thiếu chất. Khi phát hiện muộn, cây giảm năng suất nặng và dễ lây lan sang các cây xung quanh.

### 2.2. Nhóm người dùng mục tiêu
- **Người trồng nhãn** (thường dùng điện thoại màn hình nhỏ hoặc cũ, tay có thể ướt/bận ngoài vườn, mạng 4G chập chờn).
- **Học sinh, sinh viên STEM & cộng tác viên khuyến nông địa phương** cần công cụ minh họa, ghi nhận và kiểm thử dữ liệu hình ảnh lá nhãn theo quy chuẩn.

### 2.3. Mục tiêu & giải pháp **Nhãn Xanh**
Mục tiêu của **Nhãn Xanh** là **hỗ trợ xác định (sàng lọc sớm) một số bệnh trên cây nhãn** (*Dimocarpus longan* — ở giai đoạn thử nghiệm hiện tại ưu tiên **bệnh chổi rồng** để làm nền móng mở rộng), đồng thời **cung cấp thông tin tham khảo** cho các bên ngoài dự án (người trồng nhãn, học sinh/nhóm STEM, cán bộ khuyến nông và đơn vị nghiên cứu). Ứng dụng web cài được như app điện thoại (**PWA**), **không cần đăng nhập**, song ngữ **Việt – Anh**:
1. **Xác định/sàng lọc nhanh qua ảnh lá/chồi nhãn:** Hiện phân loại vào 3 nhóm rõ ràng: *Nghi bệnh chổi rồng* (`choi_rong`), *Lá khỏe mạnh* (`healthy`) và *Không phải lá nhãn* (`khong_phai_la_nhan`).
2. **Giao diện 1 trang kết hợp ngữ cảnh ảnh + trò chuyện:** Người dùng gửi ảnh trực tiếp ngay trong khung chat kiểu Zalo; hệ thống kết hợp tới **12 tin nhắn gần nhất** để điều chỉnh độ giống (%) và gửi phân tích chi tiết 3 phần (*dấu hiệu trên ảnh, đối chiếu lời kể, việc cần làm tiếp theo*).
3. **Cơ chế an toàn khi AI chưa chắc chắn:** Nếu độ tin cậy thấp hơn ngưỡng (mặc định 70%), ứng dụng bật **4 câu hỏi xác nhận triệu chứng** để cập nhật xác suất kiểu Bayesian nhẹ và hướng dẫn bước tiếp theo an toàn.
4. **Chế độ 2 AI ($0 tùy chọn), nguồn kiểm duyệt, thời tiết vùng & trích dẫn:** Hỗ trợ chuyển nhanh giữa AI máy chủ (ưu tiên tùy chọn AI ngoài chuẩn OpenAI như OpenRouter `$0` hoặc Gemini `gemini-3.5-flash-lite`), **MobileNetV2 cục bộ + AI 2 giải thích ngắn** (`POST /api/explain`) và chế độ **Đối chiếu 2 AI**; kèm lệnh web an toàn trong chat. Người dùng bấm nút **Nguồn** để bật/tắt 6 tài liệu kiểm duyệt offline theo từng đoạn chat (SOFRI, Cục BVTV / Khuyến nông Quốc gia, VAAS, *Dimocarpus longan*), lấy thời tiết vùng miễn phí **Open-Meteo (CC BY 4.0)** bằng cách chọn tỉnh thủ công hoặc làm tròn tọa độ về tâm vùng (không lưu GPS gốc), quản lý gọn **4 quyền (`Vị trí · Mic · Ảnh · Camera`)** và bấm xem trích đoạn nguồn ngay dưới mỗi câu trả lời.
5. **Kho thông tin tham khảo offline:** Tích hợp sẵn **10.000 câu hỏi gốc song ngữ** (`public/data/faq_10000/`) cùng **công cụ sinh biến thể 1.000.000 tổ hợp tham khảo ban đầu** (có suy luận câu hỏi khó, giả định, so sánh và cảnh báo an toàn thuốc; ghi rõ 1.000.000 là không gian tổ hợp theo mẫu, không phải 1.000.000 câu chuyên gia đã kiểm duyệt độc lập), lưu lịch sử chat cục bộ trên máy.
6. **Tách bạch chế độ người dùng và nhà phát triển (Dev Mode):** Người dùng chỉ thấy giao diện gọn gàng (**Nguồn**, Camera, Ảnh từ tệp, Micro, 2 ảnh mẫu nhanh, công tắc **Đóng góp mẫu ẩn danh** kèm nút **`!`**). Tester/nhóm nghiên cứu mở khóa Dev Mode (nhấn 7 lần vào logo Nhãn Xanh + mật khẩu xác thực phía máy chủ) để dùng trung tâm 5 tab **Huấn luyện, STEM (6 giống ẩn danh) & Mô hình**, bộ mô phỏng 15+3 ảnh và nạp mô hình **MobileNetV2 (TF.js)**.

---

## 3. Sơ đồ khối chức năng AI cốt lõi

Sản phẩm tích hợp **AI hoạt động thực tế trong thời gian chạy** (không chỉ dùng AI để viết mã nguồn):

```text
┌──────────────────────────────────────────────────────────────────────┐
│  1. ĐẦU VÀO (Người trồng nhãn / Tester)                               │
│   ├── Ảnh lá / chồi nhãn (Camera sau, thư viện máy, hoặc ảnh mẫu)    │
│   └── Ngữ cảnh lời kể gần đây bên mục Trò chuyện (tối đa 12 tin)     │
└───────────────────────────────┬──────────────────────────────────────┘
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  2. TIỀN XỬ LÝ & BẢO MẬT (Trình duyệt + Máy chủ Express trung gian)  │
│   ├── Kiểm tra định dạng, nén ảnh tối ưu băng thông 4G & RAM         │
│   ├── Ẩn hoàn toàn API key & mật khẩu Dev ở phía máy chủ             │
│   └── Tùy chọn chạy MobileNetV2 cục bộ (TF.js) khi tester nạp mô hình│
└───────────────────────────────┬──────────────────────────────────────┘
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  3. XỬ LÝ AI CỐT LÕI (Phân loại có cấu trúc + Kiểm tra ngưỡng)       │
│   ├── Trả xác suất cho 3 lớp: choi_rong | healthy | khong_phai_la_nhan│
│   ├── Kết hợp lời kể -> điều chỉnh độ giống % & tóm tắt ngữ cảnh     │
│   └── Ngưỡng tin cậy động (mặc định 70%): thấp hơn -> bật 4 câu hỏi  │
│       xác nhận triệu chứng (cập nhật xác suất kiểu Bayesian nhẹ)     │
└───────────────────────────────┬──────────────────────────────────────┘
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  4. ĐẦU RA & AN TOÀN NÔNG NGHIỆP                                     │
│   ├── Mục Sàng lọc: nhãn, độ giống %, báo đã đồng bộ sang Trò chuyện │
│   ├── Mục Trò chuyện: giải thích chi tiết 3 phần (dấu hiệu trên ảnh, │
│   │   đối chiếu lời kể, việc cần làm) + khuyến nghị cán bộ khuyến nông│
│   └── Không kê liều thuốc hóa học; chỉ lưu mẫu ẩn danh khi bật đồng ý│
└──────────────────────────────────────────────────────────────────────┘
```

---

## 4. Lý do lựa chọn công nghệ (Cấp THPT)

| Quyết định kỹ thuật | Lựa chọn của đội | Lý do & lợi ích thực tế |
| --- | --- | --- |
| **Kiến trúc Full-stack (React/Vite + Express)** | Không gọi API AI trực tiếp từ trình duyệt | Đảm bảo **không lộ khóa API** khi công khai mã nguồn/web (đáp ứng Mục IV.2). |
| **AI thị giác trả JSON theo schema cố định** | Đầu ra gồm `label`, `confidence`, `probabilities`, `observations`, `contextUsed`, `contextSummary`, `detailedExplanation` | Tránh câu trả lời lan man, dễ hiển thị nhất quán cho người dùng, dễ kiểm tra ngưỡng tin cậy và tự động hóa kiểm thử. |
| **Cổng loại bỏ (`khong_phai_la_nhan`)** | Có lớp thứ 3 riêng cho ảnh ngoài lá nhãn | Tránh ép mô hình gán bừa ảnh quả nhãn, bàn tay, vật dụng hoặc cây loài khác thành lá khỏe/bệnh. |
| **Cơ chế hỏi xác nhận Bayesian nhẹ** | 4 câu hỏi triệu chứng khi độ tin cậy < ngưỡng | Kết hợp quan sát thực tế ngoài vườn của người trồng với dự đoán ảnh, giảm quyết định vội khi ánh sáng xấu. |
| **Hỗ trợ song song MobileNetV2 (TF.js)** | Cho phép tester nạp mô hình riêng `.json`/`.bin` | Hướng tới chạy hoàn toàn offline không tốn phí API ở Vòng Sơ khảo / Chung kết khi nhóm thu thập đủ ảnh nhãn thực địa. |
| **Lưu trữ phân tầng rõ ràng** | `IndexedDB` cho ảnh tester (offline); `localStorage` cho lịch sử chat chữ; **Firestore chỉ-ghi** cho mẫu đóng góp ẩn danh | Tách biệt ảnh kiểm thử nội bộ với dữ liệu thực địa, không thu thập tên/SĐT/GPS, ngăn người lạ đọc/sửa/xóa dữ liệu cộng đồng. |

---

## 5. Kết quả thử nghiệm mô phỏng ban đầu (thực tế)

Để kiểm chứng sơ bộ luồng phân loại và cổng từ chối, nhóm chuẩn bị **15 ảnh mẫu tạm** (5 ảnh/nhóm) và **3 ảnh thử nghiệm hoàn toàn tách biệt** ngoài tập mẫu (lưu trữ công khai có ghi công từ Wikimedia Commons).

| Mã ảnh thử | Mô tả ảnh (ngoài tập 15 mẫu) | Nhãn kỳ vọng | Kết quả AI thực tế | Độ tin cậy | Độ trễ | Nhận xét khách quan |
| --- | --- | --- | --- | ---: | ---: | --- |
| `test_01_choi_rong` | Chổi rồng trên cây thông (*Candidatus Phytoplasma pini*) | `choi_rong` *(tạm)* | `khong_phai_la_nhan` | **94%** | ~6.7s | **Phát hiện quan trọng:** AI từ chối đúng loài vì đây là cây lá kim không phải lá nhãn, nhưng trong phần quan sát vẫn nhận ra *"lá dạng kim mọc chụm thành bụi dày bất thường dạng chổi rồng"*. |
| `test_02_healthy` | Cành lá nhãn khỏe mạnh (*Dimocarpus longan*) | `healthy` | `healthy` | **94%** | ~24.1s | Khớp đúng; mô tả rõ phiến lá thuôn dài, xanh đều, gân rõ, không xoăn chụm. |
| `test_03_not_leaf` | Chụp cận một quả nhãn trên nền sáng | `khong_phai_la_nhan` | `khong_phai_la_nhan` | **99%** | ~6.7s | Khớp đúng; xác nhận rõ không có lá/chồi nhãn trong khung hình. |

**Kết luận kiểm thử ban đầu:** `2/3` ảnh khớp nhãn mục tiêu theo kịch bản tạm; **`3/3` ảnh nhận diện hợp lý về mặt thực vật học**. Cổng từ chối ngoài loài hoạt động rất chặt chẽ.

---

## 6. Phân tích dữ liệu, hạn chế, sai lệch & rủi ro

1. **Giới hạn ảnh bệnh chổi rồng thật (`choi_rong`):** Hiện kho ảnh mở trên Wikimedia Commons chưa đủ ảnh bệnh chổi rồng thật trên cây nhãn (*Dimocarpus longan*). Do đó, 5 ảnh mẫu và 1 ảnh thử nhóm `choi_rong` hiện là **ảnh minh họa tạm thời triệu chứng chổi rồng ở các loài cây khác** (Parthenium, Ash, táo, tre, ô liu, thông). Đây là nguyên nhân khiến `test_01` bị cổng từ chối loại đúng. Nhóm **không** dùng các ảnh chéo loài này để huấn luyện mô hình phân loại lá nhãn chính thức.
2. **Nguy cơ nhầm lẫn thực tế ngoài vườn:**
   - Đọt non nhãn khỏe thường có màu đỏ hồng/vàng nhạt (như mẫu `he_02`), có thể bị người dùng mới chụp nhầm là lá bệnh.
   - Chụp ngược sáng, rung tay, quá xa hoặc có cả quả lẫn lá trong khung hình dễ làm giảm độ tin cậy dưới 70%.
3. **Rủi ro phụ thuộc mạng & chi phí AI máy chủ:** Khi ở giữa vườn mất sóng 4G, chức năng phân tích ảnh trực tuyến không hoạt động (ứng dụng chuyển sang nhắc lỗi thân thiện và vẫn mở được **6 tài liệu kiểm duyệt + 10.000 câu hỏi gốc / 1.000.000 tổ hợp offline**, hoặc dùng MobileNetV2 cục bộ khi đã nạp mô hình).
4. **An toàn nông nghiệp:** AI chỉ đóng vai trò **sàng lọc ban đầu**, không thay thế chẩn đoán của cán bộ khuyến nông. Ứng dụng tuyệt đối không kê liều thuốc bảo vệ thực vật.
5. **Quyền riêng tư & bảo mật:** Không lưu thông tin định danh cá nhân hay tọa độ GPS gốc (nếu cấp quyền vị trí để xem thời tiết vùng, tọa độ được làm tròn ngay trên thiết bị về tâm vùng rồi hủy); mật khẩu Dev Mode xác thực hoàn toàn phía máy chủ (không lưu cứng trong mã nguồn giao diện); biến `DEV_MODE_PASSCODE` cần được đặt cố định khi triển khai chính thức.

---

## 7. Lộ trình phát triển kế tiếp

- **Vòng Sơ khảo (Tháng 03/2027 — MVP & Video demo 3–5 phút):**
  - Thu thập **bộ ảnh thực địa vườn nhãn địa phương** theo quy chuẩn đặt tên STEM (`Giống_TìnhTrạng_BộPhận_STT.jpg`) bằng chính công cụ **Thư viện tester (IndexedDB)** đã tích hợp, thay thế hoàn toàn 6 ảnh chổi rồng chéo loài tạm.
  - Thực hiện kiểm tra chéo 2 người trên từng ảnh trước khi đưa vào huấn luyện **MobileNetV2 (TF.js)** để so sánh độ chính xác giữa AI trực tuyến và mô hình chạy offline trên điện thoại.
  - Mở rộng bảng kiểm thử lên ≥ 30 ảnh thực tế (bao gồm cả lá non đỏ, ảnh ngược sáng, lá bị đốm nâu/thiếu chất để đo độ nhạy và tỷ lệ dương tính giả).
- **Vòng Chung kết Quốc gia (Tháng 04/2027 — Hoàn thiện & cải tiến):**
  - Xây dựng ma trận nhầm lẫn (*Confusion Matrix*), đo Precision/Recall cho từng lớp và báo cáo đầy đủ cải tiến sau khi tinh chỉnh ngưỡng tin cậy.
  - Tối ưu tốc độ phản hồi và thử nghiệm trực tiếp với người trồng nhãn địa phương (ghi nhận phản hồi trải nghiệm thật).