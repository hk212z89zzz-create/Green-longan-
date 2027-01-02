/**
 * Pure TypeScript Data-Processing Algorithms & Rotating Answering Tips
 * for the Nhãn Xanh AI Agent.
 *
 * Runs 100% locally on the device (< 5 ms, zero private data uploaded):
 * 1. Spreadsheet / Notes Statistical Analysis (Mean, Median, StdDev, IQR Outliers, Top Ranking)
 * 2. Weighted Disease Risk Ranking across all 5 common longan disease/pest groups
 * 3. Symptom / Tree Log Clustering via Jaccard token similarity
 * 4. Linear Regression Trend Forecasting over Orchard Logbook timelines
 * 5. Rotating bilingual Tips displayed while the AI is answering
 */

import type { OrchardTreeLogEntry } from "./agentCore.ts";
import { LONGAN_DISEASE_GROUPS, type LonganDiseaseGroupId } from "./longanDiseases.ts";
import type { RegionWeatherSnapshot } from "./references.ts";
import { stripDiacritics } from "./textUtils.ts";
import { parseNumericCell, type WorkspaceDocument } from "./workspaceDocs.ts";

export interface AnsweringTip {
  readonly id: string;
  readonly textVi: string;
  readonly textEn: string;
}

export const ANSWERING_TIPS: readonly AnsweringTip[] = [
  {
    id: "tip_photo_light",
    textVi:
      "Mẹo chụp ảnh: Chụp 1 chồi non hoặc lá sát khung hình dưới ánh sáng ban ngày để sàng lọc rõ hơn.",
    textEn:
      "Photo tip: Frame one shoot tip or leaf closely in natural daylight for clearer screening.",
  },
  {
    id: "tip_shears",
    textVi:
      "Vệ sinh vườn: Luôn lau sạch kéo cắt tỉa trước khi chuyển sang cây nhãn khác để giảm lây chéo.",
    textEn:
      "Orchard hygiene: Sanitize pruning shears before moving to another tree to limit cross-spread.",
  },
  {
    id: "tip_sheets",
    textVi:
      "Dữ liệu bảng tính: Bạn có thể hỏi 'Phân tích bảng theo dõi hiện tại' để Agent tự tính thống kê và tìm điểm bất thường.",
    textEn:
      "Sheet analytics: Ask 'Analyze my current spreadsheet' and the Agent will compute stats and outliers locally.",
  },
  {
    id: "tip_trend",
    textVi:
      "Dự báo xu hướng: Ghi chép cây định kỳ trong Sổ vườn giúp Agent phân cụm triệu chứng và ước lượng xu hướng theo tuần.",
    textEn:
      "Trend forecast: Logging trees in the Orchard Logbook lets the Agent cluster symptoms and track weekly trends.",
  },
  {
    id: "tip_mite_vs_broom",
    textVi:
      "Phân biệt nhanh: Lật mặt dưới lá non kiểm tra lớp lông mịn bạc/gỉ sắt (nhện lông nhung) khác với đọt chụm chổi rồng.",
    textEn:
      "Quick check: Check young leaf undersides for velvety patches (gall mites) versus dense bunched broom tips.",
  },
  {
    id: "tip_scale",
    textVi:
      "Mẹo hiển thị: Nhấn nút tỉ lệ ở góc phải trên (85%–115%) để chữ và bảng tính vừa mắt trên mọi màn hình.",
    textEn:
      "Display tip: Use the scale control in the top-right (85%–115%) to tune reading comfort on any screen.",
  },
  {
    id: "tip_safety",
    textVi:
      "An toàn khuyến nông: Kết quả chỉ mang tính sàng lọc tham khảo; khi nghi bệnh nặng hãy liên hệ cán bộ khuyến nông địa phương.",
    textEn:
      "Safety note: Results are preliminary guidance only; consult local agricultural extension staff for severe symptoms.",
  },
];

export interface NumericSeriesStats {
  readonly count: number;
  readonly sum: number;
  readonly mean: number;
  readonly median: number;
  readonly min: number;
  readonly max: number;
  readonly stdDev: number;
  readonly q1: number;
  readonly q3: number;
  readonly outlierIndices: readonly number[];
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lower = sorted[base] ?? 0;
  const upper = sorted[base + 1] ?? lower;
  return lower + rest * (upper - lower);
}

