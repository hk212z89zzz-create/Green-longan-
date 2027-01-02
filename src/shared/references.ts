/**
 * Curated bilingual agricultural reference library, privacy-safe region lookup,
 * and citation helpers for Nhãn Xanh.
 *
 * Cost: $0 (bundled static docs + keyless Open-Meteo weather by rounded region).
 * Privacy: Never stores or sends exact GPS coordinates. Coordinates are snapped
 * on-device to a regional centroid (~11 km+) and discarded immediately.
 * Safety: Strictly zero chemical dosage prescriptions. Always recommends
 * consulting local agricultural extension staff (khuyến nông).
 */

export type ReferenceCategory =
  | "disease"
  | "vector"
  | "hygiene"
  | "weather"
  | "identification"
  | "guidance";

export interface ReferenceDoc {
  readonly id: string;
  readonly category: ReferenceCategory;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly sourceOrgVi: string;
  readonly sourceOrgEn: string;
  readonly year: number;
  readonly referenceLabel: string;
  readonly summaryVi: string;
  readonly summaryEn: string;
  readonly excerptVi: string;
  readonly excerptEn: string;
  readonly keywords: readonly string[];
}

export interface LonganRegion {
  readonly id: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly groupVi: string;
  readonly groupEn: string;
  /** Rounded regional centroid (~11 km precision) solely for Open-Meteo lookup. */
  readonly lat: number;
  readonly lon: number;
  readonly drySeasonMonths: readonly number[];
}

export type WeatherRiskLevel = "low" | "moderate" | "elevated";

export type WeatherLocationSource = "manual" | "network_ip" | "timezone" | "gps";

export interface RegionWeatherSnapshot {
  readonly regionId: string;
  readonly regionNameVi: string;
  readonly regionNameEn: string;
  readonly temperatureC: number;
  readonly humidityPct: number;
  readonly precipitationMm: number;
  readonly rainChancePct: number | null;
  readonly windKmh: number | null;
  readonly fetchedAt: string;
  readonly isCached: boolean;
  readonly isSeasonalFallback: boolean;
  readonly riskLevel: WeatherRiskLevel;
  readonly noteVi: string;
  readonly noteEn: string;
  readonly plantingSuitabilityVi?: string;
  readonly plantingSuitabilityEn?: string;
  readonly locationSource?: WeatherLocationSource;
  readonly sourceLabel: string;
}

export interface SourceCitation {
  readonly kind: "document" | "weather" | "web";
  readonly id: string;
  readonly title: string;
  readonly org: string;
  readonly detail: string;
  readonly excerpt?: string;
  readonly url?: string;
}

export interface ThreadReferenceContext {
  readonly selectedDocIds: string[];
  readonly regionId: string;
  readonly includeWeather: boolean;
}

