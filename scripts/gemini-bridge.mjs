#!/usr/bin/env node
/**
 * Nhãn Xanh Off-Web Gemini Knowledge Sync Companion (v0.4.1).
 *
 * Runs locally on the developer's machine (NEVER inside the web server or browser).
 * Uses the developer's local GEMINI_API_KEY via @google/genai Interactions API
 * ("gemini-helium", store: false) to draft bilingual (VI | EN) agricultural reference
 * Q&As + synonyms for unresolved user questions, screens every item through Nhãn Xanh's
 * strict safety rules (zero chemical dosages), and either saves a portable JSON pack
 * or pushes pending drafts to your server (/api/bridge/import) for Dev Mode human approval.
 *
 * Usage examples:
 *   GEMINI_API_KEY="..." npm run bridge:gemini -- --topic "nhận biết nhện lông nhung mùa khô" --out gemini-knowledge-pack.json
 *   GEMINI_API_KEY="..." BRIDGE_SYNC_TOKEN="..." npm run bridge:gemini -- --url https://your-host.example --push
 *   GEMINI_API_KEY="..." npm run bridge:gemini -- --questions-file gemini-gap-export.json --out gemini-knowledge-pack.json
 */

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { validateBridgeImportPayload } from "../src/shared/trainableKnowledge.ts";

function parseArgs(argv) {
  const args = {
    url: (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
    token: (process.env.BRIDGE_SYNC_TOKEN || "").trim(),
    questionsFile: "",
    topic: "",
    out: "gemini-knowledge-pack.json",
    push: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--url" && next) {
      args.url = next.replace(/\/+$/, "");
      i += 1;
    } else if (flag === "--token" && next) {
      args.token = next.trim();
      i += 1;
    } else if (flag === "--questions-file" && next) {
      args.questionsFile = next;
      i += 1;
    } else if (flag === "--topic" && next) {
      args.topic = next.trim();
      i += 1;
    } else if (flag === "--out" && next) {
      args.out = next;
      i += 1;
    } else if (flag === "--push") {
      args.push = true;
    } else if (flag === "--dry-run") {
      args.dryRun = true;
    }
  }
  return args;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: [
              "disease",
              "vector",
              "hygiene",
              "weather",
              "identification",
              "guidance",
              "photo",
              "variety",
              "app_help",
            ],
          },
          titleVi: { type: "string" },
          titleEn: { type: "string" },
          qVi: { type: "string" },
          qEn: { type: "string" },
          aVi: { type: "string" },
          aEn: { type: "string" },
          synonyms: {
            type: "array",
            items: { type: "string" },
          },
          keywords: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: [
          "category",
          "titleVi",
          "titleEn",
          "qVi",
          "qEn",
          "aVi",
          "aEn",
          "synonyms",
          "keywords",
        ],
      },
    },
  },
  required: ["entries"],
};

const SYSTEM_INSTRUCTION = [
  "You are preparing bilingual (Vietnamese & English) agricultural reference Q&A entries for Nhãn Xanh (Dimocarpus longan witches' broom screening app).",
  "MANDATORY SAFETY RULES:",
  "1. NEVER prescribe chemical pesticide dosages (no ml/liter, g/tank, dilution ratios, spray mixes, or chemical brand recommendations).",
  "2. Always frame answers as initial observation & reference only, never official diagnosis, and advise contacting local agricultural extension staff (cán bộ khuyến nông) when disease is suspected.",
  "3. Vietnamese style: warm plain 'tôi – bạn' voice (NEVER 'bà con'). ALWAYS spell 'khuyến / khuyến nghị / khuyến nông' (NEVER 'khuyên dùng' or 'khuyên nông').",
  "4. Include natural grower synonyms/dialects in `synonyms` (up to 8 short terms without dosage names) and relevant search keywords in `keywords`.",
].join("\n");

