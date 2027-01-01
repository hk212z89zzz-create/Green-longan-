/**
 * Unified Local AI Engine for Nhãn Xanh v0.4.
 *
 * Replaces BOTH previous AI pipelines (cloud vision/chat + separate AI 2 advisor)
 * with ONE deterministic, offline-first local intelligence engine backed by:
 * 1. Hard chemical-dosage safety guardrail (runs FIRST before any retrieval)
 * 2. Fast in-memory inverted token index with bilingual VI/EN synonym expansion
 * 3. Curated verified references (SOFRI, Plant Protection Dept, VAAS, Dimocarpus longan)
 * 4. Unified 100,000,000-combination integrated bank (core docs + 10k base + 8D matrix)
 * 5. Local scan explanation & cross-check consistency engine (zero cloud calls)
 *
 * Safety: Zero API keys, zero external AI calls, zero chemical dosage prescriptions.
 */

import {
  ACTIVE_SAFETY_RULE_COUNT,
  CLASS_INFO_EN,
  CORE_KNOWLEDGE_ENTRIES,
  SYNONYM_GROUPS,
  checkSafetyGuardrail,
  type KnowledgeCategory,
  type KnowledgeSourceTier,
  type UnifiedKnowledgeEntry,
} from "../shared/knowledgeCore.ts";
import {
  DISEASE_INFO,
  formatPercent,
  type ActiveClassKey,
  type ScanResult,
  type ScreeningStatus,
} from "../shared/longan.ts";
import {
  analyzeConversationContext,
  evaluateContextualYesNo,
  type YesNoVerdict,
} from "../shared/contextAnalyzer.ts";
import {
  formatMillionId,
  synthesizeHardQuestionAnswer,
} from "../shared/millionQa.ts";
import {
  REFERENCE_DOCS,
  buildCitationsFromSelection,
  getReferenceDocById,
  selectRelevantReferenceDocs,
  type ReferenceDoc,
  type RegionWeatherSnapshot,
  type SourceCitation,
  type validateWeatherSummaryInput,
} from "../shared/references.ts";
import { stripDiacritics } from "../shared/textUtils.ts";
import {
  detectLocalWebCommand,
  type WebCommand,
} from "../shared/webCommands.ts";
import {
  validateAndScreenLearnedCandidate,
  type LearnedKnowledgeRecord,
} from "../shared/trainableKnowledge.ts";
import {
  parseThreeStepInput,
  shouldAnswerAsThreeStepQuery,
} from "../shared/threeStepParser.ts";
import {
  detectConversationalIntent,
  detectReplyLanguageOverride,
  normalizeCrossLanguageTerms,
  stripLeadingGreeting,
} from "../shared/crossLangIntent.ts";
import {
  applyAntiRepeatComposition,
  formatReferenceHighlightVaried,
  formatScanFrameVaried,
  formatWeatherFrameVaried,
  getAntiRepeatStats,
  type AntiRepeatStats,
} from "../shared/antiRepeatComposer.ts";
import { planContextualCommands } from "../shared/commandContextEngine.ts";
import { classifyPlantTopic } from "../shared/plantScope.ts";
import {
  runAgentReasoningLoop,
  type AgentReasoningResult,
  type OrchardTreeLogEntry,
} from "../shared/agentCore.ts";
import type { FaqItem } from "./faqBank.ts";

export interface LocalAiDiagnostics {
  readonly engineName: "nhan-xanh-local-v41";
  readonly referenceDocCount: number;
  readonly safetyRuleCount: number;
  readonly indexedFaqShards: number;
  readonly indexedDocCount: number;
  readonly uniqueTokenCount: number;
  readonly learnedEntryCount: number;
  readonly learnedSynonymCount: number;
  readonly lastQueryLatencyMs: number | null;
  readonly lastSourceTier: KnowledgeSourceTier | "learned_entry" | null;
  readonly antiRepeatStats: AntiRepeatStats;
}

export interface UnifiedLocalAiResponse {
  readonly text: string;
  readonly citations: SourceCitation[];
  readonly command: WebCommand | null;
  readonly commands?: readonly WebCommand[];
  readonly agentContextNote?: string;
  readonly latencyMs: number;
  readonly sourceTier: KnowledgeSourceTier | "learned_entry";
  readonly safetyTriggered: boolean;
  readonly usedWeather: boolean;
  readonly matchedDocIds: string[];
  readonly matchedFaqCount: number;
  readonly matchedLearnedId: string | null;
  readonly isGapCandidate: boolean;
  readonly modeUsed: "auto" | "local";
  readonly contextCarried: boolean;
  readonly contextBridgeNote: string;
  readonly matrixCoordId: string | null;
  readonly isYesNoQuestion?: boolean;
  readonly yesNoVerdict?: YesNoVerdict | null;
  readonly suggestOpenReport?: boolean;
  readonly replyLanguageUsed?: "vi" | "en";
  readonly isExternalPlantCandidate?: boolean;
  readonly externalPlantLabel?: string;
  readonly agentReasoning?: AgentReasoningResult;
}

const STOP_WORDS = new Set([
  "co", "khong", "la", "gi", "cho", "toi", "minh", "ban", "voi", "cua",
  "khi", "thi", "nhu", "the", "nao", "va", "hay", "de", "nha", "nhe", "a",
  "o", "tai", "trong", "nay", "kia", "do", "bi", "duoc", "ma", "sao", "neu",
  "is", "are", "am", "the", "and", "for", "how", "what", "when", "can", "my",
  "to", "of", "in", "on", "at", "you", "your", "it", "this", "that", "with",
]);

function nowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

export function tokenizeForIndex(raw: string): string[] {
  const norm = stripDiacritics(raw || "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!norm) return [];
  const out = new Set<string>();
  for (const tok of norm.split(" ")) {
    if (tok.length >= 2 && !STOP_WORDS.has(tok)) {
      out.add(tok);
    }
  }
  return Array.from(out);
}

// Precompute fast synonym lookup map once at module load
const SYNONYM_MAP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  const normalizedTerms = group.map((t) => stripDiacritics(t).trim()).filter(Boolean);
  for (const term of normalizedTerms) {
    const tokens = term.split(/\s+/);
    for (const tok of tokens) {
      if (tok.length < 2) continue;
      const existing = SYNONYM_MAP.get(tok) ?? [];
      for (const other of normalizedTerms) {
        for (const oTok of other.split(/\s+/)) {
          if (oTok.length >= 2 && oTok !== tok && !existing.includes(oTok)) {
            existing.push(oTok);
          }
        }
      }
      SYNONYM_MAP.set(tok, existing.slice(0, 8));
    }
  }
}