export const REFERENCE_DOCS: readonly ReferenceDoc[] = [
  {
    id: "sofri_witches_broom",
    category: "disease",
    titleVi: "Triệu chứng nhận diện bệnh chổi rồng hại nhãn",
    titleEn: "Recognizing longan witches' broom symptoms",
    sourceOrgVi: "Viện Cây ăn quả miền Nam (SOFRI)",
    sourceOrgEn: "Southern Horticultural Research Institute (SOFRI)",
    year: 2024,
    referenceLabel: "khuyennongvn.gov.vn · SOFRI",
    summaryVi:
      "Đọt non co ngắn, mọc túm thành chùm dày giống bó chổi; lá non nhỏ, xoăn, màu xanh nhạt hoặc vàng loang lổ; chùm hoa xoắn cụm, khó đậu trái.",
    summaryEn:
      "Young shoots shorten and cluster densely like a broom; new leaves stay small, curled, and pale green or mottled yellow; flower panicles bunch up and fail to set fruit.",
    excerptVi:
      "Bệnh chổi rồng (còn gọi là đầu lân, chùn ngọn) biểu hiện rõ nhất khi cây ra đọt non và nhú chùm hoa. Đọt bị bệnh ngắn lại, nhiều nhánh nhỏ mọc chụm dày; lá non biến dạng, mép cong, dễ rụng. Trên hoa, ngù hoa co cụm khiến trái non lép hoặc khô rụng.",
    excerptEn:
      "Witches' broom appears most clearly on newly emerging flushes and flower panicles. Infected shoots stay stunted with tightly bunched twigs, small curled leaves, and compacted panicles that often abort young fruit.",
    keywords: [
      "choi rong",
      "chổi rồng",
      "dau lan",
      "đầu lân",
      "la xoan",
      "lá xoăn",
      "chum",
      "chùm",
      "dot non",
      "đọt non",
      "hoa",
      "witches broom",
      "curled",
      "bunched",
      "panicle",
      "symptom",
    ],
  },
  {
    id: "bvtv_mite_vector",
    category: "vector",
    titleVi: "Môi giới truyền bệnh: nhện lông nhung & đường lây lan",
    titleEn: "Transmission via eriophyid mite & propagation",
    sourceOrgVi: "Cục Bảo vệ Thực vật · Cổng Khuyến nông Quốc gia",
    sourceOrgEn: "Plant Protection Department · National Extension Portal",
    year: 2024,
    referenceLabel: "khuyennongvn.gov.vn · Cục BVTV",
    summaryVi:
      "Bệnh liên quan mật thiết đến nhện lông nhung (Eriophyes dimocarpi) ẩn trong đọt non và mặt dưới lá; lây lan qua chiết ghép cành bệnh, gió và vận chuyển cây giống.",
    summaryEn:
      "Spread is closely linked to eriophyid mites (Eriophyes dimocarpi) sheltering in young shoots and leaf undersides, as well as grafting/air-layering from infected trees and wind.",
    excerptVi:
      "Nhện lông nhung có kích thước rất nhỏ, khó nhìn bằng mắt thường, vòng đời ngắn khoảng 8–15 ngày và thường tăng mật độ vào mùa nắng khô. Ngoài gió và côn trùng, nguồn lây phổ biến khác là cành chiết, mắt ghép lấy từ cây mang mầm bệnh.",
    excerptEn:
      "Eriophyid mites are microscopic, complete a lifecycle in roughly 8–15 days, and build up quickly during warm dry periods. Air-layering or grafting wood from infected orchards is another major spread pathway.",
    keywords: [
      "nhen",
      "nhện",
      "long nhung",
      "lông nhung",
      "lay lan",
      "lây lan",
      "gio",
      "gió",
      "giong",
      "giống",
      "chiet",
      "chiết",
      "ghep",
      "ghép",
      "eriophyes",
      "mite",
      "spread",
      "vector",
      "graft",
    ],
  },
  {
    id: "sofri_pruning_hygiene",
    category: "hygiene",
    titleVi: "Vệ sinh vườn, cắt tỉa & quản lý cơi đọt an toàn",
    titleEn: "Orchard sanitation, pruning & flush management",
    sourceOrgVi: "Viện Khoa học Nông nghiệp Việt Nam (VAAS) · SOFRI",
    sourceOrgEn: "Vietnam Academy of Agricultural Sciences (VAAS) · SOFRI",
    year: 2024,
    referenceLabel: "vaas.vn · SOFRI",
    summaryVi:
      "Không lấy cành giống từ vườn có bệnh; ưu tiên giống ít nhiễm; cắt tỉa cành mang triệu chứng sâu vào phần gỗ khỏe và thu gom tiêu hủy sạch. Không tự pha thuốc hóa học khi chưa có cán bộ khuyến nông kiểm tra.",
    summaryEn:
      "Avoid propagating from affected trees, consider less-susceptible varieties, prune symptomatic shoots back into healthy wood, and dispose of clippings away from the orchard. Consult extension staff before any chemical intervention.",
    excerptVi:
      "Khi nghi ngờ chổi rồng, việc quan trọng trước tiên là đánh dấu cây, giữ tán thông thoáng và tránh vận chuyển cành bệnh qua vườn khác. Theo khuyến nghị kỹ thuật, cành mang triệu chứng cần được cắt sâu dưới vị trí biến dạng (khoảng 20–30 cm vào phần mô khỏe) và gom tiêu hủy để giảm nguồn lây. Ứng dụng không hướng dẫn liều thuốc hóa học.",
    excerptEn:
      "Start by marking suspected trees, keeping canopies airy, and avoiding moving suspect cuttings between plots. Technical guides advise pruning back roughly 20–30 cm into healthy wood below deformed growth and removing clippings cleanly. This app does not prescribe chemical dosages.",
    keywords: [
      "cat tia",
      "cắt tỉa",
      "tieu huy",
      "tiêu hủy",
      "ve sinh",
      "vệ sinh",
      "phong ngua",
      "phòng ngừa",
      "xuong com vang",
      "xuồng cơm vàng",
      "idor",
      "tieu da bo",
      "tiêu da bò",
      "prune",
      "sanitation",
      "variety",
      "prevent",
      "care",
    ],
  },
  {
    id: "weather_mite_risk",
    category: "weather",
    titleVi: "Thời tiết nắng nóng, độ ẩm & nhịp theo dõi đọt non",
    titleEn: "Weather, humidity & shoot-monitoring timing",
    sourceOrgVi: "Khuyến nông Quốc gia · Tổng hợp thực địa",
    sourceOrgEn: "National Agricultural Extension · Field synthesis",
    year: 2025,
    referenceLabel: "khuyennongvn.gov.vn · Thực địa",
    summaryVi:
      "Nắng nóng, khô hanh thuận lợi cho nhện lông nhung phát sinh nhanh; mưa ẩm kéo dài cần phân biệt thêm đốm lá hoặc nấm hại để tránh nhầm với chổi rồng.",
    summaryEn:
      "Hot, dry spells accelerate eriophyid mite buildup; prolonged wet humidity warrants watching for fungal leaf spots as well so they are not confused with witches' broom.",
    excerptVi:
      "Vào đợt nắng kéo dài và độ ẩm không khí giảm, nhện lông nhung sinh sản mạnh nên bạn cần tăng tần suất soi mặt dưới lá non và chùm nụ. Khi thời tiết chuyển mưa ẩm hoặc có gió lớn, hãy kết hợp theo dõi đốm nâu, cháy mép lá để tránh kết luận nhầm là chổi rồng.",
    excerptEn:
      "During dry heat waves with lower humidity, eriophyid mites reproduce faster, making closer inspection of new flushes and buds important. During wet, windy spells, check carefully for brown spots or leaf blight so other conditions are not mistaken for witches' broom.",
    keywords: [
      "thoi tiet",
      "thời tiết",
      "nang",
      "nắng",
      "mua",
      "mưa",
      "do am",
      "độ ẩm",
      "nhiet do",
      "nhiệt độ",
      "mua kho",
      "mùa khô",
      "weather",
      "rain",
      "humidity",
      "heat",
      "dry season",
      "wind",
    ],
  },
  {
    id: "lookalike_leaves",
    category: "identification",
    titleVi: "Phân biệt lá nhãn với các loài cây dễ nhầm lẫn",
    titleEn: "Distinguishing longan leaves from look-alike trees",
    sourceOrgVi: "Mô tả thực vật học · Dimocarpus longan",
    sourceOrgEn: "Botanical reference · Dimocarpus longan",
    year: 2024,
    referenceLabel: "Dimocarpus longan · Thực vật học",
    summaryVi:
      "Nhãn thuộc họ Bồ hòn, lá kép lông chim chẵn gồm 2–4 cặp lá chét hình thuôn dài, gân phụ rõ; dễ nhầm với vải, chôm chôm hoặc xoài non khi chụp xa.",
    summaryEn:
      "Longan (Sapindaceae) has even-pinnate compound leaves with 2–4 pairs of oblong leaflets and distinct lateral veins; distant shots can look like lychee, rambutan, or young mango.",
    excerptVi:
      "Để sàng lọc chính xác, bạn nên chụp rõ một cụm lá nhãn hoặc đọt non chiếm phần lớn khung hình, thấy rõ gân lá và mép lá tự nhiên. Lá vải thường nhỏ và nhọn đầu hơn, lá chôm chôm bản rộng bầu tròn hơn, còn lá xoài là lá đơn mọc vòng.",
    excerptEn:
      "For reliable screening, frame a close-up of one leaf cluster or young shoot with clear veins and edges. Lychee leaflets are narrower and more pointed, rambutan leaflets are broader and rounder, and mango has simple leaves rather than compound clusters.",
    keywords: [
      "phan biet",
      "phân biệt",
      "vai",
      "vải",
      "chom chom",
      "chôm chôm",
      "xoai",
      "xoài",
      "la nhan",
      "lá nhãn",
      "khong phai",
      "không phải",
      "lychee",
      "rambutan",
      "mango",
      "identify",
      "species",
      "compound leaf",
    ],
  },
  {
    id: "extension_escalation",
    category: "guidance",
    titleVi: "Khi nào cần báo cán bộ khuyến nông địa phương",
    titleEn: "When to contact local agricultural extension staff",
    sourceOrgVi: "Nguyên tắc an toàn sàng lọc Nhãn Xanh",
    sourceOrgEn: "Nhãn Xanh screening safety guide",
    year: 2025,
    referenceLabel: "Nhãn Xanh · An toàn khuyến nông",
    summaryVi:
      "Mọi kết quả ảnh và trò chuyện chỉ là sàng lọc ban đầu. Báo ngay cán bộ khuyến nông khi thấy nhiều đọt non xoăn cụm trên cùng một cây hoặc lây sang cây kế cận.",
    summaryEn:
      "Photo and chat outputs are preliminary screening only. Contact local extension officers when multiple shoots cluster strangely on a tree or symptoms appear on neighboring trees.",
    excerptVi:
      "Trước khi nhờ kiểm tra trực tiếp, bạn nên ghi chú giống nhãn, tuổi cây, thời điểm ra cơi đọt, thời tiết gần đây và chụp 2–3 góc rõ (cả đọt non lẫn mặt dưới lá). Tuyệt đối không tự ý phun tăng liều thuốc khi chưa có xác nhận chuyên môn.",
    excerptEn:
      "Before requesting an orchard visit, jot down the variety, tree age, recent weather, flush stage, and 2–3 sharp photos covering both young shoots and leaf undersides. Never increase chemical dosages on your own before professional confirmation.",
    keywords: [
      "khuyen nong",
      "khuyến nông",
      "lien he",
      "liên hệ",
      "chuyen gia",
      "chuyên gia",
      "thuoc",
      "thuốc",
      "lieu luong",
      "liều lượng",
      "phun",
      "kiem tra",
      "extension",
      "officer",
      "chemical",
      "dosage",
      "spray",
    ],
  },
];

