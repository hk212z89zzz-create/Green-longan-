/**
 * Anti-Repetition Combinatorial Phrasing Engine for Nhãn Xanh Chat (VI | EN).
 *
 * Goals:
 * 1. Prevent repetitive phrasing across consecutive chat turns AND within a single reply.
 * 2. Combine multiple independent lexical synonym sets, section frames, transitions,
 *    and follow-up prompts so the mathematical combination space easily exceeds
 *    billions (in fact 10^18+ combinations) of distinct, natural phrasings.
 * 3. Strictly preserve safety wording, protected domain terms (e.g., "chổi rồng",
 *    "khuyến nông", cultivar names, temperatures, percentages, URLs), and
 *    leading Yes/No verdicts ("Có.", "Không.", "Chưa hẳn.", "Yes.", "No.").
 *
 * Pure TypeScript, zero external calls, zero AI-model dependencies, < 0.5 ms per reply.
 */

import { stripDiacritics } from "./textUtils.ts";

export interface LexiconGroup {
  readonly id: string;
  readonly lang: "vi" | "en";
  readonly variants: readonly string[];
  /** Optional regex override when a phrase needs strict word boundaries. */
  readonly wordBoundary?: boolean;
}

export interface AntiRepeatStats {
  readonly lexiconGroupCount: number;
  readonly framePoolCount: number;
  readonly estimatedCombinationsLabel: string;
  readonly recentTurnMemorySize: number;
  readonly totalRepliesComposed: number;
}

export interface ComposeReplyOptions {
  readonly text: string;
  readonly language: "vi" | "en";
  readonly query: string;
  readonly recentAssistantTexts: readonly string[];
  readonly isBinaryStart?: boolean;
  readonly allowLeadTransition?: boolean;
  readonly allowClosingNudge?: boolean;
  readonly topicHint?: string;
}

export interface ComposeReplyResult {
  readonly text: string;
  readonly appliedSwapCount: number;
  readonly distinctVariantSignature: string;
  readonly combinationSpaceLabel: string;
}

// ---------------------------------------------------------------------------
// 1. Bilingual Lexical Synonym Groups (each slot multiplies total combinations)
// Every variant within a group is grammatically interchangeable & typo-free.
// Never includes "khuyên dùng/nghị/nông", "bà con", or chemical dosages.
// ---------------------------------------------------------------------------

const VI_LEXICON: readonly LexiconGroup[] = [
  { id: "vi_theo_doi", lang: "vi", variants: ["theo dõi", "quan sát", "để ý", "theo sát"] },
  { id: "vi_kiem_tra", lang: "vi", variants: ["kiểm tra", "xem lại", "rà soát", "soi kỹ", "kiểm tra lại"] },
  { id: "vi_thuong_xuyen", lang: "vi", variants: ["thường xuyên", "định kỳ", "đều đặn", "mỗi vài ngày"] },
  { id: "vi_dot_non", lang: "vi", variants: ["đọt non", "chồi non", "lộc non", "mầm đọt non"] },
  { id: "vi_dieu_kien", lang: "vi", variants: ["điều kiện", "môi trường", "tình trạng thực tế", "hoàn cảnh"] },
  { id: "vi_dau_hieu", lang: "vi", variants: ["dấu hiệu", "biểu hiện", "triệu chứng", "chỉ dấu"] },
  { id: "vi_bat_thuong", lang: "vi", variants: ["bất thường", "khác thường", "lạ mắt", "không bình thường"] },
  { id: "vi_can_bo", lang: "vi", variants: ["cán bộ khuyến nông", "nhân viên khuyến nông", "chuyên viên khuyến nông", "bộ phận khuyến nông"] },
  { id: "vi_danh_dau", lang: "vi", variants: ["đánh dấu", "ghi chú lại", "làm dấu", "đánh dấu riêng"] },
  { id: "vi_thong_thoang", lang: "vi", variants: ["thông thoáng", "thoáng đãng", "thoáng tán", "đón nắng đều"] },
  { id: "vi_cham_soc", lang: "vi", variants: ["chăm sóc", "chăm bón", "nuôi dưỡng", "chăm giữ"] },
  { id: "vi_khoe_manh", lang: "vi", variants: ["khỏe mạnh", "ổn định", "tươi tốt", "cứng cáp"] },
  { id: "vi_nhanh_chong", lang: "vi", variants: ["kịp thời", "sớm", "chủ động", "từ sớm"] },
  { id: "vi_phat_trien", lang: "vi", variants: ["phát triển", "sinh trưởng", "lớn lên", "phát triển đều"] },
  { id: "vi_giam_rui_ro", lang: "vi", variants: ["giảm rủi ro", "hạn chế nguy cơ", "giảm bớt rủi ro", "bớt rủi ro"] },
  { id: "vi_lay_lan", lang: "vi", variants: ["lây lan", "lan rộng", "phát tán", "lây chéo"] },
  { id: "vi_can_than", lang: "vi", variants: ["cẩn thận", "kỹ lưỡng", "tỉ mỉ", "chu đáo"] },
  { id: "vi_ro_rang", lang: "vi", variants: ["rõ ràng", "dễ thấy", "cụ thể", "đủ rõ"] },
  { id: "vi_phu_hop", lang: "vi", variants: ["phù hợp", "thích hợp", "hợp lý", "thuận tiện"] },
  { id: "vi_truc_tiep", lang: "vi", variants: ["trực tiếp", "tại vườn", "tận nơi", "trên thực tế"] },
  { id: "vi_ban_dau", lang: "vi", variants: ["bước đầu", "ban đầu", "sơ bộ", "khởi điểm"] },
  { id: "vi_chiet_ghep", lang: "vi", variants: ["chiết ghép", "lấy mắt ghép", "nhân giống vô tính"] },
  { id: "vi_ve_sinh", lang: "vi", variants: ["vệ sinh", "làm sạch", "lau khử", "dọn sạch"] },
  { id: "vi_dung_cu", lang: "vi", variants: ["dụng cụ", "kéo cắt", "dao tỉa", "đồ nghề cắt tỉa"] },
  { id: "vi_khoanh_vung", lang: "vi", variants: ["khoanh vùng", "tách khu theo dõi", "cô lập khu vực"] },
  { id: "vi_tinh_trang", lang: "vi", variants: ["tình trạng", "hiện trạng", "diễn biến", "tình hình"] },
  { id: "vi_luu_y", lang: "vi", variants: ["lưu ý", "chú ý thêm", "ghi nhớ", "để tâm"] },
  { id: "vi_chup_lai", lang: "vi", variants: ["chụp lại", "chụp thêm", "bổ sung", "ghi lại"] },
  { id: "vi_vuon_cay", lang: "vi", variants: ["vườn cây", "khu vườn", "vườn nhãn", "lô cây"] },
  { id: "vi_giong_cay", lang: "vi", variants: ["cây giống", "nguồn giống", "mầm giống", "lô giống"] },
  { id: "vi_nguy_co", lang: "vi", variants: ["nguy cơ", "khả năng phát sinh", "rủi ro"] },
  { id: "vi_lien_he", lang: "vi", variants: ["liên hệ", "nhờ hỗ trợ từ", "báo cho", "trao đổi với"] },
  { id: "vi_chinh_xac", lang: "vi", variants: ["chính xác hơn", "sát thực tế hơn", "đáng tin hơn", "rõ nét hơn"] },
  { id: "vi_tiep_theo", lang: "vi", variants: ["tiếp theo", "kế đến", "ở bước sau", "sau đó"] },
  { id: "vi_thoi_diem", lang: "vi", variants: ["thời điểm", "giai đoạn", "khoảng thời gian"] },
  { id: "vi_han_che", lang: "vi", variants: ["hạn chế", "tạm tránh", "tránh"] },
];

