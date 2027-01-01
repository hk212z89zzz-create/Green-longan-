# Security Summary

**Reviewed Files**: 32
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Spoofable Client IP Geolocation | `server.ts` | 645 | `extractPublicCandidateIp` scanned raw `X-Forwarded-For` headers left-to-right even when proxy trust was unconfigured, letting a caller spoof region detection or trigger lookups for arbitrary IP addresses. | Medium | Fixed | Removed raw `X-Forwarded-For` header parsing and now read only Express's proxy-aware `req.ip` (with `req.socket.remoteAddress` fallback) validated against public IP ranges. |
| Dev Session Invalidation & Rate Limits | `server.ts` | 419 | Resetting the non-production developer passcode in `/api/dev/reset` left previously issued bearer tokens active, and `/api/dev/setup` + `/api/dev/reset` lacked rate-limit checks and map pruning. | Medium | Fixed | Cleared active `devSessions` on reset, added per-IP rate limiting to both `/api/dev/setup` and `/api/dev/reset`, and added expired-entry pruning for rate-limit maps. |
| API Key Placeholder Filtering | `server.ts` | 152 | `getServerGeminiKey()` only checked a short subset of placeholder strings and `< 16` chars, risking misconfigured or reused secrets being treated as live API keys. | Low | Fixed | Aligned `getServerGeminiKey()` with `inspectApiKeyValue(key, getEnvPasscode()) === "ok"` so placeholder tokens, short keys, and passcodes reused as keys are rejected. |
| Missing JSON Parser on External Lookup | `server.ts` | 127 | `/api/external/plant-reference` lacked `express.json()` middleware, leaving `req.body` undefined and breaking external crop lookup requests. | Medium | Fixed | Mounted `smallJsonParser` (`32kb` JSON limit) on `/api/external`. |
| Daily AI Quota Exhaustion | `server.ts` | 1048 | `checkConsultRateLimit` incremented the shared daily Google AI counter even for invalid inputs, safety-blocked queries, missing-key responses, and Wikipedia fallbacks. | Low | Fixed | Split rate-limit checks from `consumeDailyGoogleAiQuota`, charging daily quota only immediately before live `ai.interactions.create` requests (including `/api/bridge/train-batch`). |
| Spreadsheet Formula Injection in CSV Exports | `src/shared/training.ts`, `src/shared/awarenessEvaluator.ts`, `src/shared/userReports.ts` | 479 | `buildTrainingManifestCsv` did not neutralize leading formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`), and report/awareness CSV helpers did not catch whitespace-prefixed formula strings. | Medium | Fixed | Added consistent formula-prefix neutralization (`/^(?:[=+\-@\t\r]|\s+[=+\-@])/`) across all CSV export builders. |
| Static SPA Route Validation | `index.html`, `public/404.html` | 41 | `index.html` ignored `?p=` / `?q=` redirects emitted by `404.html` and passed `sessionStorage.redirect` directly to `history.replaceState` without same-origin parsing. | Low | Fixed | Added `?p=` / `?q=` route restoration plus strict same-origin `URL` verification and single-leading-slash validation before `history.replaceState`. |
| Firestore Array Element Validation | `firestore.rules` | 70 | `isValidObservations(list)` validated only `list[0]`, leaving elements `1..5` unchecked for string type and length bounds. | Medium | Fixed | Added `isValidObsItem(val)` and enforced string type and `1..280` character bounds on every allowed index `0..5`. |
| Unbounded ZIP Decompression & Metadata | `src/lib/trainingZip.ts`, `src/lib/trainingEngine.ts` | 21 | Imported training ZIP archives lacked decompressed size caps on manifests/weights/images, ZIP entry-count caps, and numeric bounds checks on restored model metadata. | Medium | Fixed | Added pre- and post-decompression size limits, an image candidate cap (`1500`), and finite/clamped validation for restored model metadata. |
| IndexedDB Handle Leaks & XLSX Path Normalization | `src/lib/orchardMemoryDb.ts`, `src/lib/documentReader.ts` | 73 | `orchardMemoryDb.ts` kept IndexedDB connections open after transactions, and `documentReader.ts` concatenated XLSX `../` or `/`-rooted paths without normalization. | Low | Fixed | Closed IndexedDB connections on `oncomplete`/`onerror`/`onabort`, capped parsed `sharedStrings`, and added `resolveOpenXmlTargetPath` POSIX normalization. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | `GEMINI_API_KEY`, `DEV_MODE_PASSCODE`, and `BRIDGE_SYNC_TOKEN` remain exclusively in server-side `process.env`, never exposed to browser bundles or `.env.example`. |
| Developer Auth & Sessions | `server.ts` | Passcodes are salted and hashed with `crypto.scryptSync`, compared with `crypto.timingSafeEqual`, gated by per-IP/global lockouts, and use short-lived in-memory bearer sessions. |
| Outbound Network & URL Validation | `server.ts`, `src/shared/references.ts`, `src/shared/webCommands.ts` | External base URLs and citation links require `https://`, reject credentials/private/loopback/link-local addresses, and Wikipedia/Open-Meteo calls disable automatic redirects (`redirect: "error"`). |
| Agricultural & Output Safety | `server.ts`, `src/shared/knowledgeCore.ts`, `src/components/CitationPreviewModal.tsx` | Pre- and post-response guardrails strip HTML, block chemical dosage prescriptions, and safely bind text and verified external links (`rel="noopener noreferrer"`). |
| Privacy & Firestore Access | `firestore.rules`, `src/lib/submissions.ts`, `src/lib/userReports.ts` | Default-deny rules protect all collections; `screening_submissions` is strictly write-only with size/format checks, `admins/{uid}` is console-managed, and raw GPS coordinates are snapped on-device to broad regions. |
| Offline Document & Image Parsing | `src/lib/documentReader.ts`, `src/shared/awarenessEvaluator.ts` | Text/DOCX/XLSX parsing extracts plain text via `DOMParser` (`application/xml`) without injecting raw HTML and enforces archive, XML byte, row, and shared-string caps. |
| Package Dependencies | `bun.lock`, `package.json` | Read-only `bun audit` confirmed 0 runtime-production dependency advisories; 5 moderate/low advisories exist strictly in dev/build tooling (`glob`, `minimatch` under `eslint`, `vite-plugin-pwa`, `@firebase/eslint-plugin-security-rules`) not shipped to end users. |

