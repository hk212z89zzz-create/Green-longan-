/**
 * Curated bilingual (VI | EN) Botanical Field Journal knowledge for Nhãn Xanh.
 *
 * Covers:
 * 1. 10 popular longan cultivars grown across Northern & Southern Vietnam
 * 2. 5 seasonal phenology & orchard care stages (linked with regional weather)
 * 3. 3-way witches' broom vs. healthy vs. lookalike visual comparison traits
 *
 * Safety: Reference & screening guidance only. Strictly zero chemical dosage
 * prescriptions. Always recommends consulting local agricultural extension staff
 * (khuyến nông) before pruning outbreaks or applying treatments.
 */

import type { StemVarietyCode } from "./stem.ts";

export type CultivarRegionGroup = "all" | "north" | "south" | "off_season";
export type BroomRiskTier = "high" | "moderate" | "lower_observation";

export interface LonganCultivarProfile {
  readonly code: string;
  readonly stemCode?: StemVarietyCode;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly aliasVi: string;
  readonly aliasEn: string;
  readonly regionGroup: Exclude<CultivarRegionGroup, "all">;
  readonly originVi: string;
  readonly originEn: string;
  readonly leafAndCanopyVi: string;
  readonly leafAndCanopyEn: string;
  readonly fruitTraitsVi: string;
  readonly fruitTraitsEn: string;
  readonly harvestWindowVi: string;
  readonly harvestWindowEn: string;
  readonly brixRange: string;
  readonly broomSusceptibility: BroomRiskTier;
  readonly broomNoteVi: string;
  readonly broomNoteEn: string;
  readonly careFocusVi: string;
  readonly careFocusEn: string;
  readonly quickQuestionVi: string;
  readonly quickQuestionEn: string;
}

