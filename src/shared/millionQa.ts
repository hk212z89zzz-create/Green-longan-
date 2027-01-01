import { stripDiacritics } from "./textUtils.ts";

export interface MillionDimItem {
  id: string;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
  cueVi: string;
  cueEn: string;
  kw: readonly string[];
}

export interface MillionCoords {
  topic: number; // 0..9
  variety: number; // 0..9
  part: number; // 0..9
  symptom: number; // 0..9
  season: number; // 0..9
  stage: number; // 0..9 (growth stage)
  context: number; // 0..9 (orchard/soil/care context)
  angle: number; // 0..9
}

export type MillionFilters = {
  [K in keyof MillionCoords]?: number | null;
};

export interface MillionQaItem {
  id: string; // e.g. "#000000001"
  index: number; // 0..99_999_999
  coords: MillionCoords;
  topicId: string;
  qVi: string;
  qEn: string;
  aVi: string;
  aEn: string;
  tagsVi: string[];
  tagsEn: string[];
}

export interface SynthesizedAnswer {
  id: string;
  matchedIndex: number;
  qVi: string;
  qEn: string;
  aVi: string;
  aEn: string;
  tagsVi: string[];
  tagsEn: string[];
  detectedFactors: number;
  safetyTriggered: boolean;
  isCounterfactual: boolean;
  isComparison: boolean;
  isOutOfScope: boolean;
  confidenceLabelVi: string;
  confidenceLabelEn: string;
}

export const MILLION_TOPICS: readonly MillionDimItem[] = [
  {
    id: "nhan_dien",
    labelVi: "Nhận diện chổi rồng",
    labelEn: "Spotting symptoms",
    shortVi: "Nhận diện",
    shortEn: "Spot",
    cueVi: "nhìn dấu hiệu để sàng lọc sớm chổi rồng",
    cueEn: "check signs for early witches' broom screening",
    kw: ["nhan dien", "dau hieu", "trieu chung", "choi rong", "spot", "symptom", "identify", "broom"],
  },
  {
    id: "nguyen_nhan",
    labelVi: "Nguyên nhân & lây lan",
    labelEn: "Causes & spread",
    shortVi: "Nguyên nhân",
    shortEn: "Cause",
    cueVi: "tìm hiểu nguyên nhân và đường lây giữa các cành/cây",
    cueEn: "understand possible causes and spread paths",
    kw: ["nguyen nhan", "lay", "nhen", "con trung", "mat ghep", "cause", "spread", "mite", "vector"],
  },
  {
    id: "xu_ly",
    labelVi: "Xử lý ban đầu an toàn",
    labelEn: "Safe first response",
    shortVi: "Xử lý",
    shortEn: "Action",
    cueVi: "xử lý bước đầu an toàn, không vội dùng thuốc",
    cueEn: "take safe initial steps without rushing into chemicals",
    kw: ["xu ly", "cat", "tia", "danh dau", "khoanh vung", "ve sinh keo", "prune", "tag", "handle", "first step"],
  },
  {
    id: "phong_ngua",
    labelVi: "Phòng ngừa & quản lý",
    labelEn: "Prevention & hygiene",
    shortVi: "Phòng ngừa",
    shortEn: "Prevent",
    cueVi: "giảm rủi ro lặp lại cho cả vườn",
    cueEn: "lower recurrence risk across the orchard",
    kw: ["phong", "ngua", "cach ly", "co dai", "thong thoang", "prevent", "hygiene", "canopy", "isolate"],
  },
  {
    id: "cham_soc",
    labelVi: "Chăm sóc phục hồi",
    labelEn: "Care & recovery",
    shortVi: "Chăm sóc",
    shortEn: "Care",
    cueVi: "cân đối nước, dinh dưỡng hữu cơ và sức cây",
    cueEn: "balance watering, organic care, and tree vigor",
    kw: ["cham soc", "tuoi", "phan", "bon", "re", "phuc hoi", "water", "drain", "fertiliz", "care", "recover"],
  },
  {
    id: "thoi_tiet",
    labelVi: "Thời tiết & mùa vụ",
    labelEn: "Weather & seasons",
    shortVi: "Thời tiết",
    shortEn: "Weather",
    cueVi: "đánh giá ảnh hưởng thời tiết dễ gây nhầm lẫn triệu chứng",
    cueEn: "account for weather stress that mimics disease signs",
    kw: ["thoi tiet", "mua dam", "mua mua", "troi mua", "sau mua", "dang mua", "nang nong", "suong mu", "gio manh", "han han", "weather", "rain", "heat", "drought", "season"],
  },
  {
    id: "chup_anh",
    labelVi: "Chụp ảnh & đọc kết quả",
    labelEn: "Photos & screening",
    shortVi: "Chụp ảnh",
    shortEn: "Photo",
    cueVi: "chụp đúng góc để sàng lọc rõ ràng nhất",
    cueEn: "capture clear angles for reliable screening",
    kw: ["chup", "anh", "mo", "nguoc sang", "camera", "tin cay", "photo", "blur", "backlit", "confidence"],
  },
  {
    id: "an_toan",
    labelVi: "An toàn & khuyến nông",
    labelEn: "Safety & extension",
    shortVi: "Khuyến nông",
    shortEn: "Extension",
    cueVi: "giữ an toàn hóa chất và phối hợp cán bộ khuyến nông",
    cueEn: "stay chemically safe and coordinate with extension staff",
    kw: ["an toan", "khuyen nong", "thuoc", "hoa hoc", "lieu", "bvtv", "safety", "extension", "chemical", "dose"],
  },
  {
    id: "tinh_huong_kho",
    labelVi: "Tình huống khó / bất ngờ",
    labelEn: "Edge & surprise cases",
    shortVi: "Ca khó",
    shortEn: "Edge case",
    cueVi: "tháo gỡ các tình huống éo le, nhiều yếu tố chồng lấp",
    cueEn: "untangle tricky overlapping or contradictory field cases",
    kw: ["cau hoi kho", "tinh huong kho", "ca kho", "dau hieu la", "bieu hien la", "khac la", "bat ngo", "mau thuan", "ngo doc", "weird", "tricky", "conflict", "overlap"],
  },
  {
    id: "giong_dac_biet",
    labelVi: "Giống & mô hình vườn",
    labelEn: "Varieties & setups",
    shortVi: "Mô hình",
    shortEn: "Setup",
    cueVi: "áp dụng linh hoạt theo giống nhãn và cách trồng thực tế",
    cueEn: "adapt checks to your specific variety and orchard setup",
    kw: ["giong", "mo hinh", "chau", "san thuong", "xen canh", "variety", "potted", "rooftop", "intercrop"],
  },
] as const;

export const MILLION_VARIETIES: readonly MillionDimItem[] = [
  {
    id: "HC",
    labelVi: "Nhãn Hương chi (HC)",
    labelEn: "Hương chi longan (HC)",
    shortVi: "Hương chi",
    shortEn: "Hương chi",
    cueVi: "lá thuôn dài, tán khá dày nên dễ khuất chồi bên trong",
    cueEn: "narrow elongated leaves with a dense inner canopy",
    kw: ["huong chi", "hc"],
  },
  {
    id: "DP",
    labelVi: "Nhãn Đường phèn (DP)",
    labelEn: "Đường phèn longan (DP)",
    shortVi: "Đường phèn",
    shortEn: "Đường phèn",
    cueVi: "cần soi kỹ lá non và chùm hoa vì dễ nhầm stress sinh lý",
    cueEn: "check young flush and panicles carefully against stress",
    kw: ["duong phen", "dp"],
  },
  {
    id: "CV",
    labelVi: "Nhãn Cùi vân / cùi cổ (CV)",
    labelEn: "Cùi vân / heirloom longan (CV)",
    shortVi: "Cùi vân",
    shortEn: "Cùi vân",
    cueVi: "cây lâu năm thường có cành cao, nên gắn thẻ đánh dấu vị trí rõ",
    cueEn: "mature tall trees benefit from ribbon tagging by branch",
    kw: ["cui van", "cui co", "cv"],
  },
  {
    id: "MT",
    labelVi: "Nhãn Miền thiết (MT)",
    labelEn: "Miền thiết longan (MT)",
    shortVi: "Miền thiết",
    shortEn: "Miền thiết",
    cueVi: "ra lộc khá khỏe nên cần theo dõi kỹ đợt chồi non đầu vụ",
    cueEn: "vigorous flushes deserve close checks early in the season",
    kw: ["mien thiet", "mt"],
  },
  {
    id: "SN",
    labelVi: "Nhãn Siêu ngọt (SN)",
    labelEn: "Siêu ngọt longan (SN)",
    shortVi: "Siêu ngọt",
    shortEn: "Siêu ngọt",
    cueVi: "chụp đủ cả lá non lẫn lá bánh tẻ để không lệch đánh giá",
    cueEn: "capture both young and mid-branch mature leaves",
    kw: ["sieu ngot", "sn"],
  },
  {
    id: "T1",
    labelVi: "Nhãn T1",
    labelEn: "T1 longan",
    shortVi: "Nhãn T1",
    shortEn: "T1",
    cueVi: "nên so sánh cành nghi ngờ với cành khỏe cùng hướng nắng",
    cueEn: "compare suspect shoots with healthy shoots on the same side",
    kw: ["nhan t1", "t1"],
  },
  {
    id: "HY",
    labelVi: "Nhãn lồng Hưng Yên",
    labelEn: "Hưng Yên cage longan",
    shortVi: "Hưng Yên",
    shortEn: "Hưng Yên",
    cueVi: "theo dõi chặt giai đoạn chuyển lạnh sang ấm đầu xuân",
    cueEn: "watch closely during spring warming transitions",
    kw: ["hung yen", "nhan long"],
  },
  {
    id: "ID",
    labelVi: "Nhãn Idor / E-do",
    labelEn: "Idor / E-do longan",
    shortVi: "Idor / E-do",
    shortEn: "Idor",
    cueVi: "bộ tán thấp dễ kiểm tra sát từng chùm hoa và chồi nách",
    cueEn: "lower canopy makes inspecting flower clusters easier",
    kw: ["idor", "e-do", "ido", "edo"],
  },
  {
    id: "CHAU",
    labelVi: "Nhãn trồng chậu / sân thượng",
    labelEn: "Potted / rooftop longan",
    shortVi: "Trồng chậu",
    shortEn: "Potted",
    cueVi: "dễ sốc nước và nóng rễ hơn cây ngoài vườn nên phải loại trừ trước",
    cueEn: "root heat and water swings frequently mimic leaf curl",
    kw: ["trong chau", "san thuong", "chau", "ban cong", "potted", "rooftop", "balcony"],
  },
  {
    id: "XEN",
    labelVi: "Vườn nhãn xen canh cây khác",
    labelEn: "Intercropped longan orchard",
    shortVi: "Xen canh",
    shortEn: "Intercrop",
    cueVi: "kiểm tra cả cây chắn gió, cây xen canh để loại trừ nguồn sâu chích hút",
    cueEn: "inspect neighboring companion plants for shared sucking pests",
    kw: ["xen canh", "cay khac", "intercrop", "mixed orchard"],
  },
] as const;

