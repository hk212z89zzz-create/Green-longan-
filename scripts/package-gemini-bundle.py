import base64
import json
import os
from typing import List, Tuple

EXCLUDE_DIRS = {
    "node_modules",
    "dist",
    "dist-server",
    ".git",
    ".cache",
    ".aistudio",
}

EXCLUDE_FILES = {
    "nhan-xanh-full-source.zip",
    "bao-cao-bao-mat-nhan-xanh.docx",
    "nhan-xanh-source-bundle.txt",
    "nhan-xanh-part1-core.txt",
    "nhan-xanh-part2-ui-docs.txt",
    "nhan-xanh-assets-base64.txt",
    "package-lock.json",
    "bun.lock",
}

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
GENERATED_ICON_NAMES = {
    "public/pwa-192x192.png",
    "public/pwa-512x512.png",
    "public/pwa-maskable-512x512.png",
    "public/apple-touch-icon.png",
}

START_PREFIX = "<<<NHAN_XANH_" + "FILE_START: "
END_PREFIX = "<<<NHAN_XANH_" + "FILE_END: "
MARKER_SUFFIX = ">>>"


def collect_files(root_dir: str) -> Tuple[List[Tuple[str, str]], List[Tuple[str, bytes]]]:
    text_files: List[Tuple[str, str]] = []
    asset_files: List[Tuple[str, bytes]] = []

    for root, dirs, files in os.walk(root_dir):
        dirs[:] = sorted(
            d for d in dirs if d not in EXCLUDE_DIRS and not d.startswith(".git")
        )
        for filename in sorted(files):
            if filename in EXCLUDE_FILES or filename.endswith(".pyc"):
                continue
            if filename.startswith(".env") and filename != ".env.example":
                continue

            full_path = os.path.join(root, filename)
            rel_path = os.path.relpath(full_path, root_dir).replace(os.sep, "/")

            if rel_path.startswith("public/data/faq_10000/") or rel_path.startswith("public/assets/aistudio/"):
                continue

            ext = os.path.splitext(filename)[1].lower()
            if ext in IMAGE_EXTS:
                if rel_path not in GENERATED_ICON_NAMES:
                    with open(full_path, "rb") as f:
                        asset_files.append((rel_path, f.read()))
                continue

            try:
                with open(full_path, "r", encoding="utf-8") as f:
                    content = f.read()
                text_files.append((rel_path, content))
            except UnicodeDecodeError:
                with open(full_path, "rb") as f:
                    asset_files.append((rel_path, f.read()))

    return text_files, asset_files


def build_header(part_label: str, file_count: int) -> str:
    return (
        "================================================================================\n"
        f"NHÃN XANH v0.4.1 — GÓI MÃ NGUỒN DẠNG .TXT ({part_label})\n"
        "Tương thích tải lên Google AI Studio / Gemini / Google Antigravity\n"
        "================================================================================\n"
        f"Số tệp trong gói này: {file_count}\n"
        "Bảo mật: Đã loại bỏ .env, node_modules, tệp khóa lock và dữ liệu sinh tự động.\n\n"
        "HƯỚNG DẪN TÁI TẠO DỰ ÁN (DÀNH CHO AI AGENT HOẶC CHẠY LỆNH TẠI THƯ MỤC DỰ ÁN):\n"
        "1. Nếu giao cho AI (Gemini / AI Studio / Antigravity): Yêu cầu AI tạo lại đúng từng tệp\n"
        f"   nằm giữa cặp thẻ `{START_PREFIX}<path>{MARKER_SUFFIX}` và `{END_PREFIX}<path>{MARKER_SUFFIX}`.\n"
        "2. Hoặc giải nén tự động bằng 1 lệnh Node.js trong VS Code / Antigravity:\n"
        "   node -e 'const fs=require(\"fs\"),p=require(\"path\");"
        "for(const f of process.argv.slice(1)){const s=fs.readFileSync(f,\"utf8\");"
        "const re=/<<<NHAN_XANH_FILE_START: (.+?)>>>\\n([\\s\\S]*?)\\n<<<NHAN_XANH_FILE_END: \\1>>>/g;"
        "for(const m of s.matchAll(re)){fs.mkdirSync(p.dirname(m[1]),{recursive:true});"
        "fs.writeFileSync(m[1],m[2],\"utf8\");}}' nhan-xanh-source-bundle.txt\n"
        "3. Sau khi bung mã nguồn, chạy:\n"
        "   npm install\n"
        "   node scripts/generate-faq-10000.mjs\n"
        "   node scripts/generate-icons.mjs\n"
        "   cp .env.example .env  (tùy chọn, nếu chạy server AI / Dev Mode)\n"
        "   npm run verify\n"
        "================================================================================\n\n"
    )