export const LONGAN_CULTIVARS: readonly LonganCultivarProfile[] = [
  {
    code: "HY",
    nameVi: "Nhãn Lồng Hưng Yên",
    nameEn: "Hung Yen Cage Longan",
    aliasVi: "Nhãn lồng tiến vua · Miền Bắc",
    aliasEn: "Traditional Northern cage longan",
    regionGroup: "north",
    originVi: "Hưng Yên, đồng bằng sông Hồng",
    originEn: "Hung Yen, Red River Delta",
    leafAndCanopyVi:
      "Tán rộng, cành khỏe; lá kép lông chim gồm 3–4 đôi lá chét thuôn dài, xanh đậm và hơi gợn sóng ở mép.",
    leafAndCanopyEn:
      "Broad spreading canopy; pinnate leaves with 3–4 pairs of oblong dark-green leaflets and slightly wavy margins.",
    fruitTraitsVi:
      "Quả tròn to, vỏ vàng nâu sáng, cùi dày trắng đục, giòn ráo nước, hạt nhỏ đen nhánh và hương thơm dịu.",
    fruitTraitsEn:
      "Large round fruit with bright golden-brown skin, thick crisp translucent-white aril, small black seed, and delicate aroma.",
    harvestWindowVi: "Cuối tháng 7 – cuối tháng 8 (chính vụ Bắc Bộ)",
    harvestWindowEn: "Late July – Late August (Northern main crop)",
    brixRange: "19–22° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Cần kiểm tra kỹ các đợt lộc xuân và đọt non sau thu hoạch; dễ bị nhầm với lá non xoăn nhẹ do thiếu ẩm.",
    broomNoteEn:
      "Inspect spring flushes and post-harvest shoots closely; mild moisture-stress curl can resemble early shoot distortion.",
    careFocusVi:
      "Tỉa thưa cành vượt sau vụ thu hoạch, giữ ẩm gốc giai đoạn phân hóa mầm hoa mùa đông và thoát nước tốt vào mùa mưa.",
    careFocusEn:
      "Prune water sprouts right after harvest, maintain root-zone moisture during winter floral induction, and keep rows well-drained.",
    quickQuestionVi:
      "Đặc điểm lá khỏe và dấu hiệu cần theo dõi chổi rồng trên giống Nhãn Lồng Hưng Yên là gì?",
    quickQuestionEn:
      "What do healthy leaves and early witches' broom warning signs look like on Hung Yen longan?",
  },
  {
    code: "HC",
    stemCode: "HC",
    nameVi: "Nhãn Hương Chi",
    nameEn: "Huong Chi Longan",
    aliasVi: "Giống tuyển chọn năng suất cao · Mã STEM HC",
    aliasEn: "High-yield Northern selection · STEM HC",
    regionGroup: "north",
    originVi: "Hưng Yên & các tỉnh trung du Bắc Bộ",
    originEn: "Hung Yen & Northern midlands",
    leafAndCanopyVi:
      "Lá chét thon vừa, xanh bóng, gân phụ rõ; cây ra cơi đọt khá đồng loạt nếu cắt tỉa tập trung.",
    leafAndCanopyEn:
      "Medium-slender glossy green leaflets with clear lateral veins; flushes synchronously after coordinated pruning.",
    fruitTraitsVi:
      "Chùm quả sai và đều, cùi dày ráo nước, vị ngọt đậm, tỷ lệ thịt quả cao (~66–70%) và ít nứt quả.",
    fruitTraitsEn:
      "Uniform heavy panicles, thick dry-textured aril, rich sweetness, high edible ratio (~66–70%), and low cracking.",
    harvestWindowVi: "Tháng 8 – đầu tháng 9",
    harvestWindowEn: "August – Early September",
    brixRange: "19–21° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Khi cây ra lộc rộ, chú ý quan sát chồi non mới nhú; chồi bị chổi rồng thường co ngắn rõ so với lộc khỏe cùng cành.",
    broomNoteEn:
      "During synchronized flushing, watch newly emerging tips; broom-affected shoots visibly shorten compared with adjacent healthy flushes.",
    careFocusVi:
      "Tạo tán thông thoáng giữa cây, tỉa bớt chùm quá dày khi đậu trái để quả đều cỡ và hạn chế suy cây.",
    careFocusEn:
      "Keep the inner canopy airy and thin overcrowded panicles after fruit set to maintain fruit size and tree vigor.",
    quickQuestionVi:
      "Cách chăm sóc cơi đọt và nhận diện sớm chổi rồng trên Nhãn Hương Chi (HC)?",
    quickQuestionEn:
      "How should I manage flushes and screen for witches' broom on Huong Chi (HC) longan?",
  },
  {
    code: "DP",
    stemCode: "DP",
    nameVi: "Nhãn Đường Phèn",
    nameEn: "Duong Phen (Rock-Sugar) Longan",
    aliasVi: "Đặc sản vị ngọt thanh · Mã STEM DP",
    aliasEn: "Sweet aromatic specialty · STEM DP",
    regionGroup: "north",
    originVi: "Hưng Yên, Hải Dương, đồng bằng Bắc Bộ",
    originEn: "Hung Yen & Hai Duong, Northern Vietnam",
    leafAndCanopyVi:
      "Phiến lá hơi dày, đầu lá nhọn, màu xanh đậm khi lá bánh tẻ; lá non mới nhú thường có sắc đồng nhạt.",
    leafAndCanopyEn:
      "Slightly thicker leaflet blades with pointed tips, deep green at maturity and soft bronze tint when freshly emerging.",
    fruitTraitsVi:
      "Quả cỡ trung bình, vỏ nâu vàng hơi nhám, cùi giòn chắc, vị ngọt thanh như đường phèn và mùi thơm đặc trưng.",
    fruitTraitsEn:
      "Medium-sized fruit with lightly textured golden-brown skin, crisp firm aril, clean rock-sugar sweetness, and distinct fragrance.",
    harvestWindowVi: "Tháng 8",
    harvestWindowEn: "August",
    brixRange: "20–23° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Lá non lúc mới chuyển từ sắc đồng sang xanh dễ cong nhẹ tự nhiên; chỉ nghi ngờ khi đọt chụm chổi và lá hẹp dị dạng.",
    broomNoteEn:
      "Bronze-to-green emerging leaflets naturally curl slightly; only suspect broom when shoots bunch tightly with narrow deformed blades.",
    careFocusVi:
      "Bổ sung hữu cơ hoai mục sau thu hoạch, che phủ gốc giữ ẩm mùa khô để cây phân hóa hoa ổn định.",
    careFocusEn:
      "Apply well-composted organic matter post-harvest and mulch the root zone in dry spells for steady flowering.",
    quickQuestionVi:
      "Phân biệt lá non sắc đồng bình thường với lá bị chổi rồng ở giống Nhãn Đường Phèn (DP)?",
    quickQuestionEn:
      "How do I tell normal bronze young leaves apart from witches' broom on Duong Phen (DP) longan?",
  },
  {
    code: "CV",
    stemCode: "CV",
    nameVi: "Nhãn Cùi Vân / Cùi Cổ",
    nameEn: "Cui Van / Heritage Thick-Aril Longan",
    aliasVi: "Giống cổ lâu năm · Mã STEM CV",
    aliasEn: "Heritage long-lived cultivar · STEM CV",
    regionGroup: "north",
    originVi: "Vườn nhãn cổ miền Bắc",
    originEn: "Heritage Northern orchards",
    leafAndCanopyVi:
      "Tán cao lớn nếu không hãm ngọn; lá chét to bản, mặt trên bóng nhẹ, gân lá nổi rõ ở mặt dưới.",
    leafAndCanopyEn:
      "Tall vigorous canopy if untopped; wide leaflet blades with glossy upper surface and prominent underside veins.",
    fruitTraitsVi:
      "Cùi dày có gợn vân nhẹ, ráo tay khi bóc vỏ, vị ngọt đậm và hạt tương đối nhỏ.",
    fruitTraitsEn:
      "Thick rippled aril that separates cleanly from skin and seed, deeply sweet with a relatively small seed.",
    harvestWindowVi: "Tháng 8 – giữa tháng 9",
    harvestWindowEn: "August – Mid-September",
    brixRange: "19–22° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Với cây lâu năm tán cao, cần dùng kéo dài hoặc quan sát kỹ các chồi ngọn trên cao để không bỏ sót chồi chụm.",
    broomNoteEn:
      "On tall mature trees, inspect upper crown shoots regularly so clustered broom tips on high branches are not missed.",
    careFocusVi:
      "Khống chế chiều cao tán vừa tầm chăm sóc, cắt bỏ cành tăm trong lòng tán để giảm nơi trú ẩn của sâu hại.",
    careFocusEn:
      "Maintain manageable canopy height and prune crowded interior twigs to reduce pest shelter.",
    quickQuestionVi:
      "Lưu ý tỉa tán và theo dõi chồi ngọn trên cây Nhãn Cùi Cổ (CV) lâu năm?",
    quickQuestionEn:
      "What pruning and shoot monitoring habits help mature Cui Van (CV) longan trees?",
  },
  {
    code: "MT",
    stemCode: "MT",
    nameVi: "Nhãn Miền Thiết",
    nameEn: "Mien Thiet Longan",
    aliasVi: "Chín muộn · Mã STEM MT",
    aliasEn: "Late-season Northern cultivar · STEM MT",
    regionGroup: "north",
    originVi: "Đồng bằng và trung du Bắc Bộ",
    originEn: "Northern lowlands and midlands",
    leafAndCanopyVi:
      "Lá dài, bản hẹp hơn chút so với nhãn lồng cổ; tán cành khá thoáng, dễ nhận ánh sáng đều.",
    leafAndCanopyEn:
      "Elongated, slightly narrower leaflets than heritage cage longan; naturally open branching with good light penetration.",
    fruitTraitsVi:
      "Quả to đều, cùi dày trắng ngà, ít bị rụng sinh lý giai đoạn gần chín, thích hợp kéo dài mùa thu hoạch.",
    fruitTraitsEn:
      "Uniform large fruit, thick ivory aril, good retention near maturity, helpful for extending harvest windows.",
    harvestWindowVi: "Cuối tháng 8 – tháng 9 (muộn vụ)",
    harvestWindowEn: "Late August – September (late season)",
    brixRange: "18–21° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Do thu hoạch muộn hơn, đợt lộc thu dễ gặp thời tiết hanh khô; tăng tần suất kiểm tra đọt non sau cắt tỉa.",
    broomNoteEn:
      "Later post-harvest flushes often coincide with drier weather; check newly emerging shoots more often.",
    careFocusVi:
      "Ưu tiên tỉa cành ngay sau khi hái quả xong để kịp hoàn thiện ít nhất 2 cơi đọt trước đợt rét đầu đông.",
    careFocusEn:
      "Prune promptly after late harvest so the tree completes two mature flushes before cool winter weather.",
    quickQuestionVi:
      "Giống Nhãn Miền Thiết (MT) thu hoạch muộn cần giữ mấy cơi đọt trước mùa đông?",
    quickQuestionEn:
      "How many healthy flushes should late-harvest Mien Thiet (MT) longan finish before winter?",
  },
  {
    code: "SN",
    stemCode: "SN",
    nameVi: "Nhãn Siêu Ngọt",
    nameEn: "Sieu Ngot (Extra-Sweet) Longan",
    aliasVi: "Hàm lượng đường cao · Mã STEM SN",
    aliasEn: "High-Brix specialty · STEM SN",
    regionGroup: "north",
    originVi: "Các vùng nhãn thâm canh miền Bắc",
    originEn: "Intensive Northern longan regions",
    leafAndCanopyVi:
      "Lá xanh sẫm, cuống lá cứng cáp; mật độ cành cấp 2–3 dày nên cần tỉa tạo thoáng thường xuyên.",
    leafAndCanopyEn:
      "Deep green leaflets with sturdy petioles; dense secondary branching benefits from regular thinning.",
    fruitTraitsVi:
      "Cùi dày, độ ngọt nổi bật, nước quả vừa phải, hương thơm rõ khi chín tới.",
    fruitTraitsEn:
      "Thick flesh with notably high sweetness, balanced juiciness, and rich aroma at full ripeness.",
    harvestWindowVi: "Tháng 8",
    harvestWindowEn: "August",
    brixRange: "21–24° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Cây tán rậm dễ giữ ẩm hoặc che khuất chồi bệnh trong tán; luôn kiểm tra cả mặt dưới lá non.",
    broomNoteEn:
      "Dense canopies can conceal early clustered shoots; inspect inner branches and leaf undersides carefully.",
    careFocusVi:
      "Bón cân đối đạm – lân – kali theo giai đoạn nuôi trái, tránh dư đạm gây ra đọt non rộ trái mùa.",
    careFocusEn:
      "Balance nutrition during fruit fill and avoid excess nitrogen that triggers vulnerable off-cycle flushes.",
    quickQuestionVi:
      "Tại sao không nên để Nhãn Siêu Ngọt (SN) tán quá rậm và dư đạm?",
    quickQuestionEn:
      "Why should dense canopies and excess nitrogen be avoided on Sieu Ngot (SN) longan?",
  },
  {
    code: "T1",
    stemCode: "T1",
    nameVi: "Nhãn T1",
    nameEn: "T1 Longan",
    aliasVi: "Phổ biến vùng Sơn La & miền Bắc · Mã STEM T1",
    aliasEn: "Popular northern hillside cultivar · STEM T1",
    regionGroup: "off_season",
    originVi: "Miền Bắc & vùng chuyên canh Tây Bắc",
    originEn: "Northern lowlands & Northwest highlands",
    leafAndCanopyVi:
      "Lá dài vừa, đầu lá thuôn, sinh trưởng khỏe và thích nghi tốt với đất dốc hoặc vườn thâm canh.",
    leafAndCanopyEn:
      "Medium-elongated pointed leaflets, vigorous growth well-suited to terraced slopes and managed orchards.",
    fruitTraitsVi:
      "Quả to, chùm đẹp dễ đóng gói, cùi dày ráo nước, ngọt hài hòa và chịu vận chuyển khá tốt.",
    fruitTraitsEn:
      "Large uniform fruit on neat panicles, thick crisp aril, balanced sweetness, and good post-harvest handling.",
    harvestWindowVi: "Tháng 7 – tháng 9 (tùy vùng & điều chỉnh vụ)",
    harvestWindowEn: "July – September (varies by elevation & crop timing)",
    brixRange: "19–21° Brix",
    broomSusceptibility: "moderate",
    broomNoteVi:
      "Khi ghép cải tạo vườn sang T1, bắt buộc chỉ lấy mắt ghép từ cây mẹ sạch bệnh đã kiểm tra kỹ.",
    broomNoteEn:
      "When top-working orchards to T1, source scions strictly from verified disease-free mother trees.",
    careFocusVi:
      "Vệ sinh kéo cắt và dụng cụ ghép khi chuyển cây để phòng lây truyền bệnh qua đường nhân giống vô tính.",
    careFocusEn:
      "Sanitize pruning shears and grafting knives between trees to prevent vegetative transmission.",
    quickQuestionVi:
      "Nguyên tắc chọn cành ghép và vệ sinh dụng cụ khi trồng Nhãn T1?",
    quickQuestionEn:
      "What hygiene steps protect T1 longan during grafting and pruning?",
  },
  {
    code: "XCV",
    nameVi: "Nhãn Xuồng Cơm Vàng",
    nameEn: "Xuong Com Vang Longan",
    aliasVi: "Đặc sản Đồng bằng sông Cửu Long",
    aliasEn: "Mekong Delta prized yellow-aril cultivar",
    regionGroup: "south",
    originVi: "Bà Rịa – Vũng Tàu, Tiền Giang, Vĩnh Long, Đồng Tháp",
    originEn: "Ba Ria – Vung Tau & Mekong Delta provinces",
    leafAndCanopyVi:
      "Lá to dài, đầu lá bầu hơn các giống tiêu; tán thưa vừa, sinh trưởng mạnh trên đất phù sa thoát nước.",
    leafAndCanopyEn:
      "Large broad leaflets with gentler tips; moderately open canopy thriving on well-drained alluvial soil.",
    fruitTraitsVi:
      "Vai quả hơi vuông giống hình chiếc xuồng, cùi dày màu vàng ngà hoặc vàng rơm, giòn thơm rất đặc trưng.",
    fruitTraitsEn:
      "Slightly boat-shaped shoulders, thick creamy-yellow crisp aril, and unmistakable rich aroma.",
    harvestWindowVi: "Chính vụ tháng 6 – 8 & xử lý rải vụ quanh năm",
    harvestWindowEn: "Main crop June – August; staggered off-season possible",
    brixRange: "20–23° Brix",
    broomSusceptibility: "high",
    broomNoteVi:
      "Khí hậu nắng nóng mùa khô ở Nam Bộ thuận lợi cho nhện lông nhung bùng phát; cần thăm đọt và chùm hoa hàng tuần.",
    broomNoteEn:
      "Hot dry spells in Southern orchards favor eriophyid gall mite spread; inspect young flushes and panicles weekly.",
    careFocusVi:
      "Kết hợp tỉa bỏ chồi nghi bệnh sớm, giữ ẩm vừa đủ trong mùa khô và báo khuyến nông nếu có dấu hiệu lan rộng.",
    careFocusEn:
      "Keep dry-season moisture balanced, spot abnormal shoot clusters early, and consult extension staff before pruning outbreaks.",
    quickQuestionVi:
      "Thời tiết nắng khô miền Nam ảnh hưởng thế nào tới bệnh chổi rồng trên Nhãn Xuồng Cơm Vàng?",
    quickQuestionEn:
      "How does dry sunny Southern weather affect witches' broom risk on Xuong Com Vang longan?",
  },
  {
    code: "TDB",
    nameVi: "Nhãn Tiêu Da Bò",
    nameEn: "Tieu Da Bo Longan",
    aliasVi: "Giống truyền thống ĐBSCL · Cần cảnh giác cao chổi rồng",
    aliasEn: "Classic Mekong cultivar · High witches' broom vigilance",
    regionGroup: "south",
    originVi: "Bến Tre, Tiền Giang, Vĩnh Long, Cần Thơ",
    originEn: "Ben Tre, Tien Giang, Vinh Long & Can Tho",
    leafAndCanopyVi:
      "Lá chét nhỏ đến trung bình, xanh vừa, tán nhiều cành nhỏ dễ giao tán nếu trồng dày.",
    leafAndCanopyEn:
      "Small-to-medium leaflets on dense fine branches that interlock quickly in close spacing.",
    fruitTraitsVi:
      "Quả cỡ nhỏ–vừa, vỏ mỏng màu da bò, hạt nhỏ, vị ngọt đậm nhưng dễ mẫn cảm sâu bệnh hơn các giống mới.",
    fruitTraitsEn:
      "Small-to-medium thin buff-skinned fruit with small seed and sweet flesh, more disease-sensitive than newer selections.",
    harvestWindowVi: "Quanh năm (nếu xử lý ra hoa) · Chính vụ mùa hè",
    harvestWindowEn: "Year-round under floral management; summer peak",
    brixRange: "19–21° Brix",
    broomSusceptibility: "high",
    broomNoteVi:
      "Là nhóm giống ghi nhận tỷ lệ nhiễm chổi rồng cao tại ĐBSCL; tuyệt đối không lấy chồi ghép từ vườn từng có bệnh.",
    broomNoteEn:
      "Historically high witches' broom susceptibility in the Mekong Delta; never collect propagation material from symptomatic blocks.",
    careFocusVi:
      "Thăm vườn thường xuyên vào đầu mùa nắng, đánh dấu riêng từng gốc nghi chồi rồng để theo dõi trong Sổ vườn.",
    careFocusEn:
      "Scout closely at dry-season onset and log suspect trees individually in the Orchard Logbook.",
    quickQuestionVi:
      "Vì sao Nhãn Tiêu Da Bò cần theo dõi chặt bệnh chổi rồng hơn các giống khác?",
    quickQuestionEn:
      "Why does Tieu Da Bo longan require extra close witches' broom monitoring?",
  },
  {
    code: "IDR",
    nameVi: "Nhãn Idor (Edor)",
    nameEn: "Idor (Edor) Longan",
    aliasVi: "Rải vụ phổ biến · Ít mẫn cảm chổi rồng hơn",
    aliasEn: "Popular off-season cultivar · Lower observed broom incidence",
    regionGroup: "off_season",
    originVi: "Nhập nội & nhân rộng tại ĐBSCL, Đông Nam Bộ",
    originEn: "Widespread across Mekong & Southeast Vietnam",
    leafAndCanopyVi:
      "Lá dài, bản vừa, màu xanh đậm dày lá; cành cứng đứng hơn nhãn tiêu da bò.",
    leafAndCanopyEn:
      "Firm, dark-green elongated leaflets on sturdier upright shoots compared with Tieu Da Bo.",
    fruitTraitsVi:
      "Quả to tròn, cùi dày ráo, hạt nhỏ, rất thích hợp xử lý ra hoa nghịch vụ và xuất khẩu.",
    fruitTraitsEn:
      "Large round fruit with thick crisp aril and small seed, well-suited to staggered off-season crops.",
    harvestWindowVi: "Linh hoạt rải vụ theo lịch chăm sóc (nhiều đợt/năm)",
    harvestWindowEn: "Flexible staggered harvest based on orchard scheduling",
    brixRange: "19–21° Brix",
    broomSusceptibility: "lower_observation",
    broomNoteVi:
      "Ghi nhận thực địa ít nhiễm nặng hơn Tiêu Da Bò nhưng vẫn có thể mang bệnh nếu tiếp giáp nguồn lây hoặc ghép chồi nhiễm.",
    broomNoteEn:
      "Field observations show lower severity than Tieu Da Bo, yet trees still require vigilance near outbreaks or from infected scions.",
    careFocusVi:
      "Kiểm soát đồng đều cơi đọt trước khi xử lý hoa để tránh đọt non non yếu lọt vào đợt bùng phát nhện.",
    careFocusEn:
      "Synchronize leaf flushes prior to flowering so weak staggered shoots do not coincide with mite peaks.",
    quickQuestionVi:
      "Nhãn Idor (Edor) có miễn nhiễm hoàn toàn với bệnh chổi rồng không?",
    quickQuestionEn:
      "Is Idor (Edor) longan completely immune to witches' broom disease?",
  },
];