## PoC Verification

### 1. Spoofable X-Forwarded-For IP Lookup Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Proxy Header Parsing |
| Impact | Medium |
| Affected File | `server.ts:645` |
| Test Scenario | Send `GET /api/weather` with a forged header `X-Forwarded-For: 8.8.8.8` from a direct/local connection where proxy trust does not supply a public `req.ip`. |

#### How It Was Fixed
Removed manual scanning of raw `req.headers["x-forwarded-for"]` from `extractPublicCandidateIp` so only Express's `trust proxy`-validated `req.ip` (or socket peer address) is inspected.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Client sends `GET /api/weather` with forged `X-Forwarded-For: 8.8.8.8`. | Request reaches `resolveNetworkRegion` (`server.ts:662`). |
| 2 | `extractPublicCandidateIp(req)` (`server.ts:645`) reads only `req.ip || req.socket.remoteAddress` and ignores raw `req.headers["x-forwarded-for"]`. | Loopback/private peer IP fails `isPublicIpAddress(...)`. |
| 3 | `extractPublicCandidateIp` returns `null`, falling back safely to timezone/default region without contacting `ipwho.is` for the spoofed header IP. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Forged `X-Forwarded-For` headers can no longer steer server-side IP geolocation lookups.

### 2. Active Dev Bearer Tokens Surviving Passcode Reset
#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale Session Token Retention on Credential Reset |
| Impact | Medium |
| Affected File | `server.ts:469` |
| Test Scenario | Obtain a valid bearer token via `/api/dev/setup`, trigger `POST /api/dev/reset` in preview mode, then attempt `GET /api/dev/status` with the old `Authorization: Bearer <token>`. |