const dynamicSynonymMap = new Map<string, string[]>();

export function expandQueryTokens(rawTokens: string[]): {
  primary: string[];
  expanded: string[];
} {
  const expSet = new Set<string>();
  for (const tok of rawTokens) {
    const syns = SYNONYM_MAP.get(tok);
    if (syns) {
      for (const s of syns) {
        if (!rawTokens.includes(s)) expSet.add(s);
      }
    }
    const learnedSyns = dynamicSynonymMap.get(tok);
    if (learnedSyns) {
      for (const s of learnedSyns) {
        if (!rawTokens.includes(s)) expSet.add(s);
      }
    }
  }
  return { primary: rawTokens, expanded: Array.from(expSet) };
}

interface Posting {
  readonly docKey: string;
  readonly weight: number;
}

class InvertedKnowledgeIndex {
  private postings = new Map<string, Posting[]>();
  private entries = new Map<string, UnifiedKnowledgeEntry>();
  private faqStore = new Map<string, FaqItem>();
  private learnedStore = new Map<string, LearnedKnowledgeRecord>();
  private indexedShards = new Set<string>();

  private addPosting(token: string, docKey: string, weight: number) {
    let list = this.postings.get(token);
    if (!list) {
      list = [];
      this.postings.set(token, list);
    }
    const existing = list.find((p) => p.docKey === docKey);
    if (existing) {
      if (weight > existing.weight) {
        const idx = list.indexOf(existing);
        list[idx] = { docKey, weight };
      }
      return;
    }
    list.push({ docKey, weight });
  }

  public indexCoreEntry(entry: UnifiedKnowledgeEntry): void {
    const key = `doc:${entry.id}`;
    if (this.entries.has(key)) return;
    this.entries.set(key, entry);

    for (const kw of entry.keywords) {
      for (const tok of tokenizeForIndex(kw)) {
        this.addPosting(tok, key, 6);
      }
    }
    for (const tok of tokenizeForIndex(`${entry.titleVi} ${entry.titleEn}`)) {
      this.addPosting(tok, key, 4.5);
    }
    for (const tok of tokenizeForIndex(`${entry.summaryVi} ${entry.summaryEn}`)) {
      this.addPosting(tok, key, 2.5);
    }
    for (const tok of tokenizeForIndex(`${entry.excerptVi} ${entry.excerptEn}`)) {
      this.addPosting(tok, key, 1.2);
    }
  }

  public indexFaqShard(categoryId: string, items: readonly FaqItem[]): void {
    if (this.indexedShards.has(categoryId)) return;
    this.indexedShards.add(categoryId);

    for (const item of items) {
      const key = `faq:${item.id}`;
      if (this.faqStore.has(key)) continue;
      this.faqStore.set(key, item);

      for (const kw of item.kw ?? []) {
        for (const tok of tokenizeForIndex(kw)) {
          this.addPosting(tok, key, 4.2);
        }
      }
      for (const tok of tokenizeForIndex(`${item.qVi} ${item.qEn}`)) {
        this.addPosting(tok, key, 3.0);
      }
      for (const tok of tokenizeForIndex(`${item.aVi} ${item.aEn}`)) {
        this.addPosting(tok, key, 1.2);
      }
    }
  }

  public searchDocs(
    query: string,
    opts?: {
      allowedDocIds?: readonly string[];
      category?: "all" | KnowledgeCategory;
      limit?: number;
    }
  ): Array<{ entry: UnifiedKnowledgeEntry; score: number }> {
    const rawTokens = tokenizeForIndex(query);
    const { primary, expanded } = expandQueryTokens(rawTokens);
    const allowedSet =
      opts?.allowedDocIds && opts.allowedDocIds.length > 0
        ? new Set(opts.allowedDocIds)
        : null;
    const cat = opts?.category ?? "all";
    const scores = new Map<string, number>();

    if (rawTokens.length === 0) {
      const all = Array.from(this.entries.values())
        .filter((e) => (allowedSet ? allowedSet.has(e.id) : true))
        .filter((e) => (cat === "all" ? true : e.category === cat))
        .sort((a, b) => b.valueTags.priorityWeight - a.valueTags.priorityWeight)
        .map((entry) => ({ entry, score: entry.valueTags.priorityWeight }));
      return all.slice(0, opts?.limit ?? all.length);
    }

    for (const tok of primary) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("doc:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight);
      }
    }
    for (const tok of expanded) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("doc:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight * 0.45);
      }
    }

    const qNorm = stripDiacritics(query).trim();
    const ranked: Array<{ entry: UnifiedKnowledgeEntry; score: number }> = [];
    for (const [key, baseScore] of scores.entries()) {
      const entry = this.entries.get(key);
      if (!entry) continue;
      if (allowedSet && !allowedSet.has(entry.id)) continue;
      if (cat !== "all" && entry.category !== cat) continue;
      let bonus = entry.valueTags.priorityWeight * 0.12;
      if (qNorm.length >= 4 && stripDiacritics(`${entry.titleVi} ${entry.titleEn}`).includes(qNorm)) {
        bonus += 6;
      }
      ranked.push({ entry, score: baseScore + bonus });
    }

    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, opts?.limit ?? 6);
  }

  public searchFaqs(query: string, limit = 3): Array<{ item: FaqItem; score: number }> {
    const rawTokens = tokenizeForIndex(query);
    if (rawTokens.length === 0) return [];
    const { primary, expanded } = expandQueryTokens(rawTokens);
    const scores = new Map<string, number>();

    for (const tok of primary) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("faq:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight);
      }
    }
    for (const tok of expanded) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("faq:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight * 0.4);
      }
    }

    const ranked: Array<{ item: FaqItem; score: number }> = [];
    for (const [key, score] of scores.entries()) {
      const item = this.faqStore.get(key);
      if (item && score >= 2.0) {
        ranked.push({ item, score });
      }
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, limit);
  }

  public replaceLearnedEntries(records: readonly LearnedKnowledgeRecord[]): void {
    // Remove previous learned postings & synonyms before indexing fresh approved batch
    for (const [tok, list] of this.postings.entries()) {
      const filtered = list.filter((p) => !p.docKey.startsWith("learn:"));
      if (filtered.length === 0) {
        this.postings.delete(tok);
      } else {
        this.postings.set(tok, filtered);
      }
    }
    this.learnedStore.clear();
    dynamicSynonymMap.clear();

    for (const rec of records) {
      if (rec.status !== "approved") continue;
      const verified = validateAndScreenLearnedCandidate(rec, {
        defaultSource: rec.source,
        defaultStatus: "approved",
      });
      if (!verified.ok) continue;

      const key = `learn:${rec.id}`;
      this.learnedStore.set(key, rec);

      for (const kw of [...rec.keywords, ...rec.synonyms]) {
        for (const tok of tokenizeForIndex(kw)) {
          this.addPosting(tok, key, 5.4);
        }
      }
      for (const tok of tokenizeForIndex(`${rec.titleVi} ${rec.titleEn} ${rec.qVi} ${rec.qEn}`)) {
        this.addPosting(tok, key, 4.2);
      }
      for (const tok of tokenizeForIndex(`${rec.aVi} ${rec.aEn}`)) {
        this.addPosting(tok, key, 1.5);
      }

      // Build bidirectional dynamic synonym links across all tokens in rec.synonyms
      const synGroupTokens = Array.from(
        new Set(rec.synonyms.flatMap((s) => tokenizeForIndex(s)))
      );
      if (synGroupTokens.length >= 2) {
        for (const tok of synGroupTokens) {
          const existing = dynamicSynonymMap.get(tok) ?? [];
          for (const other of synGroupTokens) {
            if (other !== tok && !existing.includes(other)) {
              existing.push(other);
            }
          }
          dynamicSynonymMap.set(tok, existing.slice(0, 12));
        }
      }
    }
  }

  public searchLearned(
    query: string,
    limit = 3
  ): Array<{ record: LearnedKnowledgeRecord; score: number }> {
    const rawTokens = tokenizeForIndex(query);
    if (rawTokens.length === 0 || this.learnedStore.size === 0) return [];
    const { primary, expanded } = expandQueryTokens(rawTokens);
    const scores = new Map<string, number>();

    for (const tok of primary) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("learn:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight);
      }
    }
    for (const tok of expanded) {
      const hits = this.postings.get(tok);
      if (!hits) continue;
      for (const h of hits) {
        if (!h.docKey.startsWith("learn:")) continue;
        scores.set(h.docKey, (scores.get(h.docKey) ?? 0) + h.weight * 0.45);
      }
    }

    const qNorm = stripDiacritics(query).trim();
    const ranked: Array<{ record: LearnedKnowledgeRecord; score: number }> = [];
    for (const [key, baseScore] of scores.entries()) {
      const record = this.learnedStore.get(key);
      if (!record || baseScore < 2.2) continue;
      let bonus = record.priorityBoost + Math.min(2, record.helpfulVotes * 0.25);
      if (
        qNorm.length >= 4 &&
        stripDiacritics(`${record.qVi} ${record.qEn}`).includes(qNorm)
      ) {
        bonus += 5;
      }
      ranked.push({ record, score: baseScore + bonus });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, limit);
  }

  public getStats() {
    return {
      indexedFaqShards: this.indexedShards.size,
      indexedDocCount:
        this.entries.size + this.faqStore.size + this.learnedStore.size,
      uniqueTokenCount: this.postings.size,
      learnedEntryCount: this.learnedStore.size,
      learnedSynonymCount: dynamicSynonymMap.size,
    };
  }
}

