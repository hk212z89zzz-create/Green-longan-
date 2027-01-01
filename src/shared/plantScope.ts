/**
 * Classifies whether a user query belongs to Nhãn Xanh's built-in Longan
 * (Dimocarpus longan) scope, concerns another plant/crop ("external_plant")
 * that can be looked up from external botanical/web sources, or is completely
 * unrelated to plants/agriculture ("non_plant_offtopic").
 *
 * Pure TypeScript, zero network calls.
 */

import { stripDiacritics } from "./textUtils.ts";

export type PlantTopicKind =
  | "longan"
  | "external_plant"
  | "non_plant_offtopic";

export interface PlantTopicClassification {
  readonly kind: PlantTopicKind;
  readonly matchedPlantLabelVi: string | null;
  readonly matchedPlantLabelEn: string | null;
  readonly wikiSearchHintVi: string | null;
  readonly wikiSearchHintEn: string | null;
  readonly mentionsLonganComparison: boolean;
}

interface ExternalPlantEntry {
  readonly patterns: readonly RegExp[];
  readonly labelVi: string;
  readonly labelEn: string;
  readonly wikiVi: string;
  readonly wikiEn: string;
}

const EXPLICIT_LONGAN_RE =
  /(?:^|[^a-z0-9])(cay nhan|la nhan|trai nhan|qua nhan|choi rong|longan|dimocarpus|tieu da bo|xuong com vang|huong chi|idor|edor|duong phen|thanh nhan|mien thiet|cui van|sieu ngot|nhen long nhung|nhan t1|nhan t2|nhan t6|t1_cr|t6_cr|idor_cr)(?:$|[^a-z0-9])/;

const SHORT_LONGAN_WORD_RE = /(?:^|[^a-z0-9])nhan(?:$|[^a-z0-9])/;
const NON_FRUIT_NHAN_RE =
  /\b(nhan tin|nhan hang|nhan xet|nhan dinh|nhan thay|nhan thuc|nhan biet|nhan dang|nhan su|nhan vien|nhan tao|nhan hieu|nhan mac|nhan dan|cong nhan|ca nhan|benh nhan|nguyen nhan|ngan nhan|tac nhan|nhan tien|nhan dip)\b/;

function hasExplicitLonganSignal(norm: string): boolean {
  if (EXPLICIT_LONGAN_RE.test(norm)) return true;
  if (!SHORT_LONGAN_WORD_RE.test(norm)) return false;
  // Disambiguate Vietnamese homonym "nhận / nhân / nhãn" when stripped of diacritics
  const strippedCommonNonTree = norm.replace(NON_FRUIT_NHAN_RE, " ");
  return SHORT_LONGAN_WORD_RE.test(strippedCommonNonTree);
}

const GENERIC_EXTERNAL_PLANT_RE =
  /\b(cay khac|cay trong khac|ngoai cay nhan|ngoai le cay nhan|khong phai cay nhan|cay an trai|cay an qua|cay cong nghiep|cay canh|cay kieng|cay thuoc|other plant|other tree|other crop|another plant|another tree|outside longan|fruit tree|ornamental plant|houseplant|bonsai)\b/;

