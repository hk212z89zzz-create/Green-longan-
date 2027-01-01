/**
 * Cross-language (VI <-> EN) conversational intent matcher, reply-language
 * override detector, and agricultural term normalizer for Nhãn Xanh.
 *
 * Pure, deterministic, offline-first, and fast (< 0.5 ms per query).
 * Runs strictly AFTER the chemical-dosage safety guardrail.
 *
 * Voice policy: Vietnamese uses "tôi – bạn" (never "bà con") and
 * "khuyến nghị / khuyến nông" (never "khuyên dùng / khuyên nghị / khuyên nông").
 */

import { stripDiacritics } from "./textUtils.ts";

export type ConversationalIntentKind =
  | "greeting"
  | "identity"
  | "capabilities"
  | "thanks"
  | "farewell"
  | "report_bug"
  | "casual_unclear";

export interface ConversationalIntentMatch {
  readonly intent: ConversationalIntentKind;
  readonly replyVi: string;
  readonly replyEn: string;
  readonly suggestOpenReport?: boolean;
}

const ENGLISH_REPLY_OVERRIDE_RE =
  /\b(tra loi bang tieng anh|noi tieng anh|viet bang tieng anh|dung tieng anh|giai thich bang tieng anh|chuyen sang tieng anh|reply in english|answer in english|respond in english|speak english|in english please|explain in english|write in english)\b/i;

const VIETNAMESE_REPLY_OVERRIDE_RE =
  /\b(tra loi bang tieng viet|noi tieng viet|viet bang tieng viet|dung tieng viet|giai thich bang tieng viet|chuyen sang tieng viet|reply in vietnamese|answer in vietnamese|respond in vietnamese|speak vietnamese|in vietnamese please|explain in vietnamese|write in vietnamese)\b/i;

/**
 * Detects if the user explicitly asked for the reply to be in English or
 * Vietnamese, overriding the active UI language for this turn.
 */
export function detectReplyLanguageOverride(
  rawQuery: string
): "vi" | "en" | null {
  const norm = stripDiacritics(rawQuery || "").replace(/\s+/g, " ").trim();
  if (!norm) return null;
  if (ENGLISH_REPLY_OVERRIDE_RE.test(norm)) return "en";
  if (VIETNAMESE_REPLY_OVERRIDE_RE.test(norm)) return "vi";
  return null;
}

/**
 * Detects agricultural/screening terms in VI (diacritics stripped), EN, or
 * 3-step codes so greetings like "hello, lá nhãn bị xoăn" are NOT hijacked
 * by small-talk replies.
 */
const DOMAIN_QUERY_GUARD_RE =
  /\b(choi rong|witches?\s*broom|dau lan|xoan la|la xoan|chum la|nhen long nhung|gall\s*mite|eriophyid|longan|la nhan|cay nhan|trai nhan|la non|young\s*leav|young\s*leaf|la banh te|mature\s*leaf|choi ngon|shoot\s*tip|new\s*shoot|chum hoa|flower\s*cluster|inflorescence|khoe manh|healthy|tia canh|cat tia|prun\w*|vai thieu|lychee|litchi|chom chom|rambutan|xuong com vang|huong chi|tieu da bo|duong phen|idor|edor|mien thiet|nhan t1|t1_[a-z]|idor_[a-z]|xcv_[a-z]|hc_[a-z]|tdb_[a-z]|thoi tiet|weather|nhiet do|do am|humid\w*|mua|rain|trong nhan|xuong giong|plant\w*|giong nhan|cultivar|variety|benh|disease|trieu chung|symptom\w*|sau benh|pest|khuyen nong|extension|ghep cay|graft\w*|cay giong|nursery|thuoc|pesticide|chemical|fungicide|insecticide|spray|phun|lieu luong|dosage|ml|gram|cc|lit|liter|phan bon|fertiliz\w*|vang la|yellow\s*leaf|dom la|leaf\s*spot|fungus|nam benh|scan|quet|chup anh|camera|photo|image|anh nay|ket qua|la nay)\b/i;

const LEADING_GREETING_PREFIX_RE =
  /^(?:xin\s+chao|chao\s+buoi\s+(?:sang|chieu|toi)|chao\s+ban|chao\s+ad|chao\s+minh|chao|alo(?:\s+alo)?|hello|hi(?:\s+there)?|hey(?:\s+there)?|good\s+(?:morning|afternoon|evening)|yo)\b[\s,!.:;-]*/i;