export const DEFAULT_SELECTED_DOC_IDS: readonly string[] = [
  "sofri_witches_broom",
  "bvtv_mite_vector",
  "weather_mite_risk",
  "extension_escalation",
];

const VALID_DOC_ID_SET = new Set(REFERENCE_DOCS.map((d) => d.id));

export const LONGAN_REGIONS: readonly LonganRegion[] = [
  {
    id: "vinh_long",
    nameVi: "Vĩnh Long",
    nameEn: "Vinh Long",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 10.3,
    lon: 106.0,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "ben_tre",
    nameVi: "Bến Tre",
    nameEn: "Ben Tre",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 10.2,
    lon: 106.4,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "tien_giang",
    nameVi: "Tiền Giang",
    nameEn: "Tien Giang",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 10.4,
    lon: 106.4,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "dong_thap",
    nameVi: "Đồng Tháp",
    nameEn: "Dong Thap",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 10.5,
    lon: 105.6,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "can_tho",
    nameVi: "Cần Thơ",
    nameEn: "Can Tho",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 10.0,
    lon: 105.8,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "soc_trang",
    nameVi: "Sóc Trăng",
    nameEn: "Soc Trang",
    groupVi: "ĐBSCL",
    groupEn: "Mekong Delta",
    lat: 9.6,
    lon: 106.0,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "dong_nai",
    nameVi: "Đồng Nai",
    nameEn: "Dong Nai",
    groupVi: "Đông Nam Bộ",
    groupEn: "Southeast",
    lat: 10.9,
    lon: 107.0,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "br_vt",
    nameVi: "Bà Rịa – Vũng Tàu",
    nameEn: "Ba Ria - Vung Tau",
    groupVi: "Đông Nam Bộ",
    groupEn: "Southeast",
    lat: 10.5,
    lon: 107.2,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "binh_phuoc",
    nameVi: "Bình Phước",
    nameEn: "Binh Phuoc",
    groupVi: "Đông Nam Bộ",
    groupEn: "Southeast",
    lat: 11.7,
    lon: 106.9,
    drySeasonMonths: [12, 1, 2, 3, 4],
  },
  {
    id: "hung_yen",
    nameVi: "Hưng Yên",
    nameEn: "Hung Yen",
    groupVi: "Miền Bắc",
    groupEn: "Northern Vietnam",
    lat: 20.7,
    lon: 106.1,
    drySeasonMonths: [11, 12, 1, 2, 3],
  },
  {
    id: "son_la",
    nameVi: "Sơn La",
    nameEn: "Son La",
    groupVi: "Miền Bắc",
    groupEn: "Northern Vietnam",
    lat: 21.3,
    lon: 103.9,
    drySeasonMonths: [11, 12, 1, 2, 3],
  },
  {
    id: "hai_duong",
    nameVi: "Hải Dương",
    nameEn: "Hai Duong",
    groupVi: "Miền Bắc",
    groupEn: "Northern Vietnam",
    lat: 20.9,
    lon: 106.3,
    drySeasonMonths: [11, 12, 1, 2, 3],
  },
  {
    id: "bac_giang",
    nameVi: "Bắc Giang",
    nameEn: "Bac Giang",
    groupVi: "Miền Bắc",
    groupEn: "Northern Vietnam",
    lat: 21.3,
    lon: 106.2,
    drySeasonMonths: [11, 12, 1, 2, 3],
  },
  {
    id: "dak_lak",
    nameVi: "Đắk Lắk",
    nameEn: "Dak Lak",
    groupVi: "Tây Nguyên",
    groupEn: "Central Highlands",
    lat: 12.7,
    lon: 108.0,
    drySeasonMonths: [11, 12, 1, 2, 3, 4],
  },
];