export function computeNumericSeriesStats(
  values: readonly number[]
): NumericSeriesStats | null {
  const clean = values.filter((n) => Number.isFinite(n));
  if (clean.length === 0) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const count = clean.length;
  const sum = clean.reduce((acc, n) => acc + n, 0);
  const mean = sum / count;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const variance = clean.reduce((acc, n) => acc + (n - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const outlierIndices: number[] = [];
  if (count >= 4 && iqr > 0) {
    values.forEach((v, idx) => {
      if (Number.isFinite(v) && (v < lowFence || v > highFence)) {
        outlierIndices.push(idx);
      }
    });
  }
  return {
    count,
    sum,
    mean,
    median,
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    stdDev,
    q1,
    q3,
    outlierIndices,
  };
}

export interface SheetColumnAnalysis {
  readonly sheetTitle: string;
  readonly colLabel: string;
  readonly stats: NumericSeriesStats;
  readonly topRowLabel: string;
  readonly topValue: number;
  readonly outlierLabels: readonly string[];
}

export function analyzeWorkspaceDocuments(
  docs: readonly WorkspaceDocument[]
): {
  readonly noteCount: number;
  readonly sheetCount: number;
  readonly totalRows: number;
  readonly columns: readonly SheetColumnAnalysis[];
} {
  let noteCount = 0;
  let sheetCount = 0;
  let totalRows = 0;
  const columns: SheetColumnAnalysis[] = [];

  for (const doc of docs) {
    if (doc.kind === "note") {
      noteCount += 1;
      continue;
    }
    sheetCount += 1;
    totalRows += doc.rows.length;

    doc.columns.forEach((colLabel, cIdx) => {
      const vals: number[] = [];
      const rowLabels: string[] = [];
      doc.rows.forEach((row, rIdx) => {
        const parsed = parseNumericCell(row[cIdx]);
        if (parsed !== null) {
          vals.push(parsed);
          const firstCell = (row[0] ?? "").trim();
          rowLabels.push(firstCell || `#${rIdx + 1}`);
        }
      });
      if (vals.length < 2) return;
      const stats = computeNumericSeriesStats(vals);
      if (!stats) return;
      let maxIdx = 0;
      for (let i = 1; i < vals.length; i += 1) {
        if ((vals[i] ?? -Infinity) > (vals[maxIdx] ?? -Infinity)) maxIdx = i;
      }
      columns.push({
        sheetTitle: doc.title,
        colLabel,
        stats,
        topRowLabel: rowLabels[maxIdx] ?? "#1",
        topValue: vals[maxIdx] ?? 0,
        outlierLabels: stats.outlierIndices.map((idx) => rowLabels[idx] ?? `#${idx + 1}`),
      });
    });
  }

  return { noteCount, sheetCount, totalRows, columns };
}

export interface DiseaseRiskScore {
  readonly id: LonganDiseaseGroupId;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly score: number;
  readonly reasonsVi: readonly string[];
  readonly reasonsEn: readonly string[];
}

export function rankLonganDiseasesByContext(
  query: string,
  weather: RegionWeatherSnapshot | null,
  logs: readonly OrchardTreeLogEntry[]
): readonly DiseaseRiskScore[] {
  const norm = stripDiacritics(query).toLowerCase();
  const isHumid = Boolean(
    weather && (weather.humidityPct >= 78 || weather.riskLevel === "elevated")
  );
  const isWarmDry = Boolean(
    weather && weather.humidityPct < 68 && weather.temperatureC >= 27
  );
  const suspectCount = logs.filter((l) => l.statusLabel === "choi_rong_nghi").length;

  const scored = LONGAN_DISEASE_GROUPS.map((group) => {
    let score = 12;
    const reasonsVi: string[] = [];
    const reasonsEn: string[] = [];

    let kwHits = 0;
    for (const kw of group.scoreKeywords) {
      if (norm.includes(stripDiacritics(kw).toLowerCase())) {
        kwHits += 1;
      }
    }
    if (kwHits > 0) {
      score += Math.min(58, kwHits * 22);
      reasonsVi.push(`khớp ${kwHits} dấu hiệu trong mô tả`);
      reasonsEn.push(`matched ${kwHits} symptom cue(s)`);
    }

    if (group.weatherAffinity === "humid" && isHumid) {
      score += 20;
      reasonsVi.push(`độ ẩm vùng cao (${weather?.humidityPct ?? 0}%)`);
      reasonsEn.push(`high regional humidity (${weather?.humidityPct ?? 0}%)`);
    } else if (group.weatherAffinity === "dry_warm" && isWarmDry) {
      score += 18;
      reasonsVi.push(`trời ấm khô (${weather?.temperatureC ?? 0}°C)`);
      reasonsEn.push(`warm dry weather (${weather?.temperatureC ?? 0}°C)`);
    }

    if (group.id === "choi_rong" && suspectCount > 0) {
      score += Math.min(18, suspectCount * 6);
      reasonsVi.push(`${suspectCount} ghi chép nghi trong sổ vườn`);
      reasonsEn.push(`${suspectCount} suspect log entry(ies)`);
    }

    return {
      id: group.id,
      nameVi: group.nameVi,
      nameEn: group.nameEn,
      score: Math.min(100, Math.round(score)),
      reasonsVi,
      reasonsEn,
    };
  });

  return scored.sort((a, b) => b.score - a.score);
}

function tokenizeNormalized(text: string): Set<string> {
  const stop = new Set([
    "la", "co", "bi", "va", "cua", "cho", "o", "tai", "trong", "khi", "cac", "nhung",
    "cay", "nhan", "the", "and", "with", "for", "from", "on", "in", "of", "to", "is",
  ]);
  const tokens = stripDiacritics(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const tok of a) {
    if (b.has(tok)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export interface LogCluster {
  readonly clusterId: number;
  readonly dominantStatus: OrchardTreeLogEntry["statusLabel"];
  readonly labelVi: string;
  readonly labelEn: string;
  readonly treeTags: readonly string[];
  readonly count: number;
}

const STATUS_LABEL_VI: Record<OrchardTreeLogEntry["statusLabel"], string> = {
  choi_rong_nghi: "Nghi bệnh chổi rồng",
  theo_doi: "Đang theo dõi",
  binh_thuong: "Bình thường / Khỏe",
  khong_ro: "Chưa rõ tình trạng",
};

const STATUS_LABEL_EN: Record<OrchardTreeLogEntry["statusLabel"], string> = {
  choi_rong_nghi: "Suspect broom",
  theo_doi: "Monitoring",
  binh_thuong: "Healthy / normal",
  khong_ro: "Unknown status",
};

export function clusterOrchardLogsBySimilarity(
  logs: readonly OrchardTreeLogEntry[]
): readonly LogCluster[] {
  if (logs.length === 0) return [];
  const items = logs.map((entry) => ({
    entry,
    tokens: tokenizeNormalized(`${entry.variety} ${entry.note} ${entry.statusLabel}`),
  }));

  const groups: Array<{
    dominantStatus: OrchardTreeLogEntry["statusLabel"];
    seedTokens: Set<string>;
    entries: OrchardTreeLogEntry[];
  }> = [];

  for (const item of items) {
    let bestIdx = -1;
    let bestSim = 0;
    for (let i = 0; i < groups.length; i += 1) {
      const grp = groups[i];
      if (!grp || grp.dominantStatus !== item.entry.statusLabel) continue;
      const sim = jaccardSimilarity(grp.seedTokens, item.tokens);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = i;
      }
    }
    const target = bestIdx >= 0 && bestSim >= 0.12 ? groups[bestIdx] : undefined;
    if (target) {
      target.entries.push(item.entry);
      item.tokens.forEach((tok) => target.seedTokens.add(tok));
    } else {
      groups.push({
        dominantStatus: item.entry.statusLabel,
        seedTokens: new Set(item.tokens),
        entries: [item.entry],
      });
    }
  }

  return groups
    .map((g, idx) => ({
      clusterId: idx + 1,
      dominantStatus: g.dominantStatus,
      labelVi: STATUS_LABEL_VI[g.dominantStatus],
      labelEn: STATUS_LABEL_EN[g.dominantStatus],
      treeTags: Array.from(new Set(g.entries.map((e) => e.treeTag))).slice(0, 6),
      count: g.entries.length,
    }))
    .sort((a, b) => b.count - a.count);
}

export interface OrchardTrendForecast {
  readonly sampleCount: number;
  readonly direction: "increasing" | "decreasing" | "stable" | "insufficient";
  readonly slope: number;
  readonly confidenceLabelVi: string;
  readonly confidenceLabelEn: string;
  readonly summaryVi: string;
  readonly summaryEn: string;
}

/**
 * Simple Ordinary Least Squares (OLS) linear regression on severity scores
 * across chronologically sorted orchard log entries.
 */
export function forecastOrchardTrend(
  logs: readonly OrchardTreeLogEntry[]
): OrchardTrendForecast {
  const ordered = [...logs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const n = ordered.length;
  if (n < 3) {
    return {
      sampleCount: n,
      direction: "insufficient",
      slope: 0,
      confidenceLabelVi: "Chưa đủ mẫu (< 3 ghi chép)",
      confidenceLabelEn: "Insufficient samples (< 3 logs)",
      summaryVi: `Hiện mới có ${n} ghi chép trong Sổ vườn; bạn thêm từ 3 lần quan sát trở lên để Agent tính xu hướng chính xác hơn.`,
      summaryEn: `Only ${n} log entry(ies) available so far; add at least 3 observations for a reliable trend line.`,
    };
  }

  const severityMap: Record<OrchardTreeLogEntry["statusLabel"], number> = {
    binh_thuong: 0,
    khong_ro: 1,
    theo_doi: 1.5,
    choi_rong_nghi: 3,
  };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  ordered.forEach((entry, idx) => {
    const x = idx;
    const y = severityMap[entry.statusLabel];
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
  });
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const direction: OrchardTrendForecast["direction"] =
    slope > 0.12 ? "increasing" : slope < -0.12 ? "decreasing" : "stable";

  const confVi = n >= 10 ? "Cao" : n >= 5 ? "Trung bình" : "Sơ bộ";
  const confEn = n >= 10 ? "High" : n >= 5 ? "Moderate" : "Preliminary";

  const summaryVi =
    direction === "increasing"
      ? `Mức độ cần chú ý đang có xu hướng TĂNG nhẹ (độ dốc +${slope.toFixed(2)} qua ${n} ghi chép, độ tin cậy: ${confVi}). Bạn nên ưu tiên kiểm tra sớm các cây đang theo dõi.`
      : direction === "decreasing"
        ? `Tình trạng vườn có xu hướng ỔN ĐỊNH TỐT HƠN (độ dốc ${slope.toFixed(2)} qua ${n} ghi chép, độ tin cậy: ${confVi}). Tiếp tục duy trì vệ sinh tán và lịch theo dõi.`
        : `Tình trạng vườn đang ỔN ĐỊNH (độ dốc ${slope.toFixed(2)} qua ${n} ghi chép, độ tin cậy: ${confVi}). Chưa có dấu hiệu tăng đột biến.`;

  const summaryEn =
    direction === "increasing"
      ? `Watch severity shows a gentle UPWARD trend (slope +${slope.toFixed(2)} across ${n} logs, confidence: ${confEn}). Prioritize inspecting monitored trees soon.`
      : direction === "decreasing"
        ? `Orchard status shows an IMPROVING trend (slope ${slope.toFixed(2)} across ${n} logs, confidence: ${confEn}). Maintain canopy hygiene and monitoring.`
        : `Orchard status appears STABLE (slope ${slope.toFixed(2)} across ${n} logs, confidence: ${confEn}). No sudden spike detected.`;

  return {
    sampleCount: n,
    direction,
    slope,
    confidenceLabelVi: confVi,
    confidenceLabelEn: confEn,
    summaryVi,
    summaryEn,
  };
}

export interface AgentDataIntent {
  readonly wantsSheetAnalysis: boolean;
  readonly wantsTrendOrCluster: boolean;
  readonly wantsDiseaseRanking: boolean;
  readonly anyTriggered: boolean;
}

export function detectAgentDataIntent(query: string): AgentDataIntent {
  const norm = stripDiacritics(query).toLowerCase();
  const wantsSheetAnalysis =
    /\b(phan tich bang|bang tinh|so lieu|thong ke|excel|csv|outlier|bat thuong|san luong|trung binh|trung vi|tong so|analyze sheet|spreadsheet|statistics|table|yield|average|median|notes)\b/.test(
      norm
    );
  const wantsTrendOrCluster =
    /\b(xu huong|du bao|phan cum|nhom cay|tuan nay|thang nay|dien bien|so vuon|nhat ky|trend|forecast|cluster|logbook|progression|weekly)\b/.test(
      norm
    );
  const wantsDiseaseRanking =
    /\b(xep hang|benh nao|nghi benh gi|kha nang mac|nguy co benh|rank|most likely|compare disease|what disease|which disease|moc suong|than thu|dom la|sau hai)\b/.test(
      norm
    );
  return {
    wantsSheetAnalysis,
    wantsTrendOrCluster,
    wantsDiseaseRanking,
    anyTriggered: wantsSheetAnalysis || wantsTrendOrCluster || wantsDiseaseRanking,
  };
}

export interface AgentDataExecutionResult {
  readonly triggered: boolean;
  readonly responseVi: string;
  readonly responseEn: string;
  readonly stepsVi: readonly string[];
  readonly stepsEn: readonly string[];
}

function fmtNum(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString("en-US")
    : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function runAgentDataAlgorithms(params: {
  query: string;
  workspaceDocs: readonly WorkspaceDocument[];
  orchardLogs: readonly OrchardTreeLogEntry[];
  weather: RegionWeatherSnapshot | null;
}): AgentDataExecutionResult {
  const intent = detectAgentDataIntent(params.query);
  if (!intent.anyTriggered) {
    return {
      triggered: false,
      responseVi: "",
      responseEn: "",
      stepsVi: [],
      stepsEn: [],
    };
  }

  const partsVi: string[] = [];
  const partsEn: string[] = [];
  const stepsVi: string[] = [];
  const stepsEn: string[] = [];

  if (intent.wantsSheetAnalysis) {
    const analysis = analyzeWorkspaceDocuments(params.workspaceDocs);
    stepsVi.push(
      `[Dữ liệu] Đọc cục bộ ${analysis.sheetCount} bảng tính · ${analysis.noteCount} ghi chú (${analysis.totalRows} dòng)`
    );
    stepsEn.push(
      `[Data] Read ${analysis.sheetCount} sheet(s) · ${analysis.noteCount} note(s) locally (${analysis.totalRows} rows)`
    );

    if (analysis.columns.length === 0) {
      partsVi.push(
        "Phân tích Ghi chú & Bảng tính:\nHiện chưa có cột số nào từ 2 giá trị trở lên. Bạn mở mục Bảng tính, nhập hoặc tải tệp Excel/CSV rồi hỏi lại nhé."
      );
      partsEn.push(
        "Notes & Sheets Analytics:\nNo numeric columns with at least 2 entries were found yet. Open Spreadsheets, add or upload data, and ask again."
      );
    } else {
      const topCols = analysis.columns.slice(0, 3);
      const linesVi = topCols.map((c) => {
        const out =
          c.outlierLabels.length > 0
            ? ` · Ngoại lai (IQR): ${c.outlierLabels.join(", ")}`
            : " · Phân bố đều (không ngoại lai)";
        return `• ${c.sheetTitle} → ${c.colLabel}: Tổng ${fmtNum(c.stats.sum)} · TB ${fmtNum(c.stats.mean)} · Trung vị ${fmtNum(c.stats.median)} · Cao nhất: ${c.topRowLabel} (${fmtNum(c.topValue)})${out}.`;
      });
      const linesEn = topCols.map((c) => {
        const out =
          c.outlierLabels.length > 0
            ? ` · Outliers (IQR): ${c.outlierLabels.join(", ")}`
            : " · Even distribution (no outliers)";
        return `• ${c.sheetTitle} → ${c.colLabel}: Sum ${fmtNum(c.stats.sum)} · Mean ${fmtNum(c.stats.mean)} · Median ${fmtNum(c.stats.median)} · Highest: ${c.topRowLabel} (${fmtNum(c.topValue)})${out}.`;
      });
      partsVi.push(`Phân tích số liệu Bảng tính (IQR & Thống kê):\n${linesVi.join("\n")}`);
      partsEn.push(`Spreadsheet Analytics (IQR & Summary Stats):\n${linesEn.join("\n")}`);
    }
  }

  if (intent.wantsTrendOrCluster) {
    const forecast = forecastOrchardTrend(params.orchardLogs);
    const clusters = clusterOrchardLogsBySimilarity(params.orchardLogs);
    stepsVi.push(
      `[Thuật toán] Hồi quy tuyến tính xu hướng (${forecast.sampleCount} mẫu) & Phân cụm Jaccard (${clusters.length} cụm)`
    );
    stepsEn.push(
      `[Algorithm] Linear trend regression (${forecast.sampleCount} logs) & Jaccard clustering (${clusters.length} clusters)`
    );

    const clusterLinesVi =
      clusters.length > 0
        ? clusters
            .slice(0, 3)
            .map((cl) => `• Cụm ${cl.clusterId} (${cl.labelVi}, ${cl.count} ghi chép): ${cl.treeTags.join(", ")}.`)
            .join("\n")
        : "• Chưa có dữ liệu ghi chép trong Sổ vườn cá nhân.";
    const clusterLinesEn =
      clusters.length > 0
        ? clusters
            .slice(0, 3)
            .map((cl) => `• Cluster ${cl.clusterId} (${cl.labelEn}, ${cl.count} logs): ${cl.treeTags.join(", ")}.`)
            .join("\n")
        : "• No entries recorded in the Orchard Logbook yet.";

    partsVi.push(`Xu hướng & Phân cụm Sổ vườn:\n${forecast.summaryVi}\n${clusterLinesVi}`);
    partsEn.push(`Orchard Trend & Clustering:\n${forecast.summaryEn}\n${clusterLinesEn}`);
  }

  if (intent.wantsDiseaseRanking) {
    const ranked = rankLonganDiseasesByContext(
      params.query,
      params.weather,
      params.orchardLogs
    ).slice(0, 3);
    stepsVi.push(
      `[Thuật toán] Chấm điểm & xếp hạng nguy cơ 5 nhóm bệnh cây nhãn (có xét thời tiết vùng)`
    );
    stepsEn.push(
      `[Algorithm] Weighted risk ranking across 5 longan disease groups (with regional weather)`
    );

    const linesVi = ranked.map((r, i) => {
      const reason = r.reasonsVi.length > 0 ? ` (${r.reasonsVi.join(", ")})` : "";
      return `${i + 1}. ${r.nameVi} — Điểm phù hợp: ${r.score}/100${reason}`;
    });
    const linesEn = ranked.map((r, i) => {
      const reason = r.reasonsEn.length > 0 ? ` (${r.reasonsEn.join(", ")})` : "";
      return `${i + 1}. ${r.nameEn} — Match score: ${r.score}/100${reason}`;
    });

    partsVi.push(
      `Xếp hạng nhóm bệnh / sâu hại cần chú ý (tham khảo ban đầu):\n${linesVi.join("\n")}`
    );
    partsEn.push(
      `Ranked disease / pest groups to check (preliminary reference):\n${linesEn.join("\n")}`
    );
  }

  partsVi.push(
    "Lưu ý an toàn: Các phép tính chạy cục bộ trên máy của bạn; nếu dấu hiệu bất thường lan rộng, bạn hãy liên hệ cán bộ khuyến nông địa phương để kiểm tra trực tiếp."
  );
  partsEn.push(
    "Safety note: All calculations ran locally on your device; if unusual signs spread, contact local agricultural extension staff for an on-site check."
  );

  return {
    triggered: true,
    responseVi: partsVi.join("\n\n"),
    responseEn: partsEn.join("\n\n"),
    stepsVi,
    stepsEn,
  };
}
