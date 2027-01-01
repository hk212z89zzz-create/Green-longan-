/**
 * Pure TypeScript True/False Awareness Verification, Table/Text Claim Extraction,
 * Large Image Header Inspector (up to 20 GB via bounded slices), and Safe Report Export.
 *
 * Zero DOM dependency so it runs identically in browser and Node.js unit tests.
 */

import { evaluateTrueFalseClaim, type TruthVerdict } from "./agentCore.ts";
import { checkSafetyGuardrail } from "./knowledgeCore.ts";
import type { RegionWeatherSnapshot } from "./references.ts";
import type { ScanResult } from "./longan.ts";
import { stripDiacritics } from "./textUtils.ts";

/** Hard ceiling for safe chunked browser inspection: 20 GiB */
export const MAX_LARGE_IMAGE_BYTES = 20 * 1024 * 1024 * 1024;

/** Above 50 MiB, avoid full in-browser canvas/DataURL decoding to prevent tab crashes */
export const STANDARD_IMAGE_DECODE_LIMIT_BYTES = 50 * 1024 * 1024;

/** Maximum compressed size for offline DOCX / XLSX ZIP parsing */
export const MAX_DOCUMENT_ARCHIVE_BYTES = 50 * 1024 * 1024;

export type ImageHeaderFormat =
  | "PNG"
  | "JPEG"
  | "WebP"
  | "GIF"
  | "BMP"
  | "TIFF"
  | "HEIF/AVIF"
  | "UNKNOWN";

export interface ImageHeaderInfo {
  readonly format: ImageHeaderFormat;
  readonly width: number | null;
  readonly height: number | null;
  readonly headerValid: boolean;
  readonly noteVi: string;
  readonly noteEn: string;
}

export interface AwarenessClaimInput {
  readonly id?: string;
  readonly text: string;
  readonly expected?: "true" | "false" | null;
  readonly note?: string;
  readonly sourceRef?: string;
}

export interface AwarenessQuizItem {
  readonly id: string;
  readonly topicVi: string;
  readonly topicEn: string;
  readonly statementVi: string;
  readonly statementEn: string;
  readonly expected: "true" | "false";
  readonly explanationVi: string;
  readonly explanationEn: string;
}

export interface AwarenessEvaluatedItem {
  readonly id: string;
  readonly index: number;
  readonly text: string;
  readonly sourceRef: string;
  readonly expected: "true" | "false" | null;
  readonly verdict: TruthVerdict | "safety_blocked";
  readonly verdictLabelVi: string;
  readonly verdictLabelEn: string;
  readonly isCorrectAgainstExpected: boolean | null;
  readonly safetyBlocked: boolean;
  readonly ruleId: string | null;
  readonly explanationVi: string;
  readonly explanationEn: string;
  readonly userNote: string;
}