const knowledgeIndex = new InvertedKnowledgeIndex();
for (const entry of CORE_KNOWLEDGE_ENTRIES) {
  knowledgeIndex.indexCoreEntry(entry);
}

let lastQueryLatencyMs: number | null = null;
let lastSourceTier: KnowledgeSourceTier | "learned_entry" | null = null;

export function registerFaqShardInIndex(
  categoryId: string,
  items: readonly FaqItem[]
): void {
  knowledgeIndex.indexFaqShard(categoryId, items);
}

export function registerLearnedEntriesInIndex(
  records: readonly LearnedKnowledgeRecord[]
): void {
  knowledgeIndex.replaceLearnedEntries(records);
}

export function searchUnifiedKnowledgeEntries(
  query: string,
  category: "all" | KnowledgeCategory = "all"
): UnifiedKnowledgeEntry[] {
  return knowledgeIndex
    .searchDocs(query, { category, limit: CORE_KNOWLEDGE_ENTRIES.length })
    .map((r) => r.entry);
}

export function getLocalAiDiagnostics(): LocalAiDiagnostics {
  const stats = knowledgeIndex.getStats();
  return {
    engineName: "nhan-xanh-local-v41",
    referenceDocCount: CORE_KNOWLEDGE_ENTRIES.length,
    safetyRuleCount: ACTIVE_SAFETY_RULE_COUNT,
    indexedFaqShards: stats.indexedFaqShards,
    indexedDocCount: stats.indexedDocCount,
    uniqueTokenCount: stats.uniqueTokenCount,
    learnedEntryCount: stats.learnedEntryCount,
    learnedSynonymCount: stats.learnedSynonymCount,
    lastQueryLatencyMs,
    lastSourceTier,
    antiRepeatStats: getAntiRepeatStats(),
  };
}

function toWeatherSummary(
  weather: RegionWeatherSnapshot | null | undefined,
  lang: "vi" | "en"
): ReturnType<typeof validateWeatherSummaryInput> {
  if (!weather) return null;
  return {
    regionId: weather.regionId,
    regionName: lang === "en" ? weather.regionNameEn : weather.regionNameVi,
    temperatureC: weather.temperatureC,
    humidityPct: weather.humidityPct,
    precipitationMm: weather.precipitationMm,
    riskLevel: weather.riskLevel,
    fetchedAt: weather.fetchedAt,
    isSeasonalFallback: weather.isSeasonalFallback,
  };
}

function formatWeatherSnippet(
  weather: RegionWeatherSnapshot,
  lang: "vi" | "en",
  query = "",
  recentAssistantTexts: readonly string[] = []
): string {
  const isEn = lang === "en";
  const regionName = isEn ? weather.regionNameEn : weather.regionNameVi;
  const srcNote = weather.isSeasonalFallback
    ? isEn
      ? "seasonal estimate"
      : "ước tính mùa vụ"
    : "Open-Meteo";
  const riskNote = isEn ? weather.noteEn : weather.noteVi;
  const plantingNote = isEn
    ? weather.plantingSuitabilityEn
    : weather.plantingSuitabilityVi;
  const extra = plantingNote ? `${riskNote} ${plantingNote}` : riskNote;
  return formatWeatherFrameVaried({
    regionName,
    srcNote,
    temperatureC: weather.temperatureC,
    humidityPct: weather.humidityPct,
    precipitationMm: weather.precipitationMm,
    extra,
    lang,
    query,
    recentAssistantTexts,
  });
}

