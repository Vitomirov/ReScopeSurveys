# Rescope Surveys — Product context

**Audience:** sales, pricing, investor/partner presentations.  
**Rule:** claim only what ships today. Sources: `shared/billing/planCatalog.js`, `shared/billing/planFeatures.js`, builder registries, import/MCP code, and ops docs (`ARCHITECTURE.md`, `OPERATIONS.md`, `SURVEY_IMPORT.md`).

Catalog dollar amounts are **marketing defaults**, not a locked public price list — plan changes are manual (`selfService: false`), and copy already says final rates are confirmed before billing.

---

## 1. What the product is

Rescope Surveys is a **browser-based survey authoring and delivery platform** for market-research agencies:

- Multi-tenant **hosted SaaS** (many orgs on one VPS + Postgres)
- Optional **self-hosted single-tenant** (same Docker images, customer-owned DB)
- Real fieldwork: public survey links, PII-capable responses, staff per organization

It is **not** a full enterprise research suite (no SPSS/crosstabs product, no sample marketplace, no Stripe checkout, no multilingual survey runtime).

---

## 2. Question types (builder + taker)

Canonical list: `src/utils/survey/questions/questionHelpers.js` (**20** question types).

| Group | Types |
|-------|--------|
| Choice | Single select, multi select, dropdown, cascading dropdown (3 levels), image choice (single / multi) |
| Text / input | Open text (short/long), textbox list, date, phone |
| Grid | Matrix grid, bipolar matrix |
| Scale | NPS (0–10), star/heart/thumb rating, semantic differential, slider |
| Advanced | Ranking, constant sum, MaxDiff, card sort |

**Structural items (not answer types):** page breaks, groups, text blocks, termination blocks.

All of the above are authorable in the builder and answered in the taker (registries must stay in sync — `npm run check:registries`).

---

## 3. Survey builder — what works

| Capability | Status | Notes |
|------------|--------|--------|
| Drag-and-drop structure | Yes | Flat `items` array; reorder, duplicate, delete |
| Autosave | Yes | Optimistic concurrency via survey `revision` |
| Preview | Yes | In-builder respondent preview |
| Visibility (show/hide) | Yes | Condition engine; AND/OR |
| Screen-out / termination | Yes | Per-option instant terminate; per-question rules (`if_any` / `if_none`); termination blocks |
| Skip / branch to page | Yes | Branch engine → page breaks |
| Answer piping | Yes | Prior answers into stems/options/text blocks |
| Option randomization | Yes | Per-question flag |
| External redirects | Yes | Rule-matched URL redirects mid-survey |
| Panel outcome redirects | Yes | Complete / screen-out / quota-full URLs; invitation params stored on responses and in CSV; optional max completes |
| Navigation / force-stay lock | Yes | Per-page and all-pages dwell |
| Cover page + branding surfaces | Yes | Logo, cover, start CTA; plan-gated brand kit / theme |
| Device fingerprinting | Yes | Configurable signals on survey settings |
| DNC (do-not-contact) | Yes | Email capture + per-survey DNC list |
| Branch test runner | Yes | Simulate completion / screen-out paths in builder |
| Clients / topics / survey types | Yes | Org metadata lists (admin) |
| Quotas (sample targets) | **No** | Not a product feature |
| Multilingual surveys / i18n runtime | **No** | UI language only as browser default; no translation packs |
| Collaborative live co-editing | **No** | Multi-seat editing via accounts; no CRDT/presence |
| Version history / restore | **Partial** | Revision counter for conflict avoidance, not a full version browser |

---

## 4. Import & AI-assisted creation

**Plan gate:** Enterprise only (`canUseSurveyImport`). Starter / Professional / Trial do not get Import UI or MCP.

### Channels

| Channel | What it does |
|---------|----------------|
| Excel / CSV workbook | Template sheets: Survey, Items, Options (+ optional Logic, Matrix, Cascade) |
| Text outline | Plain-text patterns → question types (see sample template) |
| Claude MCP | Remote MCP tool `create_preview_survey` via `POST /api/integrations/v1/mcp` |
| HTTP import API | Same schema as MCP (`POST /api/integrations/v1/surveys/import`) with integration API keys |

### Realistic AI story (for decks)

1. Brief → Claude (or another MCP client) → Rescope schema v1 → survey created as **`pending_review`**.
2. Human opens builder, clears review flags, sets **Draft** or **Live**.
3. Respondents only see **Live** surveys.

