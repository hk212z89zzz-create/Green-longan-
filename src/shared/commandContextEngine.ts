/**
 * Algorithmic Command-Context Understanding & Mini-Agent Planner (VI | EN).
 *
 * Moves beyond single-phrase keyword matching by analyzing:
 * 1. Clause segmentation along natural VI/EN connectors ("rồi", "sau đó", "then", ",").
 * 2. Weighted feature scoring: Imperative Command score vs. Analytical Question dampeners.
 * 3. Session anaphora & state resolution ("chụp lại", "mở lại", "đổi lại ngôn ngữ", "về offline").
 * 4. Multi-step safe action planning + residual Q&A query extraction so a user can
 *    combine UI commands and agricultural questions in a single message.
 *
 * Security: Every planned step MUST still pass validateWebCommand() (strict allowlist).
 * Pure TypeScript, zero LLM calls, < 0.5 ms per message.
 */

import type { ScanResult } from "./longan.ts";
import { stripDiacritics } from "./textUtils.ts";
import {
  detectLocalWebCommand,
  formatWebCommandNotice,
  validateWebCommand,
  type WebCommand,
} from "./webCommands.ts";

export interface CommandSessionContext {
  readonly currentLanguage: "vi" | "en";
  readonly lastScan?: ScanResult | null;
  readonly lastExecutedCommand?: WebCommand | null;
  readonly recentUserTexts?: readonly string[];
}

export interface CommandClauseAnalysis {
  readonly rawClause: string;
  readonly normalizedClause: string;
  readonly command: WebCommand | null;
  readonly imperativeScore: number;
  readonly analyticalPenalty: number;
  readonly resolutionReason:
    | "explicit"
    | "anaphoric_scan_retake"
    | "anaphoric_repeat_last"
    | "anaphoric_flip_language"
    | "none";
}

export interface ContextualCommandPlan {
  readonly commands: readonly WebCommand[];
  readonly primaryCommand: WebCommand | null;
  readonly residualQuery: string;
  readonly effectiveLanguage: "vi" | "en";
  readonly commandNotices: readonly string[];
  readonly contextSummaryVi: string;
  readonly contextSummaryEn: string;
  readonly clauseAnalyses: readonly CommandClauseAnalysis[];
}

const MAX_PLANNED_STEPS = 3;

const MULTI_CONNECTORS: readonly (readonly string[])[] = [
  ["roi", "sau", "do"],
  ["sau", "do", "thi"],
  ["sau", "do"],
  ["ke", "tiep"],
  ["xong", "roi"],
  ["va", "hay"],
  ["and", "then"],
  ["after", "that"],
  ["roi"],
  ["then"],
];

const EDGE_STRIP_CONNECTORS: readonly (readonly string[])[] = [
  ...MULTI_CONNECTORS,
  ["va"],
  ["hay"],
  ["and"],
];

const IMPERATIVE_LEAD_RE =
  /^(?:hay|vui long|lam on|giup toi|giup minh|gium|thu|mo|bat|chon|tai|doi|chuyen|xoa|don|chup|quet|soi|quay|please|can you|could you|open|turn on|switch|change|pick|upload|clear|take|scan|retake|reopen)\b/;

const POLITENESS_TAIL_RE =
  /\b(giup toi|giup minh|gium toi|gium minh|nhe|nha|di|voi|please|for me|right now|now)\b/;

const ANALYTICAL_QUESTION_RE =
  /\b(tai sao|vi sao|lam sao de|nhu the nao|khac gi|la gi|bao nhieu|co phai|co nen|co duoc khong|ngon khong|co chiu|co bi|why|what is|how does|how do|difference between|compare|should i)\b/;

const RETAKE_SCAN_RE =
  /\b(chup lai|quet lai|soi lai|kiem tra lai bang anh|kiem tra lai anh|retake(?: photo)?|scan again|recheck(?: with)? photo|shoot again)\b/;

const REOPEN_LAST_RE =
  /^(?:mo lai|bat lai|lam lai|quay lai muc do|quay lai|open again|reopen|do that again|repeat last)\b/;

const FLIP_LANG_RE =
  /\b(doi lai ngon ngu|chuyen lai ngon ngu|quay ve ngon ngu cu|doi ngon ngu khac|doi tieng khac|switch language back|flip language|toggle language|change language back)\b/;