export const MILLION_PARTS: readonly MillionDimItem[] = [
  {
    id: "la_non",
    labelVi: "lá non mới ra",
    labelEn: "newly emerged young leaves",
    shortVi: "Lá non",
    shortEn: "Young leaf",
    cueVi: "lá non rất nhạy cảm với cả chổi rồng lẫn thời tiết và côn trùng",
    cueEn: "young leaves react quickly to disease, weather, and pests",
    kw: ["la non", "loc non", "young leaf", "flush"],
  },
  {
    id: "la_banh_te",
    labelVi: "lá bánh tẻ giữa cành",
    labelEn: "mature mid-branch leaves",
    shortVi: "Lá bánh tẻ",
    shortEn: "Mature leaf",
    cueVi: "đây là vùng đối chiếu chuẩn nhất để so màu xanh và gân lá",
    cueEn: "best baseline region for comparing leaf color and veins",
    kw: ["banh te", "giua canh", "mature leaf", "mid branch"],
  },
  {
    id: "la_gia",
    labelVi: "lá già phía trong tán",
    labelEn: "older inner-canopy leaves",
    shortVi: "Lá già",
    shortEn: "Old leaf",
    cueVi: "lá già vàng hoặc rụng nhẹ có thể do thiếu sáng chứ chưa hẳn bệnh",
    cueEn: "slight yellowing inside shade often stems from low light",
    kw: ["la gia", "trong tan", "old leaf", "inner canopy"],
  },
  {
    id: "choi_dinh",
    labelVi: "chồi đỉnh / ngọn cây",
    labelEn: "apical shoots / tips",
    shortVi: "Chồi ngọn",
    shortEn: "Shoot tip",
    cueVi: "vùng dễ thấy nhất hiện tượng chùn đốt và xoăn chùm dạng chổi",
    cueEn: "primary spot where bunched broom-like dwarfing appears",
    kw: ["choi", "dot", "dot non", "ngon", "dinh", "shoot", "tip", "bud"],
  },
  {
    id: "chum_hoa",
    labelVi: "chùm hoa đang phát triển",
    labelEn: "developing flower clusters",
    shortVi: "Chùm hoa",
    shortEn: "Flowers",
    cueVi: "hoa xoăn thành chùm xanh bất thường cần giữ nguyên hiện trạng để kiểm tra",
    cueEn: "keep unusually curled green clusters intact for inspection",
    kw: ["chum hoa", "ra hoa", "bong nhan", "hoa nhan", "flower", "panicle", "blossom"],
  },
  {
    id: "nach_canh",
    labelVi: "nách cành & chồi phụ",
    labelEn: "branch axils & side shoots",
    shortVi: "Nách cành",
    shortEn: "Axil",
    cueVi: "nơi thường phát sinh nhiều chồi phụ mọc chen chúc bất thường",
    cueEn: "frequent starting zone for crowded secondary shoots",
    kw: ["nach", "choi phu", "axil", "side shoot"],
  },
  {
    id: "canh_cap_2",
    labelVi: "cành cấp 2–3 đang mang tán",
    labelEn: "secondary canopy branches",
    shortVi: "Cành cấp 2–3",
    shortEn: "Branch",
    cueVi: "so sánh độ đồng đều giữa cành bệnh và cành khỏe cùng độ cao",
    cueEn: "compare vigor against healthy branches at equal height",
    kw: ["canh cap", "nhanh", "canh", "branch", "limb"],
  },
  {
    id: "goc_re",
    labelVi: "gốc & vùng rễ bề mặt",
    labelEn: "trunk base & surface roots",
    shortVi: "Gốc / rễ",
    shortEn: "Roots",
    cueVi: "úng hoặc nghẹt rễ thường khiến cả tán héo rủ và chậm ra lộc",
    cueEn: "waterlogging or root stress commonly stalls the whole flush",
    kw: ["goc", "re", "dat", "root", "trunk", "soil"],
  },
  {
    id: "toan_tan",
    labelVi: "toàn bộ tán cây",
    labelEn: "whole tree canopy",
    shortVi: "Toàn tán",
    shortEn: "Whole tree",
    cueVi: "giúp phân biệt triệu chứng cục bộ một cành hay toàn cây bị stress",
    cueEn: "distinguishes localized branch issues from whole-tree stress",
    kw: ["toan cay", "toan tan", "ca cay", "whole tree", "canopy"],
  },
  {
    id: "cay_giong",
    labelVi: "cây giống / mắt ghép mới",
    labelEn: "young sapling / fresh graft",
    shortVi: "Cây giống",
    shortEn: "Sapling",
    cueVi: "nên cách ly theo dõi riêng trước khi đem trồng chung vào vườn chính",
    cueEn: "quarantine and monitor separately before orchard planting",
    kw: ["cay giong", "mat ghep", "ghep", "sapling", "graft", "scion"],
  },
] as const;

export const MILLION_SYMPTOMS: readonly MillionDimItem[] = [
  {
    id: "xoan_chum",
    labelVi: "lá xoăn chùm dày đặc dạng chổi",
    labelEn: "tightly bunched broom-like leaf curl",
    shortVi: "Xoăn chùm",
    shortEn: "Broom curl",
    cueVi: "dấu hiệu cảnh báo cao — không nên bỏ qua nhưng vẫn cần đối chiếu thêm",
    cueEn: "high-priority warning sign — verify carefully before acting",
    kw: ["xoan", "chum", "choi rong", "bien dang", "rut", "curl", "bunch", "broom", "crinkl"],
  },
  {
    id: "vang_gan_xanh",
    labelVi: "vàng nhạt nhưng gân vẫn xanh",
    labelEn: "pale yellowing with green veins",
    shortVi: "Vàng gân xanh",
    shortEn: "Chlorosis",
    cueVi: "rất hay nhầm với thiếu vi lượng (sắt/kẽm) hoặc pH đất lệch",
    cueEn: "often confused with micronutrient stress or soil pH drift",
    kw: ["la vang", "vang la", "chuyen vang", "ua vang", "heo vang", "gan xanh", "bac mau", "thieu sat", "thieu chat", "yellow", "pale", "vein", "chlorosis"],
  },
  {
    id: "chay_mep",
    labelVi: "mép lá cháy nâu sau nắng gắt",
    labelEn: "brown scorched leaf edges after heat",
    shortVi: "Cháy mép",
    shortEn: "Leaf scorch",
    cueVi: "thường liên quan nắng nóng, gió khô hoặc tưới lệch giờ hơn là chổi rồng",
    cueEn: "commonly linked to heat, dry wind, or irrigation timing",
    kw: ["chay", "kho mep", "nau", "chay la", "scorch", "brown edge", "burn"],
  },
  {
    id: "rung_dom",
    labelVi: "rụng lá non kèm đốm lạ",
    labelEn: "young leaf drop with unusual spots",
    shortVi: "Rụng & đốm",
    shortEn: "Spots/drop",
    cueVi: "cần chụp rõ cả mặt trên và mặt dưới lá vì có thể là nấm hoặc tác nhân khác",
    cueEn: "photograph both leaf sides since spots may suggest other causes",
    kw: ["rung", "dom", "cham", "thoi", "drop", "spot", "lesion"],
  },
  {
    id: "nhen_rep",
    labelVi: "lá biến dạng kèm nhện/rệp sáp",
    labelEn: "deformed leaves with mites or scales",
    shortVi: "Có nhện/rệp",
    shortEn: "Mites/pests",
    cueVi: "soi kính lúp hoặc phóng to mặt dưới lá non để thấy dịch hại chích hút",
    cueEn: "inspect leaf undersides closely for tiny sucking pests",
    kw: ["nhen", "rep", "long nhung", "con trung", "bo tri", "mite", "scale", "aphid", "pest"],
  },
  {
    id: "dung_khung",
    labelVi: "chồi đứng khựng sau cắt tỉa",
    labelEn: "stalled shoot growth after pruning",
    shortVi: "Chồi khựng",
    shortEn: "Stalled",
    cueVi: "kiểm tra độ ẩm gốc và vết cắt xem có bị khô hoặc nhiễm bẩn dụng cụ không",
    cueEn: "check root moisture and cut cleanliness before assuming disease",
    kw: ["khung", "cham lon", "khong ra loc", "cut", "stall", "dwarf", "slow"],
  },
  {
    id: "mot_canh",
    labelVi: "chỉ bị đúng 1 cành hướng Tây",
    labelEn: "only one west-facing branch affected",
    shortVi: "Lệch 1 cành",
    shortEn: "1 branch",
    cueVi: "giúp khoanh vùng rất tốt: so sánh nắng chiếu trực tiếp và vết xước thân cành",
    cueEn: "compare direct afternoon sun exposure and bark injury",
    kw: ["mot canh", "1 canh", "huong tay", "cuc bo", "one branch", "west", "single"],
  },
  {
    id: "ngo_doc_phan",
    labelVi: "giống triệu chứng ngộ độc phân bón",
    labelEn: "resembles fertilizer burn or overdose",
    shortVi: "Nghi phân",
    shortEn: "Fert. burn",
    cueVi: "hỏi lại lịch bón 2 tuần gần nhất để tránh kết luận nhầm là bệnh",
    cueEn: "review the last 2 weeks of feeding before assuming disease",
    kw: ["ngo doc", "bon qua lieu", "phan la", "soc phan", "overdose", "fertilizer burn", "toxicity"],
  },
  {
    id: "cay_moi_mua",
    labelVi: "lạ ở cây mới mua từ vườn khác",
    labelEn: "unusual sign on newly bought stock",
    shortVi: "Cây mới về",
    shortEn: "New stock",
    cueVi: "ưu tiên tách riêng khỏi vườn hiện có ít nhất 2–4 tuần để theo dõi",
    cueEn: "isolate separately from the main orchard for 2–4 weeks",
    kw: ["moi mua", "vuon khac", "hang xom", "moi trong", "new plant", "bought", "neighbor"],
  },
  {
    id: "app_chua_chac",
    labelVi: "lá trông khỏe nhưng app báo chưa chắc",
    labelEn: "looks healthy but app says uncertain",
    shortVi: "Chưa chắc",
    shortEn: "Uncertain",
    cueVi: "thường do ánh sáng ngược, nền lá rối hoặc ảnh chụp hơi xa",
    cueEn: "usually caused by glare, cluttered background, or distance",
    kw: ["chua chac", "sai", "nham ket qua", "low confidence", "uncertain", "wrong result", "tin cay thap"],
  },
] as const;

