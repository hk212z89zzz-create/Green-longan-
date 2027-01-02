/**
 * Bilingual (VI | EN) reference guide for the 5 common longan diseases & pests
 * featured in Section 03 ("Bệnh cây nhãn" / "Longan Diseases").
 *
 * Safety: Reference & screening guidance only. Never prescribes chemical
 * pesticide dosages, mixing recipes, or brand names. Always recommends
 * consulting local agricultural extension staff (khuyến nông).
 */

export type LonganDiseaseGroupId =
  | "choi_rong"
  | "moc_suong"
  | "than_thu"
  | "dom_la"
  | "sau_hai";

export type LonganDiseaseFilterId = "all" | LonganDiseaseGroupId;

export interface LonganDiseaseProfile {
  readonly id: LonganDiseaseGroupId;
  readonly code: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly scientificNote: string;
  readonly severityVi: string;
  readonly severityEn: string;
  readonly affectedPartsVi: string;
  readonly affectedPartsEn: string;
  readonly symptomsVi: readonly string[];
  readonly symptomsEn: readonly string[];
  readonly weatherRiskVi: string;
  readonly weatherRiskEn: string;
  readonly lookalikeVi: string;
  readonly lookalikeEn: string;
  readonly preventionVi: readonly string[];
  readonly preventionEn: readonly string[];
  readonly quickQuestionVi: string;
  readonly quickQuestionEn: string;
  readonly scoreKeywords: readonly string[];
  readonly weatherAffinity: "humid" | "dry_warm" | "balanced";
  readonly hasPhotoScreening?: boolean;
}

