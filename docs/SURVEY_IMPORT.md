# Survey import guide (Enterprise)

ReScope can create surveys from a **workbook**, **text outline**, or **Claude MCP**. Manual survey building in the dashboard is unchanged — import is an optional accelerator.

**Plan:** Survey import requires the **Enterprise** plan. Starter / Professional / Trial orgs do not see Import in the UI or MCP.

**After every successful create import:** survey status is **pending** (`pending_review`). A person must open the builder, review content and logic, then set **Draft** or **Live**. Respondents only see **Live** surveys.

**Templates (download in app or from repo):**

| Asset | URL (local dev) | File |
|-------|-----------------|------|
| Excel workbook | `/templates/survey-import-template.xlsx` | `public/templates/survey-import-template.xlsx` |
| Text outline sample | `/templates/survey-import-text-outline-sample.txt` | `public/templates/survey-import-text-outline-sample.txt` |

Regenerate the workbook after schema changes: `node scripts/dev/generate-survey-import-template.mjs`.

---

## 1. Who can do what

| Action                                | Who                                                      |
| ------------------------------------- | -------------------------------------------------------- |
| Dashboard **Import** (file / text)    | Enterprise + builder access                              |
| Builder **Import** (append questions) | Enterprise; survey must be **Draft** or **pending** only |
| **Integration keys** (Claude MCP)       | Enterprise **org admin**                                 |
| Set status to Live                    | Any editor with access to the survey                     |

Check import is enabled (logged in): `GET /api/surveys/import/capabilities` → `{ "surveyImport": true }`.

---

## 2. Review workflow (human in the loop)

```text
Import (any channel) → pending → human QA in builder → Draft or Live
```

1. Import completes → dashboard shows **pending** (distinct from **Draft**).
2. Open the survey in the builder — the import review bar lists open items; each flagged question shows its own callout (missing options, stubs, matrix defaults, broken skips).
3. Fix or **Mark reviewed** on each item. Choice options clear automatically once added.
4. In survey metadata, set **Draft** or **Live** (Live asks to confirm if review flags remain).
5. Optional: use **Preview** before going Live.

**Append import** adds questions to an existing survey. Allowed only when status is **Draft** or **pending**. Append to **Live** surveys is blocked.

---

## 3. Dashboard — file or text import

1. Ensure the org is on **Enterprise**.
2. Click **Import** in the dashboard header.
3. **Download template** (Excel or text sample) if needed.
4. Choose **File** or **Text outline**.

### File tab

- Upload `.xlsx` (recommended) or `.csv` (Items/Options layout must match).
- Use the template workbook: sheets **Survey**, **Items**, **Options** (+ **README** for humans).

### Text outline tab

Paste plain text using **ReScope text outline** rules (blank line between blocks; lines starting with `#` are comments):

| Pattern | Question type |
|---------|----------------|
| Stem, then lines starting with `()` | `single_select` |
| Stem, then lines starting with `[]` | `multi_select` |
| “Select all that apply” in stem | `multi_select` |
| `@dropdown` + stem + `()` options | `dropdown` |
| Stem + one `____` line | Short `open_text` |
| Stem + multiple `____` lines | Long `open_text` |
| `@matrix` + stem + `row:` / `col:` lines | `matrix` |
| `@page_break` alone | Page break |
| `@text_block` (+ title) + body lines | Text block |
| `@nps`, `@slider`, `@date`, … | Same keys as QuestionTypes (structure via Options / Matrix / Cascade / Items columns) |
| Option line suffix `{screenout}` / `{terminates}` | Screening option |
| Option line suffix `{exclusive}` | Multi “none of the above” |

Full reference: `public/templates/survey-import-text-outline-sample.txt` and workbook sheet **QuestionTypes**. Use **Insert sample outline** in the modal for a quick test.

### After import

- You are taken to the builder (or refresh the dashboard list).
- Read any **warnings** (e.g. partial/advanced types).
- Survey status remains **pending** until you change it.