def format_entries(entries: List[Tuple[str, str]]) -> str:
    chunks: List[str] = []
    for rel_path, content in entries:
        clean_content = content.rstrip("\n")
        chunks.append(
            f"{START_PREFIX}{rel_path}{MARKER_SUFFIX}\n"
            f"{clean_content}\n"
            f"{END_PREFIX}{rel_path}{MARKER_SUFFIX}\n"
        )
    return "\n".join(chunks)


def split_balanced(entries: List[Tuple[str, str]]) -> Tuple[List[Tuple[str, str]], List[Tuple[str, str]]]:
    part1: List[Tuple[str, str]] = []
    part2: List[Tuple[str, str]] = []
    total_chars = sum(len(c) for _, c in entries)
    half_target = total_chars / 2
    running = 0

    for rel_path, content in entries:
        if running < half_target and not rel_path.startswith("src/components/"):
            part1.append((rel_path, content))
            running += len(content)
        else:
            part2.append((rel_path, content))

    if not part2 and len(part1) > 1:
        mid = len(part1) // 2
        part2 = part1[mid:]
        part1 = part1[:mid]
    return part1, part2


def build_bundles() -> None:
    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    public_dir = os.path.join(root_dir, "public")

    text_files, asset_files = collect_files(root_dir)

    full_path = os.path.join(public_dir, "nhan-xanh-source-bundle.txt")
    with open(full_path, "w", encoding="utf-8") as f:
        f.write(build_header("TOÀN BỘ MÃ NGUỒN", len(text_files)))
        f.write(format_entries(text_files))

    part1, part2 = split_balanced(text_files)
    p1_path = os.path.join(public_dir, "nhan-xanh-part1-core.txt")
    p2_path = os.path.join(public_dir, "nhan-xanh-part2-ui-docs.txt")

    with open(p1_path, "w", encoding="utf-8") as f:
        f.write(build_header("PHẦN 1/2 — LÕI & CẤU HÌNH", len(part1)))
        f.write(format_entries(part1))

    with open(p2_path, "w", encoding="utf-8") as f:
        f.write(build_header("PHẦN 2/2 — GIAO DIỆN, SCRIPT & TÀI LIỆU", len(part2)))
        f.write(format_entries(part2))

    assets_payload = {
        "name": "nhan-xanh-v0.4.1-assets",
        "instructions": (
            "Run in project root to restore real Wikimedia reference images: "
            "node -e 'const fs=require(\"fs\"),p=require(\"path\");"
            "const d=JSON.parse(fs.readFileSync(\"nhan-xanh-assets-base64.txt\",\"utf8\"));"
            "for(const [k,v] of Object.entries(d.files)){fs.mkdirSync(p.dirname(k),{recursive:true});"
            "fs.writeFileSync(k,Buffer.from(v,\"base64\"));}'"
        ),
        "files": {
            rel_path: base64.b64encode(raw).decode("ascii")
            for rel_path, raw in asset_files
        },
    }
    assets_path = os.path.join(public_dir, "nhan-xanh-assets-base64.txt")
    with open(assets_path, "w", encoding="utf-8") as f:
        json.dump(assets_payload, f, ensure_ascii=False, indent=2)

    for out_p in [full_path, p1_path, p2_path, assets_path]:
        size_kb = os.path.getsize(out_p) / 1024
        print(f"Created {os.path.basename(out_p)}: {size_kb:.1f} KB")


if __name__ == "__main__":
    build_bundles()