const EXTERNAL_PLANT_ENTRIES: readonly ExternalPlantEntry[] = [
  {
    patterns: [/\b(vai thieu|cay vai|trai vai|qua vai|vai u hong|lychee|litchi)\b/],
    labelVi: "Cây vải",
    labelEn: "Lychee",
    wikiVi: "Cây vải",
    wikiEn: "Lychee",
  },
  {
    patterns: [/\b(cay xoai|trai xoai|qua xoai|xoai cat|xoai dai loan|mango)\b/],
    labelVi: "Cây xoài",
    labelEn: "Mango",
    wikiVi: "Xoài",
    wikiEn: "Mango",
  },
  {
    patterns: [/\b(sau rieng|cay sau rieng|durian)\b/],
    labelVi: "Cây sầu riêng",
    labelEn: "Durian",
    wikiVi: "Sầu riêng",
    wikiEn: "Durian",
  },
  {
    patterns: [/\b(chom chom|cay chom chom|rambutan)\b/],
    labelVi: "Cây chôm chôm",
    labelEn: "Rambutan",
    wikiVi: "Chôm chôm",
    wikiEn: "Rambutan",
  },
  {
    patterns: [/\b(cay mit|trai mit|qua mit|mit thai|mit to nu|jackfruit)\b/],
    labelVi: "Cây mít",
    labelEn: "Jackfruit",
    wikiVi: "Mít",
    wikiEn: "Jackfruit",
  },
  {
    patterns: [/\b(cay buoi|trai buoi|qua buoi|buoi da xanh|buoi dien|buoi nam roi|pomelo)\b/],
    labelVi: "Cây bưởi",
    labelEn: "Pomelo",
    wikiVi: "Bưởi",
    wikiEn: "Pomelo",
  },
  {
    patterns: [/\b(cay cam|cam sanh|cam vinh|cam xoan|orange tree|citrus)\b/],
    labelVi: "Cây cam / cây có múi",
    labelEn: "Citrus / Orange",
    wikiVi: "Cam",
    wikiEn: "Citrus",
  },
  {
    patterns: [/\b(cay chanh|chanh day|chanh leo|chanh khong hat|lemon tree|lime tree|passion fruit)\b/],
    labelVi: "Cây chanh / chanh dây",
    labelEn: "Lemon / Passion fruit",
    wikiVi: "Chanh",
    wikiEn: "Lemon",
  },
  {
    patterns: [/\b(cay quyt|quyt duong|quyt hong|mandarin tree|tangerine)\b/],
    labelVi: "Cây quýt",
    labelEn: "Mandarin",
    wikiVi: "Quýt",
    wikiEn: "Mandarin orange",
  },
  {
    patterns: [/\b(cay bo|trai bo|qua bo|bo booth|bo sap|avocado)\b/],
    labelVi: "Cây bơ",
    labelEn: "Avocado",
    wikiVi: "Cây bơ",
    wikiEn: "Avocado",
  },
  {
    patterns: [/\b(cay oi|trai oi|qua oi|oi le|oi nu hoang|guava)\b/],
    labelVi: "Cây ổi",
    labelEn: "Guava",
    wikiVi: "Ổi",
    wikiEn: "Guava",
  },
  {
    patterns: [/\b(cay man|man hau|man an phuoc|plum tree|wax apple)\b/],
    labelVi: "Cây mận",
    labelEn: "Plum / Wax apple",
    wikiVi: "Mận",
    wikiEn: "Plum",
  },
  {
    patterns: [/\b(thanh long|cay thanh long|dragon fruit)\b/],
    labelVi: "Cây thanh long",
    labelEn: "Dragon fruit",
    wikiVi: "Thanh long",
    wikiEn: "Pitaya",
  },
  {
    patterns: [/\b(mang cau|mang cau xiem|cay na|trai na|soursop|sugar apple)\b/],
    labelVi: "Cây mãng cầu / na",
    labelEn: "Soursop / Sugar apple",
    wikiVi: "Mãng cầu xiêm",
    wikiEn: "Soursop",
  },
  {
    patterns: [/\b(vu sua|cay vu sua|star apple|sapoche|hong xiem|sapodilla)\b/],
    labelVi: "Cây vú sữa / sapôchê",
    labelEn: "Star apple / Sapodilla",
    wikiVi: "Vú sữa",
    wikiEn: "Chrysophyllum cainito",
  },
  {
    patterns: [/\b(cay dua|dua xiem|coconut tree|coconut palm)\b/],
    labelVi: "Cây dừa",
    labelEn: "Coconut",
    wikiVi: "Dừa",
    wikiEn: "Coconut",
  },
  {
    patterns: [/\b(cay chuoi|buong chuoi|chuoi tieu|banana tree|banana plant)\b/],
    labelVi: "Cây chuối",
    labelEn: "Banana",
    wikiVi: "Chuối",
    wikiEn: "Banana",
  },
  {
    patterns: [/\b(du du|cay du du|papaya)\b/],
    labelVi: "Cây đu đủ",
    labelEn: "Papaya",
    wikiVi: "Đu đủ",
    wikiEn: "Papaya",
  },
  {
    patterns: [/\b(cay ca phe|ca phe|coffee plant|coffee tree)\b/],
    labelVi: "Cây cà phê",
    labelEn: "Coffee",
    wikiVi: "Cây cà phê",
    wikiEn: "Coffea",
  },
  {
    patterns: [/\b(cay tieu|ho tieu|hat tieu|black pepper)\b/],
    labelVi: "Cây hồ tiêu",
    labelEn: "Black pepper",
    wikiVi: "Hồ tiêu",
    wikiEn: "Black pepper",
  },
  {
    patterns: [/\b(cay dieu|hat dieu|cashew)\b/],
    labelVi: "Cây điều",
    labelEn: "Cashew",
    wikiVi: "Cây điều",
    wikiEn: "Cashew",
  },
  {
    patterns: [/\b(cao su|cay cao su|rubber tree)\b/],
    labelVi: "Cây cao su",
    labelEn: "Rubber tree",
    wikiVi: "Cây cao su",
    wikiEn: "Hevea brasiliensis",
  },
  {
    patterns: [/\b(cay che|doi che|tea plant|camellia sinensis)\b/],
    labelVi: "Cây chè",
    labelEn: "Tea plant",
    wikiVi: "Cây chè",
    wikiEn: "Camellia sinensis",
  },
  {
    patterns: [/\b(cay lua|ruong lua|lua nuoc|rice crop|paddy)\b/],
    labelVi: "Cây lúa",
    labelEn: "Rice crop",
    wikiVi: "Lúa",
    wikiEn: "Rice",
  },
  {
    patterns: [/\b(cay ngo|cay bap|maize|corn crop)\b/],
    labelVi: "Cây ngô / bắp",
    labelEn: "Maize / Corn",
    wikiVi: "Ngô",
    wikiEn: "Maize",
  },
  {
    patterns: [/\b(ca chua|cay ca chua|tomato)\b/],
    labelVi: "Cây cà chua",
    labelEn: "Tomato",
    wikiVi: "Cà chua",
    wikiEn: "Tomato",
  },
  {
    patterns: [/\b(dua hau|dua luoi|dua leo|watermelon|melon|cucumber)\b/],
    labelVi: "Cây họ bầu bí / dưa",
    labelEn: "Melon / Cucumber",
    wikiVi: "Dưa hấu",
    wikiEn: "Watermelon",
  },
  {
    patterns: [/\b(dau tay|strawberry)\b/],
    labelVi: "Cây dâu tây",
    labelEn: "Strawberry",
    wikiVi: "Dâu tây",
    wikiEn: "Strawberry",
  },
  {
    patterns: [/\b(cay nho|vuon nho|grapevine|grape)\b/],
    labelVi: "Cây nho",
    labelEn: "Grapevine",
    wikiVi: "Nho",
    wikiEn: "Grape",
  },
  {
    patterns: [/\b(cay tao|tao ta|apple tree)\b/],
    labelVi: "Cây táo",
    labelEn: "Apple / Jujube",
    wikiVi: "Táo ta",
    wikiEn: "Apple",
  },
  {
    patterns: [/\b(hoa hong|cay hoa hong|rose bush|rose plant)\b/],
    labelVi: "Hoa hồng",
    labelEn: "Rose",
    wikiVi: "Hoa hồng",
    wikiEn: "Rose",
  },
  {
    patterns: [/\b(hoa lan|phong lan|lan ho diep|orchid)\b/],
    labelVi: "Hoa lan",
    labelEn: "Orchid",
    wikiVi: "Phong lan",
    wikiEn: "Orchid",
  },
  {
    patterns: [/\b(mai vang|hoa mai|cay mai|ochna)\b/],
    labelVi: "Cây mai vàng",
    labelEn: "Yellow apricot blossom",
    wikiVi: "Mai vàng",
    wikiEn: "Ochna integerrima",
  },
  {
    patterns: [/\b(hoa giay|bong giay|bougainvillea|hoa cuc|chrysanthemum|xuong rong|sen da|cactus|succulent)\b/],
    labelVi: "Cây hoa / cây cảnh",
    labelEn: "Ornamental plant",
    wikiVi: "Cây cảnh",
    wikiEn: "Ornamental plant",
  },
  {
    patterns: [/\b(rau muong|rau cai|rau sach|rau an la|xa lach|vegetable garden|leafy green)\b/],
    labelVi: "Rau màu",
    labelEn: "Vegetables",
    wikiVi: "Rau",
    wikiEn: "Vegetable",
  },
  {
    patterns: [/\b(cay ot|trai ot|chili plant|pepper plant|cay sa|cay gung|cay nghe|cay dinh lang)\b/],
    labelVi: "Cây gia vị / dược liệu",
    labelEn: "Herb / Spice plant",
    wikiVi: "Cây gia vị",
    wikiEn: "Herb",
  },
  {
    patterns: [/\b(cay keo|bach dan|cay thong|cay phuong|cay bang|eucalyptus|pine tree|acacia)\b/],
    labelVi: "Cây lâm nghiệp / bóng mát",
    labelEn: "Shade / Forestry tree",
    wikiVi: "Cây xanh",
    wikiEn: "Tree",
  },
];