---

## 4. Builder — append questions

1. Open a **Draft** or **pending** survey.
2. Click **Import** in the builder header.
3. Paste a text outline (same rules as above).
4. Questions are appended to the end of the survey.

Codes in the import block are remapped automatically (no collision errors).

---

## 5. Workbook structure (Excel / CSV)

**Required sheets:** Survey, Items, Options  
**Optional sheets:** Logic, Matrix, Cascade  
**Reference sheets (humans / AI):** README, Authoring, QuestionTypes

Regenerate the reference workbook: `node scripts/dev/generate-survey-import-template.mjs`.

### Sheet: Survey

Two columns: `key`, `value` (one setting per row).

| key | Example | Notes |
|-----|---------|--------|
| title | Customer satisfaction study | Required for a useful import |
| internalName | CSAT wave 1 | |
| surveyCode | CSAT01 | |
| description | … | Optional |
| clientName / topicName / surveyTypeName | Exact Platform list names | Optional |
| showCoverPage | Y / N | Default Y |
| startButtonText | Start | |
| onePerPage | Y / N | Default Y — inserts page breaks between questions on create |
| disableBackButton | Y / N | Typical **Y** on screeners |
| showProgressBar | Y / N | Default Y |
| fingerprinting | Y / N | Enables device fingerprint with recommended signals |
| navigationLockAllPagesSeconds | 10 | Blank = off; forces dwell on every page |
| terminateTitle / terminateMessage | … | Screenout copy |
| completeTitle / closedTitle / closedMessage / redirectTitle / redirectMessage | … | Optional screen copy |

### Sheet: Items

| Column | Required | Notes |
|--------|----------|--------|
| code | Yes | Unique, e.g. `Q1`, `PB1` |
| itemType | Yes | `question`, `page_break`, `text_block` (`group` / `termination_block` stubs OK) |
| questionType | For questions | See QuestionTypes sheet |
| text | For questions | Question stem |
| required | Optional | `Y` / `N` (default Y for choice) |
| multiline | Optional | `Y` for long `open_text` |
| randomizeOptions | Optional | `Y` / `N` |
| terminationLogic | Optional | `if_any` (default) or `if_none` (with Logic sheet) |
| branchLogic | Optional | `if_any` / `if_none` |
| branchNoneTargetCode | Optional | Page-break code or `__start__` |
| navigationLockSeconds | Optional | On `page_break` only — per-page dwell |
| title / content | Text blocks | |
| scaleMin / scaleMax / scaleStep | Optional | Slider range |
| minLabel / maxLabel / instruction | Optional | Slider, NPS, star end labels / copy |
| showNumbers / showScore | Optional | Slider ticks / NPS score (`Y`/`N`) |
| stars / allowHalf / ratingIcon | Optional | Star rating (`star` \| `heart` \| `thumb`) |
| dateFormat / minDate / maxDate | Optional | Date (`inherit` \| `MM/DD/YYYY` \| `DD/MM/YYYY` \| `YYYY-MM-DD`) |
| leftLabel / rightLabel / centerLabel / showCenter | Optional | Bipolar side labels |

`phone` needs no config columns — stem alone is enough (no `partial`).

### Sheet: Options

| Column | Required | Notes |
|--------|----------|--------|
| questionCode | Yes | Must match Items.code |
| optionCode | Yes | Unique, e.g. `Q1_O1` |
| text | Yes | Option / list label |
| terminates | Optional | `Y` = screenout when this option is selected (choice types) |
| isExclusive | Optional | Multi-select “none of the above” |

Used for **choice** answers (`single_select` / `multi_select` / `dropdown`), **list labels** (`ranking`, `constant_sum`, `maxdiff`, `textbox_list`, `card_sort`), and **image choice labels** (`image_choice_single` / `image_choice_multi`). Image **files** are not imported — upload in the builder (`IMAGE_ASSETS` review).