export const MILLION_SEASONS: readonly MillionDimItem[] = [
  {
    id: "mua_dam",
    labelVi: "mưa dầm ẩm cao kéo dài",
    labelEn: "prolonged heavy rain & humidity",
    shortVi: "Mưa dầm",
    shortEn: "Heavy rain",
    cueVi: "ẩm kéo dài dễ gây úng rễ tạm thời và phát sinh nấm mặt lá",
    cueEn: "sustained wetness raises waterlogging and fungal pressure",
    kw: ["mua dam", "mua mua", "troi mua", "sau mua", "dang mua", "am cao", "am uot", "rain", "humid", "wet"],
  },
  {
    id: "nang_nong",
    labelVi: "nắng nóng gay gắt trên 37°C",
    labelEn: "intense heat above 37°C",
    shortVi: "Nắng nóng",
    shortEn: "Heatwave",
    cueVi: "lá non dễ rủ và xoăn nhẹ buổi trưa rồi hồi lại chiều mát",
    cueEn: "young leaves curl briefly at noon and recover by evening",
    kw: ["nang nong", "nang gat", "37", "nong", "heat", "hot", "sun"],
  },
  {
    id: "suong_lanh",
    labelVi: "sương muối / lạnh khô đầu năm",
    labelEn: "cool dry mist / early-year frost",
    shortVi: "Lạnh khô",
    shortEn: "Cool dry",
    cueVi: "mép lá dễ táp nhẹ và chồi chậm bung, không vội nhầm chổi rồng",
    cueEn: "tips stall and edges redden slightly during cold snaps",
    kw: ["suong", "lanh", "ret", "mua dong", "frost", "cold", "mist"],
  },
  {
    id: "gio_lon",
    labelVi: "gió lớn làm dập mép lá",
    labelEn: "strong winds bruising leaf margins",
    shortVi: "Gió lớn",
    shortEn: "High wind",
    cueVi: "vết rách cơ học thường không tạo chùm chồi nhỏ xoăn dày",
    cueEn: "wind tears rarely produce dense dwarf broom clusters",
    kw: ["gio lon", "gio manh", "gio giat", "mua gio", "bao", "giong", "wind", "storm", "bruise"],
  },
  {
    id: "giao_mua",
    labelVi: "giao mùa nắng mưa thất thường",
    labelEn: "erratic seasonal transitions",
    shortVi: "Giao mùa",
    shortEn: "Transition",
    cueVi: "giai đoạn nhạy cảm nhất khiến cây dễ đồng thời ra lộc yếu và gặp sâu hại",
    cueEn: "swings often trigger weak flushes alongside pest flare-ups",
    kw: ["giao mua", "chuyen mua", "that thuong", "transition", "erratic"],
  },
  {
    id: "ra_hoa",
    labelVi: "đang ra hoa / đậu trái non",
    labelEn: "flowering / young fruit set",
    shortVi: "Ra hoa/trái",
    shortEn: "Flowering",
    cueVi: "hạn chế tối đa tác động mạnh lên cả tán; chỉ đánh dấu và hỏi khuyến nông",
    cueEn: "avoid harsh pruning; tag suspect clusters and consult experts",
    kw: ["ra hoa", "lam bong", "dau trai", "nuoi trai", "hoa", "flower", "fruit set"],
  },
  {
    id: "sau_thu_hoach",
    labelVi: "sau thu hoạch đang phục hồi",
    labelEn: "post-harvest recovery stage",
    shortVi: "Sau thu hoạch",
    shortEn: "Post-harvest",
    cueVi: "thời điểm thuận lợi để tỉa tán thông thoáng và dọn sạch cành bệnh cũ",
    cueEn: "ideal window for gentle canopy cleanup and monitoring",
    kw: ["thu hoach", "phuc hoi", "cat canh", "post harvest", "recovery"],
  },
  {
    id: "cay_to",
    labelVi: "cây tơ 1–2 năm tuổi",
    labelEn: "young 1–2 year old tree",
    shortVi: "Cây tơ",
    shortEn: "Young tree",
    cueVi: "sức chịu đựng còn yếu nên ưu tiên quan sát sát và chăm gốc êm",
    cueEn: "lower stress buffer — prioritize gentle root care and tracking",
    kw: ["cay to", "cay con", "1 nam", "2 nam", "young tree", "juvenile"],
  },
  {
    id: "han_nuoc",
    labelVi: "hạn thiếu nước kéo dài",
    labelEn: "extended dry spell / drought",
    shortVi: "Khô hạn",
    shortEn: "Drought",
    cueVi: "thiếu nước làm lá nhỏ và cứng; thử tưới đủ ấm ẩm 3–5 ngày rồi chụp lại",
    cueEn: "drought shrinks leaves; re-check after steady watering",
    kw: ["han", "thieu nuoc", "kho han", "drought", "dry"],
  },
  {
    id: "dat_trung",
    labelVi: "đất trũng thoát nước kém",
    labelEn: "low-lying poorly drained soil",
    shortVi: "Đất trũng",
    shortEn: "Poor drain",
    cueVi: "khơi rãnh thoát nước trước khi nghĩ tới can thiệp phức tạp khác",
    cueEn: "restore drainage before escalating to other interventions",
    kw: ["dat trung", "ung", "dong nuoc", "thoat nuoc", "waterlog", "drainage"],
  },
] as const;

export const MILLION_ANGLES: readonly MillionDimItem[] = [
  {
    id: "phan_biet",
    labelVi: "phân biệt nhanh với tác nhân dễ nhầm",
    labelEn: "tell apart quickly from look-alikes",
    shortVi: "Phân biệt",
    shortEn: "Compare",
    cueVi: "đối chiếu 2 điểm then chốt: mật độ chùm lá và phản ứng sau khi bù nước/nắng",
    cueEn: "compare cluster density and recovery after water/shade",
    kw: ["phan biet", "khac gi", "nham", "so sanh", "distinguish", "compare", "difference", "vs"],
  },
  {
    id: "cat_ngay",
    labelVi: "có nên cắt bỏ ngay không",
    labelEn: "whether to prune immediately",
    shortVi: "Cắt ngay?",
    shortEn: "Prune now?",
    cueVi: "không cắt ồ ạt khi chưa rõ; gắn thẻ vị trí và chụp đối chứng trước",
    cueEn: "avoid hasty heavy pruning; tag and photograph first",
    kw: ["co nen cat", "cat bo", "tia ngay", "prune", "cut now", "remove"],
  },
  {
    id: "lay_lan",
    labelVi: "nguy cơ lây sang cây kế bên",
    labelEn: "risk of spreading to neighbors",
    shortVi: "Nguy cơ lây",
    shortEn: "Spread risk",
    cueVi: "theo dõi vòng ngoài 2–3 cây lân cận và luôn lau sạch kéo giữa mỗi cây",
    cueEn: "inspect 2–3 adjacent trees and sanitize tools between trees",
    kw: ["lay sang", "ke ben", "lan rong", "nguy co", "spread", "neighbor", "contagious"],
  },
  {
    id: "khong_thuoc",
    labelVi: "bước an toàn không dùng thuốc hóa học",
    labelEn: "safe non-chemical first steps",
    shortVi: "Không thuốc",
    shortEn: "Non-chem",
    cueVi: "ưu tiên vệ sinh dụng cụ, gom lá bệnh kín và cải thiện độ thoáng tán",
    cueEn: "prioritize sanitation, sealed disposal, and canopy airflow",
    kw: ["khong dung thuoc", "tu nhien", "sinh hoc", "an toan", "non chemical", "organic", "no spray"],
  },
  {
    id: "chup_chuan",
    labelVi: "cách chụp ảnh sàng lọc rõ nhất",
    labelEn: "best photo setup for screening",
    shortVi: "Chụp chuẩn",
    shortEn: "Best photo",
    cueVi: "chụp 1 ảnh sát chồi/lá nền thoáng + 1 ảnh toàn cành dưới ánh sáng dịu",
    cueEn: "take one crisp close-up plus one wider branch shot in soft light",
    kw: ["chup sao", "goc chup", "anh ro", "photo tip", "how to photograph", "angle"],
  },
  {
    id: "goi_khuyen_nong",
    labelVi: "khi nào bắt buộc gọi khuyến nông",
    labelEn: "when extension officers must be called",
    shortVi: "Gọi KN",
    shortEn: "Call ext.",
    cueVi: "khi dấu hiệu lan sang nhiều cành, lặp lại ở cây kế bên hoặc rơi vào lúc ra hoa",
    cueEn: "when signs spread across branches, neighbors, or flowering shoots",
    kw: ["khi nao goi", "khuyen nong", "tram bvtv", "call extension", "officer", "expert"],
  },
  {
    id: "tiet_kiem",
    labelVi: "cách làm tiết kiệm công và chi phí nhất",
    labelEn: "most cost-effective practical approach",
    shortVi: "Tiết kiệm",
    shortEn: "Low cost",
    cueVi: "đánh dấu bằng dây màu và kiểm tra theo lịch giúp tránh cắt nhầm hoặc làm lại",
    cueEn: "color tagging and scheduled checks prevent wasted effort",
    kw: ["tiet kiem", "re", "don gian", "it cong", "cheap", "low cost", "simple"],
  },
  {
    id: "theo_doi",
    labelVi: "cách theo dõi lại sau 7–14 ngày",
    labelEn: "how to re-check after 7–14 days",
    shortVi: "Theo dõi 14n",
    shortEn: "14d check",
    cueVi: "chụp lại đúng góc đã đánh dấu sau 1–2 tuần để xem lá có tự giãn không",
    cueEn: "re-photograph the exact tagged shoot after 1–2 weeks",
    kw: ["7 ngay", "14 ngay", "theo doi", "bao lau", "recheck", "monitor", "week"],
  },
  {
    id: "ghi_chep",
    labelVi: "mẹo ghi chép đối chiếu mùa sau",
    labelEn: "notes to keep for next season",
    shortVi: "Ghi chép",
    shortEn: "Record",
    cueVi: "lưu mã giống, bộ phận, thời điểm thời tiết và ảnh gốc để so sánh nhanh",
    cueEn: "log variety code, plant part, weather note, and baseline photo",
    kw: ["ghi chep", "luu lai", "so sanh mua", "record", "log", "journal", "track"],
  },
  {
    id: "phan_bien",
    labelVi: "nếu tôi làm ngược lại thì có sao không",
    labelEn: "what happens if I do the opposite",
    shortVi: "Phản biện",
    shortEn: "What if?",
    cueVi: "làm vội hoặc bỏ mặc đều dễ tăng rủi ro lây lan hoặc tốn công phục hồi hơn",
    cueEn: "rushing or ignoring signs raises spread risk and recovery cost",
    kw: ["lam nguoc", "neu toi", "mac ke", "khong lam gi", "tai sao khong", "what if", "opposite", "ignore", "why not"],
  },
] as const;