export const DEFAULT_REGION_ID = "vinh_long";

export function roundCoord(value: number): number {
  return Math.round(value * 10) / 10;
}

export function getRegionById(regionId: string | null | undefined): LonganRegion | null {
  if (!regionId || typeof regionId !== "string") return null;
  const clean = regionId.trim().toLowerCase();
  return LONGAN_REGIONS.find((r) => r.id === clean) ?? null;
}

export function validateRegionId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const found = getRegionById(raw);
  return found ? found.id : null;
}

/**
 * Snaps raw device coordinates to the nearest longan-growing region centroid so
 * exact GPS coordinates are discarded immediately on-device.
 */
export function snapToNearestRegion(lat: number, lon: number): LonganRegion {
  const safeLat = roundCoord(lat);
  const safeLon = roundCoord(lon);
  let best: LonganRegion = LONGAN_REGIONS[0]!;
  let bestDist = Infinity;
  for (const region of LONGAN_REGIONS) {
    const dLat = region.lat - safeLat;
    const dLon = region.lon - safeLon;
    const dist = dLat * dLat + dLon * dLon;
    if (dist < bestDist) {
      bestDist = dist;
      best = region;
    }
  }
  return best;
}

export function isPublicIpAddress(rawIp: string | null | undefined): boolean {
  if (!rawIp || typeof rawIp !== "string") return false;
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (!ip) return false;

  // IPv4 check
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (ipv4Match) {
    const octets = [
      Number(ipv4Match[1]),
      Number(ipv4Match[2]),
      Number(ipv4Match[3]),
      Number(ipv4Match[4]),
    ];
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
      return false;
    }
    const [a, b] = octets as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false;
    return true;
  }

  // IPv6 check (reject loopback, link-local, unique-local)
  if (!ip.includes(":") || !/^[0-9a-f:]+$/.test(ip)) return false;
  if (ip === "::" || ip === "::1") return false;
  if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) {
    return false;
  }
  return true;
}