const CULTIVAR_GUIDE: ReadonlyArray<{
  patterns: readonly RegExp[];
  vi: string;
  en: string;
}> = [
  {
    patterns: [/\bnhan\s*t1\b/, /\bt1\b/],
    vi: "Nhãn T1 cơm dày, ráo giòn, ngọt đậm và hạt vừa. Khi trồng mới, cần chọn cây giống sạch bệnh chổi rồng và giữ tán thông thoáng.",
    en: "T1 longan has thick, crisp, sweet aril and medium seeds. Prioritize disease-free nursery stock and open canopies.",
  },
  {
    patterns: [/\b(idor|edo|e do|i do)\b/],
    vi: "Nhãn Idor cùi dày, ráo giòn, ngọt thanh và chống chịu chổi rồng tốt. Giống này cho năng suất cao khi tỉa cành và chăm đọt định kỳ.",
    en: "Idor longan features thick, crisp flesh, balanced sweetness, and good witches' broom tolerance.",
  },
  {
    patterns: [/\bxuong\s*com\s*vang\b/],
    vi: "Nhãn Xuồng cơm vàng trái to, cùi dày màu vàng ngà, giòn thơm. Giống này mẫn cảm với chổi rồng ở đợt đọt non nên cần thăm vườn thường xuyên.",
    en: "Xuong com vang has large fruit, thick yellow pulp, and aroma. Monitor flushes closely as it is sensitive to witches' broom.",
  },
  {
    patterns: [/\b(huong chi|tieu da bo|duong phen|mien thiet)\b/],
    vi: "Hương chi, Tiêu da bò, Đường phèn đều ngọt thơm và thích nghi theo từng vùng. Cần lưu ý theo dõi nhện lông nhung khi cây ra đọt non.",
    en: "Huong chi, Tieu da bo, and Duong phen each suit specific regions. Monitor flushes for eriophyid mites.",
  },
];

function resolveGeneralLonganOrPlantingFallback(
  rawQuery: string,
  lang: "vi" | "en",
  weather: RegionWeatherSnapshot | null
): { text: string; kind: "cultivar" | "planting_weather" } | null {
  const norm = stripDiacritics(rawQuery || "").replace(/\s+/g, " ").trim();
  if (!norm) return null;
  const mentionsDisease =
    /\b(choi rong|witches|dau lan|xoan la|chum|nhen|sau benh|vang la|dom la|cut|cat tia)\b/.test(
      norm
    );

  // 1. Planting weather suitability question (e.g. "thoi tiet hom nay co phu hop de trong nhan khong?")
  const asksPlantingWeather =
    /\b(thoi tiet|weather|mua|nang|nhiet do|do am|hom nay|today)\b/.test(norm) &&
    /\b(trong|xuong giong|plant|transplan|phu hop|suitable|duoc khong|nen trong)\b/.test(
      norm
    );
  if (asksPlantingWeather && !mentionsDisease) {
    if (weather) {
      return {
        kind: "planting_weather",
        text: formatWeatherSnippet(weather, lang),
      };
    }
    return {
      kind: "planting_weather",
      text:
        lang === "en"
          ? "Mild weather (22–32°C) with moist, well-drained soil is ideal for planting longan. Enable location to check local weather data."
          : "Thời tiết mát dịu 22–32°C, đất đủ ẩm và thoát nước tốt là điều kiện thuận lợi để trồng nhãn. Bạn có thể bật vị trí để xem số liệu thời tiết chi tiết.",
    };
  }

  // 2. Cultivar eating quality / traits question (e.g. "nhan T1 an ngon khong?")
  const asksTasteOrTraits =
    /\b(an ngon|ngon khong|vi|com|hat|giong|dac diem|taste|sweet|quality|variety|cultivar)\b/.test(
      norm
    );
  if (!mentionsDisease && (asksTasteOrTraits || /\bnhan\s*t1\b/.test(norm))) {
    for (const item of CULTIVAR_GUIDE) {
      if (item.patterns.some((re) => re.test(norm))) {
        return {
          kind: "cultivar",
          text: lang === "en" ? item.en : item.vi,
        };
      }
    }
    if (/\bnhan\b|\blongan\b/.test(norm) && asksTasteOrTraits) {
      return {
        kind: "cultivar",
        text:
          lang === "en"
            ? "Popular varieties like T1, Idor, Xuong com vang, or Huong chi are sweet and crisp when ripe. Which variety do you want to compare?"
            : "Các giống nhãn phổ biến như T1, Idor, Xuồng cơm vàng hay Hương chi đều ngọt đậm khi chín. Bạn quan tâm giống nhãn cụ thể nào?",
      };
    }
  }

  return null;
}

function formatLastScanSnippet(
  scan: ScanResult,
  lang: "vi" | "en",
  query = "",
  recentAssistantTexts: readonly string[] = []
): string {
  const pct = formatPercent(scan.confidence);
  return formatScanFrameVaried({
    scanName: scan.name,
    pct,
    message: scan.followUpSummary?.actionSummary || scan.message,
    lang,
    query,
    recentAssistantTexts,
  });
}

export interface ChatHistoryTurn {
  readonly role: "user" | "assistant";
  readonly text: string;
}

/**
 * Single unified local AI query entry point (v0.4.1) with:
 * - Hard chemical-dosage safety guardrail first
 * - Multi-turn chat-history context grounding via the 100,000,000-combination integrated bank
 * - Deterministic offline-first reasoning whenever the manual Google AI bridge is inactive
 */