export const MILLION_STAGES: readonly MillionDimItem[] = [
  {
    id: "cay_uong",
    labelVi: "cây giống còn trong bầu",
    labelEn: "nursery sapling in polybag",
    shortVi: "Cây bầu",
    shortEn: "Nursery",
    cueVi: "nên để khu vực riêng có lưới che nhẹ để quan sát trước khi đem trồng",
    cueEn: "keep shaded in a separate quarantine corner before transplanting",
    kw: ["cay bau", "vuon uom", "chua trong", "polybag", "nursery"],
  },
  {
    id: "moi_trong",
    labelVi: "mới xuống giống dưới 6 tháng",
    labelEn: "newly planted (under 6 months)",
    shortVi: "Mới trồng",
    shortEn: "New plant",
    cueVi: "bộ rễ chưa bám chắc nên rất nhạy với nắng gắt hoặc úng nước nhẹ",
    cueEn: "young roots are still establishing and react quickly to moisture swings",
    kw: ["moi trong", "xuong giong", "duoi 6 thang", "newly planted", "transplant"],
  },
  {
    id: "kien_thiet",
    labelVi: "cây tơ kiến thiết cơ bản",
    labelEn: "young canopy-building tree",
    shortVi: "Kiến thiết",
    shortEn: "Building",
    cueVi: "ưu tiên giữ khỏe cơi đọt đều và chưa ép ra hoa sớm",
    cueEn: "focus on steady healthy flushes rather than forcing early bloom",
    kw: ["kien thiet", "tao tan", "cay dang lon", "canopy building", "juvenile"],
  },
  {
    id: "chuan_bi_dot",
    labelVi: "chuẩn bị bung cơi đọt mới",
    labelEn: "about to push a new flush",
    shortVi: "Chuẩn bị đọt",
    shortEn: "Pre-flush",
    cueVi: "đây là thời điểm vàng để kiểm tra trước xem tán cũ có chồi lạ không",
    cueEn: "best window to spot leftover suspect shoots before new buds open",
    kw: ["chuan bi dot", "sap ra loc", "coi dot", "pre flush", "bud break"],
  },
  {
    id: "dang_ra_loc",
    labelVi: "đang ra lộc non rộ",
    labelEn: "actively pushing young flush",
    shortVi: "Đang ra lộc",
    shortEn: "Young flush",
    cueVi: "đọt non mềm dễ bị nhện lông nhung và thời tiết làm cong nhẹ",
    cueEn: "soft new shoots are most sensitive to mites and weather swings",
    kw: ["ra loc", "loc non", "bung dot", "active flush", "new shoots"],
  },
  {
    id: "lam_bong",
    labelVi: "đang phân hóa mầm hoa",
    labelEn: "flower bud differentiation",
    shortVi: "Làm bông",
    shortEn: "Budding",
    cueVi: "tránh tác động mạnh lên tán; chỉ đánh dấu chồi bất thường để theo dõi",
    cueEn: "keep interventions gentle and tag unusual shoots for closer tracking",
    kw: ["lam bong", "mam hoa", "phan hoa", "bud differentiation", "pre bloom"],
  },
  {
    id: "no_hoa",
    labelVi: "đang nở hoa rộ",
    labelEn: "in full bloom",
    shortVi: "Nở hoa",
    shortEn: "Bloom",
    cueVi: "nhớ chụp rõ chùm hoa xoăn xanh nếu thấy khác thường so với chùm khỏe",
    cueEn: "compare any tight green curled cluster closely beside healthy panicles",
    kw: ["no hoa", "bong no", "full bloom", "flowering"],
  },
  {
    id: "dau_trai",
    labelVi: "đang đậu trái non",
    labelEn: "early fruit set",
    shortVi: "Đậu trái non",
    shortEn: "Fruit set",
    cueVi: "cây đang dồn dinh dưỡng nuôi trái nên lá hơi sẫm hoặc chững là dễ hiểu",
    cueEn: "trees divert energy to fruitlets, which can temporarily slow new foliage",
    kw: ["dau trai", "trai non", "fruit set", "fruitlet"],
  },
  {
    id: "nuoi_trai",
    labelVi: "đang nuôi trái lớn gần thu",
    labelEn: "fruit filling near harvest",
    shortVi: "Nuôi trái",
    shortEn: "Harvesting",
    cueVi: "chỉ ghi nhận và đánh dấu vị trí để xử lý vệ sinh tán gọn sau khi hái",
    cueEn: "log and tag suspect shoots now, saving canopy cleanup for after harvest",
    kw: ["nuoi trai", "trai lon", "gan thu", "fruit filling", "ripening"],
  },
  {
    id: "phuc_hoi",
    labelVi: "nghỉ dưỡng sau thu hoạch",
    labelEn: "post-harvest resting phase",
    shortVi: "Phục hồi",
    shortEn: "Recovery",
    cueVi: "lúc này rất thích hợp để làm thoáng tán và theo dõi lại cơi đọt mới",
    cueEn: "a calm window to open canopy airflow and inspect the next flush",
    kw: ["nghi duong", "phuc hoi", "sau hai", "resting", "after harvest"],
  },
] as const;

export const MILLION_CONTEXTS: readonly MillionDimItem[] = [
  {
    id: "phu_sa",
    labelVi: "đất phù sa ven sông",
    labelEn: "alluvial riverside soil",
    shortVi: "Đất phù sa",
    shortEn: "Alluvial",
    cueVi: "đất màu mỡ giữ ẩm khá tốt nhưng nhớ kiểm tra mực nước rãnh khi mưa lớn",
    cueEn: "rich riverside soil holds moisture well, so keep drainage furrows clear",
    kw: ["phu sa", "ven song", "mien tay", "alluvial", "river"],
  },
  {
    id: "dat_doi",
    labelVi: "đất đồi thoát nước nhanh",
    labelEn: "fast-draining hillside soil",
    shortVi: "Đất đồi",
    shortEn: "Hillside",
    cueVi: "nhanh ráo nước nên dễ héo lá non giữa trưa nắng gắt hơn đất bằng",
    cueEn: "drains quickly, so young tips may droop faster during hot afternoons",
    kw: ["dat doi", "tren doc", "hillside", "slope"],
  },
  {
    id: "dat_cat",
    labelVi: "đất cát pha giữ ẩm kém",
    labelEn: "sandy loam with low moisture retention",
    shortVi: "Đất cát",
    shortEn: "Sandy",
    cueVi: "dễ thiếu nước và rửa trôi dinh dưỡng, hay làm lá nhạt màu nhẹ",
    cueEn: "dries quickly and leaches nutrients, often causing mild leaf paling",
    kw: ["dat cat", "cat pha", "sandy", "loam"],
  },
  {
    id: "vuon_thap",
    labelVi: "vườn thấp dễ đọng ẩm",
    labelEn: "low-lying humid plot",
    shortVi: "Vườn thấp",
    shortEn: "Low plot",
    cueVi: "độ ẩm gốc cao dễ khiến rễ mệt, nên khơi thông rãnh trước tiên",
    cueEn: "lingering ground moisture stresses roots, so prioritize drainage first",
    kw: ["vuon thap", "dong nuoc", "am uot", "low lying", "humid plot"],
  },
  {
    id: "san_nha",
    labelVi: "cây trồng lẻ trước sân nhà",
    labelEn: "single backyard / front-yard tree",
    shortVi: "Sân nhà",
    shortEn: "Backyard",
    cueVi: "dễ theo dõi sát từng cành mỗi ngày và tránh lây sang vườn rộng",
    cueEn: "easy to check branch by branch daily without orchard-wide spread",
    kw: ["san nha", "trong le", "sau nha", "backyard", "home garden"],
  },
  {
    id: "tan_day",
    labelVi: "vườn lâu năm giao tán dày",
    labelEn: "mature dense-canopy orchard",
    shortVi: "Tán dày",
    shortEn: "Dense canopy",
    cueVi: "ít nắng lọt vào trong nên chồi bất thường rất dễ bị khuất mắt",
    cueEn: "shaded interiors hide unusual shoots, so check inner branches calmly",
    kw: ["giao tan", "tan day", "lau nam", "dense canopy", "mature orchard"],
  },
  {
    id: "gio_thoang",
    labelVi: "vườn thoáng đón gió mạnh",
    labelEn: "open windy orchard",
    shortVi: "Đón gió",
    shortEn: "Windy",
    cueVi: "gió mạnh vừa dễ dập mép lá vừa có thể mang nhện từ vườn kế bên",
    cueEn: "strong wind bruises leaf edges and can carry mites from neighboring plots",
    kw: ["don gio", "trong gio", "long gio", "windy", "exposed"],
  },
  {
    id: "tuoi_nho_giot",
    labelVi: "vườn có tưới chủ động đều",
    labelEn: "actively irrigated orchard",
    shortVi: "Tưới đều",
    shortEn: "Irrigated",
    cueVi: "độ ẩm ổn định giúp bạn loại trừ nhanh yếu tố khát nước khi soi lá",
    cueEn: "steady irrigation helps rule out simple thirst when assessing leaf curl",
    kw: ["nho giot", "tuoi deu", "chu dong", "irrigated", "drip"],
  },
  {
    id: "huu_co",
    labelVi: "vườn chăm theo hướng hữu cơ",
    labelEn: "organic / low-input garden",
    shortVi: "Hữu cơ",
    shortEn: "Organic",
    cueVi: "rất hợp với cách phòng ngừa cơ học, vệ sinh dụng cụ và theo dõi sớm",
    cueEn: "fits naturally with sanitation, clean tools, and early manual scouting",
    kw: ["huu co", "sinh thai", "khong hoa chat", "organic", "low input"],
  },
  {
    id: "chuyen_canh",
    labelVi: "vườn chuyên canh quy mô lớn",
    labelEn: "commercial monoculture orchard",
    shortVi: "Chuyên canh",
    shortEn: "Commercial",
    cueVi: "nên khoanh vùng theo hàng và ghi chép rõ để báo nhanh cho khuyến nông",
    cueEn: "track suspect rows systematically so extension officers can verify quickly",
    kw: ["chuyen canh", "quy mo lon", "vuon lon", "commercial", "large orchard"],
  },
] as const;