#### How It Was Fixed
Added per-IP rate limiting to `/api/dev/setup` and `/api/dev/reset`, and invoked `devSessions.clear()` inside `/api/dev/reset` immediately after clearing `claimedDevPasscodeHash`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Caller invokes `POST /api/dev/reset`. | Passes `checkRateLimit(ip)` (`server.ts:474`) and preview-only guard (`server.ts:485`). |
| 2 | Handler clears `claimedDevPasscodeHash = null` and calls `devSessions.clear()` (`server.ts:495`). | Every prior dev bearer token is evicted. |
| 3 | Subsequent `GET /api/dev/status` with old token runs `verifyDevSession(req)` (`server.ts:628`), finds no matching entry in `devSessions`, and returns HTTP `401`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Resetting the preview developer passcode immediately revokes all existing developer sessions.

### 3. Spreadsheet Formula Injection in Training & Whitespace-Prefixed CSV Exports
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped Spreadsheet Formula Triggers in CSV Exports |
| Impact | Medium |
| Affected File | `src/shared/training.ts:479`, `src/shared/awarenessEvaluator.ts:850`, `src/shared/userReports.ts:190` |
| Test Scenario | Export a training manifest or report containing `fileName: "=CMD\|' /C calc'!A0.jpg"` or `relativePath: " =SUM(1,2)/img.jpg"`. |

#### How It Was Fixed
Updated `escapeCsvCell` and `neutralizeCsvCell` across all three modules to prepend `'` whenever a cell begins with `=`, `+`, `-`, `@`, tab, carriage return, or leading whitespace followed by `=`, `+`, `-`, or `@`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious metadata enters `buildTrainingManifestCsv` or `buildUserReportsCsv`. | Passed into `escapeCsvCell(value)`. |
| 2 | Pattern `/^(?:[=+\-@\t\r]|\s+[=+\-@])/.test(str)` matches both `=CMD...` and `" =SUM(1,2)..."` (`src/shared/training.ts:481`). | Prepends `'`, turning cells into literal text strings (quoted cleanly if containing commas). |
| 3 | Verified by automated unit tests (`scripts/test-two-ai.ts` & `scripts/test-document-awareness.ts`) passing `npm test`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Spreadsheet formula payloads, including leading-whitespace bypasses, are neutralized across all CSV export paths.

### 4. Unvalidated Observation List Elements in Firestore Rules
#### Summary
| Field | Value |
|---|---|
| Issue Type | Partial Array Element Schema Validation |
| Impact | Medium |
| Affected File | `firestore.rules:70` |
| Test Scenario | Submit a `screening_submissions` create payload with `observations: ["valid text", { injected: 12345 }]`. |

#### How It Was Fixed
Added `isValidObsItem(val)` checking `val is string && val.size() >= 1 && val.size() <= 280` and applied it across all six permitted array indices (`0..5`) inside `isValidObservations(list)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Client sends `create` request on `/screening_submissions/{submissionId}` with non-string element at `observations[1]`. | Enters `isValidScreeningSubmission` (`firestore.rules:152`). |
| 2 | `isValidObservations(data.observations)` evaluates `(list.size() <= 1 || isValidObsItem(list[1]))`. | `list.size()` is `2` and `list[1] is string` evaluates to `false`. |
| 3 | Firestore rejects the write with permission denied before storing any document. | **Handled Safely** |

#### Conclusion
**Fix Verified** - All elements in `observations` (`0..5`) are type- and size-enforced at the Firestore rules boundary.

### 5. Missing JSON Body Middleware on External Plant Lookup
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unparsed Request Body on Backend Route |
| Impact | Medium |
| Affected File | `server.ts:127` |
| Test Scenario | Send `POST /api/external/plant-reference` with `Content-Type: application/json` and body `{"query":"cây xoài","language":"vi"}`. |

#### How It Was Fixed
Mounted `smallJsonParser` (`express.json({ limit: "32kb" })`) on `/api/external` and ensured daily Google AI quota is only decremented inside live Gemini attempts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches Express `/api/external` middleware (`server.ts:127`). | `smallJsonParser` parses JSON up to `32kb` (rejecting malformed JSON with `400` and oversized bodies with `413`). |
| 2 | Route handler (`server.ts:2078`) reads `body.query`, enforces `checkConsultRateLimit`, and checks agricultural safety guardrails before external lookup. | Valid query proceeds to external lookup or Wikipedia fallback cleanly. |
| 3 | Verified live against the restarted local server via `curl`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - `/api/external/plant-reference` properly parses bounded JSON payloads without wasting Google AI quota on failed or fallback lookups.