**Do not** put `terminates=Y` on options when the rule is “selected *only* this / lacking any of X”. Use **Logic** + `terminationLogic` instead.

### Sheet: Logic (optional)

| Column | Notes |
|--------|--------|
| questionCode | Item code the rule hangs on |
| action | `terminate` or `branch` |
| optionCodes | Comma-separated option codes (choice types) |
| matchMode | `any` (default) or `all` |
| targetPageCode | Required for `branch` — page_break code or `__start__` |
| note | Optional cause / builder label |
| ruleType | Soft: `choice` / `matrix` / `text` / `date` / `slider` (coerced from question type) |
| textOperator / textValue / textValue2 | Date, slider, and text rules |
| matrixRowCode / matrixColumnCodes | Matrix cell rules |

**Supported at runtime (Phase 5):** choice `optionCodes` on single/multi/dropdown; matrix row/col codes on `matrix`; text on `open_text`/`phone`; date/slider value rules on those types.

**Not supported via Excel Logic** (warns `LOGIC_UNSUPPORTED`): bipolar, ranking, constant_sum, maxdiff, card_sort, textbox_list, cascade, nps, star_rating, semantic_diff, image choice. Still out of scope: piping, visibility graphs, termination-block graphs, external redirect rows.

**Combo screenout pattern** (e.g. must use espresso *or* capsule *or* filter):

1. On Items: `terminationLogic = if_none`
2. On Logic: one `terminate` row with `optionCodes` = the qualifying options (`matchMode=any`)

Terminates when **none** of those options are selected.

**Skip-to-page:** `action=branch` + `targetPageCode` of a later page break. Only add when the brief needs routing.

### Sheet: Matrix (optional)

| Column | Notes |
|--------|--------|
| questionCode | Question code |
| axis | `row` / `col` (matrix); `left_col` / `right_col` (bipolar); `pair` (semantic_diff) |
| text | Label (for `pair`: left pole) |
| rightText | Required when `axis=pair` — right pole |
| code | Optional stable code (`Q8_R1`) for Logic refs |

**Matrix grid:** `row` + `col`. **Bipolar:** `row` + `left_col` + `right_col`; optional Items columns `leftLabel` / `rightLabel` / `centerLabel` / `showCenter`. **Semantic diff:** `axis=pair` with `text` + `rightText`.

If omitted, matrix / bipolar / semantic keep builder defaults (warning).

### Sheet: Cascade (optional)

| Column | Notes |
|--------|--------|
| questionCode | Cascade question code |
| l1 | Level-1 label (required) |
| l2 | Level-2 label (optional) |
| l3 | Level-3 label (optional) |

One row per leaf path (or partial path). Duplicate L1/L2 labels under the same parent are deduped. Optional Items columns `level1Label` / `level2Label` / `level3Label` set dropdown captions.

### Senior authoring (AI / agency)

Workbook sheet **Authoring** encodes judgment rules. Summary:

- Hard single-choice screenouts → `terminates=Y`
- “Lacks any of…” multi-select → `if_none` + Logic
- Skip logic only when the brief requires it — do not invent branches
- Screener defaults: `onePerPage=Y`, `disableBackButton=Y`, `fingerprinting=Y` (online); leave dwell lock blank unless specified
- Do not turn on every setting on every survey

### Question types (import tiers)

Canonical keys match the builder (`questionHelpers.js`). Workbook sheet **QuestionTypes** lists every type with text-outline hints.

Tiers: `shared/surveyImport/questionTiers.js`. Phase type groups + non-goals: `shared/surveyImport/excelSheetContract.js`.