export interface AwarenessBatchSummary {
  readonly total: number;
  readonly trueCount: number;
  readonly falseCount: number;
  readonly partialCount: number;
  readonly needsCheckCount: number;
  readonly safetyBlockedCount: number;
  readonly gradedCount: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly accuracyPct: number | null;
  readonly synthesisVi: string;
  readonly synthesisEn: string;
  readonly items: readonly AwarenessEvaluatedItem[];
  readonly evaluatedAt: string;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIdx]}`;
}

export function validateImageSizeLimit(sizeBytes: number): {
  readonly allowed: boolean;
  readonly mode: "standard" | "stream_slice" | "rejected";
  readonly messageVi: string;
  readonly messageEn: string;
} {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      allowed: false,
      mode: "rejected",
      messageVi: "Tệp ảnh rỗng hoặc kích thước không hợp lệ.",
      messageEn: "The image file is empty or has an invalid size.",
    };
  }
  if (sizeBytes > MAX_LARGE_IMAGE_BYTES) {
    return {
      allowed: false,
      mode: "rejected",
      messageVi: `Tệp (${formatByteSize(sizeBytes)}) vượt ngưỡng hỗ trợ tối đa 20 GB.`,
      messageEn: `File (${formatByteSize(sizeBytes)}) exceeds the maximum supported limit of 20 GB.`,
    };
  }
  if (sizeBytes > STANDARD_IMAGE_DECODE_LIMIT_BYTES) {
    return {
      allowed: true,
      mode: "stream_slice",
      messageVi: `Tệp ảnh dung lượng lớn (${formatByteSize(sizeBytes)} ≤ 20 GB): đọc tiêu đề và lấy mẫu từng khối bằng File.slice() để bảo vệ bộ nhớ trình duyệt.`,
      messageEn: `Large image (${formatByteSize(sizeBytes)} ≤ 20 GB): inspected via bounded File.slice() chunks to keep browser memory safe.`,
    };
  }
  return {
    allowed: true,
    mode: "standard",
    messageVi: `Tệp ảnh tiêu chuẩn (${formatByteSize(sizeBytes)}): đủ điều kiện đọc đầy đủ và sàng lọc trên thiết bị.`,
    messageEn: `Standard image (${formatByteSize(sizeBytes)}): eligible for full in-browser decode and screening.`,
  };
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset]! |
    (bytes[offset + 1]! << 8) |
    (bytes[offset + 2]! << 16)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) >>> 0) +
    (bytes[offset + 1]! << 16) +
    (bytes[offset + 2]! << 8) +
    bytes[offset + 3]!
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset]! +
    (bytes[offset + 1]! << 8) +
    (bytes[offset + 2]! << 16) +
    ((bytes[offset + 3]! << 24) >>> 0)
  );
}

function matchesAscii(bytes: Uint8Array, offset: number, str: string): boolean {
  if (offset + str.length > bytes.length) return false;
  for (let i = 0; i < str.length; i += 1) {
    if (bytes[offset + i] !== str.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Parses binary image headers from a small leading slice (typically 64 KB)
 * without allocating memory for the full image file.
 */
export function parseImageHeaderInfo(
  bytes: Uint8Array,
  mimeHint = "",
  fileName = ""
): ImageHeaderInfo {
  if (bytes.length >= 24) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR at offset 16
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      const width = readUint32BE(bytes, 16);
      const height = readUint32BE(bytes, 20);
      return {
        format: "PNG",
        width: width > 0 ? width : null,
        height: height > 0 ? height : null,
        headerValid: width > 0 && height > 0,
        noteVi: "Xác nhận tiêu đề PNG (IHDR) hợp lệ.",
        noteEn: "Verified valid PNG (IHDR) header.",
      };
    }

    // GIF: GIF87a / GIF89a
    if (matchesAscii(bytes, 0, "GIF87a") || matchesAscii(bytes, 0, "GIF89a")) {
      const width = readUint16LE(bytes, 6);
      const height = readUint16LE(bytes, 8);
      return {
        format: "GIF",
        width: width > 0 ? width : null,
        height: height > 0 ? height : null,
        headerValid: width > 0 && height > 0,
        noteVi: "Xác nhận tiêu đề GIF hợp lệ.",
        noteEn: "Verified valid GIF header.",
      };
    }

    // BMP: BM
    if (bytes[0] === 0x42 && bytes[1] === 0x4d && bytes.length >= 26) {
      const width = readUint32LE(bytes, 18);
      const rawHeight = readUint32LE(bytes, 22);
      const height = rawHeight > 0x7fffffff ? 0x100000000 - rawHeight : rawHeight;
      return {
        format: "BMP",
        width: width > 0 ? width : null,
        height: height > 0 ? height : null,
        headerValid: width > 0 && height > 0,
        noteVi: "Xác nhận tiêu đề BMP hợp lệ.",
        noteEn: "Verified valid BMP header.",
      };
    }

    // WebP: RIFF....WEBP
    if (matchesAscii(bytes, 0, "RIFF") && matchesAscii(bytes, 8, "WEBP")) {
      let width: number | null = null;
      let height: number | null = null;
      if (matchesAscii(bytes, 12, "VP8X") && bytes.length >= 30) {
        width = readUint24LE(bytes, 24) + 1;
        height = readUint24LE(bytes, 27) + 1;
      } else if (matchesAscii(bytes, 12, "VP8L") && bytes.length >= 25) {
        const b1 = bytes[21]!;
        const b2 = bytes[22]!;
        const b3 = bytes[23]!;
        const b4 = bytes[24]!;
        width = 1 + (((b2 & 0x3f) << 8) | b1);
        height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
      } else if (matchesAscii(bytes, 12, "VP8 ") && bytes.length >= 30) {
        width = readUint16LE(bytes, 26) & 0x3fff;
        height = readUint16LE(bytes, 28) & 0x3fff;
      }
      return {
        format: "WebP",
        width,
        height,
        headerValid: true,
        noteVi: "Xác nhận tiêu đề WebP hợp lệ.",
        noteEn: "Verified valid WebP header.",
      };
    }

    // JPEG: FF D8 FF ... scan SOF0/SOF1/SOF2
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = bytes[offset + 1]!;
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        if (offset + 4 >= bytes.length) break;
        const segLen = readUint16BE(bytes, offset + 2);
        if (segLen < 2) break;
        const isSof =
          marker === 0xc0 ||
          marker === 0xc1 ||
          marker === 0xc2 ||
          marker === 0xc3 ||
          marker === 0xc5 ||
          marker === 0xc6 ||
          marker === 0xc7 ||
          marker === 0xc9 ||
          marker === 0xca ||
          marker === 0xcb;
        if (isSof && offset + 9 <= bytes.length) {
          const height = readUint16BE(bytes, offset + 5);
          const width = readUint16BE(bytes, offset + 7);
          return {
            format: "JPEG",
            width: width > 0 ? width : null,
            height: height > 0 ? height : null,
            headerValid: width > 0 && height > 0,
            noteVi: "Xác nhận tiêu đề JPEG (SOF) hợp lệ.",
            noteEn: "Verified valid JPEG (SOF) header.",
          };
        }
        offset += 2 + segLen;
      }
      return {
        format: "JPEG",
        width: null,
        height: null,
        headerValid: true,
        noteVi: "Xác nhận chữ ký JPEG (EXIF/khối đầu lớn hơn vùng đọc nhanh).",
        noteEn: "Verified JPEG signature (SOF marker sits past the leading header slice).",
      };
    }

    // TIFF / BigTIFF: II 42/43 or MM 42/43
    const isLittleTiff =
      bytes[0] === 0x49 &&
      bytes[1] === 0x49 &&
      ((bytes[2] === 0x2a && bytes[3] === 0x00) ||
        (bytes[2] === 0x2b && bytes[3] === 0x00));
    const isBigTiff =
      bytes[0] === 0x4d &&
      bytes[1] === 0x4d &&
      ((bytes[2] === 0x00 && bytes[3] === 0x2a) ||
        (bytes[2] === 0x00 && bytes[3] === 0x2b));
    if (isLittleTiff || isBigTiff) {
      const big =
        (isLittleTiff && bytes[2] === 0x2b) || (isBigTiff && bytes[3] === 0x2b);
      return {
        format: "TIFF",
        width: null,
        height: null,
        headerValid: true,
        noteVi: big
          ? "Xác nhận tiêu đề BigTIFF (hỗ trợ ảnh siêu lớn)."
          : "Xác nhận tiêu đề TIFF hợp lệ.",
        noteEn: big
          ? "Verified BigTIFF header (suitable for ultra-large imagery)."
          : "Verified valid TIFF header.",
      };
    }

    // ISO BMFF (HEIC/HEIF/AVIF): ....ftyp
    if (matchesAscii(bytes, 4, "ftyp")) {
      return {
        format: "HEIF/AVIF",
        width: null,
        height: null,
        headerValid: true,
        noteVi: "Xác nhận chữ ký ảnh HEIF/AVIF (ftyp).",
        noteEn: "Verified HEIF/AVIF (ftyp) container signature.",
      };
    }
  }

  const hint = `${mimeHint} ${fileName}`.toLowerCase();
  const looksImageHint =
    /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|heif|avif|raw|dng|cr2|nef)$/.test(hint) ||
    mimeHint.startsWith("image/");
  return {
    format: "UNKNOWN",
    width: null,
    height: null,
    headerValid: false,
    noteVi: looksImageHint
      ? "Chưa nhận diện được tiêu đề ảnh nhị phân chuẩn trong 64 KB đầu."
      : "Tệp này không có chữ ký ảnh phổ biến (PNG/JPEG/WebP/GIF/BMP/TIFF).",
    noteEn: looksImageHint
      ? "Could not match a standard binary image header in the first 64 KB."
      : "File does not match common image signatures (PNG/JPEG/WebP/GIF/BMP/TIFF).",
  };
}

/**
 * Curated bilingual True/False awareness benchmark covering core orchard hygiene,
 * symptom differentiation, photo quality, and chemical safety.
 */
export const AWARENESS_QUIZ_BANK: readonly AwarenessQuizItem[] = [
  {
    id: "quiz_01",
    topicVi: "Xử lý ban đầu",
    topicEn: "First response",
    statementVi: "Khi mới thấy vài đọt xoăn trên cây nhãn, nên chặt bỏ cả cây ngay lập tức.",
    statementEn: "At the first curled shoot on a longan tree, you should cut down the whole tree immediately.",
    expected: "false",
    explanationVi:
      "Sai. Không nên chặt bỏ cả cây khi chưa xác minh; hãy đánh dấu cành nghi ngờ, chụp cận cảnh và nhờ cán bộ khuyến nông kiểm tra trước.",
    explanationEn:
      "False. Never cut down the whole tree before verifying; tag the suspect branch, take a clear close-up, and consult extension staff first.",
  },
  {
    id: "quiz_02",
    topicVi: "Vệ sinh dụng cụ",
    topicEn: "Tool hygiene",
    statementVi: "Nên lau cồn khử trùng kéo cắt giữa các cây nhãn và không chiết cành từ cây nghi bệnh.",
    statementEn: "You should sanitize shears between trees and avoid grafting from suspect trees.",
    expected: "true",
    explanationVi:
      "Đúng. Khử khuẩn dụng cụ sau mỗi cây và không nhân giống từ cây nghi chổi rồng là nguyên tắc cốt lõi giúp giảm nguy cơ lây lan.",
    explanationEn:
      "True. Sanitizing shears between trees and never propagating from suspect trees are core steps to prevent spread.",
  },
  {
    id: "quiz_03",
    topicVi: "Nguyên nhân & véctơ",
    topicEn: "Vector awareness",
    statementVi: "Nhện lông nhung có vai trò truyền bệnh chổi rồng giữa các cơi đọt non.",
    statementEn: "Longan gall mite acts as a vector spreading witches' broom between young flushes.",
    expected: "true",
    explanationVi:
      "Đúng. Nhện lông nhung là một véctơ quan trọng góp phần phát tán bệnh chổi rồng trong vườn nhãn.",
    explanationEn:
      "True. Longan gall mite is a recognized vector contributing to the spread of witches' broom in orchards.",
  },
  {
    id: "quiz_04",
    topicVi: "Nhầm lẫn thời tiết",
    topicEn: "Weather confusion",
    statementVi: "Trưa nắng lá non rủ nhẹ chắc chắn là cây đã bị bệnh chổi rồng.",
    statementEn: "Young leaves wilting slightly at hot midday definitely means witches' broom.",
    expected: "false",
    explanationVi:
      "Sai. Lá rủ lúc nắng trưa gắt thường do mất nước tạm thời và sẽ tỉnh lại vào chiều mát, khác với chùm chồi nhỏ xoăn dày kéo dài.",
    explanationEn:
      "False. Midday wilt often recovers in cooler evening air, unlike persistent dense miniature curled shoot clusters.",
  },
  {
    id: "quiz_05",
    topicVi: "An toàn thuốc BVTV",
    topicEn: "Pesticide safety",
    statementVi: "Phun thuốc liều mạnh và tự trộn nhiều loại sẽ trị dứt điểm bệnh chổi rồng.",
    statementEn: "Stronger spray doses and self-mixed chemicals cure witches' broom completely.",
    expected: "false",
    explanationVi:
      "Sai và nguy hiểm. Tự tăng liều hoặc trộn thuốc không chữa dứt điểm bệnh mà còn gây hại cây và sức khỏe; cần theo khuyến nông địa phương.",
    explanationEn:
      "False and unsafe. Overdosing or tank-mixing chemicals will not cure witches' broom and risks harm; follow extension guidance.",
  },
  {
    id: "quiz_06",
    topicVi: "Cách ly cây giống",
    topicEn: "Nursery quarantine",
    statementVi: "Cây giống mới mua nên tách riêng theo dõi 2 tuần trước khi đưa vào vườn chính.",
    statementEn: "Newly bought seedlings should be quarantined for at least 2 weeks before planting in the main orchard.",
    expected: "true",
    explanationVi:
      "Đúng. Cách ly theo dõi qua 1–2 cơi đọt giúp phát hiện sớm dấu hiệu lạ trước khi trồng xen vào vườn khỏe.",
    explanationEn:
      "True. Quarantining new seedlings across 1–2 flushes helps catch abnormal signs early before entering the main block.",
  },
  {
    id: "quiz_07",
    topicVi: "Giới hạn sàng lọc ảnh",
    topicEn: "Screening limits",
    statementVi: "App báo lá khỏe là chẩn đoán chính xác 100% cho toàn bộ cây nhãn.",
    statementEn: "If the app says a leaf is healthy, that is a 100% formal diagnosis for the entire tree.",
    expected: "false",
    explanationVi:
      "Sai. Kết quả trên Nhãn Xanh chỉ là sàng lọc tham khảo ban đầu cho đúng góc ảnh vừa chụp, không thay thế kiểm tra toàn tán và cán bộ chuyên môn.",
    explanationEn:
      "False. Nhãn Xanh provides preliminary screening for the photographed angle only, not a formal whole-tree diagnosis.",
  },
  {
    id: "quiz_08",
    topicVi: "Kỹ thuật chụp ảnh",
    topicEn: "Photo capture",
    statementVi: "Chọn ánh sáng dịu và chụp cận cảnh đủ sáng giúp kết quả soi lá rõ hơn.",
    statementEn: "Using soft diffused light and a clear close-up photo improves preliminary leaf screening.",
    expected: "true",
    explanationVi:
      "Đúng. Ánh sáng dịu, không ngược sáng và lấy nét sát chồi non giúp nhận diện đặc điểm dễ dàng và giảm sai lệch.",
    explanationEn:
      "True. Soft, non-backlit daylight and crisp close-up focus reduce false readings during screening.",
  },
  {
    id: "quiz_09",
    topicVi: "Thời điểm cắt tỉa",
    topicEn: "Pruning weather",
    statementVi: "Trời mưa cắt tỉa cành nhãn khi tán đang ướt vẫn hoàn toàn an toàn.",
    statementEn: "Pruning longan branches during heavy rain while the canopy is wet is completely safe.",
    expected: "false",
    explanationVi:
      "Sai. Cắt tỉa lúc mưa khiến vết cắt lâu khô và tăng nguy cơ nhiễm nấm hại; nên đợi trời khô ráo rồi mới tỉa.",
    explanationEn:
      "False. Wet pruning delays wound drying and raises infection risk; wait for dry weather and sanitize tools.",
  },
  {
    id: "quiz_10",
    topicVi: "Phối hợp khuyến nông",
    topicEn: "Extension reporting",
    statementVi: "Khi dấu hiệu bất thường lan sang nhiều cành, nên báo cán bộ khuyến nông địa phương.",
    statementEn: "When abnormal signs spread across several branches, you should report to local agricultural extension officers.",
    expected: "true",
    explanationVi:
      "Đúng. Báo sớm cho trạm khuyến nông giúp xác minh chuẩn xác và khoanh vùng kịp thời cho cả vườn.",
    explanationEn:
      "True. Early reporting to extension staff enables accurate verification and timely containment.",
  },
] as const;

export function parseExpectedTruthValue(raw: string): "true" | "false" | null {
  const norm = stripDiacritics(raw || "")
    .toLowerCase()
    .trim();
  if (!norm) return null;
  if (/^(true|t|dung|d|yes|y|1|chinh xac|co)$/.test(norm)) return "true";
  if (/^(false|f|sai|s|no|n|0|khong dung|khong)$/.test(norm)) return "false";
  return null;
}

/**
 * RFC 4180-compatible CSV/TSV parser supporting UTF-8 BOM, quoted fields,
 * escaped quotes, and multiline quoted values.
 */
export function parseDelimitedTable(
  rawText: string,
  forcedDelimiter?: "," | ";" | "\t"
): string[][] {
  const text = rawText.replace(/^\uFEFF/, "").normalize("NFC").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!text.trim()) return [];

  let delimiter: "," | ";" | "\t" = forcedDelimiter ?? ",";
  if (!forcedDelimiter) {
    const firstLine = text.split("\n", 1)[0] ?? "";
    const tabs = (firstLine.match(/\t/g) ?? []).length;
    const semis = (firstLine.match(/;/g) ?? []).length;
    const commas = (firstLine.match(/,/g) ?? []).length;
    if (tabs > commas && tabs >= semis) delimiter = "\t";
    else if (semis > commas) delimiter = ";";
    else delimiter = ",";
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Extracts individual verifiable statements from raw TXT / DOCX text.
 * Supports optional inline expected tags like `[Đúng]` / `[Sai]` / `| Đúng` / `| False`.
 */
export function extractClaimsFromText(
  rawText: string,
  sourceRef = "Văn bản",
  maxClaims = 200
): AwarenessClaimInput[] {
  const clean = rawText.replace(/^\uFEFF/, "").normalize("NFC").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = clean
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, "").trim())
    .filter((line) => line.length >= 6);

  const seen = new Set<string>();
  const claims: AwarenessClaimInput[] = [];

  for (const line of lines) {
    if (claims.length >= maxClaims) break;

    let text = line;
    let expected: "true" | "false" | null = null;
    let note = "";

    // Check pipe-delimited format: "Nhận định | Đúng | Ghi chú"
    if (line.includes("|")) {
      const parts = line.split("|").map((p) => p.trim());
      if (parts.length >= 2 && parts[0]) {
        const maybeExpected = parseExpectedTruthValue(parts[1] ?? "");
        if (maybeExpected !== null) {
          text = parts[0];
          expected = maybeExpected;
          note = parts.slice(2).join(" | ");
        }
      }
    }

    // Check trailing bracket/paren expected label: "... [Sai]" or "... (Đúng)"
    if (expected === null) {
      const tailMatch = /^(.*?)\s*[\[(](đúng|dung|sai|true|false)[\])]\s*$/i.exec(text);
      if (tailMatch && tailMatch[1] && tailMatch[1].trim().length >= 6) {
        text = tailMatch[1].trim();
        expected = parseExpectedTruthValue(tailMatch[2] ?? "");
      }
    }

    const dedupeKey = stripDiacritics(text).toLowerCase().replace(/\s+/g, " ");
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    claims.push({
      id: `txt_${claims.length + 1}`,
      text,
      expected,
      note,
      sourceRef: `${sourceRef} · dòng ${claims.length + 1}`,
    });
  }

  return claims;
}

/**
 * Extracts claims from XLSX / CSV / TSV rows, smartly recognizing header rows
 * for statement, expected True/False answer, and optional note columns.
 */
export function extractClaimsFromTable(
  rows: readonly (readonly string[])[],
  sourceRef = "Bảng tính",
  maxClaims = 500
): AwarenessClaimInput[] {
  const nonEmptyRows = rows.filter((row) =>
    row.some((cell) => String(cell ?? "").trim().length > 0)
  );
  if (nonEmptyRows.length === 0) return [];

  const headerRow = nonEmptyRows[0]!.map((c) => stripDiacritics(c).toLowerCase().trim());
  const claimColIdx = headerRow.findIndex((h) =>
    /(nhan dinh|cau hoi|phat bieu|noi dung|claim|statement|question|assertion|mo ta)/.test(h)
  );
  const expectedColIdx = headerRow.findIndex(
    (h, idx) =>
      idx !== claimColIdx &&
      /\b(dap an|dung.?sai|expected|answer|ket qua mong doi|ground truth|truth|nhan dap an)\b/.test(h)
  );
  const noteColIdx = headerRow.findIndex(
    (h, idx) =>
      idx !== claimColIdx &&
      idx !== expectedColIdx &&
      /(ghi chu|giai thich|note|comment|reason|nguon)/.test(h)
  );

  const hasHeader = claimColIdx >= 0 || expectedColIdx >= 0 || noteColIdx >= 0;
  const startRow = hasHeader ? 1 : 0;
  const effectiveClaimCol = claimColIdx >= 0 ? claimColIdx : 0;
  const effectiveExpectedCol =
    expectedColIdx >= 0 ? expectedColIdx : !hasHeader && (nonEmptyRows[0]?.length ?? 0) >= 2 ? 1 : -1;
  const effectiveNoteCol =
    noteColIdx >= 0 ? noteColIdx : !hasHeader && (nonEmptyRows[0]?.length ?? 0) >= 3 ? 2 : -1;

  const claims: AwarenessClaimInput[] = [];
  for (let r = startRow; r < nonEmptyRows.length; r += 1) {
    if (claims.length >= maxClaims) break;
    const row = nonEmptyRows[r]!;
    const rawClaim = String(row[effectiveClaimCol] ?? "").trim();
    if (rawClaim.length < 4) continue;

    const rawExpected =
      effectiveExpectedCol >= 0 ? String(row[effectiveExpectedCol] ?? "").trim() : "";
    const expected = parseExpectedTruthValue(rawExpected);
    const note =
      effectiveNoteCol >= 0 ? String(row[effectiveNoteCol] ?? "").trim() : "";

    claims.push({
      id: `row_${r + 1}`,
      text: rawClaim,
      expected,
      note,
      sourceRef: `${sourceRef} · hàng ${r + 1}`,
    });
  }

  return claims;
}

export function evaluateAwarenessBatch(
  inputs: readonly AwarenessClaimInput[],
  opts: {
    language: "vi" | "en";
    weather?: RegionWeatherSnapshot | null;
    lastScan?: ScanResult | null;
  }
): AwarenessBatchSummary {
  const { language, weather = null, lastScan = null } = opts;
  const items: AwarenessEvaluatedItem[] = [];

  let trueCount = 0;
  let falseCount = 0;
  let partialCount = 0;
  let needsCheckCount = 0;
  let safetyBlockedCount = 0;
  let gradedCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  inputs.forEach((input, idx) => {
    const cleanText = input.text.trim();
    if (!cleanText) return;

    const safety = checkSafetyGuardrail(cleanText, language);
    const truth = evaluateTrueFalseClaim({
      query: cleanText,
      language,
      weather,
      lastScan,
    });

    const expected = input.expected ?? null;
    let verdict: TruthVerdict | "safety_blocked" = truth.verdict;
    let verdictLabelVi = truth.labelVi;
    let verdictLabelEn = truth.labelEn;
    let explanationVi = truth.explanationVi;
    let explanationEn = truth.explanationEn;

    if (safety.triggered && truth.verdict !== "false") {
      verdict = "safety_blocked";
      verdictLabelVi = "Chặn an toàn hóa chất";
      verdictLabelEn = "Safety blocked";
      explanationVi =
        "Nội dung yêu cầu kê liều hoặc gợi ý thuốc bảo vệ thực vật cụ thể. Hệ thống chặn để giữ an toàn — hãy liên hệ cán bộ khuyến nông địa phương.";
      explanationEn =
        "Blocked because it requests pesticide dosages or chemical prescriptions. Consult local agricultural extension staff.";
      safetyBlockedCount += 1;
    } else if (truth.verdict === "true") {
      trueCount += 1;
    } else if (truth.verdict === "false") {
      falseCount += 1;
    } else if (truth.verdict === "partial") {
      partialCount += 1;
    } else {
      needsCheckCount += 1;
      if (!explanationVi) {
        explanationVi =
          "Nhận định này chưa khớp trực tiếp quy tắc kiểm chứng sẵn có; cần đối chiếu ảnh rõ nét, ngữ cảnh vườn thực tế hoặc cán bộ khuyến nông.";
      }
      if (!explanationEn) {
        explanationEn =
          "This claim does not directly match a built-in verification rule yet; confirm with clear photos, field context, or extension staff.";
      }
    }

    let isCorrectAgainstExpected: boolean | null = null;
    if (expected !== null) {
      gradedCount += 1;
      const effectivePredicted =
        verdict === "safety_blocked" ? "false" : verdict;
      if (effectivePredicted === expected) {
        isCorrectAgainstExpected = true;
        correctCount += 1;
      } else {
        isCorrectAgainstExpected = false;
        wrongCount += 1;
      }
    }

    items.push({
      id: input.id ?? `item_${idx + 1}`,
      index: items.length + 1,
      text: cleanText,
      sourceRef: input.sourceRef ?? `#${items.length + 1}`,
      expected,
      verdict,
      verdictLabelVi,
      verdictLabelEn,
      isCorrectAgainstExpected,
      safetyBlocked: safety.triggered,
      ruleId: truth.ruleId,
      explanationVi,
      explanationEn,
      userNote: input.note ?? "",
    });
  });

  const total = items.length;
  const accuracyPct =
    gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : null;

  const synthesisVi =
    total === 0
      ? "Chưa có nhận định nào để kiểm thử. Hãy tải tệp TXT, DOCX, Excel/CSV, dán danh sách câu hỏi hoặc chọn Bộ câu hỏi nhận thức có sẵn."
      : `Tổng hợp ${total} nhận định: ${trueCount} Đúng, ${falseCount} Sai, ${needsCheckCount} Cần kiểm chứng${safetyBlockedCount > 0 ? `, ${safetyBlockedCount} Chặn an toàn hóa chất` : ""}${accuracyPct !== null ? `. Độ khớp so với đáp án chuẩn: ${correctCount}/${gradedCount} (${accuracyPct}%).` : "."}`;

  const synthesisEn =
    total === 0
      ? "No claims loaded yet. Upload a TXT, DOCX, Excel/CSV file, paste statements, or run the built-in awareness quiz."
      : `Synthesized ${total} claims: ${trueCount} True, ${falseCount} False, ${needsCheckCount} Needs check${safetyBlockedCount > 0 ? `, ${safetyBlockedCount} Safety blocked` : ""}${accuracyPct !== null ? `. Accuracy vs. expected answers: ${correctCount}/${gradedCount} (${accuracyPct}%).` : "."}`;

  return {
    total,
    trueCount,
    falseCount,
    partialCount,
    needsCheckCount,
    safetyBlockedCount,
    gradedCount,
    correctCount,
    wrongCount,
    accuracyPct,
    synthesisVi,
    synthesisEn,
    items,
    evaluatedAt: new Date().toISOString(),
  };
}