export function inferRegionFromTimezone(
  timeZone?: string | null,
  locale?: string | null
): LonganRegion {
  const tz = (timeZone || "").trim().toLowerCase();
  const loc = (locale || "").trim().toLowerCase();
  if (tz.includes("hanoi") || loc.includes("hanoi")) {
    return getRegionById("hung_yen") ?? LONGAN_REGIONS[0]!;
  }
  if (tz.includes("ho_chi_minh") || tz.includes("saigon") || tz.includes("bangkok")) {
    return getRegionById("vinh_long") ?? LONGAN_REGIONS[0]!;
  }
  return getRegionById(DEFAULT_REGION_ID) ?? LONGAN_REGIONS[0]!;
}

export function sanitizeSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^\[?(fe80|fc|fd)/i.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getReferenceDocById(id: string): ReferenceDoc | null {
  return REFERENCE_DOCS.find((d) => d.id === id) ?? null;
}

export function validateReferenceDocIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (VALID_DOC_ID_SET.has(id) && !unique.includes(id)) {
      unique.push(id);
    }
    if (unique.length >= REFERENCE_DOCS.length) break;
  }
  return unique;
}

function normalizeSearch(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function selectRelevantReferenceDocs(
  selectedDocIds: readonly string[],
  queryText: string,
  maxCount: number = 4
): ReferenceDoc[] {
  const validIds = validateReferenceDocIds([...selectedDocIds]);
  if (validIds.length === 0) return [];
  const docs = validIds
    .map((id) => getReferenceDocById(id))
    .filter((d): d is ReferenceDoc => d !== null);
  const qNorm = normalizeSearch(queryText);

  const scored = docs.map((doc, idx) => {
    let score = 0;
    for (const kw of doc.keywords) {
      if (qNorm.includes(normalizeSearch(kw))) {
        score += kw.includes(" ") ? 3 : 2;
      }
    }
    // Slight preference to earlier user-selected items when tied.
    return { doc, score, idx };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
  return scored.slice(0, Math.max(1, maxCount)).map((s) => s.doc);
}

export function evaluateWeatherRisk(params: {
  temperatureC: number;
  humidityPct: number;
  precipitationMm: number;
  isDrySeason: boolean;
}): { riskLevel: WeatherRiskLevel; noteVi: string; noteEn: string } {
  const { temperatureC, humidityPct, precipitationMm, isDrySeason } = params;
  const hotAndDry = temperatureC >= 30 && humidityPct <= 70 && precipitationMm < 2;
  const veryWet = precipitationMm >= 8 || humidityPct >= 88;

  if (hotAndDry || (isDrySeason && temperatureC >= 31 && precipitationMm < 1)) {
    return {
      riskLevel: "elevated",
      noteVi:
        "Thời tiết nắng ấm, khô ráo khá thuận lợi cho nhện lông nhung phát sinh. Bạn nên soi kỹ đọt non và mặt dưới lá thường xuyên hơn nhé.",
      noteEn:
        "Warm, dry conditions favor eriophyid mite activity. Check young shoots and leaf undersides more closely during this flush.",
    };
  }
  if (veryWet) {
    return {
      riskLevel: "moderate",
      noteVi:
        "Độ ẩm cao hoặc có mưa khá nhiều. Ngoài theo dõi chổi rồng, bạn nhớ phân biệt thêm đốm nâu hay nấm hại trên lá để khỏi nhầm nhé.",
      noteEn:
        "High humidity or significant rain is present. Alongside witches' broom checks, watch for fungal leaf spots so symptoms are not confused.",
    };
  }
  return {
    riskLevel: "low",
    noteVi:
      "Thời tiết vùng tương đối ôn hòa. Bạn tiếp tục thăm vườn định kỳ và theo dõi các đợt đọt non mới ra nhé.",
    noteEn:
      "Regional weather is relatively moderate. Keep monitoring newly emerging flushes on your usual schedule.",
  };
}

export function evaluatePlantingSuitability(params: {
  temperatureC: number;
  humidityPct: number;
  precipitationMm: number;
  windKmh?: number | null;
}): { vi: string; en: string } {
  const { temperatureC, humidityPct, precipitationMm, windKmh } = params;
  if (precipitationMm >= 12) {
    return {
      vi: "Đang mưa nhiều/đất dễ úng: nên khoan xuống giống mới, ưu tiên lên mô thoát nước và chờ ngớt mưa ráo mặt đất.",
      en: "Heavy rain increases waterlogging risk: delay transplanting new saplings, focus on raised-bed drainage, and wait for rain to ease.",
    };
  }
  if (temperatureC >= 34 && humidityPct <= 62 && precipitationMm < 1) {
    return {
      vi: "Trời nắng nóng và khá hanh: nếu trồng cây non hôm nay nên trồng vào chiều mát, che nắng nhẹ, phủ rơm giữ ẩm gốc và tưới đẫm nhẹ.",
      en: "Hot, dry conditions today: if planting young trees, transplant late afternoon with light shade, mulch the base, and water gently.",
    };
  }
  if (typeof windKmh === "number" && windKmh >= 32) {
    return {
      vi: "Gió khá mạnh: nếu mới trồng cây con cần cắm cọc giữ gốc chắc chắn để tránh lay rễ tơ.",
      en: "Strong winds present: stake newly planted saplings securely to protect fragile young roots.",
    };
  }
  if (temperatureC >= 20 && temperatureC <= 32 && humidityPct >= 62) {
    return {
      vi: "Khá thuận lợi để trồng mới hoặc chăm cơi đọt nhãn: nhiệt độ và độ ẩm dịu giúp cây nhanh bén rễ; vẫn nhớ chọn cây giống sạch bệnh chổi rồng.",
      en: "Generally favorable for planting or flush care: mild warmth and humidity support root establishment; ensure saplings come from broom-free stock.",
    };
  }
  return {
    vi: "Thời tiết ở mức trung bình: có thể trồng mới nếu giữ ẩm đều quanh bầu rễ và thoát nước tốt.",
    en: "Moderate planting conditions: suitable if you maintain steady root-zone moisture and good drainage.",
  };
}

export function buildSeasonalWeatherFallback(
  region: LonganRegion,
  month1Based: number = new Date().getMonth() + 1
): RegionWeatherSnapshot {
  const isDry = region.drySeasonMonths.includes(month1Based);
  const temperatureC = isDry ? 31 : 27;
  const humidityPct = isDry ? 66 : 84;
  const precipitationMm = isDry ? 0 : 6;
  const risk = evaluateWeatherRisk({
    temperatureC,
    humidityPct,
    precipitationMm,
    isDrySeason: isDry,
  });
  const planting = evaluatePlantingSuitability({
    temperatureC,
    humidityPct,
    precipitationMm,
  });
  return {
    regionId: region.id,
    regionNameVi: region.nameVi,
    regionNameEn: region.nameEn,
    temperatureC,
    humidityPct,
    precipitationMm,
    rainChancePct: isDry ? 15 : 65,
    windKmh: null,
    fetchedAt: new Date().toISOString(),
    isCached: false,
    isSeasonalFallback: true,
    riskLevel: risk.riskLevel,
    noteVi: isDry
      ? `Chưa lấy được thời tiết trực tiếp; ước tính mùa khô tại ${region.nameVi}. ${risk.noteVi}`
      : `Chưa lấy được thời tiết trực tiếp; ước tính mùa mưa tại ${region.nameVi}. ${risk.noteVi}`,
    noteEn: isDry
      ? `Live weather unavailable; dry-season estimate for ${region.nameEn}. ${risk.noteEn}`
      : `Live weather unavailable; rainy-season estimate for ${region.nameEn}. ${risk.noteEn}`,
    plantingSuitabilityVi: planting.vi,
    plantingSuitabilityEn: planting.en,
    sourceLabel: "Tham khảo mùa vụ địa phương",
  };
}

export function validateWeatherSummaryInput(
  raw: unknown
): {
  regionId: string;
  regionName: string;
  temperatureC: number;
  humidityPct: number;
  precipitationMm: number;
  riskLevel: WeatherRiskLevel;
  fetchedAt: string;
  isSeasonalFallback: boolean;
} | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const regionId = validateRegionId(obj.regionId);
  if (!regionId) return null;
  const region = getRegionById(regionId);
  if (!region) return null;
  const temp = Number(obj.temperatureC);
  const hum = Number(obj.humidityPct);
  const rain = Number(obj.precipitationMm);
  if (!Number.isFinite(temp) || !Number.isFinite(hum) || !Number.isFinite(rain)) {
    return null;
  }
  const riskLevel: WeatherRiskLevel =
    obj.riskLevel === "elevated" ||
    obj.riskLevel === "moderate" ||
    obj.riskLevel === "low"
      ? obj.riskLevel
      : "low";
  return {
    regionId,
    regionName: region.nameVi,
    temperatureC: Math.max(-10, Math.min(55, Math.round(temp * 10) / 10)),
    humidityPct: Math.max(0, Math.min(100, Math.round(hum))),
    precipitationMm: Math.max(0, Math.min(500, Math.round(rain * 10) / 10)),
    riskLevel,
    fetchedAt:
      typeof obj.fetchedAt === "string"
        ? obj.fetchedAt.slice(0, 40)
        : new Date().toISOString(),
    isSeasonalFallback: Boolean(obj.isSeasonalFallback),
  };
}

export function buildCitationsFromSelection(params: {
  docs: readonly ReferenceDoc[];
  weather?: ReturnType<typeof validateWeatherSummaryInput> | null;
  lang: "vi" | "en";
}): SourceCitation[] {
  const { docs, weather, lang } = params;
  const isEn = lang === "en";
  const citations: SourceCitation[] = docs.map((doc) => ({
    kind: "document",
    id: doc.id,
    title: isEn ? doc.titleEn : doc.titleVi,
    org: isEn ? doc.sourceOrgEn : doc.sourceOrgVi,
    detail: `${doc.year} · ${doc.referenceLabel}`,
    excerpt: isEn ? doc.excerptEn : doc.excerptVi,
  }));

  if (weather) {
    const region = getRegionById(weather.regionId);
    const regionLabel = region
      ? isEn
        ? region.nameEn
        : region.nameVi
      : weather.regionName;
    const tempStr = `${Math.round(weather.temperatureC)}°C`;
    const humStr = `${Math.round(weather.humidityPct)}%`;
    citations.push({
      kind: "weather",
      id: `weather:${weather.regionId}`,
      title: isEn
        ? `Weather context: ${regionLabel}`
        : `Thời tiết vùng: ${regionLabel}`,
      org: weather.isSeasonalFallback
        ? isEn
          ? "Seasonal estimate"
          : "Ước tính mùa vụ"
        : "Open-Meteo (CC BY 4.0)",
      detail: `${tempStr} · ${humStr} · ${Math.round(weather.precipitationMm)} mm`,
      excerpt: isEn
        ? `${regionLabel}: ~${tempStr}, humidity ${humStr}, rain ${weather.precipitationMm} mm. Coordinates are never stored.`
        : `${regionLabel}: ~${tempStr}, độ ẩm ${humStr}, lượng mưa ${weather.precipitationMm} mm. Tọa độ GPS không bao giờ được lưu lại.`,
    });
  }

  return citations;
}

export interface WebSearchResultItem {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly displayDomain: string;
  readonly snippet: string;
  readonly provider: "google_search" | "wikipedia" | "web_search";
}

export function sanitizeWebResults(raw: unknown): WebSearchResultItem[] {
  if (!Array.isArray(raw)) return [];
  const out: WebSearchResultItem[] = [];
  const seenUrls = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const safeUrl = sanitizeSafeExternalUrl(rec.url);
    if (!safeUrl || seenUrls.has(safeUrl)) continue;
    seenUrls.add(safeUrl);

    let fallbackDomain = "web";
    try {
      fallbackDomain = new URL(safeUrl).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }

    const title =
      typeof rec.title === "string" && rec.title.trim()
        ? rec.title.trim().slice(0, 140)
        : fallbackDomain;
    const displayDomain =
      typeof rec.displayDomain === "string" && rec.displayDomain.trim()
        ? rec.displayDomain.trim().slice(0, 90)
        : fallbackDomain;
    const snippet =
      typeof rec.snippet === "string" && rec.snippet.trim()
        ? rec.snippet.trim().slice(0, 320)
        : "";
    const provider =
      rec.provider === "google_search" ||
      rec.provider === "wikipedia" ||
      rec.provider === "web_search"
        ? rec.provider
        : "web_search";
    const id =
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim().slice(0, 80)
        : `web_res_${i}`;

    out.push({
      id,
      title,
      url: safeUrl,
      displayDomain,
      snippet,
      provider,
    });
    if (out.length >= 6) break;
  }
  return out;
}

export function sanitizeCitations(raw: unknown): SourceCitation[] {
  if (!Array.isArray(raw)) return [];
  const out: SourceCitation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const kind =
      rec.kind === "weather"
        ? "weather"
        : rec.kind === "document"
          ? "document"
          : rec.kind === "web"
            ? "web"
            : null;
    if (!kind) continue;
    const id = typeof rec.id === "string" ? rec.id.trim().slice(0, 80) : "";
    const title = typeof rec.title === "string" ? rec.title.trim().slice(0, 140) : "";
    const org = typeof rec.org === "string" ? rec.org.trim().slice(0, 140) : "";
    const detail = typeof rec.detail === "string" ? rec.detail.trim().slice(0, 160) : "";
    const excerpt = typeof rec.excerpt === "string" ? rec.excerpt.trim().slice(0, 500) : undefined;
    const safeUrl = kind === "web" ? sanitizeSafeExternalUrl(rec.url) : null;
    if (kind === "web" && !safeUrl) continue;
    if (!id || !title || !org) continue;
    out.push({
      kind,
      id,
      title,
      org,
      detail,
      ...(excerpt ? { excerpt } : {}),
      ...(safeUrl ? { url: safeUrl } : {}),
    });
    if (out.length >= 6) break;
  }
  return out;
}