- **Tier A (full structure):** all importable types after Phase 7 — choice, open text, matrix, list types, bipolar/semantic, scale/date/phone, cascade, image choice labels, page break, text block
- **`partial` flag:** set when a type *needs* Options / Matrix / Cascade / typeConfig and that structure is missing — independent of tier (`PARTIAL_TYPE` + type-specific warnings)
- **Tier B:** reserved / empty (`TIER_B_PARTIAL`) — no stubs after Phase 7 promote
- **Choice without Options rows:** still imports (pending); warning `CHOICE_OPTIONS` — add options in builder before Live
- **Image choice:** labels import; binaries stay builder-only (`IMAGE_ASSETS` / `needsImages`)
- **Soft fields:** blank/invalid `ruleType`, `matchMode`, unknown `questionType`, messy codes are coerced (defaults / `open_text`) with warnings — import should not 422 on AI workbook noise
- **Legacy JSON aliases** (normalized on import): `max_diff` → `maxdiff`, `semantic_differential` → `semantic_diff`, `bipolar` → `bipolar_matrix`, `image_choice` → `image_choice_single`

`settings.onePerPage` in JSON/workbook import inserts page breaks between questions when enabled.

**Create import always lands `pending_review`.** Human QA stays required for every fidelity phase.

### Excel fidelity — non-goals

Excel / schema v1 import is **survey structure**, not filled fieldwork. Unless product expands scope, do **not** add: binary images; full piping or visibility graphs; termination-block multi-condition graphs; respondent answer data.

### Excel sheet contracts (Phase 0)

| Sheet | Status | Role |
|-------|--------|------|
| Survey | Required | Key/value survey meta + settings |
| Items | Required | Item codes, types, stems, logic modes |
| Options | Required | Choice answers; also list labels for ranking / constant_sum / maxdiff / textbox_list / card_sort |
| Logic | Optional | Terminate / branch rules (choice + matrix codes) |
| Matrix | Optional | Matrix rows/cols; bipolar `left_col`/`right_col`; semantic `pair` + `rightText` |
| Cascade | Optional | `l1` / `l2` / `l3` tree for cascading dropdowns |
| README / Authoring / QuestionTypes | Reference | Humans + AI |

Column details stay in §5 sheet tables above (do not duplicate in JS until a parser/template reads them).

### Excel fidelity roadmap

| Phase | Goal | Done when |
|-------|------|-----------|
| **0** | Baseline | Stub map + non-goals + Phase 1+ todo tests — **done** |
| **1** | List types via Options | `ranking`, `constant_sum`, `maxdiff`, `textbox_list`, `card_sort` real labels; clear `partial` when Options present — **done** |
| **2** | Grid / scale | `bipolar_matrix` + `semantic_diff` real axes/pairs — **done** |
| **3** | Items typeConfig | `slider` / `nps` / `star_rating` / `date` / `phone` — **done** |
| **4** | Cascade tree | 3-level tree without builder paste — **done** |
| **5** | Logic parity (structure only) | Supported Logic round-trips; unsupported warn — **done** |
| **6** | Image labels only | Labels/flags; images builder-only — **done** |
| **7** | Promote tiers | All importable types Tier A; `partial` = missing structure; template + docs match — **done** |

**Order:** 0 → 1 → 2 → 3 → 5 (choice/matrix) → 4 → 6 → 7.

**Tests:** `scripts/tests/unit/survey-import-phase-roadmap.test.mjs` + `scripts/tests/fixtures/survey-import/`. Remove `{ todo: true }` when implementing that phase.

**Implementation rule:** KISS/DRY — reuse `buildItems` / Options / Matrix paths; no parallel import stacks; delete stub-phase rows and `partial` flags as types graduate; no speculative sheets/columns in code until that phase needs them.

---

## 6. Integration API keys & Claude MCP

### Create a key

1. **Platform settings** → **Integration keys** (Enterprise admin).
2. **Create key** — label e.g. `Claude MCP`.
3. Copy `rsk_live_…` immediately — it is **shown once**.
4. Paste into Claude as the connector `authorization` header value: `Bearer rsk_live_…`.

### Revoke a key