const OFFLINE_MODE_RE =
  /\b(tat ai ngoai|ve che do offline|ve offline|dung du lieu tren may|che do tren may|turn off cloud|go offline|offline mode|use offline)\b/;

const REPORT_ACTION_RE =
  /\b(mo bao loi|gui bao loi|mo phan hoi|mo gop y|open report|open feedback|send feedback)\b/;

function matchConnectorAt(
  normWords: readonly string[],
  index: number,
  patterns: readonly (readonly string[])[]
): number {
  for (const pat of patterns) {
    if (index + pat.length > normWords.length) continue;
    let allMatch = true;
    for (let j = 0; j < pat.length; j += 1) {
      if (normWords[index + j] !== pat[j]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return pat.length;
  }
  return 0;
}

function cleanResidualConnector(text: string): string {
  const words = text
    .replace(/^[,;:\-\s]+|[,;:\-\s]+$/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 0);
  let start = 0;
  let end = words.length;
  while (start < end) {
    const normSlice = words.slice(start, end).map((w) => stripDiacritics(w));
    const leadLen = matchConnectorAt(normSlice, 0, EDGE_STRIP_CONNECTORS);
    if (leadLen > 0) {
      start += leadLen;
    } else {
      break;
    }
  }
  while (end > start) {
    const normSlice = words.slice(start, end).map((w) => stripDiacritics(w));
    let matchedTail = 0;
    for (const pat of EDGE_STRIP_CONNECTORS) {
      if (pat.length <= normSlice.length) {
        const offset = normSlice.length - pat.length;
        if (pat.every((p, idx) => normSlice[offset + idx] === p)) {
          matchedTail = pat.length;
          break;
        }
      }
    }
    if (matchedTail > 0) {
      end -= matchedTail;
    } else {
      break;
    }
  }
  return words.slice(start, end).join(" ").trim();
}

export function segmentCommandClauses(rawText: string): string[] {
  const trimmed = (rawText || "").trim();
  if (!trimmed) return [];
  // Keep 3-step codes intact (e.g. "T1_CR_CH")
  if (/^[A-Za-z0-9_-]{4,24}$/.test(trimmed)) return [trimmed];

  const punctChunks = trimmed
    .split(/\s*[,;]+\s*/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const rawParts: string[] = [];
  for (const chunk of punctChunks) {
    const words = chunk.split(/\s+/).filter((w) => w.length > 0);
    const normWords = words.map((w) => stripDiacritics(w));
    let currentWords: string[] = [];
    let i = 0;
    while (i < words.length) {
      const connLen = matchConnectorAt(normWords, i, MULTI_CONNECTORS);
      if (connLen > 0 && currentWords.length > 0 && i + connLen < words.length) {
        rawParts.push(currentWords.join(" "));
        currentWords = [];
        i += connLen;
        continue;
      }
      currentWords.push(words[i]!);
      i += 1;
    }
    if (currentWords.length > 0) {
      rawParts.push(currentWords.join(" "));
    }
  }

  if (rawParts.length <= 1) return [trimmed];

  // Merge ultra-short fragments that are not standalone imperatives back with neighbor
  const merged: string[] = [];
  for (const part of rawParts) {
    const norm = stripDiacritics(part);
    const hasVerb =
      IMPERATIVE_LEAD_RE.test(norm) ||
      Boolean(detectLocalWebCommand(part)) ||
      RETAKE_SCAN_RE.test(norm) ||
      FLIP_LANG_RE.test(norm) ||
      OFFLINE_MODE_RE.test(norm) ||
      REOPEN_LAST_RE.test(norm);
    if (!hasVerb && merged.length > 0 && part.split(/\s+/).length <= 2) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

function scoreClauseForCommand(clauseNorm: string): {
  imperativeScore: number;
  analyticalPenalty: number;
} {
  let imperativeScore = 0;
  let analyticalPenalty = 0;

  if (IMPERATIVE_LEAD_RE.test(clauseNorm)) imperativeScore += 2.5;
  if (POLITENESS_TAIL_RE.test(clauseNorm)) imperativeScore += 1.2;
  if (clauseNorm.length <= 65) imperativeScore += 0.8;
  if (
    /\b(camera|tep|file|kho cau hoi|faq|huong dan|guide|tieng anh|tieng viet|english|vietnamese|mobilenet|offline|cuc bo|ai ngoai|cloud|tu dong|auto|lich su|cuoc tro chuyen|history)\b/.test(
      clauseNorm
    )
  ) {
    imperativeScore += 1.5;
  }

  if (ANALYTICAL_QUESTION_RE.test(clauseNorm)) analyticalPenalty += 3.5;
  if (clauseNorm.endsWith("?") && !POLITENESS_TAIL_RE.test(clauseNorm) && !IMPERATIVE_LEAD_RE.test(clauseNorm)) {
    analyticalPenalty += 1.8;
  }
  if (/\b(benh choi rong|xoan la|vang la|nhen long nhung|la nhan khac|phan biet)\b/.test(clauseNorm)) {
    analyticalPenalty += 2.2;
  }

  return { imperativeScore, analyticalPenalty };
}

function resolveSingleClauseCommand(
  rawClause: string,
  session: CommandSessionContext
): CommandClauseAnalysis {
  const norm = stripDiacritics(rawClause).replace(/\s+/g, " ").trim();
  const { imperativeScore, analyticalPenalty } = scoreClauseForCommand(norm);

  // Analytical leaf/disease questions must never be misclassified as UI commands
  if (analyticalPenalty - imperativeScore >= 1.5) {
    return {
      rawClause,
      normalizedClause: norm,
      command: null,
      imperativeScore,
      analyticalPenalty,
      resolutionReason: "none",
    };
  }

  // 1. Explicit allowlisted recognizer first
  const direct = detectLocalWebCommand(rawClause);
  if (direct) {
    const valid = validateWebCommand(direct);
    if (valid) {
      return {
        rawClause,
        normalizedClause: norm,
        command: valid,
        imperativeScore: Math.max(imperativeScore, 3),
        analyticalPenalty,
        resolutionReason: "explicit",
      };
    }
  }

  // 2. Algorithmic context resolution: explicit offline / local phrasing
  if (OFFLINE_MODE_RE.test(norm)) {
    return {
      rawClause,
      normalizedClause: norm,
      command: { type: "set_engine_mode", mode: "local" },
      imperativeScore: Math.max(imperativeScore, 2.5),
      analyticalPenalty,
      resolutionReason: "explicit",
    };
  }

  // 3. Anaphoric scan retake ("chụp lại", "quét lại", "scan again")
  if (RETAKE_SCAN_RE.test(norm)) {
    const cmd: WebCommand =
      session.lastExecutedCommand?.type === "open_file_picker" &&
      /\b(chon|tai|tep|file|upload)\b/.test(norm)
        ? { type: "open_file_picker" }
        : { type: "open_camera" };
    return {
      rawClause,
      normalizedClause: norm,
      command: cmd,
      imperativeScore: Math.max(imperativeScore, 2.8),
      analyticalPenalty,
      resolutionReason: "anaphoric_scan_retake",
    };
  }

  // 4. Anaphoric language flip ("đổi lại ngôn ngữ", "quay về ngôn ngữ cũ")
  if (FLIP_LANG_RE.test(norm)) {
    const nextLang: "vi" | "en" = session.currentLanguage === "vi" ? "en" : "vi";
    return {
      rawClause,
      normalizedClause: norm,
      command: { type: "switch_language", language: nextLang },
      imperativeScore: Math.max(imperativeScore, 2.8),
      analyticalPenalty,
      resolutionReason: "anaphoric_flip_language",
    };
  }

  // 5. Anaphoric repeat of previous non-destructive UI command ("mở lại", "reopen")
  if (
    REOPEN_LAST_RE.test(norm) &&
    session.lastExecutedCommand &&
    session.lastExecutedCommand.type !== "request_clear_chat"
  ) {
    return {
      rawClause,
      normalizedClause: norm,
      command: session.lastExecutedCommand,
      imperativeScore: Math.max(imperativeScore, 2.5),
      analyticalPenalty,
      resolutionReason: "anaphoric_repeat_last",
    };
  }

  return {
    rawClause,
    normalizedClause: norm,
    command: null,
    imperativeScore,
    analyticalPenalty,
    resolutionReason: "none",
  };
}

/**
 * Analyzes an entire user prompt clause-by-clause against live session context,
 * returning an ordered safe WebCommand plan plus any residual domain question.
 */
export function planContextualCommands(
  rawText: string,
  session: CommandSessionContext
): ContextualCommandPlan {
  const trimmed = (rawText || "").trim();
  if (!trimmed || trimmed.length > 360) {
    return {
      commands: [],
      primaryCommand: null,
      residualQuery: trimmed,
      effectiveLanguage: session.currentLanguage,
      commandNotices: [],
      contextSummaryVi: "",
      contextSummaryEn: "",
      clauseAnalyses: [],
    };
  }

  // Guard: pure whole-sentence analytical questions stay pure Q&A
  const wholeNorm = stripDiacritics(trimmed).replace(/\s+/g, " ").trim();
  const wholeScore = scoreClauseForCommand(wholeNorm);
  if (
    wholeScore.analyticalPenalty > 3 &&
    wholeScore.imperativeScore < 2 &&
    !REPORT_ACTION_RE.test(wholeNorm)
  ) {
    return {
      commands: [],
      primaryCommand: null,
      residualQuery: trimmed,
      effectiveLanguage: session.currentLanguage,
      commandNotices: [],
      contextSummaryVi: "",
      contextSummaryEn: "",
      clauseAnalyses: [],
    };
  }

  const clauses = segmentCommandClauses(trimmed);
  const analyses: CommandClauseAnalysis[] = [];
  const plannedCommands: WebCommand[] = [];
  const seenKeys = new Set<string>();
  const residualClauses: string[] = [];
  let effectiveLanguage: "vi" | "en" = session.currentLanguage;

  for (const clause of clauses) {
    const analysis = resolveSingleClauseCommand(clause, {
      ...session,
      currentLanguage: effectiveLanguage,
    });
    analyses.push(analysis);

    if (analysis.command && plannedCommands.length < MAX_PLANNED_STEPS) {
      const valid = validateWebCommand(analysis.command);
      if (valid) {
        const key = JSON.stringify(valid);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          plannedCommands.push(valid);
          if (valid.type === "switch_language") {
            effectiveLanguage = valid.language;
          }
        }
        continue;
      }
    }
    residualClauses.push(clause);
  }

  // Safety rule: if request_clear_chat is requested, keep confirmation focus and avoid chained UI modals
  const clearCmd = plannedCommands.find((c) => c.type === "request_clear_chat");
  const finalCommands: WebCommand[] = clearCmd
    ? [clearCmd]
    : plannedCommands;

  const residualQuery = cleanResidualConnector(residualClauses.join(" "));
  const commandNotices = finalCommands.map((cmd) =>
    formatWebCommandNotice(
      cmd,
      cmd.type === "switch_language" ? cmd.language : effectiveLanguage
    )
  );

  const usedAnaphora = analyses.some(
    (a) =>
      a.command !== null &&
      a.resolutionReason !== "explicit" &&
      a.resolutionReason !== "none"
  );
  const stepNamesVi = finalCommands.map((c) => formatWebCommandNotice(c, "vi").replace(/\.$/, ""));
  const stepNamesEn = finalCommands.map((c) => formatWebCommandNotice(c, "en").replace(/\.$/, ""));

  let contextSummaryVi = "";
  let contextSummaryEn = "";
  if (finalCommands.length > 0) {
    const chainVi = stepNamesVi.join(" → ");
    const chainEn = stepNamesEn.join(" → ");
    if (residualQuery.length >= 3) {
      contextSummaryVi = usedAnaphora
        ? `Hiểu ngữ cảnh lệnh (${chainVi}) + giữ tiếp câu hỏi`
        : `Chuỗi lệnh (${chainVi}) + trả lời câu hỏi kèm theo`;
      contextSummaryEn = usedAnaphora
        ? `Resolved command context (${chainEn}) + residual question`
        : `Command chain (${chainEn}) + follow-up Q&A`;
    } else if (finalCommands.length > 1 || usedAnaphora) {
      contextSummaryVi = usedAnaphora
        ? `Hiểu ngữ cảnh nối tiếp: ${chainVi}`
        : `Kế hoạch ${finalCommands.length} bước: ${chainVi}`;
      contextSummaryEn = usedAnaphora
        ? `Resolved command context: ${chainEn}`
        : `${finalCommands.length}-step plan: ${chainEn}`;
    }
  }

  return {
    commands: finalCommands,
    primaryCommand: finalCommands[0] ?? null,
    residualQuery,
    effectiveLanguage,
    commandNotices,
    contextSummaryVi,
    contextSummaryEn,
    clauseAnalyses: analyses,
  };
}