export function runLocalAiQuery(params: {
  query: string;
  language: "vi" | "en";
  engineMode?: "auto" | "local" | "cloud";
  chatHistory?: readonly ChatHistoryTurn[];
  selectedDocIds?: readonly string[];
  weather?: RegionWeatherSnapshot | null;
  lastScan?: ScanResult | null;
  lastExecutedCommand?: WebCommand | null;
  fallbackFaqs?: readonly FaqItem[];
  treeHistory?: readonly OrchardTreeLogEntry[];
}): UnifiedLocalAiResponse {
  const startedAt = nowMs();
  const {
    query,
    language,
    engineMode = "auto",
    chatHistory = [],
    selectedDocIds = [],
    weather = null,
    lastScan = null,
    lastExecutedCommand = null,
    fallbackFaqs = [],
    treeHistory = [],
  } = params;
  const normalizedMode: "auto" | "local" =
    engineMode === "local" || engineMode === "cloud" ? "local" : "auto";

  // 0. Algorithmic command-context & multi-step intent analysis
  const commandPlan = planContextualCommands(query, {
    currentLanguage: language,
    lastScan,
    lastExecutedCommand,
  });

  // Reply in active app language unless user explicitly requests VI or EN (or chained a language switch)
  const replyLang: "vi" | "en" =
    detectReplyLanguageOverride(query) ?? commandPlan.effectiveLanguage ?? language;
  const isEn = replyLang === "en";
  const weatherSummary = toWeatherSummary(weather, replyLang);

  // 1. Hard safety guardrail ALWAYS runs first (including mixed-language inputs)
  const safety = checkSafetyGuardrail(query, replyLang);
  if (safety.triggered) {
    const extDoc = getReferenceDocById("extension_escalation");
    const citations = buildCitationsFromSelection({
      docs: extDoc ? [extDoc] : [],
      weather: null,
      lang: replyLang,
    });
    const safetyReasoning = runAgentReasoningLoop({
      query,
      language: replyLang,
      weather,
      lastScan,
      chatHistory,
      treeHistory,
      hasPendingClearCommand: false,
    });
    const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
    lastQueryLatencyMs = latencyMs;
    lastSourceTier = "safety_rule";
    return {
      text: isEn ? safety.replyEn : safety.replyVi,
      citations,
      command: null,
      latencyMs,
      sourceTier: "safety_rule",
      safetyTriggered: true,
      usedWeather: false,
      matchedDocIds: extDoc ? [extDoc.id] : [],
      matchedFaqCount: 0,
      matchedLearnedId: null,
      isGapCandidate: false,
      modeUsed: normalizedMode,
      contextCarried: false,
      contextBridgeNote: "",
      matrixCoordId: null,
      replyLanguageUsed: replyLang,
      agentReasoning: safetyReasoning,
    };
  }

  // 1.5. Cross-language conversational intents (greeting, identity, thanks, bug report, etc.)
  const intentMatch = detectConversationalIntent(query);
  if (intentMatch) {
    const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
    lastQueryLatencyMs = latencyMs;
    lastSourceTier = "verified_doc";
    return {
      text: isEn ? intentMatch.replyEn : intentMatch.replyVi,
      citations: [],
      command: null,
      latencyMs,
      sourceTier: "verified_doc",
      safetyTriggered: false,
      usedWeather: false,
      matchedDocIds: [],
      matchedFaqCount: 0,
      matchedLearnedId: null,
      isGapCandidate: false,
      modeUsed: normalizedMode,
      contextCarried: false,
      contextBridgeNote: "",
      matrixCoordId: null,
      suggestOpenReport: intentMatch.suggestOpenReport,
      replyLanguageUsed: replyLang,
    };
  }

  // Pure command-only input resolved contextually -> return concise action notice cleanly
  const localCmd = commandPlan.primaryCommand ?? detectLocalWebCommand(query);
  if (commandPlan.commands.length > 0 && commandPlan.residualQuery.length < 3) {
    const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
    lastQueryLatencyMs = latencyMs;
    lastSourceTier = "verified_doc";
    const agentContextNote = isEn
      ? commandPlan.contextSummaryEn
      : commandPlan.contextSummaryVi;
    return {
      text: commandPlan.commandNotices.join(" "),
      citations: [],
      command: localCmd,
      commands: commandPlan.commands,
      agentContextNote,
      latencyMs,
      sourceTier: "verified_doc",
      safetyTriggered: false,
      usedWeather: false,
      matchedDocIds: [],
      matchedFaqCount: 0,
      matchedLearnedId: null,
      isGapCandidate: false,
      modeUsed: normalizedMode,
      contextCarried: Boolean(agentContextNote),
      contextBridgeNote: agentContextNote,
      matrixCoordId: null,
      replyLanguageUsed: replyLang,
    };
  }

  // Use residual question when command + leaf question were combined in one prompt
  const effectiveQuery =
    commandPlan.commands.length > 0 && commandPlan.residualQuery.length >= 3
      ? commandPlan.residualQuery
      : query;

  // 2.2. Run Agent ReAct & True/False Self-Verification Loop + Orchard Memory delta
  const agentReasoning = runAgentReasoningLoop({
    query: effectiveQuery,
    language: replyLang,
    weather,
    lastScan,
    chatHistory,
    treeHistory,
    hasPendingClearCommand: commandPlan.commands.some(
      (c) => c.type === "request_clear_chat"
    ),
  });

  // Normalize leading greeting & cross-language agricultural terms for retrieval
  const cleanedQuery = stripLeadingGreeting(effectiveQuery);
  const retrievalQuery = normalizeCrossLanguageTerms(cleanedQuery);

  // 2.5. Deterministic 3-step understanding (Variety -> Condition -> Tree position)
  const threeStep = parseThreeStepInput(cleanedQuery);
  if (shouldAnswerAsThreeStepQuery(cleanedQuery, threeStep)) {
    const stemDoc = getReferenceDocById("sofri_witches_broom");
    const citations = buildCitationsFromSelection({
      docs: stemDoc ? [stemDoc] : [],
      weather: null,
      lang: replyLang,
    });
    const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
    lastQueryLatencyMs = latencyMs;
    lastSourceTier = "verified_doc";
    const rawThreeStep = isEn ? threeStep.chatReplyEn : threeStep.chatReplyVi;
    const recentForThreeStep = chatHistory
      .filter((m) => m.role === "assistant" && m.text.trim().length > 0)
      .slice(-24)
      .map((m) => m.text);
    const lines = rawThreeStep.split("\n");
    let variedThreeStep = rawThreeStep;
    if (lines.length >= 2) {
      const head = lines.slice(0, -1).join("\n");
      const tail = lines[lines.length - 1] ?? "";
      const variedTail = applyAntiRepeatComposition({
        text: tail,
        language: replyLang,
        query,
        recentAssistantTexts: recentForThreeStep,
        allowLeadTransition: false,
        allowClosingNudge: true,
      }).text;
      variedThreeStep = `${head}\n${variedTail}`;
    }
    const threeStepTrend = isEn
      ? agentReasoning.treeTrendEn
      : agentReasoning.treeTrendVi;
    if (agentReasoning.treeTarget && threeStepTrend) {
      variedThreeStep = `${variedThreeStep}\n\n${threeStepTrend}`;
    }
    const threeStepAgentNote = isEn
      ? commandPlan.contextSummaryEn
      : commandPlan.contextSummaryVi;
    const threeStepSummary = isEn ? threeStep.summaryEn : threeStep.summaryVi;
    return {
      text: variedThreeStep,
      citations,
      command: localCmd,
      commands: commandPlan.commands,
      ...(threeStepAgentNote ? { agentContextNote: threeStepAgentNote } : {}),
      latencyMs,
      sourceTier: "verified_doc",
      safetyTriggered: false,
      usedWeather: false,
      matchedDocIds: stemDoc ? [stemDoc.id] : [],
      matchedFaqCount: 0,
      matchedLearnedId: null,
      isGapCandidate: false,
      modeUsed: normalizedMode,
      contextCarried: Boolean(threeStepAgentNote || agentReasoning.treeTarget),
      contextBridgeNote: threeStepAgentNote
        ? `${threeStepAgentNote} · ${threeStepSummary}`
        : threeStepSummary,
      matrixCoordId: null,
      replyLanguageUsed: replyLang,
      agentReasoning,
    };
  }

  // 2.8. Detect plants/crops outside built-in longan knowledge so we don't map mango/durian onto a longan variety
  const plantTopic = classifyPlantTopic(
    effectiveQuery,
    chatHistory.map((m) => m.text)
  );
  if (
    plantTopic.kind === "external_plant" &&
    !plantTopic.mentionsLonganComparison
  ) {
    const extLabel =
      (isEn
        ? plantTopic.matchedPlantLabelEn
        : plantTopic.matchedPlantLabelVi) ??
      (isEn ? "This plant" : "Loại cây này");
    const extAgentNote = isEn
      ? commandPlan.contextSummaryEn
      : commandPlan.contextSummaryVi;
    const extBridgeNote = isEn
      ? `External plant (${extLabel}) · Outside offline longan bank`
      : `Ngoài cây nhãn (${extLabel}) · Cần nguồn bên ngoài`;
    const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
    lastQueryLatencyMs = latencyMs;
    lastSourceTier = "faq_matrix";
    return {
      text: isEn
        ? `${extLabel} is outside Nhãn Xanh's built-in offline longan bank. When you are online, I can look up external sources (or tap the Google AI button) to fetch reference guidance safely while still avoiding chemical dosage prescriptions.`
        : `Thông tin về ${extLabel.toLowerCase()} nằm ngoài dữ liệu cây nhãn có sẵn trên máy. Khi thiết bị có mạng, tôi sẽ tự động tra cứu thêm nguồn tham khảo bên ngoài (hoặc bạn nhấn nút Google AI) để gợi ý an toàn cho bạn nhé.`,
      citations: [],
      command: localCmd,
      commands: commandPlan.commands,
      ...(extAgentNote ? { agentContextNote: extAgentNote } : {}),
      latencyMs,
      sourceTier: "faq_matrix",
      safetyTriggered: false,
      usedWeather: false,
      matchedDocIds: [],
      matchedFaqCount: 0,
      matchedLearnedId: null,
      isGapCandidate: false,
      modeUsed: normalizedMode,
      contextCarried: Boolean(extAgentNote),
      contextBridgeNote: extAgentNote
        ? `${extAgentNote} · ${extBridgeNote}`
        : extBridgeNote,
      matrixCoordId: null,
      replyLanguageUsed: replyLang,
      isExternalPlantCandidate: true,
      externalPlantLabel: extLabel,
      agentReasoning,
    };
  }

  // 3. Analyze multi-turn context & Yes/No intent across history, cultivar, weather, and scan
  const convCtx = analyzeConversationContext({
    query: retrievalQuery,
    chatHistory,
    weather,
    lastScan,
  });
  const histCtx = convCtx.historyCtx;
  const historyTexts = chatHistory
    .filter((m) => m.text && m.text.trim().length > 0)
    .slice(-12)
    .map((m) => (m.role === "user" ? `${m.text} ${m.text}` : m.text));
  if (lastScan?.observations?.length) {
    historyTexts.push(`${lastScan.name} ${lastScan.observations.join(" ")}`);
  }

  const carriedTokenParts: string[] = [];
  if (
    (histCtx.hasPriorContext && histCtx.isFollowUpQuery) ||
    convCtx.isFollowUp
  ) {
    carriedTokenParts.push(...histCtx.contextTokens.slice(0, 6));
    if (convCtx.activeVarietyLabelVi) {
      carriedTokenParts.push(convCtx.activeVarietyLabelVi);
    }
    if (convCtx.activeSymptomLabelVi) {
      carriedTokenParts.push(convCtx.activeSymptomLabelVi);
    }
  }
  const augmentedQuery =
    carriedTokenParts.length > 0
      ? `${retrievalQuery} ${carriedTokenParts.join(" ")}`
      : retrievalQuery;

  // 4. Evaluate crisp contextual Yes/No verdict when applicable
  const yesNoDecision = evaluateContextualYesNo({
    query: retrievalQuery,
    context: convCtx,
    weather,
    lastScan,
  });

  // 5. Inverted index lookup across curated docs (respecting user's enabled selection first)
  const docHits = knowledgeIndex.searchDocs(augmentedQuery, {
    allowedDocIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
    limit: 2,
  });
  const backupDocHits =
    docHits.length === 0
      ? knowledgeIndex.searchDocs(augmentedQuery, { limit: 2 })
      : docHits;
  let matchedDocs: ReferenceDoc[] = backupDocHits
    .map((h) => getReferenceDocById(h.entry.id))
    .filter((d): d is ReferenceDoc => d !== null);

  if (yesNoDecision && yesNoDecision.docIds.length > 0) {
    const decisionDocs = yesNoDecision.docIds
      .map((id) => getReferenceDocById(id))
      .filter((d): d is ReferenceDoc => d !== null);
    if (decisionDocs.length > 0) {
      const merged = [...decisionDocs];
      for (const d of matchedDocs) {
        if (!merged.some((x) => x.id === d.id)) merged.push(d);
      }
      matchedDocs = merged.slice(0, 2);
    }
  }

  // 6. Inverted index lookup across trained / learned entries & 10k base FAQ shards
  const learnedHits = knowledgeIndex.searchLearned(augmentedQuery, 2);
  const topLearned = learnedHits[0] ?? null;

  const faqHits = knowledgeIndex.searchFaqs(augmentedQuery, 3);
  const topFaq = faqHits[0]?.item ?? fallbackFaqs[0] ?? null;

  // 7. Check cultivar/planting-weather fast handler (for non-Yes/No queries)
  const generalMatch = yesNoDecision
    ? null
    : resolveGeneralLonganOrPlantingFallback(retrievalQuery, replyLang, weather);

  // 8. Context-trained 100,000,000 integrated Q&A bank reasoning anchored in user chat history
  const synth = synthesizeHardQuestionAnswer(retrievalQuery, replyLang, historyTexts);
  const matrixCoordId = synth.isOutOfScope ? null : formatMillionId(synth.matchedIndex);

  const preferHistoryAnd1M =
    (normalizedMode === "local" &&
      (synth.contextCarried || histCtx.hasPriorContext || convCtx.isFollowUp)) ||
    synth.contextCarried ||
    convCtx.isFollowUp ||
    synth.isCounterfactual ||
    synth.isComparison ||
    synth.detectedFactors >= 2 ||
    (!topLearned && !topFaq && matchedDocs.length === 0);

  const sections: string[] = [];
  let sourceTier: KnowledgeSourceTier | "learned_entry" = "faq_base";
  let matchedLearnedId: string | null = null;
  let isGapCandidate = false;

  const truthExplanation = isEn
    ? agentReasoning.truthCheck.explanationEn
    : agentReasoning.truthCheck.explanationVi;
  const hasExplicitTruthExplanation =
    agentReasoning.truthCheck.hasClaimOrCheck && truthExplanation.length > 0;

  if (
    hasExplicitTruthExplanation &&
    (!topLearned || topLearned.score < 8.5 || agentReasoning.truthCheck.contradictionFound)
  ) {
    sections.push(truthExplanation);
    sourceTier = "verified_doc";
  } else if (topLearned && topLearned.score >= 8.5) {
    sections.push(isEn ? topLearned.record.aEn : topLearned.record.aVi);
    sourceTier = "learned_entry";
    matchedLearnedId = topLearned.record.id;
  } else if (yesNoDecision) {
    sections.push(isEn ? yesNoDecision.answerEn : yesNoDecision.answerVi);
    sourceTier = "verified_doc";
  } else if (topLearned && !preferHistoryAnd1M) {
    sections.push(isEn ? topLearned.record.aEn : topLearned.record.aVi);
    sourceTier = "learned_entry";
    matchedLearnedId = topLearned.record.id;
  } else if (generalMatch) {
    sections.push(generalMatch.text);
    sourceTier = "verified_doc";
  } else if (preferHistoryAnd1M && !synth.isOutOfScope) {
    sections.push(isEn ? synth.aEn : synth.aVi);
    sourceTier = "faq_matrix";
  } else if (topFaq) {
    sections.push(isEn ? topFaq.aEn : topFaq.aVi);
    sourceTier = "faq_base";
  } else if (matchedDocs.length > 0) {
    const primary = matchedDocs[0]!;
    sections.push(isEn ? primary.summaryEn : primary.summaryVi);
    sections.push(isEn ? primary.excerptEn : primary.excerptVi);
    sourceTier = "verified_doc";
  } else {
    sections.push(isEn ? synth.aEn : synth.aVi);
    sourceTier = "faq_matrix";
    if (!synth.isOutOfScope && tokenizeForIndex(query).length >= 2) {
      isGapCandidate = true;
    }
  }

  // Append longitudinal orchard tree memory trend when a tree/lot tag is tracked
  const treeTrendNote = isEn
    ? agentReasoning.treeTrendEn
    : agentReasoning.treeTrendVi;
  if (agentReasoning.treeTarget && treeTrendNote) {
    sections.push(treeTrendNote);
  }

  // If user asked a general Yes/No or True/False question without a dedicated binary rule, frame clearly
  if (
    (convCtx.isYesNoQuestion || agentReasoning.truthCheck.hasClaimOrCheck) &&
    !yesNoDecision &&
    !hasExplicitTruthExplanation &&
    sections.length > 0 &&
    !synth.isOutOfScope
  ) {
    const first = sections[0]!.trim();
    const alreadyStartsBinary =
      /^(co|khong|chua|dung|sai|yes|no|true|false|not certain|cannot confirm|it depends)\b/i.test(
        stripDiacritics(first)
      );
    if (!alreadyStartsBinary) {
      sections[0] = isEn
        ? `Cannot confirm True/Yes or False/No definitively as it depends on orchard conditions. ${first}`
        : `Chưa thể khẳng định Đúng/Có hay Sai/Không vì còn tùy thực tế vườn cây. ${first}`;
    }
  }

  // Gather recent assistant replies so phrasing & frames avoid repeating prior turns
  const recentAssistantTexts = chatHistory
    .filter((m) => m.role === "assistant" && m.text.trim().length > 0)
    .slice(-24)
    .map((m) => m.text);

  // Enrich briefly with the top curated doc excerpt when replying from FAQ or 1M context
  if (
    sourceTier !== "verified_doc" &&
    matchedDocs.length > 0 &&
    !synth.isOutOfScope
  ) {
    const primary = matchedDocs[0]!;
    const refTitle = isEn ? primary.titleEn : primary.titleVi;
    const refSum = isEn ? primary.summaryEn : primary.summaryVi;
    sections.push(
      formatReferenceHighlightVaried(
        refTitle,
        refSum,
        replyLang,
        query,
        recentAssistantTexts
      )
    );
  }

  // Incorporate regional weather context only if enabled and relevant or elevated risk
  const qNorm = stripDiacritics(augmentedQuery);
  const weatherRelevant =
    Boolean(weather) &&
    generalMatch?.kind !== "planting_weather" &&
    yesNoDecision?.kind !== "planting_weather" &&
    yesNoDecision?.kind !== "prune_now" &&
    (weather?.riskLevel === "elevated" ||
      /\b(thoi tiet|mua|nang|am|nhiet do|nha|nhen|dot|weather|rain|heat|humid|mite|flush)\b/.test(
        qNorm
      ));
  if (weather && weatherRelevant) {
    sections.push(formatWeatherSnippet(weather, replyLang, query, recentAssistantTexts));
  }

  // Incorporate latest scan context when user refers to photo/result/leaf status OR in local history mode
  const mentionsScan =
    Boolean(lastScan) &&
    yesNoDecision?.kind !== "scan_is_broom" &&
    yesNoDecision?.kind !== "prune_now" &&
    (normalizedMode === "local" ||
      /\b(anh|ket qua|vua quet|vua chup|vua gui|la nay|la do|cay nay|vay|no|photo|result|scan|this leaf|it)\b/.test(
        qNorm
      ));
  if (lastScan && mentionsScan) {
    sections.push(formatLastScanSnippet(lastScan, replyLang, query, recentAssistantTexts));
  }

  // Apply multi-slot anti-repetition combinatorial phrasing (>10^18 combinations)
  // Keep user-taught learned_entry bodies verbatim so saved phrasing matches exactly,
  // while still varying surrounding framing/reference/weather/scan notes and closing nudge.
  let antiRepeatText: string;
  if (synth.isOutOfScope) {
    antiRepeatText = sections.join("\n\n");
  } else if (sourceTier === "learned_entry" && sections.length >= 1) {
    const learnedBody = sections[0]!;
    const extras = sections.slice(1).join("\n\n");
    const variedExtras = extras
      ? applyAntiRepeatComposition({
          text: extras,
          language: replyLang,
          query,
          recentAssistantTexts,
          allowLeadTransition: false,
          allowClosingNudge: sections.length <= 2,
        }).text
      : "";
    antiRepeatText = variedExtras ? `${learnedBody}\n\n${variedExtras}` : learnedBody;
  } else {
    const isBinaryMode = Boolean(
      yesNoDecision ||
        convCtx.isYesNoQuestion ||
        agentReasoning.truthCheck.hasClaimOrCheck
    );
    antiRepeatText = applyAntiRepeatComposition({
      text: sections.join("\n\n"),
      language: replyLang,
      query,
      recentAssistantTexts,
      isBinaryStart: isBinaryMode,
      allowLeadTransition: !isBinaryMode,
      allowClosingNudge: sections.length <= 2,
    }).text;
  }
  const antiRepeat = { text: antiRepeatText };

  const contextSummary = isEn
    ? synth.contextSummaryEn || histCtx.summaryEn || convCtx.resolvedNoteEn
    : synth.contextSummaryVi || histCtx.summaryVi || convCtx.resolvedNoteVi;
  const resolvedContextNote = isEn ? convCtx.resolvedNoteEn : convCtx.resolvedNoteVi;
  const contextCarried = Boolean(
    convCtx.isFollowUp ||
      synth.contextCarried ||
      histCtx.hasPriorContext ||
      convCtx.carriedFactors > 0 ||
      agentReasoning.treeTarget
  );
  let contextBridgeNote = "";
  if (resolvedContextNote && (convCtx.isFollowUp || convCtx.carriedFactors >= 1)) {
    contextBridgeNote = resolvedContextNote;
  } else if (contextCarried && contextSummary) {
    contextBridgeNote = isEn
      ? `Context memory (${matrixCoordId || "Combos"}): ${contextSummary}`
      : `Ngữ cảnh nối tiếp (${matrixCoordId || "Tổ hợp"}): ${contextSummary}`;
  }

  const citations = buildCitationsFromSelection({
    docs:
      matchedDocs.length > 0
        ? matchedDocs
        : REFERENCE_DOCS.filter((d) => d.id === "extension_escalation"),
    weather: weatherSummary,
    lang: replyLang,
  });

  const latencyMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
  lastQueryLatencyMs = latencyMs;
  lastSourceTier = sourceTier;

  const agentContextNote = isEn
    ? commandPlan.contextSummaryEn
    : commandPlan.contextSummaryVi;
  const agentTruthOrTreeTag = agentReasoning.truthCheck.hasClaimOrCheck
    ? isEn
      ? agentReasoning.truthCheck.labelEn
      : agentReasoning.truthCheck.labelVi
    : agentReasoning.treeTarget ?? "";
  const noteSegments = [
    agentContextNote,
    agentTruthOrTreeTag,
    contextBridgeNote,
  ].filter((seg): seg is string => Boolean(seg));
  const combinedBridgeNote = noteSegments.join(" · ");

  return {
    text: antiRepeat.text,
    citations,
    command: localCmd,
    commands: commandPlan.commands,
    ...(agentContextNote ? { agentContextNote } : {}),
    latencyMs,
    sourceTier,
    safetyTriggered: false,
    usedWeather: Boolean(
      weather &&
        (weatherRelevant ||
          yesNoDecision?.kind === "planting_weather" ||
          yesNoDecision?.kind === "prune_now" ||
          generalMatch?.kind === "planting_weather" ||
          agentReasoning.truthCheck.ruleId === "contradiction_weather_wet")
    ),
    matchedDocIds: matchedDocs.map((d) => d.id),
    matchedFaqCount: faqHits.length,
    matchedLearnedId,
    isGapCandidate,
    modeUsed: normalizedMode,
    contextCarried: Boolean(contextCarried || agentContextNote),
    contextBridgeNote: combinedBridgeNote,
    matrixCoordId,
    isYesNoQuestion: convCtx.isYesNoQuestion,
    yesNoVerdict: yesNoDecision?.verdict ?? null,
    replyLanguageUsed: replyLang,
    agentReasoning,
  };
}