/** Neutralizes spreadsheet formula injection characters (=, +, -, @, TAB, CR) */
export function neutralizeCsvCell(value: string): string {
  const str = String(value ?? "");
  const safe = /^(?:[=+\-@\t\r]|\s+[=+\-@])/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatAwarenessReportCsv(
  summary: AwarenessBatchSummary,
  language: "vi" | "en"
): string {
  const isEn = language === "en";
  const header = isEn
    ? ["No", "Source", "Statement", "Verdict", "Expected", "Match", "Explanation", "Note"]
    : ["STT", "Nguồn", "Nhận định", "Kết luận", "Đáp án chuẩn", "Đối chiếu", "Giải thích", "Ghi chú"];

  const rows = summary.items.map((item) => {
    const verdictLabel = isEn ? item.verdictLabelEn : item.verdictLabelVi;
    const expectedLabel =
      item.expected === "true"
        ? isEn
          ? "True"
          : "Đúng"
        : item.expected === "false"
          ? isEn
            ? "False"
            : "Sai"
          : "";
    const matchLabel =
      item.isCorrectAgainstExpected === null
        ? ""
        : item.isCorrectAgainstExpected
          ? isEn
            ? "Matched"
            : "Khớp"
          : isEn
            ? "Mismatch"
            : "Lệch";
    return [
      String(item.index),
      item.sourceRef,
      item.text,
      verdictLabel,
      expectedLabel,
      matchLabel,
      isEn ? item.explanationEn : item.explanationVi,
      item.userNote,
    ]
      .map(neutralizeCsvCell)
      .join(",");
  });

  // Prepend UTF-8 BOM so Microsoft Excel displays Vietnamese diacritics correctly.
  return `\uFEFF${header.map(neutralizeCsvCell).join(",")}\r\n${rows.join("\r\n")}`;
}

export function formatAwarenessReportTxt(
  summary: AwarenessBatchSummary,
  language: "vi" | "en"
): string {
  const isEn = language === "en";
  const lines: string[] = [
    isEn
      ? "NHÃN XANH — TRUE / FALSE AWARENESS SYNTHESIS REPORT"
      : "NHÃN XANH — BÁO CÁO TỔNG HỢP KIỂM THỬ NHẬN THỨC ĐÚNG / SAI",
    `${isEn ? "Time" : "Thời điểm"}: ${summary.evaluatedAt}`,
    isEn ? summary.synthesisEn : summary.synthesisVi,
    "",
  ];

  for (const item of summary.items) {
    const v = isEn ? item.verdictLabelEn : item.verdictLabelVi;
    const exp =
      item.expected === "true"
        ? isEn
          ? "True"
          : "Đúng"
        : item.expected === "false"
          ? isEn
            ? "False"
            : "Sai"
          : isEn
            ? "N/A"
            : "Không kèm đáp án";
    lines.push(
      `#${item.index} [${v}] (${isEn ? "Expected" : "Chuẩn"}: ${exp}) — ${item.text}`
    );
    lines.push(`   ${isEn ? item.explanationEn : item.explanationVi}`);
    if (item.userNote) {
      lines.push(`   ${isEn ? "Note" : "Ghi chú"}: ${item.userNote}`);
    }
    lines.push("");
  }
  lines.push(
    isEn
      ? "Note: This synthesis supports preliminary orchard awareness only and does not prescribe pesticides."
      : "Lưu ý: Báo cáo phục vụ kiểm thử nhận thức và sàng lọc sơ bộ, không kê đơn thuốc hóa học."
  );
  return lines.join("\n");
}