export const MILLION_BASE = 10;
export const MILLION_TOTAL = 100_000_000;
export const BANK_TOTAL = MILLION_TOTAL;

const DIM_STRIDES = [
  10_000_000,
  1_000_000,
  100_000,
  10_000,
  1_000,
  100,
  10,
  1,
] as const;

const DIM_KEYS: readonly (keyof MillionCoords)[] = [
  "topic",
  "variety",
  "part",
  "symptom",
  "season",
  "stage",
  "context",
  "angle",
] as const;

export function encodeMillionCoords(c: MillionCoords): number {
  const clamp = (n: number) => Math.max(0, Math.min(9, Math.trunc(n)));
  return (
    clamp(c.topic) * 10_000_000 +
    clamp(c.variety) * 1_000_000 +
    clamp(c.part) * 100_000 +
    clamp(c.symptom) * 10_000 +
    clamp(c.season) * 1_000 +
    clamp(c.stage) * 100 +
    clamp(c.context) * 10 +
    clamp(c.angle)
  );
}

export function decodeMillionIndex(rawIndex: number): MillionCoords {
  const idx =
    ((Math.trunc(rawIndex) % MILLION_TOTAL) + MILLION_TOTAL) % MILLION_TOTAL;
  return {
    topic: Math.floor(idx / 10_000_000) % 10,
    variety: Math.floor(idx / 1_000_000) % 10,
    part: Math.floor(idx / 100_000) % 10,
    symptom: Math.floor(idx / 10_000) % 10,
    season: Math.floor(idx / 1_000) % 10,
    stage: Math.floor(idx / 100) % 10,
    context: Math.floor(idx / 10) % 10,
    angle: idx % 10,
  };
}

export function formatMillionId(index: number): string {
  const n = Math.max(1, Math.min(MILLION_TOTAL, Math.trunc(index) + 1));
  return `#${String(n).padStart(9, "0")}`;
}

function withStageStateVi(labelVi: string): string {
  const clean = labelVi.trim();
  if (/^đang\s+/i.test(clean)) return clean;
  return `ở giai đoạn ${clean}`;
}

function getSpecificGuidanceVi(c: MillionCoords): string {
  const angleIdx = c.angle;
  const symptom = MILLION_SYMPTOMS[c.symptom]!;
  const season = MILLION_SEASONS[c.season]!;
  const variety = MILLION_VARIETIES[c.variety]!;
  const part = MILLION_PARTS[c.part]!;
  const stage = MILLION_STAGES[c.stage]!;
  const ctx = MILLION_CONTEXTS[c.context]!;
  const stageStateVi = withStageStateVi(stage.labelVi);

  if (angleIdx === 0) {
    return `Cách dễ nhìn nhất là bạn đặt ${part.labelVi} đang ${symptom.labelVi} cạnh một cành khỏe cùng hướng nắng của ${variety.labelVi}. Trong điều kiện ${ctx.labelVi} lúc ${stageStateVi}, nếu qua vài ngày ${season.labelVi} dịu lại mà lá non vẫn cuộn chùm chặt không chịu giãn thì bạn cần cảnh giác cao hơn; còn nếu lá tự phẳng dần ra thì phần nhiều chỉ là cây hơi sốc thôi.`;
  }
  if (angleIdx === 1) {
    return `Tôi chưa vội cắt bỏ ồ ạt ngay lúc cây ${stageStateVi} giữa đợt ${season.labelVi} đâu bạn ạ. An toàn nhất là buộc tạm một sợi dây màu đánh dấu đúng ${part.labelVi}, chụp lại một tấm ảnh rõ rồi nhờ cán bộ khuyến nông xem qua nếu thấy giống chổi rồng; khi chắc chắn rồi mới khoanh vùng cắt gọn và nhớ lau sạch kéo giữa mỗi cây.`;
  }
  if (angleIdx === 2) {
    return `Ở vườn ${ctx.labelVi}, bạn chịu khó lướt mắt kiểm tra thêm 2–3 cây kế bên quanh tầm ${part.labelVi} của ${variety.labelVi}. Khi xem lá nghi ngờ xong bạn đừng quẹt tay thẳng sang cành khỏe, và luôn lau sạch lưỡi kéo bằng cồn hoặc xà phòng trước khi qua cây khác để hạn chế tối đa đường lây.`;
  }
  if (angleIdx === 3) {
    return `Nếu muốn giữ hướng chăm tự nhiên, không dùng thuốc hóa học, bạn cứ bắt đầu từ mấy việc gọn nhẹ mà hiệu quả: tỉa bớt cho tán thoáng gió hơn ở vườn ${ctx.labelVi}, nhặt gọn lá cành nghi nhiễm cho vào túi kín, điều chỉnh lại lượng nước cho hợp lúc ${season.labelVi} và tránh tự pha chế thuốc khi chưa có hướng dẫn chuyên môn.`;
  }
  if (angleIdx === 4) {
    return `Để ảnh soi rõ nhất, bạn chọn lúc ánh sáng dịu và đứng thuận nắng rồi chụp 2 tấm: một tấm thật sát ${part.labelVi} thấy rõ dấu hiệu ${symptom.labelVi} trên nền thoáng, và một tấm lùi ra xa hơn một chút để thấy dáng tán ${variety.labelVi} ${stageStateVi}.`;
  }
  if (angleIdx === 5) {
    return `Bạn nên gọi hoặc mang ảnh tới trạm khuyến nông địa phương ngay nếu thấy ${symptom.labelVi} bắt đầu lan sang nhiều cành, lặp lại ở vài cây bên cạnh, xuất hiện trên cây mới đưa về vườn ${ctx.labelVi} hoặc rơi đúng vào giai đoạn nhạy cảm ${stage.labelVi}.`;
  }
  if (angleIdx === 6) {
    return `Để đỡ tốn công và chi phí, bạn chỉ cần buộc dây đánh dấu 3–5 điểm rõ nhất trên ${variety.labelVi} rồi theo dõi tập trung ngay khu đó. Vệ sinh gọn đúng vùng đang ${symptom.labelVi} hiệu quả hơn hẳn so với làm dàn trải khắp vườn ${ctx.labelVi}.`;
  }
  if (angleIdx === 7) {
    return `Bạn thử đợi khoảng 7–14 ngày rồi quay lại đúng chỗ ${part.labelVi} đã đánh dấu và chụp thêm một tấm cùng góc cũ. Nếu khi ${season.labelVi} dịu hơn mà chồi mới vẫn xoăn cứng ở giai đoạn ${stage.labelVi}, bạn gửi cả hai ảnh kèm ghi chú cho cán bộ khuyến nông đối chiếu nhé.`;
  }
  if (angleIdx === 8) {
    return `Bạn chỉ cần ghi nhanh vài dòng vào sổ tay hoặc điện thoại: giống ${variety.shortVi}, trồng kiểu ${ctx.shortVi}, bị ở ${part.shortVi} lúc ${stage.shortVi}, kiểu ${symptom.shortVi} khi trời ${season.shortVi}. Mùa sau nhìn lại là bạn đoán ra nhịp cây ngay.`;
  }
  return `Nếu bỏ mặc hoàn toàn hoặc làm ngược lại quá vội (chẳng hạn cắt trụi cả tán lúc ${stage.labelVi} giữa trời ${season.labelVi}, hay tự pha thuốc không rõ liều), cây ${variety.labelVi} ở vườn ${ctx.labelVi} dễ bị yếu sức hơn, mất dấu triệu chứng ban đầu và tăng nguy cơ lây lan cho mấy cây bên cạnh.`;
}