/**
 * Strips a leading greeting prefix when a real question follows, so mixed
 * inputs like "hello, lá nhãn bị xoăn là bệnh gì?" focus on the leaf query.
 */
export function stripLeadingGreeting(rawQuery: string): string {
  const trimmed = (rawQuery || "").trim();
  if (!trimmed) return "";
  const norm = stripDiacritics(trimmed);
  if (!LEADING_GREETING_PREFIX_RE.test(norm)) return trimmed;

  // Match prefix on original string via Unicode-friendly pattern so diacritics remain intact
  const originalPrefix =
    /^(?:xin\s+chào|xin\s+chao|chào\s+buổi\s+(?:sáng|chiều|tối)|chao\s+buoi\s+(?:sang|chieu|toi)|chào\s+bạn|chao\s+ban|chào\s+ad|chao\s+ad|chào|chao|alo(?:\s+alo)?|hello|hi(?:\s+there)?|hey(?:\s+there)?|good\s+(?:morning|afternoon|evening)|yo)\b[\s,!.:;-]*/i;
  const stripped = trimmed.replace(originalPrefix, "").trim();
  return stripped.length >= 3 ? stripped : trimmed;
}

/**
 * Cross-language agricultural synonym pairs appended internally for retrieval
 * only (never alters the text shown to the user).
 */
const CROSS_LANG_TERM_PAIRS: ReadonlyArray<{
  readonly test: RegExp;
  readonly addViOrEn: string;
}> = [
  { test: /\bwitches?\s*broom\b|\bbroom\s*disease\b/i, addViOrEn: "choi rong" },
  { test: /\bchoi\s*rong\b|\bdau\s*lan\b/i, addViOrEn: "witches broom" },
  { test: /\bgall\s*mites?\b|\beriophyid\b|\bmites?\b/i, addViOrEn: "nhen long nhung" },
  { test: /\bnhen\s*long\s*nhung\b/i, addViOrEn: "gall mite eriophyid" },
  { test: /\byoung\s*leaves?\b|\byoung\s*leaf\b|\bnew\s*flush\b/i, addViOrEn: "la non dot non" },
  { test: /\bla\s*non\b|\bdot\s*non\b/i, addViOrEn: "young leaf flush" },
  { test: /\bmature\s*leaves?\b|\bmature\s*leaf\b/i, addViOrEn: "la banh te" },
  { test: /\bshoot\s*tips?\b|\bnew\s*shoots?\b|\btwig\b/i, addViOrEn: "choi ngon" },
  { test: /\bchoi\s*ngon\b/i, addViOrEn: "shoot tip" },
  { test: /\bflower\s*clusters?\b|\binflorescence\b|\bblossom\b/i, addViOrEn: "chum hoa" },
  { test: /\bchum\s*hoa\b/i, addViOrEn: "flower cluster" },
  { test: /\bhealthy\b|\bnormal\s*leaf\b/i, addViOrEn: "khoe manh" },
  { test: /\bkhoe\s*manh\b|\bbinh\s*thuong\b/i, addViOrEn: "healthy" },
  { test: /\bcurl(?:ed|ing|s)?\b|\btwist(?:ed)?\b|\bcluster(?:ed)?\b/i, addViOrEn: "xoan la moc chum" },
  { test: /\bxoan\s*la\b|\bmoc\s*chum\b/i, addViOrEn: "curled leaf clustered" },
  { test: /\bprun(?:e|ed|ing)\b|\btrim(?:ming)?\b|\bcut\s*branch\b/i, addViOrEn: "cat tia canh" },
  { test: /\bcat\s*tia\b|\btia\s*canh\b/i, addViOrEn: "prune pruning" },
  { test: /\blychee\b|\blitchi\b/i, addViOrEn: "vai thieu khong phai la nhan" },
  { test: /\brambutan\b/i, addViOrEn: "chom chom khong phai la nhan" },
  { test: /\blongan\b/i, addViOrEn: "nhan" },
  { test: /\bnhan\b/i, addViOrEn: "longan" },
  { test: /\bvariety\b|\bcultivar\b/i, addViOrEn: "giong nhan" },
  { test: /\bdisease\b|\binfect(?:ed|ion)\b/i, addViOrEn: "benh" },
  { test: /\bsymptoms?\b|\bsigns?\b/i, addViOrEn: "trieu chung dau hieu" },
  { test: /\bgraft(?:ed|ing)?\b|\bnursery\b|\bpropagation\b/i, addViOrEn: "ghep cay cay giong" },
  { test: /\bweather\b|\btemperature\b|\bforecast\b/i, addViOrEn: "thoi tiet nhiet do" },
  { test: /\bhumidity\b|\bhumid\b|\bmoisture\b/i, addViOrEn: "do am" },
  { test: /\brain(?:ing|y|fall)?\b/i, addViOrEn: "mua" },
  { test: /\byellow(?:ing)?\s*leaves?\b|\byellowing\b/i, addViOrEn: "vang la" },
  { test: /\bextension\s*officer\b|\bagronomist\b/i, addViOrEn: "khuyen nong" },
  { test: /\bplant(?:ing)?\b|\btransplant(?:ing)?\b/i, addViOrEn: "trong nhan xuong giong" },
  { test: /\bcanopy\b|\bsunlight\b|\bspacing\b/i, addViOrEn: "tan cay thoang sang" },
  { test: /\bspread(?:ing)?\b|\bcontagious\b|\btransmit\w*\b/i, addViOrEn: "lay lan" },
  { test: /\blay\s*lan\b/i, addViOrEn: "spread transmit" },
];