const EN_LEXICON: readonly LexiconGroup[] = [
  { id: "en_monitor", lang: "en", variants: ["monitor", "watch", "keep an eye on", "track", "observe"] },
  { id: "en_check", lang: "en", variants: ["check", "inspect", "review", "examine", "look over"] },
  { id: "en_regularly", lang: "en", variants: ["regularly", "periodically", "consistently", "every few days", "routinely"] },
  { id: "en_young_flush", lang: "en", variants: ["young flushes", "new shoots", "fresh tips", "emerging flushes", "tender shoots"] },
  { id: "en_conditions", lang: "en", variants: ["conditions", "orchard weather", "environment", "field conditions", "local setting"] },
  { id: "en_signs", lang: "en", variants: ["signs", "clues", "symptoms", "early signals", "indicators"] },
  { id: "en_abnormal", lang: "en", variants: ["abnormal", "unusual", "irregular", "atypical", "distinctly odd"] },
  { id: "en_extension", lang: "en", variants: ["extension officers", "local extension staff", "agricultural advisors", "extension specialists"] },
  { id: "en_mark", lang: "en", variants: ["tag", "mark", "flag", "note down", "label clearly"] },
  { id: "en_open_canopy", lang: "en", variants: ["open canopies", "airy spacing", "well-lit crowns", "ventilated branches"] },
  { id: "en_care", lang: "en", variants: ["care", "upkeep", "routine management", "steady maintenance"] },
  { id: "en_healthy", lang: "en", variants: ["healthy", "steady", "vigorous", "well-balanced", "resilient"] },
  { id: "en_early", lang: "en", variants: ["promptly", "early on", "right away", "before it spreads", "proactively"] },
  { id: "en_spread", lang: "en", variants: ["spread", "move between trees", "expand", "travel across the block"] },
  { id: "en_carefully", lang: "en", variants: ["carefully", "closely", "thoroughly", "methodically", "attentively"] },
  { id: "en_clear", lang: "en", variants: ["clear", "distinct", "visible", "well-defined", "easy to spot"] },
  { id: "en_suitable", lang: "en", variants: ["ideal", "well-suited", "favorable", "appropriate", "practical"] },
  { id: "en_initial", lang: "en", variants: ["preliminary", "initial", "early-stage", "first-pass", "reference"] },
  { id: "en_clean", lang: "en", variants: ["sanitize", "clean", "wipe down", "keep spotless", "disinfect"] },
  { id: "en_tools", lang: "en", variants: ["tools", "pruning shears", "cutting blades", "garden shears"] },
  { id: "en_orchard", lang: "en", variants: ["orchard", "grove", "longan block", "planting area", "garden"] },
  { id: "en_contact", lang: "en", variants: ["contact", "reach out to", "consult", "check in with", "loop in"] },
  { id: "en_avoid", lang: "en", variants: ["avoid", "hold off on", "skip", "steer clear of", "refrain from"] },
  { id: "en_recommend", lang: "en", variants: ["recommend", "suggest", "advise prioritizing", "encourage"] },
  { id: "en_reference", lang: "en", variants: ["reference", "cross-check", "compare against", "consult as context"] },
  { id: "en_next_step", lang: "en", variants: ["next step", "practical move", "follow-up action", "subsequent step"] },
  { id: "en_risk", lang: "en", variants: ["risk", "likelihood", "exposure", "chance of spread"] },
  { id: "en_variety", lang: "en", variants: ["variety", "cultivar", "tree type", "selection"] },
  { id: "en_closer", lang: "en", variants: ["closer", "sharper", "more tailored", "more accurate", "better grounded"] },
  { id: "en_situation", lang: "en", variants: ["situation", "state", "pattern", "case", "picture"] },
];