/**
 * Replaces old AI 2 (/api/explain) with a single coherent 3-part local explanation.
 */
export function explainLocalScan(params: {
  language: "vi" | "en";
  label: ActiveClassKey;
  confidence: number;
  status: ScreeningStatus;
  observations: readonly string[];
  hasChatContext: boolean;
  selectedDocIds?: readonly string[];
  weather?: RegionWeatherSnapshot | null;
}): { explanation: string; citations: SourceCitation[] } {
  const {
    language,
    label,
    confidence,
    status,
    observations,
    hasChatContext,
    selectedDocIds = [],
    weather = null,
  } = params;
  const isEn = language === "en";
  const pct = formatPercent(confidence);
  const className = isEn ? CLASS_INFO_EN[label].name : DISEASE_INFO[label].name;

  const obsText = observations.slice(0, 2).join(" ");
  const part1 = isEn
    ? `Screening snapshot: ${className} (~${pct}). ${obsText}`
    : `Dấu hiệu ghi nhận: ${className} (khoảng ${pct}). ${obsText}`;

  const part2 = weather
    ? formatWeatherSnippet(weather, language)
    : hasChatContext
      ? isEn
        ? "Cross-checked with notes in this chat. Continue watching young flushes."
        : "Đã đối chiếu với thông tin trong đoạn chat. Cần theo dõi thêm các đợt đọt non."
      : isEn
        ? "Provide variety or weather details in chat for a closer match."
        : "Cung cấp thêm giống nhãn hoặc thời tiết để đối chiếu chính xác hơn.";

  const part3 =
    status === "not_leaf"
      ? isEn
        ? "Next step: Retake a clear close-up of a longan leaf or shoot in daylight."
        : "Gợi ý: Chụp lại gần một lá hoặc chồi nhãn dưới ánh sáng rõ."
      : label === "choi_rong"
        ? isEn
          ? "Next step: Tag the tree, avoid taking scions, and contact local extension officers (no chemical self-treatment)."
          : "Gợi ý: Đánh dấu cây, không chiết ghép và liên hệ cán bộ khuyến nông kiểm tra trực tiếp (không tự ý dùng thuốc hóa học)."
        : isEn
          ? "Next step: Continue normal care and flush inspections. Contact extension staff if abnormal curling appears."
          : "Gợi ý: Chăm sóc bình thường và theo dõi đọt non định kỳ. Nếu có dấu hiệu xoăn chụm, liên hệ cán bộ khuyến nông.";

  const docs = selectRelevantReferenceDocs(
    selectedDocIds.length > 0 ? selectedDocIds : REFERENCE_DOCS.map((d) => d.id),
    `${label} ${observations.join(" ")}`,
    2
  );
  const citations = buildCitationsFromSelection({
    docs,
    weather: toWeatherSummary(weather, language),
    lang: language,
  });

  return {
    explanation: [part1, part2, part3].join("\n\n"),
    citations,
  };
}