Integration keys → trash icon on the key. Claude (and any HTTP client) using that key receives **401**. Create a new key and update the connector header.

### Claude MCP

Claude Web / Desktop connects to Rescope as a **remote MCP custom connector**. Claude turns a screening brief into schema v1 and calls the `create_preview_survey` tool.

**Endpoint (Streamable HTTP):**

```http
POST /api/integrations/v1/mcp
```

- **Auth:**
  - Prefer header: `Authorization: Bearer rsk_live_…`
  - Also accepted: `X-Rescope-Api-Key: rsk_live_…`
- **No browser session / CSRF** — API key only.
- Enterprise gate; rate-limited per organization.

**Claude setup**

1. Platform settings → Integration keys → create a key (copy once).
2. Claude → Connectors → Add custom connector.
3. Server URL: `https://<public-host>/api/integrations/v1/mcp` (see local testing below).
4. Authentication: **No sign-in**.
5. Request headers: `authorization` = `Bearer rsk_live_…` (include the `Bearer ` prefix).
6. Paste a screening brief; Claude should call `create_preview_survey` and return a `builderUrl` (`{APP_URL}/#/builder/{surveyId}`).

**Tool:** `create_preview_survey` — args include `title`, `items[]` (schema v1: all Tier A ∪ Tier B `questionType` keys, terminate/branch logic, matrix/cascade/typeConfig), optional `externalId` / survey metadata, and `settings` (onePerPage, disableBackButton, showProgressBar, fingerprinting, navigationLockAllPages, screen copy). Always creates `pending_review`.

### Local testing

Claude’s remote connectors connect **from Anthropic’s cloud**, not from your laptop. A URL like `http://localhost:3003/...` or `http://127.0.0.1/...` will fail with “enter a public https:// URL”.

| Goal | How |
|------|-----|
| **Real Claude ↔ local API** | Run `npm run dev:docker`, then expose the API with a **public HTTPS tunnel on port 443** (e.g. Cloudflare Tunnel or ngrok) to `127.0.0.1:3003`. Paste `https://<tunnel-host>/api/integrations/v1/mcp` into Claude. |
| **Without Claude (API check)** | Create a key, then call MCP with curl against `http://127.0.0.1:3003` (see below), or run `npm run test:survey-import`. |
| **Production** | Use your live app host (same origin as `/api`). |

**curl MCP smoke (local, no Claude):**

```bash
# Initialize (optional) then tools/call — replace KEY
curl -s -X POST 'http://127.0.0.1:3003/api/integrations/v1/mcp' \
  -H 'Authorization: Bearer rsk_live_YOUR_KEY' \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{
    "jsonrpc":"2.0","id":1,"method":"tools/call",
    "params":{
      "name":"create_preview_survey",
      "arguments":{
        "title":"Local MCP smoke",
        "externalId":"local-mcp-001",
        "items":[{
          "code":"Q1","itemType":"question","questionType":"single_select",
          "text":"Pick one",
          "options":[
            {"code":"Q1_O1","text":"A"},
            {"code":"Q1_O2","text":"B"}
          ]
        }]
      }
    }
  }'
```

Optional HTTP import (same auth/create path as the MCP tool, useful for fixtures):

```http
POST /api/integrations/v1/surveys/import
```

```bash
curl -s -X POST 'http://127.0.0.1:3003/api/integrations/v1/surveys/import' \
  -H 'Authorization: Bearer rsk_live_YOUR_KEY' \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: my-test-001' \
  -d '{"schemaVersion":1,"externalId":"my-test-001","survey":{"title":"curl import test"},"items":[{"code":"Q1","itemType":"question","questionType":"single_select","text":"Pick one","options":[{"code":"Q1_O1","text":"A"},{"code":"Q1_O2","text":"B"}]}]}'
```