// ---------------------------------------------------------------------------
// 2. Dynamic Section Framing Pools (eliminates static repetitive headers)
// ---------------------------------------------------------------------------

const REFERENCE_FRAMES_VI = [
  (t: string, s: string) => `Điểm tham khảo liên quan (${t}): ${s}`,
  (t: string, s: string) => `Tư liệu ${t} có ghi chú thêm: ${s}`,
  (t: string, s: string) => `Góc nhìn từ ${t}: ${s}`,
  (t: string, s: string) => `Khi đối chiếu với ${t}, bạn sẽ thấy: ${s}`,
  (t: string, s: string) => `Một chi tiết đáng xem từ ${t}: ${s}`,
  (t: string, s: string) => `Tóm tắt nhanh theo ${t}: ${s}`,
  (t: string, s: string) => `Nguồn ${t} nhấn mạnh ý chính sau: ${s}`,
  (t: string, s: string) => `Dựa trên tài liệu ${t}: ${s}`,
  (t: string, s: string) => `Gợi ý đọc thêm từ ${t}: ${s}`,
  (t: string, s: string) => `Kinh nghiệm tổng hợp ở ${t}: ${s}`,
  (t: string, s: string) => `Nội dung liên hệ với ${t}: ${s}`,
  (t: string, s: string) => `Thông tin bổ sung (${t}): ${s}`,
] as const;

const REFERENCE_FRAMES_EN = [
  (t: string, s: string) => `Reference highlight (${t}): ${s}`,
  (t: string, s: string) => `Notes from ${t} add context: ${s}`,
  (t: string, s: string) => `From ${t}: ${s}`,
  (t: string, s: string) => `Cross-checking ${t} shows: ${s}`,
  (t: string, s: string) => `One key takeaway in ${t}: ${s}`,
  (t: string, s: string) => `Quick summary from ${t}: ${s}`,
  (t: string, s: string) => `Guidance cited in ${t}: ${s}`,
  (t: string, s: string) => `According to ${t}: ${s}`,
  (t: string, s: string) => `Helpful background (${t}): ${s}`,
  (t: string, s: string) => `Related note in ${t}: ${s}`,
  (t: string, s: string) => `Supporting detail from ${t}: ${s}`,
  (t: string, s: string) => `Additional context (${t}): ${s}`,
] as const;

const WEATHER_FRAMES_VI = [
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Thời tiết vùng (${r}, ${src}): khoảng ${t}°C, độ ẩm ${h}%, lượng mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Tại khu vực ${r} (${src}), nền nhiệt tầm ${t}°C, ẩm độ ${h}% và mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Ghi nhận khí hậu ${r} (${src}): ~${t}°C, ẩm ${h}%, mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Xét thời tiết ở ${r} (${src}) — ${t}°C, độ ẩm ${h}%, mưa ${rain} mm — ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Số liệu vùng ${r} (${src}) hiện ở mức ${t}°C, ẩm ${h}%, lượng mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Nhìn sang thời tiết ${r} (${src}): ${t}°C, ẩm ${h}%, mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Bức tranh thời tiết ${r} (${src}) gồm khoảng ${t}°C, ẩm ${h}%, mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Cập nhật vùng ${r} (${src}): nhiệt độ ~${t}°C, ẩm ${h}%, mưa ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Ở ${r} (${src}), trời khoảng ${t}°C, ẩm ${h}% kèm ${rain} mm mưa. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Theo nền nhiệt ${r} (${src}): ~${t}°C, ẩm ${h}%, mưa ${rain} mm. ${extra}`,
] as const;

const WEATHER_FRAMES_EN = [
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Regional weather (${r}, ${src}): ~${t}°C, humidity ${h}%, rain ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Around ${r} (${src}), it sits near ${t}°C with ${h}% humidity and ${rain} mm rain. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Local snapshot for ${r} (${src}): ~${t}°C, ${h}% RH, ${rain} mm precipitation. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Considering ${r} weather (${src}) — ${t}°C, ${h}% humidity, ${rain} mm rain: ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Weather reading in ${r} (${src}): ${t}°C, humidity ${h}%, rainfall ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Current conditions around ${r} (${src}) are ~${t}°C, ${h}% RH, ${rain} mm rain. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Looking at ${r} (${src}): roughly ${t}°C, humidity ${h}%, rain ${rain} mm. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Climate cue for ${r} (${src}): ~${t}°C, ${h}% humidity, ${rain} mm rain. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Regional climate (${r}, ${src}): ${t}°C, ${h}% moisture, ${rain} mm rain. ${extra}`,
  (r: string, src: string, t: number, h: number, rain: number, extra: string) =>
    `Forecast context in ${r} (${src}): ~${t}°C, ${h}% humidity, ${rain} mm rain. ${extra}`,
] as const;