AI does **not** go Live automatically. Import is structure acceleration + human QA — not lights-out fieldwork.

### Import fidelity (honest limits)

- **Supported structure:** all builder question types for stems/options/grids/lists/scales/cascade (Phase 7 Tier A).
- **Image choice:** labels import; **image binaries stay builder-only**.
- **Logic via Excel/MCP:** choice, matrix, open text/phone, date, slider terminate/branch rules. Unsupported types warn (`LOGIC_UNSUPPORTED`).
- **Not imported:** piping graphs, full visibility graphs, termination-block multi-condition graphs, respondent answer data, binary assets.
- **Append import:** Draft / pending only — not Live.
- **File size:** import body/file up to **10 MB**.
- **MCP rate limit:** 30 requests / minute / org (with other API rate limits).

Detail: [SURVEY_IMPORT.md](SURVEY_IMPORT.md).

---

## 5. Fieldwork (respondent experience)

| Capability | Status | Notes |
|------------|--------|--------|
| Public links | Yes | `surveys.{domain}/{publicPath}`; optional `#/take/{id}` |
| Enterprise custom domain | Yes | Verified DNS + Caddy on-demand TLS |
| Embed on customer sites | Professional+ | Origin allowlist (Pro: 10; Enterprise: unlimited) |
| Progress bar / back button | Yes | Configurable |
| Validation | Yes | Required fields, type rules |
| Save mid-survey to server | **No** | Answers stay in the tab until Finish / terminate / redirect |
| Resume after close tab | **No** | `sessionStorage` only; refresh same tab can resume unfinished finish retry |
| Mobile browsers | Yes | Responsive taker (not a native app) |
| Panel product handoff | Optional | OAuth + `VITE_PANEL_URL` — separate panel product, not core SaaS |