**Success (HTTP import):** `201` with `surveyId`, `revision`, `status: "pending_review"`, optional `warnings`.  
**Validation failure:** `422` with `errors[]`. **Not Enterprise:** `403` `IMPORT_NOT_INCLUDED`.

---

## 7. Staff API (session cookie)

Used by the ReScope UI (`VITE_USE_API=true`):

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/surveys/import/capabilities` | `{ surveyImport: boolean }` |
| POST | `/api/surveys/import` | Multipart file, form `text`, or JSON body |
| POST | `/api/surveys/import/validate` | Validate canonical JSON without saving |

**Append (JSON):** `mode: "append"`, `surveyId`, `revision` (current from GET survey), plus `items[]`.

---

## 8. Testing checklist

1. [ ] Org on **Enterprise** (vendor console or billing).
2. [ ] `GET /api/surveys/import/capabilities` → `surveyImport: true`.
3. [ ] Download template → upload unchanged → **pending** survey with 4 questions.
4. [ ] Text outline sample → same.
5. [ ] Create integration key → curl MCP or HTTP import → pending survey → open builder.
6. [ ] Repeat same `externalId` → idempotent (same `surveyId`).
7. [ ] Revoke key → **401**; new key works.
8. [ ] Append on **Draft** survey → items grow.
9. [ ] Append on **Live** survey → **422** `IMPORT_STATUS_LOCKED`.
10. [ ] Set **Live** → public preview works.
11. [ ] Claude MCP (public HTTPS URL or tunnel) → `create_preview_survey` → open `builderUrl`.

**Automated:** `npm run test:survey-import` (unit + integration; integration needs API on `PORT` from `.env`). Unit coverage includes sheet contracts / Phase 0 roadmap (`survey-import-phase-roadmap.test.mjs`) and workbook Logic fixtures.

---

## 9. AI / MCP prompt hints

When Claude / ChatGPT / Gemini builds a workbook or schema v1 JSON (including MCP `create_preview_survey`):

- Prefer the Excel template sheets (Survey / Items / Options / Logic / Matrix) or text outline; JSON uses the same item fields.
- `schemaVersion: 1` only.
- Follow **Authoring** sheet: only settings and logic the brief needs.
- **All builder question types** (Tier A ∪ Tier B): `single_select`, `multi_select`, `dropdown`, `open_text`, `date`, `phone`, `matrix`, `bipolar_matrix`, `maxdiff`, `card_sort`, `constant_sum`, `slider`, `nps`, `star_rating`, `ranking`, `textbox_list`, `semantic_diff`, `cascade`, `image_choice_single`, `image_choice_multi`. MCP enumerates the same keys.
- Screening: simple fails → `terminates: true` / `terminates=Y`; combo multi-select → `terminationLogic: if_none` + Logic/`terminationRules`.
- Skip-to-page: `branchRules` with `targetPageCode` of a later `page_break` (or `__start__`). Only when the brief requires routing.
- Settings via MCP `settings` / Survey sheet: `onePerPage`, `disableBackButton`, `showProgressBar`, `fingerprinting`, `navigationLockAllPages` (force-stay all pages), per-page `navigationLockSeconds` on page breaks, terminate/complete/closed/redirect copy.
- Screener defaults: `onePerPage`, `disableBackButton`, fingerprinting on; leave dwell lock blank unless specified.
- Matrix grids: emit Matrix sheet rows/cols (or `matrixRows` / `matrixColumns` in JSON).
- Use builder `questionType` keys (`maxdiff`, `semantic_diff`, `bipolar_matrix`, `image_choice_single`, …). Legacy aliases above are accepted.
- Partial types: still emit `questionType` and `text` so the stub appears in the builder.
- Example production-shaped workbook: `public/templates/coffee-consumption-habits-screener.xlsx`.

---

## Related docs

- [DEVELOPMENT.md](DEVELOPMENT.md) — local `dev:docker`, ports, seed accounts.
- [OPERATIONS.md](OPERATIONS.md) — production operations.