const GENERAL_PLANT_SIGNAL_RE =
  /\b(cay|la|dot|choi|canh|re|hoa|trai|qua|vuon|giong|sau|nhen|rep|nam benh|than thu|vang la|thoi re|suong mai|bon phan|phan bon|tuoi nuoc|tuoi|cat tia|chiet|ghep|giam canh|tree|plant|crop|leaf|leaves|shoot|root|soil|fungus|blight|aphid|orchard|garden|prun|cultiv|water|fertiliz)\b/;

const EXTERNAL_FOLLOWUP_RE =
  /\b(vay|the thi|vay thi|no|cay do|loai nay|co nen|lam sao|xu ly|cham soc|tuoi|bon|how|should i|what about|water|prune|care)\b/;

export function classifyPlantTopic(
  rawQuery: string,
  historyTexts: readonly string[] = []
): PlantTopicClassification {
  const norm = stripDiacritics(rawQuery || "").replace(/\s+/g, " ").trim();
  if (!norm) {
    return {
      kind: "non_plant_offtopic",
      matchedPlantLabelVi: null,
      matchedPlantLabelEn: null,
      wikiSearchHintVi: null,
      wikiSearchHintEn: null,
      mentionsLonganComparison: false,
    };
  }

  const hasLongan = hasExplicitLonganSignal(norm);
  let matchedExternal: ExternalPlantEntry | null = null;
  for (const entry of EXTERNAL_PLANT_ENTRIES) {
    if (entry.patterns.some((re) => re.test(norm))) {
      matchedExternal = entry;
      break;
    }
  }
  const hasGenericExternal = GENERIC_EXTERNAL_PLANT_RE.test(norm);

  // Another plant/crop was named explicitly (even when compared with longan) -> external lookup helpful
  if (matchedExternal || hasGenericExternal) {
    return {
      kind: "external_plant",
      matchedPlantLabelVi: matchedExternal?.labelVi ?? "Cây trồng khác",
      matchedPlantLabelEn: matchedExternal?.labelEn ?? "Other plant / crop",
      wikiSearchHintVi: matchedExternal?.wikiVi ?? null,
      wikiSearchHintEn: matchedExternal?.wikiEn ?? null,
      mentionsLonganComparison: hasLongan,
    };
  }

  // Longan or generic unlabeled orchard question inside a longan app -> longan core scope
  if (hasLongan) {
    return {
      kind: "longan",
      matchedPlantLabelVi: null,
      matchedPlantLabelEn: null,
      wikiSearchHintVi: null,
      wikiSearchHintEn: null,
      mentionsLonganComparison: false,
    };
  }

  // Check if recent history established an external plant follow-up
  const historyRecent = historyTexts
    .slice(-4)
    .map((t) => stripDiacritics(t))
    .join(" ");
  if (historyRecent) {
    for (const entry of EXTERNAL_PLANT_ENTRIES) {
      if (
        entry.patterns.some((re) => re.test(historyRecent)) &&
        (GENERAL_PLANT_SIGNAL_RE.test(norm) || EXTERNAL_FOLLOWUP_RE.test(norm))
      ) {
        return {
          kind: "external_plant",
          matchedPlantLabelVi: entry.labelVi,
          matchedPlantLabelEn: entry.labelEn,
          wikiSearchHintVi: entry.wikiVi,
          wikiSearchHintEn: entry.wikiEn,
          mentionsLonganComparison: false,
        };
      }
    }
  }

  if (GENERAL_PLANT_SIGNAL_RE.test(norm)) {
    return {
      kind: "longan",
      matchedPlantLabelVi: null,
      matchedPlantLabelEn: null,
      wikiSearchHintVi: null,
      wikiSearchHintEn: null,
      mentionsLonganComparison: false,
    };
  }

  return {
    kind: "non_plant_offtopic",
    matchedPlantLabelVi: null,
    matchedPlantLabelEn: null,
    wikiSearchHintVi: null,
    wikiSearchHintEn: null,
    mentionsLonganComparison: false,
  };
}

