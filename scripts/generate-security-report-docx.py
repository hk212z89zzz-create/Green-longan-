#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate a formatted Vietnamese Word (.docx) security audit report for Nhan Xanh v0.4.1
using pure Python standard library OpenXML (no python-docx dependency required)."""

import datetime
import html
import os
import zipfile


def esc(text: str) -> str:
    return html.escape(str(text), quote=False)


def run_xml(text: str, bold=False, italic=False, color="1F2937", size=20, font="Calibri"):
    b = "<w:b/>" if bold else ""
    i = "<w:i/>" if italic else ""
    return (
        f"<w:r>"
        f"<w:rPr>"
        f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/>'
        f"{b}{i}"
        f'<w:color w:val="{color}"/>'
        f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>'
        f"</w:rPr>"
        f'<w:t xml:space="preserve">{esc(text)}</w:t>'
        f"</w:r>"
    )


def p_xml(runs, space_before=0, space_after=100, align="left", line=276, shading=None, left_border=None, indent_left=0, keep_next=False):
    ppr_parts = []
    if align != "left":
        ppr_parts.append(f'<w:jc w:val="{align}"/>')
    ppr_parts.append(f'<w:spacing w:before="{space_before}" w:after="{space_after}" w:line="{line}" w:lineRule="auto"/>')
    if indent_left:
        ppr_parts.append(f'<w:ind w:left="{indent_left}"/>')
    if shading:
        ppr_parts.append(f'<w:shd w:val="clear" w:color="auto" w:fill="{shading}"/>')
    if left_border:
        ppr_parts.append(
            f'<w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="{left_border}"/></w:pBdr>'
        )
    if keep_next:
        ppr_parts.append("<w:keepNext/>")
    ppr = "<w:pPr>" + "".join(ppr_parts) + "</w:pPr>"
    return f"<w:p>{ppr}{''.join(runs)}</w:p>"


def heading1(text: str):
    return p_xml(
        [run_xml(text, bold=True, color="14532D", size=30)],
        space_before=280,
        space_after=120,
        left_border="15803D",
        shading="F0FDF4",
        keep_next=True,
    )


def heading2(text: str):
    return p_xml(
        [run_xml(text, bold=True, color="166534", size=24)],
        space_before=200,
        space_after=80,
        keep_next=True,
    )


def body_p(text: str, bold_prefix: str = "", space_after=90, color="1F2937"):
    runs = []
    if bold_prefix:
        runs.append(run_xml(bold_prefix, bold=True, color="111827", size=20))
    runs.append(run_xml(text, color=color, size=20))
    return p_xml(runs, space_after=space_after)


def bullet_p(text: str, bold_prefix: str = ""):
    runs = [run_xml("•  ", bold=True, color="15803D", size=20)]
    if bold_prefix:
        runs.append(run_xml(bold_prefix, bold=True, color="111827", size=20))
    runs.append(run_xml(text, color="1F2937", size=20))
    return p_xml(runs, space_after=60, indent_left=240)


def cell_xml(content_paragraphs, width_dxa: int, fill=None, valign="center"):
    shd = f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>' if fill else ""
    tc_pr = (
        f"<w:tcPr>"
        f'<w:tcW w:w="{width_dxa}" w:type="dxa"/>'
        f"{shd}"
        f'<w:tcMar>'
        f'<w:top w:w="90" w:type="dxa"/>'
        f'<w:bottom w:w="90" w:type="dxa"/>'
        f'<w:left w:w="110" w:type="dxa"/>'
        f'<w:right w:w="110" w:type="dxa"/>'
        f"</w:tcMar>"
        f'<w:vAlign w:val="{valign}"/>'
        f"</w:tcPr>"
    )
    return f"<w:tc>{tc_pr}{''.join(content_paragraphs)}</w:tc>"


def table_xml(headers, rows, col_widths, header_fill="14532D", row_fills=None, cell_fills=None):
    total_w = sum(col_widths)
    tbl_pr = (
        "<w:tblPr>"
        f'<w:tblW w:w="{total_w}" w:type="dxa"/>'
        '<w:tblLayout w:type="fixed"/>'
        "<w:tblBorders>"
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:bottom w:val="single" w:sz="8" w:space="0" w:color="14532D"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
        "</w:tblBorders>"
        "</w:tblPr>"
    )
    grid = "<w:tblGrid>" + "".join(f'<w:gridCol w:w="{w}"/>' for w in col_widths) + "</w:tblGrid>"
    trs = []
    # Header row
    header_cells = [
        cell_xml(
            [p_xml([run_xml(h, bold=True, color="FFFFFF", size=18)], space_after=0, line=240)],
            w,
            fill=header_fill,
        )
        for h, w in zip(headers, col_widths)
    ]
    trs.append("<w:tr><w:trPr><w:tblHeader/></w:trPr>" + "".join(header_cells) + "</w:tr>")
    # Data rows
    for r_idx, row in enumerate(rows):
        base_fill = (row_fills[r_idx] if row_fills else None) or ("F8FAFC" if r_idx % 2 == 1 else "FFFFFF")
        tcs = []
        for c_idx, (val, w) in enumerate(zip(row, col_widths)):
            override = cell_fills.get((r_idx, c_idx)) if cell_fills else None
            fill = override[0] if override else base_fill
            txt_color = override[1] if override else "1F2937"
            is_bold = override[2] if override else (c_idx == 0)
            p = p_xml([run_xml(val, bold=is_bold, color=txt_color, size=18)], space_after=0, line=240)
            tcs.append(cell_xml([p], w, fill=fill))
        trs.append("<w:tr><w:trPr><w:cantSplit/></w:trPr>" + "".join(tcs) + "</w:tr>")
    return f"<w:tbl>{tbl_pr}{grid}{''.join(trs)}</w:tbl>"


def severity_style(sev: str):
    if sev == "Cao":
        return ("FEE2E2", "991B1B", True)
    if sev == "Trung bình":
        return ("FEF3C7", "92400E", True)
    if sev == "Thấp":
        return ("DBEAFE", "1E40AF", True)
    return ("F1F5F9", "334155", True)


def status_style(st: str):
    if st.startswith("Đã"):
        return ("DCFCE7", "166534", True)
    if st.startswith("Cần cấu hình") or st.startswith("Cần quyết định"):
        return ("FEF3C7", "92400E", True)
    return ("E0F2FE", "075985", True)


def build_document_xml():
    # Page content width: A4 (11906 dxa) - margins 1000 left - 1000 right = 9906 dxa
    W = 9906
    parts = []

    # Title banner block
    parts.append(
        table_xml(
            ["BÁO CÁO RÀ SOÁT & KHẮC PHỤC BẢO MẬT — DỰ ÁN NHÃN XANH (v0.4.1 · THỬ NGHIỆM)"],
            [[
                "Ứng dụng web PWA song ngữ Việt – Anh hỗ trợ sàng lọc sớm bệnh chổi rồng trên cây nhãn (Dimocarpus longan). "
                "Tài liệu này tổng hợp đầy đủ các hạng mục bảo mật đã rà soát trên mã nguồn thực tế, "
                "các biện pháp đã được khắc phục trực tiếp trong máy chủ, và danh sách việc cần hoàn tất trước khi triển khai công khai hoặc nộp thi."
            ]],
            [W],
            header_fill="14532D",
            row_fills=["F0FDF4"],
        )
    )
    parts.append(p_xml([], space_after=80))

    # Metadata table
    parts.append(
        table_xml(
            ["Thông tin", "Chi tiết"],
            [
                ["Dự án", "Nhãn Xanh (v0.4.1 · Thử nghiệm — mã nguồn mở MIT)"],
                ["Ngày lập báo cáo", "29/12/2026"],
                ["Phạm vi kiểm tra", "server.ts, firestore.rules, firebase-applet-config.json, .env.example, scripts/package-zip.py, package.json, bun.lock và các thành phần liên quan trong src/"],
                ["Phương pháp", "Rà soát tĩnh mã nguồn, đối chiếu quy tắc Firestore, kiểm tra phụ thuộc (bun audit), xác minh kịch bản kiểm thử và chạy toàn bộ bộ kiểm thử tự động (npm run verify)"],
                ["Giới hạn kiểm tra", "Chưa chạy kiểm thử quy tắc Firestore trên trình giả lập trực tiếp và chưa kiểm thử thâm nhập mạng trên môi trường triển khai công khai"],
            ],
            [2500, W - 2500],
            header_fill="166534",
        )
    )

    # Section 1: Executive Summary
    parts.append(heading1("1. Tóm tắt điều hành"))
    parts.append(
        body_p(
            "Qua đợt rà soát đối chiếu trực tiếp trên mã nguồn hiện tại của dự án Nhãn Xanh, hệ thống nhìn chung đã có nền tảng an toàn tốt: "
            "khóa Gemini chỉ được giữ ở phía máy chủ, mật khẩu chế độ nhà phát triển được băm và so sánh an toàn thời gian, "
            "quy tắc Firestore mặc định từ chối toàn bộ quyền truy cập công khai, và gói tải mã nguồn đã loại bỏ các thư mục nội bộ cùng biến môi trường bí mật."
        )
    )
    parts.append(
        body_p(
            "Đợt kiểm tra ghi nhận 11 hạng mục bảo mật và vận hành (2 mức Cao, 4 mức Trung bình, 4 mức Thấp, 1 mức Thông tin). "
            "Sau đợt khắc phục quy mô lớn, 8 hạng mục đã được xử lý hoặc xác minh an toàn trong mã nguồn, và 3 hạng mục còn lại cần cấu hình bên ngoài hoặc theo dõi phụ thuộc."
        )
    )

    summary_rows = [
        ["Cao", "2", "1 đã khắc phục (BM-01)", "1 cần cấu hình Firebase (BM-02)"],
        ["Trung bình", "4", "3 đã khắc phục/xác minh (BM-03, BM-04, BM-06)", "1 cần quyết định kiến trúc (BM-05)"],
        ["Thấp", "4", "3 đã bảo vệ/đồng bộ (BM-07, BM-08, BM-09)", "1 cần theo dõi phụ thuộc (BM-10)"],
        ["Thông tin", "1", "1 đã xác minh an toàn (BM-11)", "Không cần sửa mã"],
        ["Tổng cộng", "11", "8 mục an toàn / đã xử lý", "3 mục cấu hình / theo dõi thêm"],
    ]
    sum_fills = {
        (0, 0): severity_style("Cao"),
        (1, 0): severity_style("Trung bình"),
        (2, 0): severity_style("Thấp"),
        (3, 0): severity_style("Thông tin"),
        (4, 0): ("DCFCE7", "14532D", True),
        (4, 1): ("DCFCE7", "14532D", True),
        (4, 2): ("DCFCE7", "14532D", True),
        (4, 3): ("DCFCE7", "14532D", True),
    }
    parts.append(
        table_xml(
            ["Mức độ", "Số lượng", "Đã xử lý / xác minh", "Cần cấu hình / theo dõi"],
            summary_rows,
            [1700, 1100, 3550, W - 6350],
            cell_fills=sum_fills,
        )
    )

    # Section 2: Detailed Findings
    parts.append(heading1("2. Bảng đối chiếu chi tiết 11 hạng mục (BM-01 đến BM-11)"))
    findings = [
        (
            "BM-01",
            "Cao",
            "Hạn mức toàn cục mỗi ngày cho API Gemini phía máy chủ",
            "server.ts (/api/bridge/consult), .env.example",
            "Trước khi vá, /api/bridge/consult chỉ giới hạn 30 lượt/10 phút theo từng IP nên người dùng đổi IP liên tục có thể làm cạn hạn mức khóa Gemini.",
            "Đã khắc phục trong mã",
            "Đã bổ sung bộ đếm toàn cục theo ngày UTC (mặc định GOOGLE_AI_DAILY_LIMIT=300). Khi chạm trần, máy chủ trả HTTP 429 và chuyển mượt về kho 100 triệu tình huống offline."
        ),
        (
            "BM-02",
            "Cao",
            "Chưa bật Firebase App Check",
            "firebase-applet-config.json (recaptchaSiteKey rỗng)",
            "Cấu hình Firebase web là công khai theo thiết kế. Khi recaptchaSiteKey còn rỗng, bên thứ ba có thể gửi hàng loạt bản ghi đóng góp hợp lệ về mặt cấu trúc vào screening_submissions.",
            "Cần cấu hình thêm",
            "Đăng ký khóa reCAPTCHA v3 / Enterprise trên Firebase Console, điền recaptchaSiteKey, gọi initializeAppCheck ở phía trình duyệt và bật chế độ enforce cho Firestore."
        ),
        (
            "BM-03",
            "Trung bình",
            "Giới hạn thử sai mật khẩu Dev Mode toàn cục",
            "server.ts (checkRateLimit, recordFailedAttempt)",
            "Trước khi vá, bộ đếm 8 lần sai/10 phút chỉ áp dụng theo từng IP. Kẻ tấn công đổi nhiều IP có thể đoán mật khẩu chế độ nhà phát triển.",
            "Đã khắc phục trong mã",
            "Đã thêm trần toàn cục DEV_GLOBAL_MAX_FAILED_ATTEMPTS = 60 lần sai/10 phút bên cạnh giới hạn 8 lần/10 phút theo từng IP."
        ),
        (
            "BM-04",
            "Trung bình",
            "Kiểm soát nội dung gói tải mã nguồn công khai",
            "scripts/package-zip.py, server.ts (/api/download-project)",
            "Cần bảo đảm tệp .zip công khai không chứa thư mục nội bộ (.aistudio/), tệp .env thật, node_modules, bản dựng tạm hay tệp khóa.",
            "Đã bảo vệ / xác minh",
            "Script đóng gói đã loại trừ .aistudio, .git, node_modules, dist, dist-server, .cache, .pyc và mọi tệp .env* (chỉ giữ .env.example). Đã xác minh tệp nén sạch 0 mục nhạy cảm."
        ),
        (
            "BM-05",
            "Trung bình",
            "Phân quyền quản trị hộp thư qua /admins/{uid} (không lưu email cá nhân)",
            "firestore.rules, src/shared/userReports.ts",
            "Trước đây địa chỉ email quản trị từng nằm trong quy tắc và mã nguồn; nay cần đảm bảo không để lộ email cá nhân nào trong kho mã.",
            "Đã khắc phục trong mã",
            "Đã xóa hoàn toàn email cá nhân khỏi firestore.rules và mã nguồn giao diện; chuyển sang kiểm tra tài liệu /admins/{uid} kèm trường đích mờ 'project_inbox'."
        ),
        (
            "BM-06",
            "Trung bình",
            "Công bố việc gửi IP tới dịch vụ định vị ipwho.is",
            "server.ts (/api/location/auto), i18n.ts, SourcesContextSheet.tsx, AboutProjectModal.tsx, docs/index.html",
            "Khi dùng tính năng tự nhận diện vùng theo IP, máy chủ gửi địa chỉ IP công cộng tới ipwho.is (đã băm SHA-256 khi lưu đệm, không ghi log GPS gốc).",
            "Đã khắc phục trong mã",
            "Đã công bố rõ ràng song ngữ Việt – Anh tại hộp thoại vị trí, bảng Nguồn tham khảo, Giới thiệu dự án và trang /gioi-thieu/."
        ),
        (
            "BM-07",
            "Thấp",
            "Tin cậy tiêu đề X-Forwarded-For có kiểm soát",
            "server.ts (dòng 79–87, getClientIp)",
            "Nếu đọc trực tiếp header X-Forwarded-For khi không có proxy đáng tin, người gọi có thể tự giả IP để vượt giới hạn tốc độ.",
            "Đã bảo vệ / xác minh",
            "getClientIp chỉ dùng req.ip || req.socket.remoteAddress và trust proxy chỉ bật theo TRUST_PROXY_HOPS, NODE_ENV=production hoặc Cloud Run (K_SERVICE)."
        ),
        (
            "BM-08",
            "Thấp",
            "Tiêu đề bảo mật HTTP và tùy chọn chống nhúng iframe",
            "server.ts (dòng 89–100)",
            "Cần các tiêu đề chống đoán kiểu MIME, bảo vệ quyền camera/vị trí, HSTS và tùy chọn chống nhúng iframe trên tên miền độc lập.",
            "Đã khắc phục trong mã",
            "Đã bật nosniff, Referrer-Policy, Permissions-Policy, HSTS (production) và Content-Security-Policy: frame-ancestors 'self' theo cờ ENABLE_FRAME_ANCESTORS=true, giữ khung xem trước AI Studio hoạt động bình thường."
        ),
        (
            "BM-09",
            "Thấp",
            "Đồng bộ phiên bản, fallback /api/* 404 JSON, Dockerfile và liên kết /gioi-thieu/",
            "package.json, Dockerfile, .dockerignore, server.ts, docs/index.html",
            "package.json từng ghi 0.3.0; đường dẫn /api/* không tồn tại trả 200 HTML thay vì 404 JSON; /api/weather chưa nhận tham số region; nút trong /gioi-thieu/ từng trỏ cứng tên miền cũ.",
            "Đã khắc phục trong mã",
            "Đã nâng package.json lên 0.4.1, thêm app.all('/api/*') trả 404 JSON, hỗ trợ cả regionId và region tại /api/weather, hỗ trợ bun.lock* trong Dockerfile, loại .aistudio/dist-server ở .dockerignore và chuyển liên kết /gioi-thieu/ sang /de-dung/."
        ),
        (
            "BM-10",
            "Thấp",
            "Cảnh báo phụ thuộc công cụ build/dev từ bun audit",
            "bun.lock (glob@11.1.0, minimatch@11.0.19/5.1.9/10.2.6)",
            "bun audit ghi nhận 3 cảnh báo mức trung bình ở các gói phụ trợ (glob, minimatch) nằm trong vite-plugin-pwa, eslint và plugin kiểm tra rules.",
            "Cần theo dõi",
            "Các gói này chỉ chạy lúc build và kiểm tra mã nguồn, không chạy trực tiếp trên trình duyệt người dùng cuối. Theo dõi cập nhật từ nhà phát hành và nâng cấp khi có bản vá ổn định."
        ),
        (
            "BM-11",
            "Thông tin",
            "Khóa cấu hình Firebase Web và phân quyền firestore.rules",
            "firebase-applet-config.json, firestore.rules",
            "Khóa Firebase Web được công khai theo thiết kế chuẩn; an toàn phụ thuộc hoàn toàn vào quy tắc kiểm tra phía Firestore.",
            "Đã bảo vệ / xác minh",
            "firestore.rules mặc định từ chối toàn bộ; screening_submissions chỉ cho phép create khi consentGiven == true, isSample == false, ảnh JPEG <= 105.000 ký tự; user_reports cho gửi ẩn danh không cần đăng nhập (chặn hoàn toàn trường senderEmail) và chỉ quản trị viên trong /admins/{uid} được đọc/cập nhật."
        ),
    ]

    f_rows = []
    f_fills = {}
    for idx, item in enumerate(findings):
        f_id, sev, title, loc, issue, st, fix = item
        f_rows.append([f_id, sev, f"{title}\n({loc})", issue, st, fix])
        f_fills[(idx, 1)] = severity_style(sev)
        f_fills[(idx, 4)] = status_style(st)

    parts.append(
        table_xml(
            ["Mã", "Mức độ", "Hạng mục / Vị trí", "Mô tả vấn đề", "Trạng thái", "Hướng xử lý / Ghi chú"],
            f_rows,
            [780, 1080, 2000, 2100, 1450, W - 7410],
            cell_fills=f_fills,
        )
    )

    # Section 3: PoC Verification Traces
    parts.append(heading1("3. Xác minh kịch bản kiểm thử (Trace các chốt bảo vệ)"))
    parts.append(
        body_p(
            "Các kịch bản dưới đây mô phỏng luồng xử lý thực tế trong mã nguồn sau khi áp dụng bản vá để xác nhận hệ thống chặn đúng yêu cầu vượt ngưỡng hoặc sai quy tắc."
        )
    )

    parts.append(heading2("3.1. BM-01 — Vượt hạn mức Google AI bằng cách đổi nhiều IP"))
    parts.append(
        table_xml(
            ["Bước", "Diễn biến xử lý", "Kết quả"],
            [
                ["1", "Kẻ tấn công gửi liên tiếp 301 yêu cầu POST /api/bridge/consult từ 15 IP khác nhau trong cùng một ngày UTC.", "Đi qua bộ lọc nội dung và vào checkConsultRateLimit()."],
                ["2", "Ở yêu cầu thứ 301, dailyAiUsage.count đã đạt GOOGLE_AI_DAILY_LIMIT_MAX (mặc định 300).", "Điều kiện dailyAiUsage.count >= GOOGLE_AI_DAILY_LIMIT_MAX kích hoạt."],
                ["3", "Máy chủ dừng trước khi gọi Gemini và trả HTTP 429 kèm mã daily_quota_reached.", "Đã chặn an toàn — bảo vệ chi phí khóa Gemini."],
            ],
            [750, 5856, W - 6606],
            header_fill="166534",
        )
    )

    parts.append(heading2("3.2. BM-03 — Đoán mật khẩu Dev Mode qua nhiều IP"))
    parts.append(
        table_xml(
            ["Bước", "Diễn biến xử lý", "Kết quả"],
            [
                ["1", "Kẻ tấn công thử mật khẩu sai 60 lần qua 10 IP khác nhau trong vòng 10 phút tại POST /api/dev/verify.", "Mỗi lần sai tăng cả bộ đếm theo IP và devGlobalFailedAttempts."],
                ["2", "Ở lần thứ 61 từ một IP hoàn toàn mới, checkRateLimit(ip) kiểm tra devGlobalFailedAttempts trước.", "Đạt ngưỡng DEV_GLOBAL_MAX_FAILED_ATTEMPTS = 60."],
                ["3", "Máy chủ từ chối với HTTP 429 kèm thời gian chờ thử lại (retryAfterSec).", "Đã chặn an toàn — ngăn dò mật khẩu phân tán."],
            ],
            [750, 5856, W - 6606],
            header_fill="166534",
        )
    )

    parts.append(heading2("3.3. BM-04 — Kiểm tra nội dung gói tải mã nguồn công khai"))
    parts.append(
        table_xml(
            ["Bước", "Diễn biến xử lý", "Kết quả"],
            [
                ["1", "Chạy scripts/package-zip.py để sinh public/nhan-xanh-full-source.zip.", "exclude_dirs loại .aistudio, .git, node_modules, dist, dist-server, .cache."],
                ["2", "Kiểm tra danh sách tệp trong gói nén bằng Python zipfile.", "Loại trừ toàn bộ .env* (chỉ giữ .env.example); không có tệp tạm hay khóa bí mật."],
                ["3", "Tải qua GET /api/download-project kèm Cache-Control: no-store và X-Content-Type-Options: nosniff.", "Đã xác minh an toàn."],
            ],
            [750, 5856, W - 6606],
            header_fill="166534",
        )
    )

    # Section 4: Verified Safeguards
    parts.append(heading1("4. Các biện pháp bảo vệ hiện có đã được xác nhận"))
    safeguards = [
        ["Khóa API & bí mật máy chủ", "server.ts, .env.example", "GEMINI_API_KEY, DEV_MODE_PASSCODE và BRIDGE_SYNC_TOKEN chỉ đọc từ biến môi trường phía máy chủ; không đóng gói vào mã trình duyệt."],
        ["An toàn nông nghiệp", "server.ts, src/shared/knowledgeCore.ts", "Chặn yêu cầu kê liều hoặc pha chế thuốc hóa học trước và sau khi gọi AI; luôn khuyến nghị liên hệ cán bộ khuyến nông địa phương."],
        ["Chống tiêm mã giao diện", "src/components/*", "Không sử dụng dangerouslySetInnerHTML, innerHTML, document.write hay eval trong mã ứng dụng."],
        ["Xác thực Dev Mode", "server.ts (/api/dev/*)", "Mật khẩu được băm bằng scrypt kèm salt ngẫu nhiên, so sánh qua timingSafeEqual; tắt /api/dev/setup ở production khi chưa đặt DEV_MODE_PASSCODE."],
        ["Bảo vệ quyền riêng tư GPS", "src/shared/references.ts", "Tọa độ GPS (nếu người dùng tự cấp quyền) được làm tròn ngay trên thiết bị về tâm vùng tỉnh, không lưu hay gửi tọa độ gốc lên máy chủ."],
        ["Phân quyền Firestore", "firestore.rules", "Mặc định từ chối toàn bộ; chỉ cho phép tạo mẫu sàng lọc khi có đồng ý (consentGiven == true) và không phải ảnh thử nghiệm (isSample == false)."],
        ["Kiểm tra tĩnh & hợp đồng", "npm run verify", "Kiểu TypeScript nghiêm ngặt (strict + noUncheckedIndexedAccess), eslint firestore.rules, kiểm thử đơn vị và hợp đồng đầu vào/đầu ra."],
    ]
    parts.append(
        table_xml(
            ["Khu vực", "Tệp chính", "Cơ chế bảo vệ đã xác minh"],
            safeguards,
            [2200, 2350, W - 4550],
            header_fill="14532D",
        )
    )

    # Section 5: Dependency Audit
    parts.append(heading1("5. Kết quả kiểm tra phụ thuộc (bun audit)"))
    parts.append(
        body_p(
            "Lệnh bun audit chạy trực tiếp trên bun.lock của dự án ghi nhận 3 cảnh báo mức trung bình ở các gói công cụ build và kiểm tra quy tắc (không có cảnh báo mức Cao hoặc Nghiêm trọng):"
        )
    )
    parts.append(
        table_xml(
            ["Gói phụ thuộc", "Chuỗi phụ thuộc", "Mức độ", "Ảnh hưởng thực tế"],
            [
                ["glob@11.1.0", "vite-plugin-pwa > workbox-build > glob", "Trung bình", "Chỉ dùng lúc dựng bản web (build-time), không chạy phía người dùng."],
                ["minimatch@11.0.19 / 5.1.9 / 10.2.6", "eslint, @firebase/eslint-plugin-security-rules, workbox-build", "Trung bình", "Chỉ dùng lúc lint/build trên máy phát triển hoặc CI."],
            ],
            [2400, 2900, 1300, W - 6600],
            cell_fills={(0, 2): severity_style("Trung bình"), (1, 2): severity_style("Trung bình")},
        )
    )

    # Section 6: Action Plan
    parts.append(heading1("6. Lộ trình ưu tiên trước khi công khai / nộp thi"))
    parts.append(bullet_p("Bật Firebase App Check (reCAPTCHA v3 / Enterprise) để ngăn gửi dữ liệu đóng góp giả vào screening_submissions.", "Ưu tiên 1 (BM-02): "))
    parts.append(bullet_p("Đồng bộ mã nguồn v0.4.1 lên GitHub (gồm SECURITY.md, tab Nhánh kỹ năng, các bản vá bảo mật, 404 JSON cho /api/* và các đường dẫn tải báo cáo/mã nguồn).", "Ưu tiên 2 (Đồng bộ mã nguồn): "))
    parts.append(bullet_p("Khi triển khai trên máy chủ riêng hoặc Cloud Run: giữ DEV_MODE_PASSCODE mạnh, đặt GOOGLE_AI_DAILY_LIMIT phù hợp ngân sách, và chỉ thêm GEMINI_API_KEY khi muốn bật cầu nối tra cứu Google.", "Ưu tiên 3 (BM-01, BM-03): "))
    parts.append(bullet_p("Quản lý quyền hộp thư báo lỗi qua tập /admins/{uid} trong Firestore Console (đã gỡ bỏ hoàn toàn email cá nhân khỏi mã nguồn và quy tắc bảo mật).", "Ưu tiên 4 (BM-05): "))
    parts.append(bullet_p("Chạy kiểm thử quy tắc Firestore trên trình giả lập (@firebase/rules-unit-testing) và kiểm tra thực tế trên điện thoại iOS/Android trước ngày trình diễn.", "Ưu tiên 5 (Kiểm thử): "))

    parts.append(p_xml([], space_after=120))
    parts.append(
        p_xml(
            [run_xml("Lưu ý an toàn nông nghiệp: ", bold=True, color="14532D", size=18),
             run_xml("Nhãn Xanh chỉ là công cụ sàng lọc ban đầu hỗ trợ tham khảo, không thay thế chẩn đoán chính thức. "
                     "Người trồng luôn được khuyến nghị liên hệ cán bộ khuyến nông địa phương khi nghi cây bị bệnh chổi rồng hoặc có dấu hiệu bất thường.",
                     italic=True, color="374151", size=18)],
            shading="F0FDF4",
            left_border="15803D",
            space_before=120,
            space_after=60,
        )
    )

    sect_pr = (
        "<w:sectPr>"
        '<w:headerReference w:type="default" r:id="rId2"/>'
        '<w:footerReference w:type="default" r:id="rId3"/>'
        '<w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/>'
        "</w:sectPr>"
    )

    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document '
        'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f"<w:body>{''.join(parts)}{sect_pr}</w:body>"
        "</w:document>"
    )


def build_header_xml():
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        + p_xml(
            [
                run_xml("NHÃN XANH (v0.4.1 · Thử nghiệm)  |  ", bold=True, color="14532D", size=16),
                run_xml("Báo cáo rà soát & khắc phục bảo mật", color="64748B", size=16),
            ],
            align="right",
            space_after=40,
        )
        + "</w:hdr>"
    )


def build_footer_xml():
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        "<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:before=\"0\" w:after=\"0\"/></w:pPr>"
        + run_xml("Ngày xuất: 29/12/2026  •  Trang ", color="64748B", size=16)
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:fldChar w:fldCharType="begin"/></w:r>'
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:fldChar w:fldCharType="end"/></w:r>'
        + run_xml(" / ", color="64748B", size=16)
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:fldChar w:fldCharType="begin"/></w:r>'
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>'
        + '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
          '<w:fldChar w:fldCharType="end"/></w:r>'
        + "</w:p></w:ftr>"
    )


CONTENT_TYPES_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    "</Types>"
)

RELS_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
    "</Relationships>"
)

DOC_RELS_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
    "</Relationships>"
)

STYLES_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    '<w:docDefaults><w:rPrDefault><w:rPr>'
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>'
    '<w:sz w:val="20"/><w:szCs w:val="20"/>'
    '<w:lang w:val="vi-VN"/>'
    "</w:rPr></w:rPrDefault></w:docDefaults>"
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
    '<w:name w:val="Normal"/></w:style>'
    "</w:styles>"
)

NOW_ISO = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
CORE_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<cp:coreProperties '
    'xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
    'xmlns:dc="http://purl.org/dc/elements/1.1/" '
    'xmlns:dcterms="http://purl.org/dc/terms/" '
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    "<dc:title>Báo cáo rà soát và khắc phục bảo mật — Nhãn Xanh v0.4.1</dc:title>"
    "<dc:subject>Kiểm định bảo mật ứng dụng web Nhãn Xanh</dc:subject>"
    "<dc:creator>Nhãn Xanh Project</dc:creator>"
    f'<dcterms:created xsi:type="dcterms:W3CDTF">{NOW_ISO}</dcterms:created>'
    f'<dcterms:modified xsi:type="dcterms:W3CDTF">{NOW_ISO}</dcterms:modified>'
    "</cp:coreProperties>"
)

APP_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
    "<Application>Nhãn Xanh Report Generator</Application>"
    "</Properties>"
)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_path = os.path.join(root, "public", "bao-cao-bao-mat-nhan-xanh.docx")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        zf.writestr("_rels/.rels", RELS_XML)
        zf.writestr("docProps/core.xml", CORE_XML)
        zf.writestr("docProps/app.xml", APP_XML)
        zf.writestr("word/document.xml", build_document_xml())
        zf.writestr("word/styles.xml", STYLES_XML)
        zf.writestr("word/header1.xml", build_header_xml())
        zf.writestr("word/footer1.xml", build_footer_xml())
        zf.writestr("word/_rels/document.xml.rels", DOC_RELS_XML)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"Generated {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()