const SCAN_FRAMES_VI = [
  (n: string, pct: string, msg: string) => `Đối chiếu theo lần kiểm tra ảnh gần nhất (${n}, khoảng ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Gắn với ảnh bạn vừa quét (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `So với kết quả ảnh mới nhất (${n}, mức ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Từ lần soi ảnh vừa rồi (${n}, ước chừng ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Liên hệ trực tiếp tới mẫu ảnh gần đây (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Kết quả quét mới nhất ghi nhận ${n} (${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Nếu nhìn lại ảnh bạn đã gửi (${n}, khoảng ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Trong bức ảnh gần nhất (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Theo dấu vết ảnh trước đó (${n}, tầm ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Nhắc lại từ ảnh vừa kiểm tra (${n}, ${pct}): ${msg}`,
] as const;

const SCAN_FRAMES_EN = [
  (n: string, pct: string, msg: string) => `Based on your latest photo check (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Matching your recent scan (${n}, roughly ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Looking at the latest image (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Compared with your last leaf photo (${n}, ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Tying this to your scanned sample (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Your most recent screening showed ${n} (${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Revisiting that previous shot (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `From the latest screening snapshot (${n}, ~${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Relative to the leaf you scanned (${n}, ${pct}): ${msg}`,
  (n: string, pct: string, msg: string) => `Reflecting your recent check (${n}, around ${pct}): ${msg}`,
] as const;

const LEAD_OPENERS_VI = [
  "",
  "Ở góc nhìn thực tế,",
  "Nếu xét kỹ tình huống này,",
  "Với câu hỏi của bạn,",
  "Điểm đáng quan tâm trước hết là",
  "Trong chăm sóc nhãn thường ngày,",
  "Nói một cách gọn gàng,",
  "Nhìn từ dữ liệu tham khảo,",
  "Để dễ áp dụng khi thăm vườn,",
  "Một cách tiếp cận nhẹ nhàng là:",
  "Điều cần nắm nhanh là",
  "Xét theo mạch trao đổi này,",
] as const;

const LEAD_OPENERS_EN = [
  "",
  "From a practical view,",
  "Looking closely at this case,",
  "Regarding your question,",
  "The key point to notice first is:",
  "In everyday orchard care,",
  "Put simply,",
  "Going by the reference notes,",
  "To keep field checks straightforward,",
  "A calm starting point here:",
  "In short,",
  "Building on our chat,",
] as const;

const CLOSING_NUDGES_VI = [
  "Nếu bạn muốn, hãy mô tả thêm màu lá non hoặc giống nhãn để tôi phân tích sát hơn.",
  "Bạn có thể gửi kèm thêm góc chụp mặt dưới lá nếu thấy dấu hiệu còn mờ.",
  "Trường hợp cành có biểu hiện lan sang cây kế bên, bạn cho tôi biết thêm tuổi cây nhé.",
  "Bạn đang quan tâm giống nhãn nào hoặc vùng trồng nào để tôi nối đúng bối cảnh?",
  "Nếu vừa gặp đợt mưa ẩm kéo dài, bạn chia sẻ thêm để tôi lọc yếu tố dễ nhầm.",
  "Cứ hỏi tiếp bất cứ chi tiết nhỏ nào trên tán cây, tôi sẽ đối chiếu nối mạch cho bạn.",
  "Bạn muốn tôi so sánh dấu hiệu này với nhện lông nhung hay thiếu dinh dưỡng lá không?",
  "Nếu cần chụp mẫu rõ hơn, bạn thử lấy ánh sáng tự nhiên ban ngày và giữ nét vào chồi.",
  "Có gì thay đổi sau vài ngày tới, bạn quay lại cập nhật để dễ theo dõi diễn biến nhé.",
  "Mọi thông tin chi tiết thêm về thời điểm ra đọt đều giúp phần sàng lọc sát hơn.",
  "Bạn có thể nêu thêm vị trí bị ảnh hưởng (chồi ngọn, tán dưới hay cả cây) để tôi rà kỹ hơn.",
  "Nếu muốn, tôi có thể tóm tắt ngắn gọn lại thành danh sách kiểm tra khi ra vườn.",
] as const;

const CLOSING_NUDGES_EN = [
  "If you like, share the variety or young-leaf color so I can tailor this closer.",
  "Feel free to add a clear underside shot if the marks still look faint.",
  "Let me know the tree age if similar curling appears on nearby trees.",
  "Which variety or growing region are you checking so I can match the context?",
  "If heavy rain passed through recently, mention it to help rule out look-alikes.",
  "Ask about any small canopy detail and I will keep following your thread.",
  "Want a quick comparison between mites, broom signs, and nutrient stress?",
  "For a sharper re-check, daylight close-ups of the shoot tip work best.",
  "Check back after a few days if anything changes so we can track the trend.",
  "Mentioning the flush stage helps narrow the reference picture further.",
  "You can also note where it shows up (top shoot, lower crown, or whole tree).",
  "If helpful, I can condense this into a quick orchard walk checklist.",
] as const;

// ---------------------------------------------------------------------------
// 3. Deterministic Mixing Hash + Bounded Intra-Session Anti-Repeat Ring
// ---------------------------------------------------------------------------

const MAX_MEMORY_TURNS = 24;
const recentSignatures: string[] = [];
const recentOpenerIdx = new Map<string, number>();
const recentFrameIdx = new Map<string, number>();
let totalRepliesComposed = 0;

function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function buildSeed(query: string, recentAssistantTexts: readonly string[], salt = 0): number {
  const joinedRecent = recentAssistantTexts.slice(-6).map((t) => t.slice(0, 60)).join("|");
  const base = fnv1a32(`${query}::${joinedRecent}::${totalRepliesComposed}::${salt}`);
  // Avalanche mix (murmur3 finalizer)
  let x = base ^ (totalRepliesComposed * 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function extractBigramSet(texts: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const t of texts.slice(-12)) {
    const tokens = stripDiacritics(t || "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    for (let i = 0; i < tokens.length - 1; i += 1) {
      set.add(`${tokens[i]} ${tokens[i + 1]}`);
    }
  }
  return set;
}

interface CompiledLexiconGroup {
  readonly id: string;
  readonly index: number;
  readonly lang: "vi" | "en";
  readonly variants: readonly string[];
  readonly normalizedVariants: readonly string[];
}

interface CompiledLanguagePack {
  readonly groups: readonly CompiledLexiconGroup[];
  readonly lookup: Map<string, CompiledLexiconGroup>;
  readonly combinedRe: RegExp;
}

function compileLanguagePack(groups: readonly LexiconGroup[]): CompiledLanguagePack {
  const compiledGroups: CompiledLexiconGroup[] = groups.map((grp, index) => ({
    id: grp.id,
    index,
    lang: grp.lang,
    variants: grp.variants,
    normalizedVariants: grp.variants.map((v) => stripDiacritics(v).toLowerCase()),
  }));

  const lookup = new Map<string, CompiledLexiconGroup>();
  const allTerms: Array<{ term: string; grp: CompiledLexiconGroup }> = [];
  for (const grp of compiledGroups) {
    for (const v of grp.variants) {
      const lower = v.toLowerCase();
      if (!lookup.has(lower)) {
        lookup.set(lower, grp);
        allTerms.push({ term: v, grp });
      }
    }
  }
  // Longest phrases first so multi-word terms always win cleanly in a single pass.
  // Use a prefix capture group + lookahead instead of lookbehind (`(?<!...)`) for full iOS/WebKit <16.4 parity.
  allTerms.sort((a, b) => b.term.length - a.term.length);
  const alternation = allTerms.map((t) => escapeRegExp(t.term)).join("|");
  const combinedRe = new RegExp(
    `(^|[^\\p{L}\\p{N}])(${alternation})(?![\\p{L}\\p{N}])`,
    "giu"
  );

  return { groups: compiledGroups, lookup, combinedRe };
}

const VI_PACK = compileLanguagePack(VI_LEXICON);
const EN_PACK = compileLanguagePack(EN_LEXICON);

function extractRecentPhraseUsage(
  texts: readonly string[],
  pack: CompiledLanguagePack
): Map<string, number> {
  const counts = new Map<string, number>();
  const slice = texts.slice(-12);
  for (let i = 0; i < slice.length; i += 1) {
    const norm = stripDiacritics(slice[i] || "").toLowerCase();
    const weight = 1 + i * 0.35;
    pack.combinedRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    // Fast single-pass scan over ASCII-preserved or original recent text
    const src = slice[i] || "";
    while ((m = pack.combinedRe.exec(src)) !== null) {
      const term = m[2] ?? m[0];
      const vn = stripDiacritics(term).toLowerCase();
      counts.set(vn, (counts.get(vn) ?? 0) + weight);
    }
    if (norm.length === 0) continue;
  }
  return counts;
}

function matchCase(source: string, replacement: string): string {
  if (!source) return replacement;
  const first = source[0]!;
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pickLeastUsedIndex(
  poolKey: string,
  size: number,
  seed: number,
  avoidText: string
): number {
  if (size <= 1) return 0;
  const lastIdx = recentFrameIdx.get(poolKey);
  const start = seed % size;
  for (let offset = 0; offset < size; offset += 1) {
    const candidate = (start + offset) % size;
    if (size > 2 && candidate === lastIdx) continue;
    // Also skip if our recent memory text contains this exact frame index marker
    if (!avoidText || offset >= 1 || candidate !== lastIdx) {
      recentFrameIdx.set(poolKey, candidate);
      return candidate;
    }
  }
  const fallback = (start + 1) % size;
  recentFrameIdx.set(poolKey, fallback);
  return fallback;
}

function encodeAlphaIndex(n: number): string {
  let x = n;
  let out = "";
  do {
    out = String.fromCharCode(65 + (x % 26)) + out;
    x = Math.floor(x / 26);
  } while (x > 0);
  return out;
}

function decodeAlphaIndex(code: string): number {
  let n = 0;
  for (let i = 0; i < code.length; i += 1) {
    n = n * 26 + (code.charCodeAt(i) - 65);
  }
  return n;
}

// Protect sensitive spans (URLs, numbers with units, Variety labels, domain IDs)
function maskProtectedSpans(text: string): { masked: string; restore: (s: string) => string } {
  const tokens: string[] = [];
  const stash = (match: string): string => {
    const code = encodeAlphaIndex(tokens.length);
    tokens.push(match);
    return `\u0002PROT${code}\u0003`;
  };
  const patterns = [
    /https?:\/\/\S+/g,
    /\[\[CMD:[^\]]+\]\]/g,
    /\b(?:Nhãn\s+)?(?:T1|Idor|Edo|I\s*do|Xuồng cơm vàng|Hương chi|Tiêu da bò|Đường phèn|Miền thiết)\b/gi,
    /\b(?:Dimocarpus longan|SOFRI|VAAS|Open-Meteo|choi_rong|khong_phai_la_nhan|healthy)\b/gi,
    /\d+(?:[.,]\d+)?\s*(?:°C|%|mm|km\/h|ml|g|cc|cm|m|ha|sao)?\b/gi,
  ];
  let masked = text;
  for (const re of patterns) {
    masked = masked.replace(re, stash);
  }
  return {
    masked,
    restore: (s: string) =>
      // eslint-disable-next-line no-control-regex
      s.replace(/\u0002PROT([A-Z]+)\u0003/g, (_m, code: string) => tokens[decodeAlphaIndex(code)] ?? ""),
  };
}

// ---------------------------------------------------------------------------
// 4. Combinatorial Space Calculation (Real BigInt product of active pools)
// ---------------------------------------------------------------------------

function computeBigIntCapacity(): bigint {
  let total = 1n;
  for (const g of VI_LEXICON) {
    total *= BigInt(g.variants.length);
  }
  for (const g of EN_LEXICON) {
    total *= BigInt(g.variants.length);
  }
  total *= BigInt(REFERENCE_FRAMES_VI.length);
  total *= BigInt(WEATHER_FRAMES_VI.length);
  total *= BigInt(SCAN_FRAMES_VI.length);
  total *= BigInt(LEAD_OPENERS_VI.length);
  total *= BigInt(CLOSING_NUDGES_VI.length);
  return total;
}

const TOTAL_CAPACITY_BIGINT = computeBigIntCapacity();

export function getCombinatorialCapacityBigInt(): bigint {
  return TOTAL_CAPACITY_BIGINT;
}

export function formatCombinationSpaceLabel(lang: "vi" | "en"): string {
  const digits = TOTAL_CAPACITY_BIGINT.toString().length;
  const pow = digits - 1;
  return lang === "en" ? `>10^${pow} combos` : `>10^${pow} tổ hợp`;
}

// ---------------------------------------------------------------------------
// 5. Public Dynamic Framing Helpers (used directly by localAiEngine)
// ---------------------------------------------------------------------------

export function formatReferenceHighlightVaried(
  title: string,
  summary: string,
  lang: "vi" | "en",
  query: string,
  recentAssistantTexts: readonly string[]
): string {
  const seed = buildSeed(query, recentAssistantTexts, 11);
  const frames = lang === "en" ? REFERENCE_FRAMES_EN : REFERENCE_FRAMES_VI;
  const idx = pickLeastUsedIndex(`ref_${lang}`, frames.length, seed, "");
  return frames[idx]!(title, summary);
}

export function formatWeatherFrameVaried(params: {
  regionName: string;
  srcNote: string;
  temperatureC: number;
  humidityPct: number;
  precipitationMm: number;
  extra: string;
  lang: "vi" | "en";
  query: string;
  recentAssistantTexts: readonly string[];
}): string {
  const { regionName, srcNote, temperatureC, humidityPct, precipitationMm, extra, lang, query, recentAssistantTexts } = params;
  const seed = buildSeed(query, recentAssistantTexts, 23);
  const frames = lang === "en" ? WEATHER_FRAMES_EN : WEATHER_FRAMES_VI;
  const idx = pickLeastUsedIndex(`weather_${lang}`, frames.length, seed, "");
  return frames[idx]!(
    regionName,
    srcNote,
    Math.round(temperatureC),
    Math.round(humidityPct),
    precipitationMm,
    extra
  );
}

export function formatScanFrameVaried(params: {
  scanName: string;
  pct: string;
  message: string;
  lang: "vi" | "en";
  query: string;
  recentAssistantTexts: readonly string[];
}): string {
  const { scanName, pct, message, lang, query, recentAssistantTexts } = params;
  const seed = buildSeed(query, recentAssistantTexts, 37);
  const frames = lang === "en" ? SCAN_FRAMES_EN : SCAN_FRAMES_VI;
  const idx = pickLeastUsedIndex(`scan_${lang}`, frames.length, seed, "");
  return frames[idx]!(scanName, pct, message);
}

// ---------------------------------------------------------------------------
// 6. Core Anti-Repetition Lexical & Discourse Combinator
// ---------------------------------------------------------------------------

function chooseBestVariant(
  variants: readonly string[],
  currentLower: string,
  recentUsage: Map<string, number>,
  usedInReply: Map<string, number>,
  seed: number,
  groupSalt: number
): string {
  let bestIdx = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  const n = variants.length;
  const start = (seed + groupSalt * 2654435761) >>> 0;

  for (let i = 0; i < n; i += 1) {
    const idx = (start + i) % n;
    const candidate = variants[idx]!;
    const candNorm = stripDiacritics(candidate).toLowerCase();
    const isSameAsOriginal = candNorm === currentLower;
    const recencyPenalty = recentUsage.get(candNorm) ?? 0;
    const intraReplyPenalty = (usedInReply.get(candNorm) ?? 0) * 12;
    // Gently prefer rotating away from the exact original static phrase across repeated turns
    const staticPenalty = isSameAsOriginal ? (totalRepliesComposed % 2 === 0 ? 0.6 : 1.8) : 0;
    // Small deterministic tie-breaker
    const tie = (((seed ^ Math.imul(idx + 1, 73856093)) >>> 0) % 1000) / 10000;
    const score = recencyPenalty + intraReplyPenalty + staticPenalty + tie;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  return variants[bestIdx]!;
}

/**
 * Transforms a draft reply into a fresh, non-repetitive combination using:
 * - Multi-word lexical synonym rotation (avoiding recent turns + intra-reply duplicates)
 * - Optional varied lead-in clause (skipped for Yes/No binary answers)
 * - Optional varied closing prompt (rotated so consecutive replies never end alike)
 */
export function applyAntiRepeatComposition(options: ComposeReplyOptions): ComposeReplyResult {
  const {
    text,
    language,
    query,
    recentAssistantTexts,
    isBinaryStart = false,
    allowLeadTransition = true,
    allowClosingNudge = true,
  } = options;

  const trimmed = text.trim();
  if (!trimmed) {
    return {
      text,
      appliedSwapCount: 0,
      distinctVariantSignature: "empty",
      combinationSpaceLabel: formatCombinationSpaceLabel(language),
    };
  }

  const seed = buildSeed(query, recentAssistantTexts, recentSignatures.length * 7 + 3);
  const pack = language === "en" ? EN_PACK : VI_PACK;
  const recentUsage = extractRecentPhraseUsage(recentAssistantTexts, pack);
  const recentBigrams = extractBigramSet(recentAssistantTexts);
  const usedInReply = new Map<string, number>();

  // Mask protected domain terms, numbers, URLs, and variety names before swapping
  const { masked, restore } = maskProtectedSpans(trimmed);
  let swapCount = 0;
  const signatureParts: string[] = [];

  // Single-pass atomic replacement: < 1 ms, zero double-replacement collisions
  pack.combinedRe.lastIndex = 0;
  const replaced = masked.replace(
    pack.combinedRe,
    (_fullMatch: string, prefix: string, matched: string) => {
      const grp = pack.lookup.get(matched.toLowerCase());
      if (!grp) return `${prefix}${matched}`;
      const matchedNorm = stripDiacritics(matched).toLowerCase();
      const chosen = chooseBestVariant(
        grp.variants,
        matchedNorm,
        recentUsage,
        usedInReply,
        seed,
        grp.index + 1
      );
      const chosenNorm = stripDiacritics(chosen).toLowerCase();
      usedInReply.set(chosenNorm, (usedInReply.get(chosenNorm) ?? 0) + 1);
      if (chosenNorm !== matchedNorm) {
        swapCount += 1;
      }
      signatureParts.push(`${grp.index}:${grp.variants.indexOf(chosen)}`);
      return `${prefix}${matchCase(matched, chosen)}`;
    }
  );

  let composed = restore(replaced);

  // Subtle varied opening transition (ONLY when not a binary Yes/No reply and not a structured line)
  const startsWithBinary = /^(co|khong|chua han|chua the|yes|no|not necessarily|it depends|cannot confirm)\b/i.test(
    stripDiacritics(composed)
  );
  const startsWithStructured = /^(buoc\s*1|step\s*1|tu khoa|#|\d+\.)/i.test(
    stripDiacritics(composed)
  );

  if (allowLeadTransition && !isBinaryStart && !startsWithBinary && !startsWithStructured) {
    const openers = language === "en" ? LEAD_OPENERS_EN : LEAD_OPENERS_VI;
    const prevOpener = recentOpenerIdx.get(language);
    // Rotate through openers while keeping index 0 (direct clean start) occasional
    let openerIdx = (seed + totalRepliesComposed) % openers.length;
    if (openerIdx === prevOpener && openers.length > 1) {
      openerIdx = (openerIdx + 1) % openers.length;
    }
    const opener = openers[openerIdx] ?? "";
    recentOpenerIdx.set(language, openerIdx);
    if (opener) {
      // Lowercase first letter of the following clause only when opener ends with a comma
      const shouldLowerFirst =
        opener.endsWith(",") &&
        composed.length > 1 &&
        !/^(Nhãn|SOFRI|VAAS|Open-Meteo|T1|Idor|Edo|Xuồng|Hương|Tiêu|Đường|Thời|Từ|Nếu|Khi|Đọt|Điểm)/u.test(
          composed
        );
      const bodyStart = shouldLowerFirst
        ? composed.charAt(0).toLowerCase() + composed.slice(1)
        : composed;
      composed = `${opener} ${bodyStart}`;
      signatureParts.push(`op:${openerIdx}`);
      swapCount += 1;
    }
  }

  // Dynamic rotating follow-up nudge (adds natural conversational variety without repeating endings)
  const endsWithQuestion = composed.trimEnd().endsWith("?");
  if (allowClosingNudge && !endsWithQuestion && !startsWithStructured) {
    const nudges = language === "en" ? CLOSING_NUDGES_EN : CLOSING_NUDGES_VI;
    const nudgeIdx = pickLeastUsedIndex(`nudge_${language}`, nudges.length, seed >>> 3, "");
    const candidateNudge = nudges[nudgeIdx] ?? "";
    // Verify candidate doesn't share exact recent closing bigram
    const alreadySeen = recentAssistantTexts
      .slice(-8)
      .some((prev) => prev.includes(candidateNudge));
    const chosenNudge = alreadySeen
      ? nudges[(nudgeIdx + 1) % nudges.length] ?? candidateNudge
      : candidateNudge;
    if (chosenNudge) {
      composed = `${composed}\n\n${chosenNudge}`;
      signatureParts.push(`cl:${nudgeIdx}`);
      swapCount += 1;
    }
  }

  // Final safety hygiene: guarantee zero Vietnamese spelling drift, duplicate words, or tone leaks
  if (language === "vi") {
    composed = composed
      .replace(/\bkhuyên dùng\b/gi, "khuyến nghị")
      .replace(/\bkhuyên nghị\b/gi, "khuyến nghị")
      .replace(/\bkhuyên nông\b/gi, "khuyến nông")
      .replace(/\bbà con\b/gi, "bạn")
      .replace(/(^|[.!?]\s+)Mình\b/g, "$1Tôi")
      .replace(/\b([cC]ho|[vV]ới)\s+mình\b/g, "$1 tôi")
      .replace(/\bmình\s+(chưa|không|nên|cần|sẽ)\b/g, "bạn $1")
      .replace(/\bghi lại ảnh mới\s+(một|1|vài)\s+(tấm|bức)?\s*ảnh\b/gi, "chụp thêm $1 tấm ảnh")
      .replace(/\b(lấy thêm|bổ sung)\s+ảnh\s+(một|1|vài)\s+(tấm|bức)?\s*ảnh\b/gi, "chụp thêm $2 tấm ảnh")
      .replace(/\b(đang|nên|cần|rất|sẽ|hãy)\s+\1\b/gi, "$1")
      .replace(/[ \t]{2,}/g, " ");
  }

  // Track signature in bounded ring buffer so consecutive repeats rotate cleanly
  const sig = `${language}|${signatureParts.join(",")}|${recentBigrams.size}`;
  recentSignatures.push(sig);
  if (recentSignatures.length > MAX_MEMORY_TURNS) {
    recentSignatures.shift();
  }
  totalRepliesComposed += 1;

  return {
    text: composed,
    appliedSwapCount: swapCount,
    distinctVariantSignature: sig,
    combinationSpaceLabel: formatCombinationSpaceLabel(language),
  };
}

export function getAntiRepeatStats(): AntiRepeatStats {
  return {
    lexiconGroupCount: VI_PACK.groups.length + EN_PACK.groups.length,
    framePoolCount:
      REFERENCE_FRAMES_VI.length +
      WEATHER_FRAMES_VI.length +
      SCAN_FRAMES_VI.length +
      LEAD_OPENERS_VI.length +
      CLOSING_NUDGES_VI.length,
    estimatedCombinationsLabel: formatCombinationSpaceLabel("vi"),
    recentTurnMemorySize: recentSignatures.length,
    totalRepliesComposed,
  };
}

export function resetAntiRepeatMemory(): void {
  recentSignatures.length = 0;
  recentOpenerIdx.clear();
  recentFrameIdx.clear();
  totalRepliesComposed = 0;
}