Under load, finishes may return **202** and land in a Redis inbox before Postgres; the respondent still sees the end screen. Export may lag until the worker upserts. See [ARCHITECTURE.md](ARCHITECTURE.md#public-taker-under-load).

---

## 6. Data, analytics, export

| Capability | Status |
|------------|--------|
| Response statuses | `complete`, `terminated`, `partial`, `dnc` |
| Dashboard survey list + counts | Yes |
| Export Manager | Yes — filter by status/date; delete/clear |
| Download format | **CSV only** (plus blank CSV template from builder) |
| SPSS / Excel workbook export | **No** |
| Crosstabs / banner tables / significance | **No** |
| Live analytics dashboards / charts product | **No** (stats summaries exist; not a BI suite) |
| Webhooks on response complete | **No** (import/MCP integration keys only) |
| Zapier / Make | **No** |

Agencies should plan to export CSV into their usual analysis stack.

---

## 7. Multi-tenant SaaS — org, roles, security

| Topic | Reality |
|-------|---------|
| Tenancy | Organization-scoped data; missing cross-tenant resources → 404 |
| Roles | `admin` (org-wide), `editor` (own surveys), `platform_owner` (vendor console) |
| Seats | Enforced from plan catalog (invite acceptance checks seat caps) |
| Product grants | Builder / panel / both (panel requires panel OAuth config) |
| Auth | Cookie sessions, CSRF, rotating refresh tokens |
| MFA | Optional TOTP for enrolled `admin` / `platform_owner` |
| Invites / password reset / email verify | One-time links; production requires real SMTP |
| Billing processor | **None** — Platform Console assigns plan/status; manual invoices |
| Self-service upgrade/checkout | **Not implemented** |

---

## 8. Plans & feature gates (for pricing)

Source of truth: `shared/billing/planCatalog.js` + `shared/billing/planFeatures.js`.

| | Free Trial | Starter | Professional | Enterprise |
|--|-----------|---------|--------------|------------|
| Catalog price | $0 | **$49/mo** (catalog) | **$149/mo** (catalog) | Catalog **Contact us** / **$499/mo** internal list |
| Surveys | **5** | Unlimited | Unlimited | Unlimited |
| Seats | 1 | 5 | 25 | 100 |
| Brand Kit + survey theme overrides | — | — | Yes | Yes |
| Hide “Powered by” | — | — | Yes | Yes |
| Embed own sites | — | — | 10 origins | Unlimited |
| Custom survey domain | — | — | — | Yes (verified) |
| Brand lock | — | — | — | Yes |
| Survey import + MCP / API keys | — | — | — | **Yes** |
| Trial length (copy) | 14 days | — | — | — |

**Pricing hygiene**

- Treat catalog prices as **starting points** for negotiation; confirm before charging.
- Enterprise marketing highlights currently emphasize domain / brand lock / seats — **also sell import + Claude MCP** as the Enterprise differentiator (code-gated).
- Self-hosted is contractual entitlement on the same images — not a separate SKU in code.

---

## 9. What Rescope cannot do (do not overclaim)

Use this list in proposals so expectations stay honest:

1. **No automated Live surveys from AI** — always `pending_review` → human.
2. **No SPSS / crosstab / dashboard BI** — CSV out.
3. **No sample quotas / panel marketplace** built in (optional panel OAuth is adjacent).
4. **No Stripe/Paddle self-serve billing**.
5. **No SSO/SAML** as a shipped org feature (cookie auth + optional TOTP).
6. **No mid-survey cloud save / cross-device resume**.
7. **No full survey translation / multi-locale runtime**.
8. **No Zapier / response webhooks**.
9. **Import is not 100% of builder logic** — visibility graphs, piping, image binaries, some advanced terminate graphs stay manual.
10. **Single-VPS SaaS has finite concurrency** (next section) — large simultaneous fieldwork may need larger host or DB split.

Security posture is production-oriented but still evolving; see [SECURITY_CONTROLS.md](SECURITY_CONTROLS.md) and [SECURITY_AUDIT.md](SECURITY_AUDIT.md) before regulated-industry promises.

---

## 10. VPS & capacity limits (hosted SaaS)

Designed around a **single VPS** Compose stack: Caddy (host) → web (nginx) → api → Postgres + Redis.

| Tier (Hetzner-style) | Spec | Documented use |
|----------------------|------|----------------|
| CX22-class | 2 vCPU / 4 GB | Early SaaS; k6 design target |
| CX32-class | 4 vCPU / 8 GB | More headroom, heavier exports |

**Design target if k6 passes at 200 VUs** (`OPERATIONS.md`):

- ~**150–200 concurrent respondents**
- ~**30–40 concurrent dashboard users**
- p95 API latency under ~800 ms (test conditions; rate limits off in k6 overlay)

**Production rate limits that still apply** (Redis-backed; relaxed factor in non-prod):

| Path | Cap (approx.) |
|------|----------------|
| Public survey open / IP | 60 / min |
| Public survey open / survey (uncached) | 600 / min |
| Public finish / IP | 30 / min |
| Direct DB finish concurrency | 8; overflow → Redis inbox (**202**) |
| Import / MCP / org | 30 / min |
| General API body | 2 MB (import route 10 MB) |

**Ops realities for pricing SLAs**

- Nightly Postgres dumps + **off-host copy** are required for serious production; encryption-at-rest of backups is roadmap, not assumed shipped.
- Image rollback ≠ migration rollback.
- One API container can still OOM under extreme same-second connection piles; queued finishes in Redis AOF survive restart if Redis is configured as documented.
- Upgrade path: larger VPS or separate database host — not horizontal “infinite” scale out of the box.

---

## 11. Delivery models (commercial)

| Model | Data | Who operates | Fit |
|-------|------|--------------|-----|
| Hosted multi-tenant SaaS | Shared Postgres, org isolation | You | Agencies OK with shared infra |
| Self-hosted Docker | Customer DB volume | Customer | Data residency / isolation contracts |

Same codebase and Hub images. Self-hosted does not add features by itself — plan flags still apply unless you set the org to Enterprise (or equivalent) in that deployment.

---

## 12. One-slide capability summary

**Can:** build complex MR surveys (20 types + logic + piping + screen-outs), run public fieldwork with branding/embed/custom domain tiers, export CSV, gate Enterprise import from Excel/text/Claude MCP with human review.

**Cannot:** replace SPSS/BI, auto-publish AI surveys, self-serve charge cards, or promise unlimited concurrent respondents on a small single VPS.

**Sell Enterprise on:** custom domain, brand lock, seats, **and** import + AI/MCP authoring — not on analytics depth.

---

## Related docs

| Doc | Use |
|-----|-----|
| [SURVEY_IMPORT.md](SURVEY_IMPORT.md) | Import / MCP detail |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, taker under load, plans |
| [OPERATIONS.md](OPERATIONS.md) | Capacity, backups, Enterprise domain ops |
| [DEPLOY.md](DEPLOY.md) | First production deploy |
| [SECURITY_CONTROLS.md](SECURITY_CONTROLS.md) | Shipped security layers |