/**
 * Extracts concise Wikipedia/search terms from a user question about a non-longan plant.
 */
export function buildExternalPlantSearchTerms(
  rawQuery: string,
  lang: "vi" | "en",
  classification?: PlantTopicClassification
): string[] {
  const cls = classification ?? classifyPlantTopic(rawQuery);
  const terms: string[] = [];
  const hint = lang === "en" ? cls.wikiSearchHintEn : cls.wikiSearchHintVi;
  const fallbackHint = lang === "en" ? cls.wikiSearchHintVi : cls.wikiSearchHintEn;

  const cleaned = (rawQuery || "")
    .replace(/[?!.,;:()[\]{}"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Extract concise phrase by trimming common Vietnamese/English conversational wrappers
  const strippedPhrase = cleaned
    .replace(
      /^(?:cho tôi hỏi|cho mình hỏi|hãy giải thích|giải thích|tìm hiểu|cho biết|nói về|hỏi về|cách|làm sao để|tại sao|vì sao|what is|how to|how do i|tell me about|explain)\s+/i,
      ""
    )
    .replace(
      /\s+(?:là gì|như thế nào|ra sao|thế nào|với|giúp tôi|nhé|nha|ạ|được không|không|please)\s*$/i,
      ""
    )
    .trim();

  if (hint) {
    terms.push(hint);
  }
  if (strippedPhrase.length >= 2 && strippedPhrase.length <= 70) {
    terms.push(strippedPhrase);
  }
  if (fallbackHint && !terms.includes(fallbackHint)) {
    terms.push(fallbackHint);
  }
  return Array.from(new Set(terms)).slice(0, 3);
}