export interface CareStageGuide {
  readonly order: number;
  readonly id: string;
  readonly timingVi: string;
  readonly timingEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly objectiveVi: string;
  readonly objectiveEn: string;
  readonly checklistVi: readonly string[];
  readonly checklistEn: readonly string[];
  readonly watchOutVi: string;
  readonly watchOutEn: string;
  readonly weatherTipHighRiskVi: string;
  readonly weatherTipHighRiskEn: string;
}

export const LONGAN_CARE_STAGES: readonly CareStageGuide[] = [
  {
    order: 1,
    id: "post_harvest_pruning",
    timingVi: "Ngay sau thu hoạch (Tuần 1–3)",
    timingEn: "Immediately Post-Harvest (Weeks 1–3)",
    titleVi: "Cắt tỉa tạo tán & dọn sạch chồi cũ",
    titleEn: "Post-Harvest Pruning & Canopy Sanitation",
    objectiveVi:
      "Loại bỏ cành già yếu, cành giao tán và cắt tách gọn cành nghi bệnh để vườn thông thoáng trước khi bật lộc mới.",
    objectiveEn:
      "Remove spent fruiting twigs, crossing branches, and suspect clusters so new flushes grow in a well-ventilated canopy.",
    checklistVi: [
      "Tỉa cành khô, cành sâu bệnh, cành mọc vượt trong lòng tán để ánh sáng lọt đều.",
      "Cắt tỉa cây khỏe trước, cây có dấu hiệu nghi chổi rồng xử lý riêng sau cùng và thu gom tiêu hủy đúng khuyến nghị.",
      "Khử trùng lưỡi kéo cắt cành khi chuyển sang cây khác để hạn chế lây chéo.",
    ],
    checklistEn: [
      "Prune deadwood, shaded interior twigs, and water sprouts for uniform sunlight.",
      "Work healthy trees first and handle suspect witches' broom trees last, bagging pruned shoots away from the block.",
      "Sanitize shears between trees to prevent sap or mite transfer.",
    ],
    watchOutVi:
      "Không cắt tỉa đại trà chung một kéo nếu trong vườn đã xuất hiện chồi bó chổi; nên đánh dấu cây và hỏi cán bộ khuyến nông địa phương.",
    watchOutEn:
      "Do not share unsanitized tools across suspect and healthy trees; tag suspect trees and confirm handling with local extension staff.",
    weatherTipHighRiskVi:
      "Trời đang nắng khô hoặc gió mạnh: chú ý xử lý sạch tàn dư cắt tỉa ngoài rìa vườn để tránh nhện lông nhung phát tán theo gió.",
    weatherTipHighRiskEn:
      "During dry windy spells, remove pruned suspect shoots promptly from orchard rows so wind does not carry mites.",
  },
  {
    order: 2,
    id: "shoot_flush",
    timingVi: "Giai đoạn dưỡng 2–3 cơi đọt",
    timingEn: "Vegetative Flushing (2–3 Flushes)",
    titleVi: "Nuôi đọt đồng loạt & soi sớm dấu hiệu chổi rồng",
    titleEn: "Synchronized Flushing & Early Broom Scouting",
    objectiveVi:
      "Giúp cây ra đọt non khỏe, lá mở to đều làm nền cho vụ hoa, đồng thời phát hiện ngay chồi co ngắn bất thường.",
    objectiveEn:
      "Build healthy mature leaves to support upcoming flowering while spotting stunted clustered shoots at the earliest flush.",
    checklistVi: [
      "Thăm đọt non định kỳ 5–7 ngày/lần ngay từ khi chồi vừa nhú.",
      "Giữ ẩm ổn định, bón phân hữu cơ kết hợp dinh dưỡng cân đối để tránh ra đọt lai rai quanh năm.",
      "Chụp ảnh lá/chồi nghi ngờ trực tiếp trong mục Sàng lọc để lưu đối chiếu theo từng mã cây.",
    ],
    checklistEn: [
      "Inspect emerging flushes every 5–7 days as young leaflets unfurl.",
      "Maintain balanced moisture and nutrition to keep flushes synchronized rather than trickling continuously.",
      "Take a screening photo of any curled cluster and log it by tree number in the Orchard Logbook.",
    ],
    watchOutVi:
      "Đọt non khỏe mở phiến phẳng dần khi chuyển xanh; đọt nghi chổi rồng có đốt ngắn, lá hẹp xoăn và tụ dày như bó chổi.",
    watchOutEn:
      "Healthy flushes flatten out as they turn green; suspect broom shoots stay stunted with narrow curled blades.",
    weatherTipHighRiskVi:
      "Thời tiết khô nóng làm nhện lông nhung sinh sản nhanh trên đọt non — tăng lịch thăm vườn 2 lần/tuần.",
    weatherTipHighRiskEn:
      "Warm dry weather accelerates gall mite buildup on tender flushes—increase scouting to twice weekly.",
  },
  {
    order: 3,
    id: "floral_induction",
    timingVi: "Lá cơi cuối đã già (Bánh tẻ)",
    timingEn: "Mature Terminal Flush Stage",
    titleVi: "Phân hóa mầm hoa & theo dõi nhú chùm hoa",
    titleEn: "Floral Induction & Panicle Emergence",
    objectiveVi:
      "Chuẩn bị cây đủ sức phân hóa mầm hoa tập trung và kiểm tra sớm hiện tượng hoa biến dạng dạng đầu lân.",
    objectiveEn:
      "Support uniform floral differentiation and inspect emerging panicles for compact 'lion-head' distortion.",
    checklistVi: [
      "Chỉ kích thích/xử lý ra hoa khi bộ lá cơi cuối đã thuần thục xanh đậm, cây không bị suy kiệt.",
      "Quan sát đầu ngù hoa vừa nhú: hoa khỏe vươn dài phân nhánh thoáng, màu vàng kem tươi.",
      "Ghi ngày nhú hoa và thời tiết vùng vào Sổ vườn để theo dõi tỷ lệ đậu trái giữa các năm.",
    ],
    checklistEn: [
      "Initiate floral management only once the final flush is fully mature dark green and vigorous.",
      "Check emerging panicles: healthy panicles elongate cleanly with well-spaced branchlets.",
      "Record panicle emergence dates and regional weather in your logbook for year-over-year comparison.",
    ],
    watchOutVi:
      "Nếu chùm hoa co cụm dày đặc không vươn dài được, hãy giữ nguyên hiện trạng một nhánh mẫu để cán bộ khuyến nông kiểm tra thực địa.",
    watchOutEn:
      "If flower panicles clump tightly without elongating, leave a marked sample or photograph it clearly for local extension staff.",
    weatherTipHighRiskVi:
      "Độ ẩm thay đổi thất thường hoặc nắng gắt kéo dài dễ làm khô hoa — chú ý giữ ẩm tầng đất mặt hợp lý.",
    weatherTipHighRiskEn:
      "Abrupt humidity swings or prolonged heat can desiccate panicles—keep surface soil moisture even.",
  },
  {
    order: 4,
    id: "fruit_set",
    timingVi: "Sau đậu trái đến nuôi trái non",
    timingEn: "Fruit Set & Enlargement",
    titleVi: "Tỉa chùm thưa hợp lý & giữ cân bằng tán",
    titleEn: "Fruit Thinning & Canopy Balance",
    objectiveVi:
      "Giúp trái lớn đều, hạn chế nứt rụng trái và giữ đủ lá quang hợp cho cây nuôi trái bền.",
    objectiveEn:
      "Promote uniform fruit sizing, reduce physiological drop/cracking, and preserve healthy foliage through harvest.",
    checklistVi: [
      "Tỉa bỏ bớt trái nhỏ, trái dị dạng trên các chùm quá sai để tập trung dinh dưỡng.",
      "Tưới giữ ẩm đều đặn, tránh để đất khô hạn lâu rồi tưới dồn dễ gây nứt vỏ quả.",
      "Theo dõi không để chồi non mọc xen kèm trên gốc bị nghi bệnh làm lây sang chùm quả non.",
    ],
    checklistEn: [
      "Thin undersized or crowded fruitlets from overly heavy clusters.",
      "Irrigate steadily so dry soil does not experience sudden water surges that split fruit skins.",
      "Watch for abnormal secondary sprouts emerging near fruiting panicles.",
    ],
    watchOutVi:
      "Tuyệt đối không tự ý pha trộn nhiều loại thuốc ngoài hướng dẫn khi cây đang mang trái non; luôn tham vấn khuyến nông nếu phát hiện sâu bệnh mới.",
    watchOutEn:
      "Never improvise multi-chemical mixes during fruit development; seek local extension advice whenever new pests appear.",
    weatherTipHighRiskVi:
      "Nhiệt độ cao ban ngày: ưu tiên tưới vào sáng sớm hoặc chiều mát để hạn chế sốc nhiệt rễ.",
    weatherTipHighRiskEn:
      "During daytime heat, water in early morning or late afternoon to avoid root temperature shock.",
  },
  {
    order: 5,
    id: "pre_harvest_sanitation",
    timingVi: "Trước thu hoạch & chuẩn bị vụ kế",
    timingEn: "Pre-Harvest & Cycle Handoff",
    titleVi: "Thu hoạch đúng độ chín & tổng kết sổ vườn",
    titleEn: "Timely Harvest & Orchard Ledger Review",
    objectiveVi:
      "Thu hoạch khi cùi đạt độ ngọt và độ giòn chuẩn từng giống, đồng thời chốt danh sách gốc cây cần xử lý ở vụ sau.",
    objectiveEn:
      "Harvest at peak cultivar sweetness and finalize which tagged trees need priority sanitation right after picking.",
    checklistVi: [
      "Đánh giá độ ngọt, độ căng vỏ quả mẫu ở nhiều phía tán trước khi thu hoạch đồng loạt.",
      "Rà lại danh sách cây đã gắn nhãn 'Cần theo dõi' hoặc 'Nghi chổi rồng' trong Sổ vườn.",
      "Chuẩn bị nguồn phân hữu cơ ủ hoai và kế hoạch cắt tỉa ngay sau khi hái xong.",
    ],
    checklistEn: [
      "Sample fruit sweetness and skin smoothness around the canopy before full harvest.",
      "Review all trees flagged 'Monitor' or 'Suspect Broom' in the Orchard Logbook.",
      "Stage composted organic inputs and sanitation tools for immediate post-harvest canopy work.",
    ],
    watchOutVi:
      "Lưu giữ nhật ký thu hoạch theo từng giống giúp so sánh năng suất và phát hiện sớm vùng gốc suy yếu qua từng vụ.",
    watchOutEn:
      "Keeping cultivar-level harvest notes makes multi-season vigor drops easy to spot early.",
    weatherTipHighRiskVi:
      "Mưa lớn hoặc ẩm cao sát ngày thu hái: ưu tiên thu vào thời điểm ráo sương để giữ vỏ quả sáng đẹp.",
    weatherTipHighRiskEn:
      "Before heavy rain, harvest during dry morning windows once dew clears to preserve clean skin appearance.",
  },
];