function getSpecificGuidanceEn(c: MillionCoords): string {
  const angleIdx = c.angle;
  const symptom = MILLION_SYMPTOMS[c.symptom]!;
  const season = MILLION_SEASONS[c.season]!;
  const variety = MILLION_VARIETIES[c.variety]!;
  const part = MILLION_PARTS[c.part]!;
  const stage = MILLION_STAGES[c.stage]!;
  const ctx = MILLION_CONTEXTS[c.context]!;

  if (angleIdx === 0) {
    return `The clearest way is to place the affected ${part.labelEn} showing ${symptom.labelEn} beside a healthy ${variety.labelEn} shoot on the same sunny side. In a ${ctx.labelEn} during ${stage.labelEn}, if fresh leaves stay tightly bunched once ${season.labelEn} eases, treat it more cautiously; if they gradually flatten out, temporary stress is much more likely.`;
  }
  if (angleIdx === 1) {
    return `I wouldn't rush into heavy pruning while your tree is in ${stage.labelEn} during ${season.labelEn}. Start by tying a bright ribbon on the suspect ${part.labelEn}, snapping a clear photo, and checking with local extension staff if it resembles witches' broom; only prune back once confirmed, and wipe your shears clean between trees.`;
  }
  if (angleIdx === 2) {
    return `In a ${ctx.labelEn}, take a quick look at 2–3 neighboring ${variety.labelEn} trees at about the same height around the ${part.labelEn}. Avoid brushing suspect leaves against healthy canopies, and sanitize tools thoroughly before moving on.`;
  }
  if (angleIdx === 3) {
    return `If you prefer safe non-chemical steps first, keep canopy airflow open in your ${ctx.labelEn}, seal fallen suspect clippings in a bag, steady moisture during ${season.labelEn}, and skip unverified spray mixes.`;
  }
  if (angleIdx === 4) {
    return `For the clearest photo, pick soft diffused light and take two shots: one crisp close-up of the ${part.labelEn} showing ${symptom.labelEn} against an uncluttered background, and one slightly wider frame showing how your ${variety.labelEn} looks during ${stage.labelEn}.`;
  }
  if (angleIdx === 5) {
    return `It's worth reaching out to your local agricultural extension office if ${symptom.labelEn} spreads across several branches, shows up on nearby trees, appears on newly introduced stock in your ${ctx.labelEn}, or overlaps sensitive ${stage.labelEn}.`;
  }
  if (angleIdx === 6) {
    return `To keep effort and cost low, tag just 3–5 representative spots on your ${variety.labelEn} and check those consistently instead of intervening across the whole ${ctx.labelEn} too early.`;
  }
  if (angleIdx === 7) {
    return `Come back to the exact tagged ${part.labelEn} in 7–14 days and take a matching shot. If fresh shoots still stay tightly curled once ${season.labelEn} settles during ${stage.labelEn}, sharing both photos with extension staff makes confirmation much faster.`;
  }
  if (angleIdx === 8) {
    return `A quick line in your notebook works wonders: ${variety.shortEn}, ${ctx.shortEn}, ${part.shortEn} at ${stage.shortEn}, ${symptom.shortEn} during ${season.shortEn}, plus the photo date so next season is effortless to compare.`;
  }
  return `Going to either extreme—ignoring spreading signs or aggressively pruning/spraying during ${season.labelEn} at ${stage.labelEn}—puts extra stress on ${variety.labelEn} in a ${ctx.labelEn}, hides useful clues, and makes recovery harder.`;
}

function pickVariant(seed: number, options: readonly string[]): string {
  return options[Math.abs(Math.trunc(seed)) % options.length]!;
}

export function generateMillionQaByIndex(rawIndex: number): MillionQaItem {
  const index =
    ((Math.trunc(rawIndex) % MILLION_TOTAL) + MILLION_TOTAL) % MILLION_TOTAL;
  const c = decodeMillionIndex(index);
  const topic = MILLION_TOPICS[c.topic]!;
  const variety = MILLION_VARIETIES[c.variety]!;
  const part = MILLION_PARTS[c.part]!;
  const symptom = MILLION_SYMPTOMS[c.symptom]!;
  const season = MILLION_SEASONS[c.season]!;
  const stage = MILLION_STAGES[c.stage]!;
  const ctx = MILLION_CONTEXTS[c.context]!;
  const angle = MILLION_ANGLES[c.angle]!;
  const id = formatMillionId(index);
  const vSeed = c.topic + c.variety * 3 + c.stage * 5 + c.context * 7 + c.angle * 11;

  const stageStateVi = withStageStateVi(stage.labelVi);
  const qVi = pickVariant(vSeed, [
    `Với ${variety.labelVi} trồng kiểu ${ctx.labelVi} ${stageStateVi}, khi gặp ${season.labelVi} mà thấy ${part.labelVi} bị ${symptom.labelVi} thì ${angle.labelVi}?`,
    `Nhà tôi có ${variety.labelVi} (${ctx.labelVi}), giờ ${stageStateVi} và trời ${season.labelVi}, tự nhiên ${part.labelVi} có dấu hiệu ${symptom.labelVi} — cho tôi hỏi ${angle.labelVi}?`,
    `Nếu ${variety.labelVi} ở vườn ${ctx.labelVi} đúng lúc ${stageStateVi} lại gặp ${season.labelVi} khiến ${part.labelVi} bị ${symptom.labelVi}, tôi muốn hiểu rõ ${angle.labelVi}.`,
  ]);

  const qEn = pickVariant(vSeed, [
    `On my ${variety.labelEn} (${ctx.labelEn}) in ${stage.labelEn}, ${part.labelEn} shows ${symptom.labelEn} during ${season.labelEn} — ${angle.labelEn}?`,
    `With ${variety.labelEn} grown in a ${ctx.labelEn} right at ${stage.labelEn}, I'm seeing ${symptom.labelEn} on ${part.labelEn} amidst ${season.labelEn}. Can you explain ${angle.labelEn}?`,
    `If ${variety.labelEn} in a ${ctx.labelEn} hits ${season.labelEn} during ${stage.labelEn} and ${part.labelEn} develops ${symptom.labelEn}, what should I know about ${angle.labelEn}?`,
  ]);

  const openerVi = pickVariant(vSeed + 1, [
    `Với tình huống ${variety.labelVi} ở vườn ${ctx.labelVi} lúc ${stageStateVi}, tôi nghĩ bạn cứ xem kỹ từng điểm một là sẽ dễ đoán hơn. Ở ${part.labelVi} đang có ${symptom.labelVi} đúng vào đợt ${season.labelVi}, điều đáng chú ý là ${symptom.cueVi}, thêm nữa ${season.cueVi} và ${ctx.cueVi}.`,
    `Nghe bạn mô tả ${part.labelVi} của ${variety.labelVi} có dấu hiệu ${symptom.labelVi} giữa lúc ${season.labelVi} (${stage.labelVi}, ${ctx.labelVi}), tôi chưa nên kết luận vội đâu. Vì ${symptom.cueVi}, còn ${stage.cueVi} và ${variety.cueVi}.`,
    `Trường hợp ${variety.labelVi} (${ctx.labelVi}) gặp ${symptom.labelVi} ngay trên ${part.labelVi} vào giai đoạn ${stage.labelVi} khá hay gặp khi trời ${season.labelVi}. Bạn lưu ý nhẹ là ${symptom.cueVi}, bên cạnh đó ${season.cueVi} nên nhớ nhìn tổng thể cả tán nhé.`,
  ]);

  const closingVi = pickVariant(vSeed + 2, [
    `Thông tin trên giúp bạn sàng lọc nhanh ban đầu thôi, tôi không kê liều thuốc hóa học để giữ an toàn cho vườn. Nếu thấy dấu hiệu lan rộng hoặc giống chổi rồng rõ hơn, bạn cứ nhắn hoặc mang ảnh qua cán bộ khuyến nông địa phương kiểm tra cho yên tâm nhé.`,
    `Nhớ là bạn chỉ nên coi đây như bước sàng lọc ban đầu và tuyệt đối tránh tự pha thuốc theo cảm tính. Khi nghi ngờ bệnh chổi rồng hoặc thấy lạ trên nhiều cành, bạn hãy liên hệ cán bộ khuyến nông địa phương xem trực tiếp nhé.`,
  ]);

  const aVi = [openerVi, getSpecificGuidanceVi(c), closingVi].join("\n\n");

  const openerEn = pickVariant(vSeed + 1, [
    `With ${variety.labelEn} in a ${ctx.labelEn} during ${stage.labelEn}, it helps to look at the signs calmly before jumping to a conclusion. Seeing ${symptom.labelEn} on ${part.labelEn} amidst ${season.labelEn} matters because ${symptom.cueEn}, while ${season.cueEn} and ${ctx.cueEn}.`,
    `When ${variety.labelEn} shows ${symptom.labelEn} on ${part.labelEn} during ${season.labelEn} (${stage.labelEn}, ${ctx.labelEn}), I'd take a closer look before acting heavily. Keep in mind that ${symptom.cueEn}, plus ${stage.cueEn} and ${variety.cueEn}.`,
    `That combination on ${variety.labelEn} (${ctx.labelEn})—${symptom.labelEn} on ${part.labelEn} right at ${stage.labelEn} during ${season.labelEn}—can easily mimic look-alike stress. Notice that ${symptom.cueEn}, and remember ${season.cueEn}.`,
  ]);

  const closingEn = pickVariant(vSeed + 2, [
    `Take this as a friendly first check rather than a formal diagnosis, and I never prescribe chemical dosages. If the signs spread or start looking more like witches' broom, please have your local agricultural extension officer take a quick look.`,
    `Keep it gentle and avoid mixing unverified sprays—if symptoms persist across more branches or nearby trees, checking in with local agricultural extension staff is the safest next move.`,
  ]);

  const aEn = [openerEn, getSpecificGuidanceEn(c), closingEn].join("\n\n");

  return {
    id,
    index,
    coords: c,
    topicId: topic.id,
    qVi,
    qEn,
    aVi,
    aEn,
    tagsVi: [
      topic.shortVi,
      variety.shortVi,
      part.shortVi,
      symptom.shortVi,
      season.shortVi,
      stage.shortVi,
      ctx.shortVi,
      angle.shortVi,
    ],
    tagsEn: [
      topic.shortEn,
      variety.shortEn,
      part.shortEn,
      symptom.shortEn,
      season.shortEn,
      stage.shortEn,
      ctx.shortEn,
      angle.shortEn,
    ],
  };
}