/**
 * Produces an augmented search string containing cross-language VI <-> EN
 * agricultural synonyms so mixed queries retrieve accurately offline.
 */
export function normalizeCrossLanguageTerms(rawQuery: string): string {
  const cleaned = stripLeadingGreeting(rawQuery || "").trim();
  if (!cleaned) return "";
  const norm = stripDiacritics(cleaned);
  const additions: string[] = [];
  for (const pair of CROSS_LANG_TERM_PAIRS) {
    if (pair.test.test(norm)) {
      additions.push(pair.addViOrEn);
    }
  }
  return additions.length > 0 ? `${cleaned} ${additions.join(" ")}` : cleaned;
}

const REPORT_BUG_RE =
  /\b(bao loi|gap loi|co loi|bi loi|loi app|loi web|sai ket qua|tra loi sai|quet sai|nhan dien sai|phan hoi|gop y|danh gia app|danh gia ung dung|danh gia web|report(?: a)? bug|report(?: an)? error|bug report|found a bug|app is broken|wrong result|send feedback|give feedback|feedback|rate(?: this)? app|leave a rating)\b/i;

const IDENTITY_RE =
  /\b(ban la ai|ban ten gi|ten ban la gi|ten gi|may la ai|em la ai|cau la ai|ai tao ra ban|ai lam ra ban|ai lam ra app|ban la bot|ban la ai vay|ban la gi|who are you|what are you|what is your name|whats your name|your name|who made you|who built you|are you a bot|are you human|introduce yourself)\b/i;

const CAPABILITIES_RE =
  /\b(ban lam duoc gi|lam duoc gi|co the giup gi|giup duoc gi|giup gi|huong dan dung|huong dan su dung|cach dung|cach su dung|dung nhu the nao|chuc nang|tinh nang|co gi hay|what can you do|how do you work|how can you help|help me|need help|what features|how to use|^help$)\b/i;

const THANKS_RE =
  /\b(cam on|cam on ban|cam on nhieu|tks|thx|thank you|thanks(?: a lot| so much)?|thank u|app hay|hay qua|tuyet voi|tot qua|awesome|great job|well done|appreciate it)\b/i;

const FAREWELL_RE =
  /\b(tam biet|hen gap lai|chao tam biet|di day|ngu ngon|goodbye|good bye|bye(?: bye)?|see you(?: soon| later)?|take care|good night)\b/i;

const GREETING_RE =
  /^(?:xin\s+chao|chao\s+ban|chao\s+buoi\s+(?:sang|chieu|toi)|chao\s+ad|chao\s+ca\s+nha|chao|alo(?:\s+alo)?|hello(?:\s+there|\s+everyone|\s+friend)?|hi(?:\s+there|\s+all)?|hey(?:\s+there)?|good\s+(?:morning|afternoon|evening)|hola|sup|yo)(?:\s+(?:ban|nha|nhe|oi|a|ad|nhan xanh|bot|ai))?[!?.~]*$/i;

