# Security Policy

**Nhãn Xanh (`v0.4.x` · Thử nghiệm / Experimental)** là một **dự án tập sự** mã nguồn mở (**MIT**) hỗ trợ sàng lọc tham khảo ban đầu trên cây nhãn (*Dimocarpus longan*). Nhóm rất trân trọng các góp ý giúp phát hiện và khắc phục sớm lỗ hổng bảo mật, quyền riêng tư hoặc an toàn nông nghiệp.

*(English summary follows each section below.)*

---

## Supported Versions

Bảng dưới đây ghi rõ các nhánh phiên bản hiện đang được nhận bản vá bảo mật (chỉ duy trì nhánh thử nghiệm mới nhất):

| Version | Supported | Notes / Ghi chú |
| ------- | --------- | --------------- |
| `0.4.x` (`v0.4.1`) | :white_check_mark: | Bản thử nghiệm hiện tại — tiếp nhận báo lỗi & bản vá bảo mật |
| `0.3.x` | :x: | Ngừng hỗ trợ (vui lòng nâng cấp lên `0.4.x`) |
| `0.2.x` | :x: | Ngừng hỗ trợ |
| `< 0.2` | :x: | Ngừng hỗ trợ |

---

## Reporting a Vulnerability

### Nơi gửi báo cáo (Where to Report)
- **Kênh riêng tư (Bắt buộc với lỗ hổng bảo mật):** Gửi báo cáo kín qua tính năng **Private Vulnerability Reporting** trên GitHub của kho mã nguồn tại tab **Security → Advisories → Report a vulnerability**:
  `https://github.com/hk212z89zzz-create/Green-longan-/security/advisories/new`
- **Lưu ý bảo mật:** Tuyệt đối **không** đăng chi tiết khai thác (exploit payload), tệp `.env`, API key hay dữ liệu nhạy cảm lên GitHub Issues công khai, Pull Request hoặc mạng xã hội. Để bảo vệ quyền riêng tư của thành viên dự án tập sự, nhóm không tiếp nhận báo cáo lỗ hổng qua email cá nhân.
- Với lỗi giao diện thông thường không liên quan đến bảo mật, bạn có thể mở GitHub Issue hoặc dùng hộp thoại **Báo lỗi & đánh giá** ẩn danh ngay trong ứng dụng.

### Nội dung nên đính kèm (What to Include)
- Phiên bản hoặc commit bị ảnh hưởng và môi trường chạy (trình duyệt/điện thoại/Node.js).
- Mô tả rõ ràng các bước tái hiện (Proof of Concept an toàn, không phá hoại dữ liệu thật).
- Tác động dự kiến (ví dụ: rò rỉ biến môi trường, vượt qua `firestore.rules`, SSRF ở `server.ts`, XSS, vượt rào chắn kê liều thuốc hóa học, hoặc lộ GPS gốc).

### Thời gian phản hồi & quy trình xử lý (Updates & Disclosure Process)
1. **Xác nhận tiếp nhận:** Nhóm cố gắng phản hồi xác nhận đã nhận báo cáo trong vòng **3–5 ngày làm việc**.
2. **Cập nhật tiến độ:** Với các báo cáo hợp lệ đang xử lý, bạn sẽ nhận được cập nhật trạng thái tối thiểu **7 ngày một lần** cho đến khi bản vá được phát hành.
3. **Nếu báo cáo được chấp nhận (Accepted):**
   - Nhóm sẽ trao đổi trực tiếp trong GitHub Security Advisory, xây dựng bản vá trên nhánh `0.4.x`, bổ sung ca kiểm thử trong `npm run verify` và phát hành bản cập nhật sớm nhất có thể.
   - Nếu bạn đồng ý, nhóm sẽ ghi nhận đóng góp (credit) trong ghi chú phát hành (Release Notes) sau khi bản vá được công bố.
4. **Nếu báo cáo bị từ chối (Declined):**
   - Nhóm sẽ phản hồi lý do cụ thể (ví dụ: lỗi chỉ tái hiện khi tự tắt bảo vệ, nằm ở dịch vụ bên thứ ba ngoài phạm vi mã nguồn, hoặc hành vi thiết kế dự kiến như lưu lịch sử chat cục bộ trên trình duyệt người dùng).

### Phạm vi ưu tiên bảo vệ (Security Scope)
- **Trong phạm vi:** Rò rỉ khóa API (`GEMINI_API_KEY`, `OPENAI_COMPAT_API_KEY`, `DEV_MODE_PASSCODE`), vượt xác thực Dev Mode (`/api/dev/*`), lỗi SSRF/injection trong `server.ts`, nới lỏng hoặc vượt quy tắc `firestore.rules`, lỗi XSS/CSV injection trong báo cáo, rò rỉ tọa độ GPS gốc/PII, và lỗi vượt lớp chặn không kê liều thuốc bảo vệ thực vật.
- **Ngoài phạm vi:** Tấn công dò quét tự động gây nghẽn giới hạn truy cập (DoS/flood) vào máy chủ thử nghiệm hoặc lỗ hổng thuộc hạ tầng bên thứ ba (Google, Wikipedia, Open-Meteo, Firebase).

---

## English Summary — Reporting a Vulnerability

- **Where to report:** Use GitHub **Private Vulnerability Reporting** (`Security` tab → `Report a vulnerability` at `https://github.com/hk212z89zzz-create/Green-longan-/security/advisories/new`). Do **not** disclose secrets or exploit details in public Issues/PRs, and do not send reports to personal emails.
- **Cadence:** Initial acknowledgment within **3–5 business days** and progress updates at least every **7 days** while under investigation.
- **Accepted reports:** Patched in `0.4.x` with automated regression checks (`npm run verify`) and optional reporter attribution upon coordinated disclosure.
- **Declined reports:** Closed with a clear explanation when out of scope (e.g., third-party infrastructure issues, automated DoS flooding, or intentional local-only browser storage behavior).