export function countFilteredMillion(filters: MillionFilters): number {
  let total = 1;
  for (const key of DIM_KEYS) {
    const val = filters[key];
    if (val === undefined || val === null || val < 0 || val > 9) {
      total *= MILLION_BASE;
    }
  }
  return total;
}

export function getFilteredMillionItems(
  filters: MillionFilters,
  offset: number,
  limit: number
): { total: number; items: MillionQaItem[] } {
  const fixedCoords: Array<number | null> = DIM_KEYS.map((k) => {
    const v = filters[k];
    return v !== undefined && v !== null && v >= 0 && v <= 9 ? Math.trunc(v) : null;
  });

  const freePositions: number[] = [];
  let baseIndex = 0;
  for (let d = 0; d < DIM_KEYS.length; d += 1) {
    const fixed = fixedCoords[d];
    const stride = DIM_STRIDES[d]!;
    if (fixed !== null && fixed !== undefined) {
      baseIndex += fixed * stride;
    } else {
      freePositions.push(d);
    }
  }

  const total = Math.pow(MILLION_BASE, freePositions.length);
  const start = Math.max(0, Math.min(total, Math.trunc(offset)));
  const end = Math.min(total, start + Math.max(0, Math.trunc(limit)));

  const items: MillionQaItem[] = [];
  for (let rank = start; rank < end; rank += 1) {
    let rem = rank;
    let idx = baseIndex;
    for (let p = freePositions.length - 1; p >= 0; p -= 1) {
      const dimPos = freePositions[p]!;
      const digit = rem % MILLION_BASE;
      rem = Math.floor(rem / MILLION_BASE);
      idx += digit * DIM_STRIDES[dimPos]!;
    }
    items.push(generateMillionQaByIndex(idx));
  }

  return { total, items };
}

export function pickRandomHardMillionIndex(seed?: number): number {
  const rand = (mult: number) =>
    seed !== undefined ? Math.abs(Math.sin(seed * mult + 1.37)) : Math.random();
  const hardTopics = [8, 0, 2, 5, 7, 9];
  const hardSymptoms = [0, 1, 4, 6, 7, 9];
  const hardAngles = [0, 1, 3, 5, 7, 9];
  const t = hardTopics[Math.floor(rand(1.1) * hardTopics.length)] ?? 8;
  const v = Math.floor(rand(2.3) * 10) % 10;
  const p = Math.floor(rand(3.7) * 10) % 10;
  const s = hardSymptoms[Math.floor(rand(5.1) * hardSymptoms.length)] ?? 0;
  const se = Math.floor(rand(6.3) * 10) % 10;
  const st = Math.floor(rand(4.7) * 10) % 10;
  const cx = Math.floor(rand(8.9) * 10) % 10;
  const a = hardAngles[Math.floor(rand(7.9) * hardAngles.length)] ?? 9;
  return encodeMillionCoords({
    topic: t,
    variety: v,
    part: p,
    symptom: s,
    season: se,
    stage: st,
    context: cx,
    angle: a,
  });
}

function hasWordTerm(norm: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(norm);
}