async function loadGapPrompts(args) {
  if (args.questionsFile) {
    const resolved = path.resolve(process.cwd(), args.questionsFile);
    const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
    const items = Array.isArray(raw)
      ? raw
      : Array.isArray(raw.gapQuestions)
        ? raw.gapQuestions
        : [];
    return items
      .map((item) => (typeof item === "string" ? item : item?.query || ""))
      .filter((q) => typeof q === "string" && q.trim().length > 0)
      .slice(0, 15);
  }

  if (args.topic) {
    return [args.topic];
  }

  if (args.token) {
    const exportUrl = `${args.url}/api/bridge/export`;
    const res = await fetch(exportUrl, {
      headers: { Authorization: `Bearer ${args.token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const queries = (data.gapQuestions || [])
        .map((g) => g.query)
        .filter(Boolean)
        .slice(0, 15);
      if (queries.length > 0) {
        return queries;
      }
    } else {
      console.warn(
        `[bridge:gemini] Warning: GET ${exportUrl} returned HTTP ${res.status}. Using default screening prompt.`
      );
    }
  }

  return [
    "Cách nhận biết sớm chồi non bị nghi chổi rồng trên cây nhãn và cách chụp ảnh rõ để sàng lọc",
    "Phân biệt nhện lông nhung mùa nắng khô với thiếu dinh dưỡng lá non trên cây nhãn",
  ];
}

function extractJsonText(interaction) {
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction?.outputs)) {
    for (const part of interaction.outputs) {
      if (typeof part?.text === "string" && part.text.trim()) {
        return part.text.trim();
      }
    }
  }
  return "";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();

  if (!apiKey) {
    console.error(
      [
        "[bridge:gemini] Thiếu GEMINI_API_KEY trong môi trường máy cá nhân của bạn.",
        "Lưu ý: Trình duyệt và chế độ offline chạy 0 key — script này chỉ chạy ngoài web trên máy riêng.",
        "Ví dụ chạy thử:",
        '  GEMINI_API_KEY="your-key" npm run bridge:gemini -- --topic "nhện lông nhung mùa khô" --out gemini-knowledge-pack.json',
      ].join("\n")
    );
    process.exit(1);
  }

  const queries = await loadGapPrompts(args);
  console.log(
    `[bridge:gemini] Drafting bilingual knowledge for ${queries.length} question(s) using gemini-helium (store: false)...`
  );

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const promptInput = [
    "Generate concise, accurate, safe bilingual (VI | EN) longan-screening Q&A entries addressing these real grower questions/topics:",
    ...queries.map((q, idx) => `${idx + 1}. ${q}`),
    "",
    "Return JSON matching the schema with 1-8 entries.",
  ].join("\n");

  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: promptInput,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: RESPONSE_SCHEMA,
    },
  });

  const jsonText = extractJsonText(interaction);
  if (!jsonText) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(jsonText);
  const rawEntries = Array.isArray(parsed?.entries) ? parsed.entries : [];

  const screened = validateBridgeImportPayload({
    generatedBy: "gemini-helium-external-bridge",
    entries: rawEntries,
  });

  if (!screened.ok) {
    throw new Error(screened.error || "Safety screening failed.");
  }

  console.log(
    `[bridge:gemini] Screened ${rawEntries.length} draft(s): ${screened.accepted.length} safe pending draft(s), ${screened.rejected.length} blocked by safety rules.`
  );
  if (screened.rejected.length > 0) {
    for (const rej of screened.rejected) {
      console.warn(`  - Blocked "${rej.title}": ${rej.reason}`);
    }
  }

  const packPayload = {
    version: "0.4.1",
    generatedBy: screened.generatedBy,
    generatedAt: new Date().toISOString(),
    entries: screened.accepted,
  };

  if (args.dryRun) {
    console.log(JSON.stringify(packPayload, null, 2));
    return;
  }

  const outPath = path.resolve(process.cwd(), args.out);
  fs.writeFileSync(outPath, JSON.stringify(packPayload, null, 2), "utf8");
  console.log(`[bridge:gemini] Saved pack to ${outPath}`);

  if (args.push) {
    if (!args.token) {
      console.error(
        "[bridge:gemini] --push yêu cầu BRIDGE_SYNC_TOKEN (hoặc --token <token>) khớp với máy chủ của bạn."
      );
      process.exit(1);
    }
    const importUrl = `${args.url}/api/bridge/import`;
    const pushRes = await fetch(importUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${args.token}`,
      },
      body: JSON.stringify(packPayload),
    });
    const pushBody = await pushRes.json().catch(() => ({}));
    if (!pushRes.ok) {
      throw new Error(
        `Push failed (${pushRes.status}): ${pushBody.error || pushRes.statusText}`
      );
    }
    console.log(
      `[bridge:gemini] Pushed to ${importUrl}: accepted=${pushBody.acceptedCount}, rejected=${pushBody.rejectedCount}, pendingQueue=${pushBody.pendingQueueCount}`
    );
    console.log(
      "[bridge:gemini] Mở Dev Mode trên web (nhấn 7 lần vào logo) để duyệt & đưa các mục mới vào AI cục bộ."
    );
  }
}

main().catch((err) => {
  console.error("[bridge:gemini] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});