export const LONGAN_DISEASE_GROUPS: readonly LonganDiseaseProfile[] = [
  {
    id: "choi_rong",
    code: "CR",
    nameVi: "Bệnh chổi rồng",
    nameEn: "Witches' Broom",
    scientificNote: "Hội chứng chùn đọt · Ưu tiên sàng lọc ảnh 3 lớp",
    severityVi: "Cần theo dõi chặt & báo khuyến nông",
    severityEn: "High priority · notify extension staff",
    affectedPartsVi: "Đọt non, chồi nách, lá non, phát hoa",
    affectedPartsEn: "New shoots, buds, young leaflets, panicles",
    symptomsVi: [
      "Lóng đọt co ngắn, nhiều chồi mảnh mọc túm dày giống bó chổi.",
      "Lá non nhỏ hẹp, xoăn cong, màu xanh vàng nhạt bất thường.",
      "Chùm hoa chụm tròn kiểu 'đầu lân', giảm hoặc mất khả năng đậu quả.",
    ],
    symptomsEn: [
      "Internodes shorten sharply; thin shoots bunch into a dense broom-like cluster.",
      "Young leaflets remain narrow, curled, crinkled, and pale yellow-green.",
      "Flower panicles compact into tangled clusters with poor fruit set.",
    ],
    weatherRiskVi:
      "Thường bộc lộ rõ ở các đợt lộc non, giao mùa và khi xuất hiện vật chủ truyền bệnh (nhện/rệp) hoặc dùng cành ghép mang mầm bệnh.",
    weatherRiskEn:
      "Most visible on fresh flushes, during seasonal transitions, or when suspect scions and vectors such as mites are present.",
    lookalikeVi:
      "Cành mới tỉa mọc nhiều chồi nách nhưng lóng vẫn dài bình thường; lá non thiếu nước nhẹ hơi cụp mép nhưng phiến lá cân đối.",
    lookalikeEn:
      "Normal post-pruning lateral shoots still elongate cleanly; mildly dry leaves cup slightly without narrow deformation.",
    preventionVi: [
      "Không lấy mắt ghép hoặc cành chiết từ cây đang có dấu hiệu chồi chụm.",
      "Vệ sinh sạch kéo cắt tỉa trước khi chuyển sang cây khác.",
      "Đánh dấu cây nghi ngờ và liên hệ cán bộ khuyến nông địa phương kiểm tra trước khi xử lý.",
    ],
    preventionEn: [
      "Never take scions or air-layers from trees showing clustered shoots.",
      "Sanitize pruning shears between trees.",
      "Tag suspect trees and contact local agricultural extension staff before pruning or moving material.",
    ],
    quickQuestionVi:
      "Dấu hiệu sớm của bệnh chổi rồng trên cây nhãn và quy trình theo dõi an toàn là gì?",
    quickQuestionEn:
      "What are the early warning signs of longan witches' broom and safe monitoring steps?",
    scoreKeywords: [
      "choi rong",
      "witches broom",
      "bo choi",
      "dau lan",
      "dot xoan",
      "chun dot",
      "chum dot",
      "la xoan",
      "clustered",
      "broom",
      "stunted",
      "curled shoot",
    ],
    weatherAffinity: "balanced",
    hasPhotoScreening: true,
  },
  {
    id: "moc_suong",
    code: "MS",
    nameVi: "Bệnh mốc sương",
    nameEn: "Downy Mildew / Fruit Blight",
    scientificNote: "Thường liên quan nấm mốc sương (nhóm Peronophythora)",
    severityVi: "Dễ lây nhanh khi ẩm ướt kéo dài",
    severityEn: "Spreads rapidly in prolonged humidity",
    affectedPartsVi: "Hoa, quả non, quả gần chín, chồi non",
    affectedPartsEn: "Blossoms, young fruit, ripening fruit, tender shoots",
    symptomsVi: [
      "Trên hoa/quả non xuất hiện vết thâm nâu ướt, mặt vết dễ phủ lớp tơ trắng mảnh vào sáng sớm có sương.",
      "Quả bị nặng chuyển nâu đen, dễ rụng hàng loạt khi trời mưa dầm.",
      "Chồi non có thể bị mềm nhũn, héo rũ từng đoạn đầu cành.",
    ],
    symptomsEn: [
      "Water-soaked brownish lesions on panicles or young fruit, often with delicate white downy growth in morning dew.",
      "Severely affected fruit turns dark brown and drops during prolonged rain.",
      "Tender shoot tips can wilt and soften in damp canopy pockets.",
    ],
    weatherRiskVi:
      "Độ ẩm không khí cao (>80%), mưa phùn, sương mù dày hoặc vườn tán rậm khó thoát nước.",
    weatherRiskEn:
      "High humidity (>80%), persistent drizzle, heavy morning dew, and shaded poorly drained canopies.",
    lookalikeVi:
      "Cháy nắng mặt quả thường khô cứng màu nâu xám ở phía hướng nắng, không có lớp mốc trắng ẩm vào sáng sớm.",
    lookalikeEn:
      "Sunburn leaves dry grayish-brown patches facing direct sunlight without white morning mold.",
    preventionVi: [
      "Tỉa thưa cành tăm trong lòng tán để tăng ánh sáng và giảm ẩm đọng.",
      "Khơi thông rãnh thoát nước ngay trước đợt mưa kéo dài.",
      "Thu gom, loại bỏ hoa và quả rụng dưới gốc; hỏi cán bộ khuyến nông khi vết bệnh lan nhanh.",
    ],
    preventionEn: [
      "Thin crowded interior twigs to improve airflow and dry foliage faster.",
      "Keep drainage ditches clear before heavy rain periods.",
      "Clear fallen blossoms and fruit under the canopy; consult extension staff if lesions spread rapidly.",
    ],
    quickQuestionVi:
      "Bệnh mốc sương cây nhãn thường phát sinh khi thời tiết thế nào và cách phòng ngừa không dùng hóa chất?",
    quickQuestionEn:
      "What weather triggers downy mildew on longan and what cultural steps help prevent it?",
    scoreKeywords: [
      "moc suong",
      "downy mildew",
      "nam moc",
      "to trang",
      "tham nuoc",
      "rung qua non",
      "peronophythora",
      "suong mu",
      "blight",
      "wet rot",
      "white mold",
    ],
    weatherAffinity: "humid",
  },
  {
    id: "than_thu",
    code: "TT",
    nameVi: "Bệnh thán thư",
    nameEn: "Anthracnose",
    scientificNote: "Thường liên quan nấm hại mô lá non, hoa & vỏ quả",
    severityVi: "Trung bình – cao giai đoạn ra hoa/đậu trái",
    severityEn: "Moderate–high during flowering and fruit set",
    affectedPartsVi: "Lá non, cuống hoa, vỏ quả",
    affectedPartsEn: "Young leaves, flower stalks, fruit peel",
    symptomsVi: [
      "Vết bệnh trên lá non màu nâu đỏ đến nâu đen, thường bắt đầu từ chóp hoặc mép lá.",
      "Trên cuống hoa và quả non có chấm nâu lõm nhẹ, dễ làm khô hoa hoặc nám vỏ.",
      "Khi ẩm cao, vết bệnh có thể lan rộng thành mảng khô giòn màu nâu sẫm.",
    ],
    symptomsEn: [
      "Reddish-brown to dark-brown irregular spots on young leaves, often starting at tips or margins.",
      "Small sunken dark lesions on flower stalks or developing fruit skins.",
      "In wet weather, spots expand into brittle dark blotches.",
    ],
    weatherRiskVi:
      "Thời tiết nóng ẩm xen kẽ mưa rào, mật độ tán dày và vườn dư đạm khiến cơi đọt mềm yếu.",
    weatherRiskEn:
      "Warm humid spells alternating with showers, dense canopies, and overly soft nitrogen-rich flushes.",
    lookalikeVi:
      "Thiếu kali hoặc cháy phân thường làm cháy đều viền lá già; thán thư hay xuất hiện thành đốm/mảng không đều.",
    lookalikeEn:
      "Potassium deficiency or fertilizer scorch burns older leaf edges evenly rather than forming irregular spots.",
    preventionVi: [
      "Tỉa bỏ cành khô, cành sâu bệnh sau thu hoạch và giữ tán thông thoáng.",
      "Bón phân cân đối, tránh bón thừa đạm vào đợt lộc non mùa mưa.",
      "Theo dõi sát chùm hoa sau các trận mưa rào; liên hệ khuyến nông nếu tỷ lệ khô hoa tăng cao.",
    ],
    preventionEn: [
      "Remove dead or damaged twigs post-harvest and keep canopy open.",
      "Balance nutrition and avoid excess nitrogen during rainy-season flushing.",
      "Monitor panicles closely after rain showers; ask extension staff if blossom drying rises.",
    ],
    quickQuestionVi:
      "Cách phân biệt bệnh thán thư trên lá nhãn với cháy mép lá do thiếu nước hoặc phân bón?",
    quickQuestionEn:
      "How can I tell longan anthracnose apart from leaf-edge scorch caused by dryness or fertilizer?",
    scoreKeywords: [
      "than thu",
      "anthracnose",
      "dom nau den",
      "chay chop la",
      "kho hoa",
      "nam vo",
      "brown blotch",
      "sunken spot",
      "colletotrichum",
    ],
    weatherAffinity: "humid",
  },
  {
    id: "dom_la",
    code: "DL",
    nameVi: "Bệnh đốm lá & đốm rong",
    nameEn: "Leaf Spot & Algal Spot",
    scientificNote: "Thường gặp trên lá bánh tẻ và lá già trong vườn rậm",
    severityVi: "Chủ yếu làm giảm quang hợp nếu nặng",
    severityEn: "Low–moderate unless heavy defoliation occurs",
    affectedPartsVi: "Lá bánh tẻ, lá già, đôi khi trên cành nhỏ",
    affectedPartsEn: "Mature and older leaves, occasionally twigs",
    symptomsVi: [
      "Xuất hiện các đốm tròn nhỏ màu nâu xám, nâu vàng hoặc xanh rêu nổi nhẹ trên mặt lá.",
      "Đốm rong có thể hơi mịn như nhung màu cam gỉ hoặc xanh xám khi tán quá ẩm.",
      "Khi mật độ cao, lá vàng sớm và giảm sức quang hợp của tán cây.",
    ],
    symptomsEn: [
      "Circular grayish-brown, tan, or mossy spots scattered across mature leaf blades.",
      "Algal leaf spots look slightly velvety in rusty-orange or gray-green tones inside humid crowns.",
      "Heavy spotting causes premature leaf yellowing and reduced canopy vigor.",
    ],
    weatherRiskVi:
      "Vườn ít nắng, cây lâu năm tán giao nhau, cỏ rậm giữ ẩm sát đất hoặc thiếu thoát nước.",
    weatherRiskEn:
      "Shaded mature orchards, interlocking canopies, tall damp weeds, and stagnant air.",
    lookalikeVi:
      "Đốm già tự nhiên trên lá sắp rụng phân bố rải rác ở tầng lá gốc, trong khi bệnh lan lên cả tán giữa.",
    lookalikeEn:
      "Natural aging spots appear mainly on the oldest lower leaves rather than spreading across the mid-canopy.",
    preventionVi: [
      "Phát quang cỏ dại vừa phải và tỉa bớt cành đan chéo giúp nắng chiếu sâu vào tán.",
      "Bón hữu cơ hoai mục cải tạo đất giúp bộ rễ khỏe, tăng sức đề kháng lá.",
      "Ghi nhận số cây có nhiều đốm lá vào Sổ vườn để theo dõi sự thay đổi theo tháng.",
    ],
    preventionEn: [
      "Keep ground cover trimmed and prune crossing branches so sunlight reaches inner foliage.",
      "Support soil health with composted organic matter for stronger tree vigor.",
      "Track heavily spotted trees in the Orchard Logbook to watch monthly changes.",
    ],
    quickQuestionVi:
      "Bệnh đốm lá và đốm rong trên lá già cây nhãn có nguy hiểm không và nên tỉa tán thế nào?",
    quickQuestionEn:
      "Are leaf spot and algal spot serious on mature longan leaves, and how should I prune for airflow?",
    scoreKeywords: [
      "dom la",
      "dom rong",
      "leaf spot",
      "algal spot",
      "la vang som",
      "cam gi",
      "mat la",
      "gray spot",
      "rusty spot",
    ],
    weatherAffinity: "humid",
  },
  {
    id: "sau_hai",
    code: "SH",
    nameVi: "Nhện lông nhung & Sâu hại phổ biến",
    nameEn: "Gall Mites & Common Pests",
    scientificNote: "Nhện lông nhung, bọ xít nâu, sâu đục cuống quả, rệp sáp",
    severityVi: "Có thể làm biến dạng lá & truyền mầm bệnh",
    severityEn: "Can distort leaves, injure fruit, or vector disease",
    affectedPartsVi: "Mặt dưới lá non, ngọn chồi, cuống và thịt quả",
    affectedPartsEn: "Underside of young leaves, shoot tips, fruit stems",
    symptomsVi: [
      "Mặt dưới lá non phủ lớp lông mịn màu trắng bạc đến nâu gỉ (dấu hiệu đặc trưng của nhện lông nhung).",
      "Bọ xít nâu/rệp chích hút gây khô chồi, rụng hoa và xuất hiện nấm bồ hóng đen quanh cuống.",
      "Sâu đục cuống để lại lỗ nhỏ sát cuống quả kèm mùn khô và làm quả non rụng sớm.",
    ],
    symptomsEn: [
      "Silvery-white to rusty velvety erineum patches underneath curled young leaves (gall mite sign).",
      "Stink bugs and mealybugs cause shoot drying, blossom drop, and black sooty mold.",
      "Fruit stem borers leave tiny holes near the pedicel with frass and premature drop.",
    ],
    weatherRiskVi:
      "Nhện và bọ xít thường gia tăng vào đợt nắng ấm khô xen kẽ các lứa lộc non đồng loạt.",
    weatherRiskEn:
      "Gall mites and stink bugs typically build up during warm, dry spells coinciding with fresh flushes.",
    lookalikeVi:
      "Lá bị nhện lông nhung vẫn có lớp lông nhung ở mặt dưới; bệnh chổi rồng làm toàn bộ chùm đọt co ngắn dạng chổi.",
    lookalikeEn:
      "Gall mite leaves carry velvety patches underneath, whereas witches' broom compacts the entire shoot cluster.",
    preventionVi: [
      "Kiểm tra định kỳ mặt dưới lá non và cuống quả vào buổi sáng mát.",
      "Bảo vệ thiên địch tự nhiên trong vườn (như kiến vàng, bọ rùa) bằng cách hạn chế tác động mạnh không cần thiết.",
      "Thu gom trái rụng có sâu đục cuống và hỏi cán bộ khuyến nông về biện pháp quản lý dịch hại tổng hợp (IPM).",
    ],
    preventionEn: [
      "Inspect young leaf undersides and fruit stems regularly in cool morning hours.",
      "Protect natural predators (such as weaver ants and ladybugs) by avoiding harsh disruption.",
      "Collect bored fallen fruit and consult local extension staff for IPM guidance.",
    ],
    quickQuestionVi:
      "Cách phân biệt lá nhãn bị nhện lông nhung với triệu chứng bệnh chổi rồng?",
    quickQuestionEn:
      "How do I distinguish longan gall mite damage from witches' broom symptoms?",
    scoreKeywords: [
      "sau hai",
      "nhen long nhung",
      "bo xit",
      "sau duc cuong",
      "rep sap",
      "bo hong",
      "gall mite",
      "stink bug",
      "fruit borer",
      "mealybug",
      "pest",
      "insect",
      "long min",
    ],
    weatherAffinity: "dry_warm",
  },
];

export const LONGAN_DISEASE_FILTERS: readonly {
  readonly id: LonganDiseaseFilterId;
  readonly labelVi: string;
  readonly labelEn: string;
}[] = [
  { id: "all", labelVi: "Tất cả (5)", labelEn: "All (5)" },
  { id: "choi_rong", labelVi: "Chổi rồng", labelEn: "Witches' Broom" },
  { id: "moc_suong", labelVi: "Mốc sương", labelEn: "Downy Mildew" },
  { id: "than_thu", labelVi: "Thán thư", labelEn: "Anthracnose" },
  { id: "dom_la", labelVi: "Đốm lá", labelEn: "Leaf Spot" },
  { id: "sau_hai", labelVi: "Sâu hại", labelEn: "Pests" },
] as const;

export function findLonganDiseaseById(
  id: LonganDiseaseGroupId
): LonganDiseaseProfile {
  const found = LONGAN_DISEASE_GROUPS.find((g) => g.id === id);
  if (found) return found;
  const first = LONGAN_DISEASE_GROUPS[0];
  if (first) return first;
  throw new Error("LONGAN_DISEASE_GROUPS must not be empty");
}