export interface SymptomComparisonRow {
  readonly id: string;
  readonly partVi: string;
  readonly partEn: string;
  readonly healthyVi: string;
  readonly healthyEn: string;
  readonly broomVi: string;
  readonly broomEn: string;
  readonly lookalikeVi: string;
  readonly lookalikeEn: string;
}

export const SYMPTOM_COMPARISON_ROWS: readonly SymptomComparisonRow[] = [
  {
    id: "shoot_tip",
    partVi: "Ngọn & cơi đọt non",
    partEn: "Shoot tip & new flush",
    healthyVi:
      "Lóng đọt vươn dài tự nhiên, số chồi trên mỗi đầu cành thưa gọn (1–3 đọt chính).",
    healthyEn:
      "Internodes elongate cleanly with spaced emerging shoots (1–3 primary flushes per tip).",
    broomVi:
      "Đầu cành co ngắn hẳn lại; hàng loạt chồi mảnh mọc túm dày đặc thành búi giống bó chổi.",
    broomEn:
      "Internodes shorten markedly; numerous thin shoots proliferate in a dense broom-like cluster.",
    lookalikeVi:
      "Cành mới cắt tỉa ra nhiều chồi nách bình thường nhưng lóng vẫn vươn dài và lá mở bình thường.",
    lookalikeEn:
      "Post-pruning lateral sprouting produces extra shoots, yet internodes elongate and leaves expand normally.",
  },
  {
    id: "leaf_blade",
    partVi: "Phiến & mép lá non",
    partEn: "Young leaflet blade",
    healthyVi:
      "Lá chét mở phẳng dần, đầu lá thuôn cân đối, gân chính và gân phụ nổi rõ đều đặn.",
    healthyEn:
      "Leaflets flatten smoothly with balanced oblong tips and clear, even venation.",
    broomVi:
      "Lá chét nhỏ hẹp dị dạng, xoăn cong hoặc nhăn nhúm, không mở rộng được và dễ rụng sớm.",
    broomEn:
      "Leaflets remain stunted, narrow, curled, or crinkled, failing to expand and dropping early.",
    lookalikeVi:
      "Lá non mới nhú buổi sáng hoặc thiếu nước nhẹ có thể hơi cụp mép nhưng phiến lá vẫn cân đối.",
    lookalikeEn:
      "Newly emerging flushes or mildly dry leaves may cup slightly while retaining normal blade width.",
  },
  {
    id: "leaf_color",
    partVi: "Màu sắc lá",
    partEn: "Foliage color",
    healthyVi:
      "Chuyển đều từ đồng/xanh cốm non sang xanh lục bóng khỏe khi thành lá bánh tẻ.",
    healthyEn:
      "Transitions evenly from soft bronze/lime green to deep glossy green at maturity.",
    broomVi:
      "Thường vàng xanh nhạt, loang lổ nhợt màu hoặc mất sắc xanh bình thường trên cả chùm.",
    broomEn:
      "Commonly pale yellow-green or mottled pale across the entire bunched shoot tip.",
    lookalikeVi:
      "Thiếu vi lượng (như thiếu sắt/kẽm) làm lá vàng gân xanh nhưng đọt không mọc túm dạng chổi.",
    lookalikeEn:
      "Micronutrient chlorosis yellows leaves while keeping normal internode length without broom clustering.",
  },
  {
    id: "flower_cluster",
    partVi: "Chùm hoa (nếu đang ra hoa)",
    partEn: "Flower panicle (if present)",
    healthyVi:
      "Phát hoa vươn dài phân nhánh rõ, bông hoa rời đều, tỷ lệ đậu trái ổn định.",
    healthyEn:
      "Panicles elongate cleanly with well-separated florets and steady fruit set.",
    broomVi:
      "Ngù hoa chụm tròn như 'đầu lân', nhánh hoa xoắn dày đặc, khó đậu trái hoặc trái non khô rụng.",
    broomEn:
      "Panicles compact into tangled 'lion-head' clusters, rarely setting fruit and often aborting.",
    lookalikeVi:
      "Thời tiết lạnh/khô làm chùm hoa ngắn hơn bình thường nhưng các nhánh hoa vẫn tách rời bình thường.",
    lookalikeEn:
      "Cool or dry weather can shorten panicles slightly without forming dense tangled florets.",
  },
  {
    id: "photo_check",
    partVi: "Mẹo chụp ảnh kiểm tra",
    partEn: "Photo screening tip",
    healthyVi:
      "Đặt 1 lá bánh tẻ hoặc chồi khỏe gọn trong khung hình dưới ánh sáng tự nhiên ban ngày.",
    healthyEn:
      "Frame one mature or emerging leaf clearly in natural daylight.",
    broomVi:
      "Chụp rõ cả đầu chồi bị tụ chùm và vài lá kế cận để đối chiếu kích thước bất thường.",
    broomEn:
      "Capture both the clustered tip and neighboring normal leaves for scale.",
    lookalikeVi:
      "Không chụp nguyên chùm quả, mặt đất hoặc nền rối — hệ thống sẽ xếp vào 'Không phải lá nhãn'.",
    lookalikeEn:
      "Avoid fruit-only or cluttered ground shots—the gatekeeper marks them as 'Not a longan leaf'.",
  },
];