const CASUAL_SMALLTALK_RE =
  /^(?:gi\s+gi\s+do|gi\s+vay|gi\s+the|gi\s+day|gi\s+a|co\s+gi\s+khong|co\s+gi\s+moi|noi\s+gi\s+di|choi\s+khong|ban\s+khoe\s+khong|khoe\s+khong|khoe\s+chu|sao\s+roi|the\s+nao|on\s+khong|ha|o|u|uh|uhm|um|hmm?|ok|oke|okay|oki|nice|cool|good|great|fine|wow|hehe|hihi|haha|lol|how\s+are\s+you|how\s+r\s+u|how\s+is\s+it\s+going|whats?\s+up|what\s+is\s+up|anything\s+new|test(?:ing)?|[?.!…~]+)$/i;

/**
 * Matches everyday conversational intents across Vietnamese (with/without
 * diacritics), English, and mixed VI-EN inputs.
 */
export function detectConversationalIntent(
  rawQuery: string
): ConversationalIntentMatch | null {
  const trimmed = (rawQuery || "").trim();
  if (!trimmed) return null;

  const norm = stripDiacritics(trimmed)
    .replace(/[,;:!?"'()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const normNoEndPunct = norm.replace(/[.…~]+$/g, "").trim();

  // 1. Explicit bug report / feedback / rating request always takes priority
  if (REPORT_BUG_RE.test(normNoEndPunct)) {
    return {
      intent: "report_bug",
      suggestOpenReport: true,
      replyVi:
        "Cảm ơn bạn! Đã mở hộp **Báo lỗi & đánh giá** để bạn gửi ý kiến (không cần nhập thông tin cá nhân).",
      replyEn:
        "Thank you! The **Report & Rate** form is open for your feedback (no personal info needed).",
    };
  }

  // 2. Do NOT hijack queries that contain actual longan / disease / care topics
  if (DOMAIN_QUERY_GUARD_RE.test(normNoEndPunct)) {
    return null;
  }

  // 3. Identity ("bạn là ai", "who are you")
  if (IDENTITY_RE.test(normNoEndPunct)) {
    return {
      intent: "identity",
      replyVi:
        "Tôi là **Nhãn Xanh**, trợ lý sàng lọc sớm bệnh chổi rồng trên cây nhãn. Hãy liên hệ cán bộ **khuyến nông** khi nghi bệnh; ứng dụng không kê liều thuốc hóa học.",
      replyEn:
        "I am **Nhãn Xanh**, assisting with early longan witches' broom screening. Please consult an extension officer for suspected disease; no chemical prescriptions.",
    };
  }

  // 4. Capabilities / help ("bạn làm được gì", "what can you do")
  if (CAPABILITIES_RE.test(normNoEndPunct)) {
    return {
      intent: "capabilities",
      replyVi:
        "Bạn có thể gửi ảnh lá để sàng lọc sớm chổi rồng hoặc đặt câu hỏi về cây nhãn.",
      replyEn:
        "You can send leaf photos for screening or ask questions about longan cultivation.",
    };
  }

  // 5. Thanks ("cảm ơn", "thanks")
  if (THANKS_RE.test(normNoEndPunct)) {
    return {
      intent: "thanks",
      replyVi:
        "Rất sẵn lòng hỗ trợ bạn.",
      replyEn:
        "Glad to help.",
    };
  }

  // 6. Farewell ("tạm biệt", "bye")
  if (FAREWELL_RE.test(normNoEndPunct)) {
    return {
      intent: "farewell",
      replyVi:
        "Tạm biệt bạn.",
      replyEn:
        "Goodbye.",
    };
  }

  // 7. Pure greetings ("xin chào", "hello", "hi", "alo")
  if (GREETING_RE.test(normNoEndPunct)) {
    return {
      intent: "greeting",
      replyVi:
        "Chào bạn, bạn cần giúp gì?",
      replyEn:
        "Hello! How can I help?",
    };
  }

  // 8. Casual / unclear short messages ("gi gì đó", "gì vậy", "ok", "how are you")
  if (CASUAL_SMALLTALK_RE.test(normNoEndPunct)) {
    if (/\b(khoe|how are you|how r u|how is it going|whats? up|what is up)\b/.test(normNoEndPunct)) {
      return {
        intent: "casual_unclear",
        replyVi:
          "Tôi hoạt động bình thường, bạn cần hỏi gì về cây nhãn?",
        replyEn:
          "I am running smoothly. What would you like to ask about longan trees?",
      };
    }
    return {
      intent: "casual_unclear",
      replyVi:
        "Bạn hãy gửi ảnh lá hoặc đặt câu hỏi về cây nhãn nhé.",
      replyEn:
        "Please send a leaf photo or ask a question about longan trees.",
    };
  }

  return null;
}