function matchBestDimension(
  norm: string,
  items: readonly MillionDimItem[]
): { index: number; score: number } {
  let bestIdx = 0;
  let bestScore = 0;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    let score = 0;
    for (const kw of item.kw) {
      if (hasWordTerm(norm, kw)) {
        score += kw.includes(" ") ? 3 : 1.5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return { index: bestIdx, score: bestScore };
}

export interface MillionHistoryContext {
  readonly hasPriorContext: boolean;
  readonly hasPriorDomainHit: boolean;
  readonly isFollowUpQuery: boolean;
  readonly coords: Partial<MillionCoords>;
  readonly carriedKeys: readonly (keyof MillionCoords)[];
  readonly contextTokens: readonly string[];
  readonly summaryVi: string;
  readonly summaryEn: string;
}

const DOMAIN_SIGNAL_RE =
  /(?:^|[^a-z0-9])(nhan|longan|la nhan|la non|la gia|la xoan|la vang|vang la|choi|dot|dot non|ngon|chum hoa|ra hoa|lam bong|canh|re|vuon|cay|xoan|chum|dom|nhen|rep|mua dam|mua mua|nang nong|sau benh|benh|choi rong|khuyen nong|chup anh|leaf|leaves|shoot|shoots|broom|tree|orchard|curl|curled|mite|rain|heat|photo|stem|app|pesticide|fungicide|insecticide|bvtv|thuoc hoa hoc|huong chi|duong phen|cui van|mien thiet|sieu ngot)(?:$|[^a-z0-9])/;

const FOLLOWUP_SIGNAL_RE =
  /(?:^|[^a-z0-9])(vay|the thi|vay thi|con|gio|bay gio|tiep theo|sau do|no|cay do|canh do|la do|giong do|choi do|vuon do|loai do|cai nay|o tren|nhu vay|nhu the|lam sao|co nen|co phai|that|those|this leaf|that tree|that branch|what next|so what|how about|and it|should i|can it)(?:$|[^a-z0-9])/;

/**
 * Trains compact 8D conversational context from user's prior chat turns
 * mapped onto the 100,000,000-question integrated coordinate space.
 */
export function extractContextFromHistory(
  historyTexts: readonly string[],
  currentQuery: string
): MillionHistoryContext {
  const curNorm = stripDiacritics(currentQuery);
  const isFollowUpQuery =
    FOLLOWUP_SIGNAL_RE.test(curNorm) || curNorm.split(/\s+/).filter(Boolean).length <= 7;

  const cleanHistory = historyTexts
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(-10);

  if (cleanHistory.length === 0) {
    return {
      hasPriorContext: false,
      hasPriorDomainHit: false,
      isFollowUpQuery,
      coords: {},
      carriedKeys: [],
      contextTokens: [],
      summaryVi: "",
      summaryEn: "",
    };
  }

  const dimTables: Record<keyof MillionCoords, readonly MillionDimItem[]> = {
    topic: MILLION_TOPICS,
    variety: MILLION_VARIETIES,
    part: MILLION_PARTS,
    symptom: MILLION_SYMPTOMS,
    season: MILLION_SEASONS,
    stage: MILLION_STAGES,
    context: MILLION_CONTEXTS,
    angle: MILLION_ANGLES,
  };

  // Weighted accumulators biased toward the most recent turns (recency decay).
  const scoreTables: Record<keyof MillionCoords, number[]> = {
    topic: Array(10).fill(0),
    variety: Array(10).fill(0),
    part: Array(10).fill(0),
    symptom: Array(10).fill(0),
    season: Array(10).fill(0),
    stage: Array(10).fill(0),
    context: Array(10).fill(0),
    angle: Array(10).fill(0),
  };

  let hasPriorDomainHit = false;
  const recentKeywordTokens = new Set<string>();

  for (let idx = 0; idx < cleanHistory.length; idx += 1) {
    const turn = cleanHistory[idx]!;
    const norm = stripDiacritics(turn);
    const recencyWeight = 0.55 + ((idx + 1) / cleanHistory.length) * 0.9;
    if (DOMAIN_SIGNAL_RE.test(norm)) {
      hasPriorDomainHit = true;
    }

    for (const dimKey of DIM_KEYS) {
      const table = dimTables[dimKey];
      const hit = matchBestDimension(norm, table);
      if (hit.score > 0) {
        scoreTables[dimKey][hit.index] =
          (scoreTables[dimKey][hit.index] ?? 0) + hit.score * recencyWeight;
        const matchedItem = table[hit.index];
        if (matchedItem) {
          for (const kw of matchedItem.kw.slice(0, 3)) {
            recentKeywordTokens.add(kw);
          }
        }
      }
    }
  }

  const pickedCoords: Partial<MillionCoords> = {};
  const carriedKeys: Array<keyof MillionCoords> = [];
  const labelViParts: string[] = [];
  const labelEnParts: string[] = [];

  for (const dimKey of DIM_KEYS) {
    const curHit = matchBestDimension(curNorm, dimTables[dimKey]);
    if (curHit.score > 0) continue; // Current turn explicitly specifies this dimension.

    const arr = scoreTables[dimKey];
    let bestIdx = -1;
    let bestVal = 0;
    for (let i = 0; i < arr.length; i += 1) {
      if ((arr[i] ?? 0) > bestVal) {
        bestVal = arr[i] ?? 0;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestVal >= 0.8) {
      pickedCoords[dimKey] = bestIdx;
      carriedKeys.push(dimKey);
      const item = dimTables[dimKey][bestIdx];
      if (item && dimKey !== "angle") {
        labelViParts.push(item.shortVi);
        labelEnParts.push(item.shortEn);
      }
    }
  }

  return {
    hasPriorContext: carriedKeys.length > 0 && hasPriorDomainHit,
    hasPriorDomainHit,
    isFollowUpQuery,
    coords: pickedCoords,
    carriedKeys,
    contextTokens: Array.from(recentKeywordTokens).slice(0, 12),
    summaryVi: labelViParts.slice(0, 4).join(" · "),
    summaryEn: labelEnParts.slice(0, 4).join(" · "),
  };
}

export function synthesizeHardQuestionAnswer(
  rawQuery: string,
  language: "vi" | "en",
  historyTexts: readonly string[] = []
): SynthesizedAnswer & {
  contextCarried: boolean;
  contextSummaryVi: string;
  contextSummaryEn: string;
} {
  const cleanQuery = rawQuery.trim();
  const norm = stripDiacritics(cleanQuery);
  const histCtx = extractContextFromHistory(historyTexts, cleanQuery);

  const topicHit = matchBestDimension(norm, MILLION_TOPICS);
  const varietyHit = matchBestDimension(norm, MILLION_VARIETIES);
  const isVarietyUnspecified = varietyHit.score === 0 && histCtx.coords.variety === undefined;
  const partHit = matchBestDimension(norm, MILLION_PARTS);
  const symptomHit = matchBestDimension(norm, MILLION_SYMPTOMS);
  const seasonHit = matchBestDimension(norm, MILLION_SEASONS);
  const stageHit = matchBestDimension(norm, MILLION_STAGES);
  const contextHit = matchBestDimension(norm, MILLION_CONTEXTS);
  const angleHit = matchBestDimension(norm, MILLION_ANGLES);

  const curDetectedFactors = [
    topicHit,
    varietyHit,
    partHit,
    symptomHit,
    seasonHit,
    stageHit,
    contextHit,
    angleHit,
  ].filter((h) => h.score > 0).length;

  const asksChemicalDose =
    /(thuoc|hoa chat|pha bao nhieu|lieu luong|ml\/lit|gram\/lit|phun thuoc|bvtv|pesticide|chemical|dosage|dose|spray mix|how many ml|fungicide|insecticide)/.test(
      norm
    );
  const isCounterfactual =
    /(neu toi|lam nguoc|khong lam gi|mac ke|tai sao khong|vi sao khong|cat het|what if|opposite|ignore|why not|instead)/.test(
      norm
    );
  const isComparison =
    /(nham|khac gi|so sanh|hay la|giong het|vs|compare|difference|distinguish|mistake)/.test(
      norm
    );
  const curDomainHit = DOMAIN_SIGNAL_RE.test(norm);
  const contextBridged =
    !curDomainHit &&
    histCtx.hasPriorDomainHit &&
    (histCtx.isFollowUpQuery || curDetectedFactors > 0);
  const isOutOfScope = !curDomainHit && !asksChemicalDose && !contextBridged;

  const coords: MillionCoords = {
    topic:
      topicHit.score > 0
        ? topicHit.index
        : histCtx.coords.topic !== undefined
          ? histCtx.coords.topic
          : asksChemicalDose
            ? 7
            : isCounterfactual || isComparison
              ? 8
              : 0,
    variety:
      varietyHit.score > 0
        ? varietyHit.index
        : histCtx.coords.variety !== undefined
          ? histCtx.coords.variety
          : 0,
    part:
      partHit.score > 0
        ? partHit.index
        : histCtx.coords.part !== undefined
          ? histCtx.coords.part
          : 3,
    symptom:
      symptomHit.score > 0
        ? symptomHit.index
        : histCtx.coords.symptom !== undefined
          ? histCtx.coords.symptom
          : 0,
    season:
      seasonHit.score > 0
        ? seasonHit.index
        : histCtx.coords.season !== undefined
          ? histCtx.coords.season
          : 4,
    stage:
      stageHit.score > 0
        ? stageHit.index
        : histCtx.coords.stage !== undefined
          ? histCtx.coords.stage
          : 4,
    context:
      contextHit.score > 0
        ? contextHit.index
        : histCtx.coords.context !== undefined
          ? histCtx.coords.context
          : 0,
    angle:
      angleHit.score > 0
        ? angleHit.index
        : isCounterfactual
          ? 9
          : isComparison
            ? 0
            : asksChemicalDose
              ? 3
              : histCtx.coords.angle !== undefined
                ? histCtx.coords.angle
                : 1,
  };

  const detectedFactors = Math.min(
    8,
    curDetectedFactors + (histCtx.hasPriorContext ? histCtx.carriedKeys.length : 0)
  );
  const matchedIndex = encodeMillionCoords(coords);
  const baseCard = generateMillionQaByIndex(matchedIndex);

  if (isOutOfScope) {
    return {
      id: "SYNTH-SCOPE",
      matchedIndex,
      qVi: cleanQuery || "Câu hỏi ngoài phạm vi cây nhãn",
      qEn: cleanQuery || "Out-of-scope question",
      aVi: "Câu hỏi nằm ngoài phạm vi cây nhãn và bệnh chổi rồng. Tôi chỉ hỗ trợ các nội dung chuyên môn liên quan đến cây nhãn.",
      aEn: "This question is outside the scope of longan trees and witches' broom disease. I only assist with longan-related topics.",
      tagsVi: ["Ngoài phạm vi", "Trả lời trung thực"],
      tagsEn: ["Out of scope", "Honest redirect"],
      detectedFactors: 0,
      safetyTriggered: false,
      isCounterfactual,
      isComparison,
      isOutOfScope: true,
      confidenceLabelVi: "Ngoài chuyên môn lá nhãn",
      confidenceLabelEn: "Outside longan scope",
      contextCarried: false,
      contextSummaryVi: "",
      contextSummaryEn: "",
    };
  }

  const safetyNoteVi = asksChemicalDose
    ? "Tôi tuyệt đối không kê tên thuốc hay liều lượng hóa chất. Bạn hãy liên hệ cán bộ khuyến nông địa phương để được tư vấn an toàn."
    : "";
  const safetyNoteEn = asksChemicalDose
    ? "I never prescribe chemical pesticide names or dosages. Please consult a local agricultural extension officer for safe guidance."
    : "";

  const extraVi: string[] = [];
  const extraEn: string[] = [];
  if (isCounterfactual) {
    extraVi.push(
      "Với tình huống này, tránh cắt trụi cả tán và cũng không nên bỏ mặc. Hãy đánh dấu 1–2 cành để theo dõi tiến triển trong 7–14 ngày."
    );
    extraEn.push(
      "Avoid both extremes—neither stripping the entire canopy nor ignoring spreading symptoms. Tag 1–2 branches and monitor them over 7–14 days."
    );
  }
  if (isComparison) {
    extraVi.push(
      "Để phân biệt, đối chiếu mặt trên và mặt dưới lá: chổi rồng tạo chùm chồi non co cụm kéo dài, trong khi nắng nóng hay sâu chích hút thường đi theo hướng nắng hoặc kèm vết chích rệp."
    );
    extraEn.push(
      "To differentiate, compare both leaf sides: witches' broom causes persistent dense clusters, while heat or sucking pests follow sun exposure or show insect punctures."
    );
  }

  const variety = MILLION_VARIETIES[coords.variety]!;
  const part = MILLION_PARTS[coords.part]!;
  const symptom = MILLION_SYMPTOMS[coords.symptom]!;
  const season = MILLION_SEASONS[coords.season]!;
  const stage = MILLION_STAGES[coords.stage]!;
  const ctx = MILLION_CONTEXTS[coords.context]!;

  const carriedPrefixVi =
    histCtx.hasPriorContext && histCtx.summaryVi
      ? `Về ${histCtx.summaryVi}: `
      : "";
  const carriedPrefixEn =
    histCtx.hasPriorContext && histCtx.summaryEn
      ? `Regarding ${histCtx.summaryEn}: `
      : "";

  const askPromptVi = isVarietyUnspecified
    ? "Bạn đang trồng giống nhãn nào và triệu chứng xuất hiện ở vị trí nào trên cây? "
    : "";
  const askPromptEn = isVarietyUnspecified
    ? "Which longan variety are you growing and where are the symptoms located? "
    : "";

  const aViParts = [
    `${askPromptVi}${carriedPrefixVi}Tình huống tương ứng với ${variety.labelVi} (${stage.labelVi}), khi ${part.labelVi} có dấu hiệu ${symptom.labelVi}. Lưu ý: ${symptom.cueVi} và ${season.cueVi}.`,
    `${getSpecificGuidanceVi(coords)}${extraVi.length > 0 ? " " + extraVi.join(" ") : ""}`,
    safetyNoteVi ||
      "Kết quả mang tính sàng lọc tham khảo ban đầu. Nếu nghi bệnh, hãy liên hệ cán bộ khuyến nông kiểm tra trực tiếp.",
  ];

  const aEnParts = [
    `${askPromptEn}${carriedPrefixEn}Applies to ${variety.labelEn} (${stage.labelEn}), with ${part.labelEn} showing ${symptom.labelEn}. Key notes: ${symptom.cueEn} and ${season.cueEn}.`,
    `${getSpecificGuidanceEn(coords)}${extraEn.length > 0 ? " " + extraEn.join(" ") : ""}`,
    safetyNoteEn ||
      "Advisory screening only. Contact local agricultural extension officers if symptoms persist.",
  ];

  const confVi = asksChemicalDose
    ? "Rào chắn an toàn hóa chất"
    : detectedFactors >= 3
      ? "Suy luận sát ngữ cảnh"
      : detectedFactors >= 1
        ? "Tình huống gần nhất"
        : "Tổng hợp gợi ý";
  const confEn = asksChemicalDose
    ? "Chemical safety guardrail"
    : detectedFactors >= 3
      ? "High-context match"
      : detectedFactors >= 1
        ? "Closest scenario"
        : "General guidance";

  return {
    id: `SYNTH-${baseCard.id.slice(1)}`,
    matchedIndex,
    qVi: cleanQuery,
    qEn: cleanQuery,
    aVi: aViParts.join("\n\n"),
    aEn: aEnParts.join("\n\n"),
    tagsVi: [
      ...(asksChemicalDose ? ["An toàn thuốc"] : []),
      ...(isCounterfactual ? ["Phản biện"] : []),
      ...(isComparison ? ["So sánh"] : []),
      ...baseCard.tagsVi.slice(1, 5),
    ],
    tagsEn: [
      ...(asksChemicalDose ? ["Safety guard"] : []),
      ...(isCounterfactual ? ["What-if"] : []),
      ...(isComparison ? ["Compare"] : []),
      ...baseCard.tagsEn.slice(1, 5),
    ],
    detectedFactors,
    safetyTriggered: asksChemicalDose,
    isCounterfactual,
    isComparison,
    isOutOfScope: false,
    confidenceLabelVi: confVi,
    confidenceLabelEn: confEn,
    contextCarried: histCtx.hasPriorContext && histCtx.carriedKeys.length > 0,
    contextSummaryVi: histCtx.summaryVi,
    contextSummaryEn: histCtx.summaryEn,
  };
}