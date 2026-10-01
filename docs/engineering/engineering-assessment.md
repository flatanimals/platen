# Platen — Engineering Assessment (Forge Mission 1)

**Date:** 2026-09-17 (ET)  
**Author:** Forge (engineering assessment)  
**Scope:** Live app at `<local Platen checkout>` + remote `flatanimals/platen` (incl. merged PR #2), proposal + collection reviews under `prior_work/docs/`, and legacy trees under `prior_work/`.  
**Stance:** Prefer simple, modern, maintainable, affordable. Blue-sky rewrite only when the current path is wrong — it isn’t.

---

## 1. Executive take (blunt)

Platen is the right bet. The stack matches the locked decisions (SMB SaaS first, platform core, form+preview editor intent, open-stack PDF). In roughly a day of agent-driven commits you already have a real vertical slice: signup → account-scoped catalog (brands → packages → items) → projects → Playwright PDF download, plus a merged CSV import path on `main`.

It is also still a **thin vertical**, not a product. There is no tag/layout model (theme × media), no in-browser preview, no folders/sets, no object storage, no job queue, no tests, no CI, and roles are a boolean `isOwner` that nothing enforces. PDF and import both run **synchronously on the request path**. The local Mac checkout (`cc250b9`) is **one merge behind** origin `main` (`96ca3dc`, PR #2 CSV import); `platen-sync.tgz` already carries that tip.

Do **not** reopen a Laravel/PDFlib/multi-app rewrite. Steal domain vocabulary and import *workflows* from legacy; leave the frameworks, commercial PDF engine, satellite apps, and DIY SSO behind. Double down on hardening this TypeScript core until “login → catalog → project → trustworthy PDF” feels boring — then add depth.

---

## 2. Architecture direction (current vs needed)

### What the proposal locked (and code followed)

| Decision | Proposal | Live Platen |
|----------|----------|-------------|
| Name / product | Platen | Platen (nav, README, package) |
| GTM | SMB SaaS first, platform core | Single Next.js app, account tenancy |
| Web | Next.js App Router + TS | Next 14.2 + React 18 + Tailwind |
| DB | Postgres | Postgres 16 via docker-compose + Drizzle |
| Auth | Auth.js or Clerk | Auth.js v5 beta, credentials provider |
| PDF | HTML/CSS → Playwright (open stack) | `src/lib/pdf.ts` + Chromium |
| Editor MVP | Form + preview, not canvas | Forms only — **preview missing** |
| Import | v1.1 map→review→process | PR #2: preview→import (simplified) |
| Enterprise (SAML/SFTP, chain packs) | Later | Correctly absent |

### Shape today

```
Browser → Next.js (UI + Route Handlers + Auth.js JWT)
              │
              ├─► Postgres (accounts, users, brands, packages, items, projects, project_items)
              └─► Playwright Chromium (in-process, sync PDF)
```

### Shape needed next (still one deployable)

```
Browser → Next.js
              ├─► Postgres (+ unique constraints, maybe soft-delete)
              ├─► Object storage (R2/S3) for PDFs + future media
              └─► Job runner (Inngest/Trigger/BullMQ) for PDF + large import
```

Keep **one** TypeScript app. Do not resurrect separate “erp / proshop / manual / desktop / mobile” deployables. Hosted SSO later (WorkOS-class), not SimpleSAMLphp.

---

## 3. Live Platen: what’s solid / what’s thin

**Evidence bases:** local tree at PR #1 merge; origin/`platen-sync.tgz` at PR #2 (`96ca3dcd…`). ~4.4k LOC under `src/` locally; import adds ~883 LOC on `main`.

### Solid

1. **Stack honesty.** Matches the proposal without cargo-cult microservices. Drizzle schema is readable; docker-compose for Postgres is the right local DX.
2. **Tenancy habit.** Catalog and project APIs checked (`items`, `items/[id]`, `projects/.../pdf`) filter by `session.user.accountId`. Package FK checks verify package belongs to the same account before attach. Signup creates account + owner in one shot.
3. **Catalog hierarchy (PR #1).** Brands → packages → items with optional `packageId` and cascading UI (`PackageSelector`) is the right retail shape — closer to ct55/argo than a flat SKU list.
4. **PDF path exists end-to-end.** HTML/CSS grid (3-up letter), XSS-escaped fields, download via `Content-Disposition`. Choosing Playwright over commercial PDFlib is strategically correct for cost and maintainability.
5. **CSV import (PR #2, on `main`).** `/dashboard/import` + `/api/import` with papaparse, Zod row schema, preview summary, 5MB / 10k row caps, and idempotent upserts (brand by name, package by brand+name, item by SKU). This is a sane SMB-first import — not a port of the cx state machine, and that’s fine for now.
6. **Zod at API boundaries.** Create/update/signup/import validate inputs instead of trusting the client.

### Thin / debt (concrete)

| Gap | Evidence | Why it matters |
|-----|----------|----------------|
| **No preview** | Project page jumps straight to `/api/.../pdf` | Locked MVP was “form + preview”; users can’t trust print without a browser preview |
| **No Tag / layout model** | Schema has projects + project_items only | Legacy work product was project → tags with theme × media; today every item is the same shelf-tag card |
| **One PDF template** | Single HTML string in `pdf.ts` | No hang tag / price list; no template registry; hard to iterate designs |
| **Sync PDF on request** | `generatePDF` launches/reuses Chromium in the route | Large projects will time out; serverless/host limits will hurt |
| **Sync import + full-catalog load** | `performImport` loads all brands/packages/items into Maps | Fine for hundreds of rows; wrong for tens of thousands |
| **No object storage / history** | PDF returned as attachment only | No regenerate-from-history, no CDN, no media assets path |
| **Roles are decorative** | `isOwner` on user + JWT; no invite flow; no permission checks | Second user / staff / member cannot be modeled safely |
| **SKU uniqueness not in DB** | `items.sku` is `text().notNull()` only; uniqueness is app-level in import | Race / dual-create can duplicate SKUs per account |
| **No Next middleware** | Dashboard layout redirects; APIs self-check | Easy to forget auth on a new route |
| **No tests, no CI** | No `*.test.*`; `.github/workflows` 404 on remote | Two merged PRs with zero automated gate |
| **Auth.js credentials-only on beta** | `next-auth@5.0.0-beta.22` | Fine for private alpha; plan magic-link or Clerk/WorkOS before real customers |
| **Checkout drift** | Local `main` = `cc250b9`; origin = `96ca3dc` | Easy to review/build the wrong tree |
| **Manufacturer not first-class** | `manufacturerName` on brand only | Proposal “Must” listed manufacturers → brands → …; acceptable shortcut, document it |
| **Folders / sets absent** | Not in schema | Proposal Must; defer OK if consciously sequenced after PDF trust |

### Implementation quality notes

- **Good:** Account cascade FKs; consistent route patterns; Tailwind UI is plain but coherent; seed + README make the happy path demoable.
- **Rough:** `(session.user as any).accountId` everywhere (types exist in `auth-types.ts` but aren’t used consistently); global Playwright browser singleton with no shutdown hook; import “updated” counts increment even when only partial fields change; drag-and-drop is labeled but input is click-to-upload; password minimum length 6 was weak for anything beyond demo (raised to 8 for new passwords in `src/lib/password-rules.ts`; sign-in still accepts existing shorter passwords).
- **Deploy reality:** Playwright Chromium (~150MB+) must be installed in every runtime image — fine on Fly/Railway with a fat image, awkward on naive serverless.

---

## 4. Legacy: steal vs leave (per system)

Historical product names appear in folder paths only. Platen is the product.

### `source code/` (production suite snapshot, ~2019 mtimes)

| Steal | Leave |
|-------|-------|
| Domain vocabulary: Account, Brand, Package, Project, Tag, Template, Media, Folder | Laravel 5.1 / 4.2 / multi-app constellation |
| Inventory of **what PDF packs customers needed** (chain list as a *requirements backlog*, not code) | PDFlib generator PHP (~311 files) as something to port line-by-line |
| Mobile/API shape as “what field users did” | TagPad iOS, intranet as separate products |
| **erp:** SAML + SFTP as **enterprise tier requirements** (WorkOS + later SFTP intake) | SimpleSAMLphp, LDAP DIY, L4.2 connector code |

**Verdict:** Primary reference for “what production had to do.” Worst place to copy implementation.

### `coolertags/` (git working copies, ct-51 / proshop / manual / Shopify)

| Steal | Leave |
|-------|-------|
| ct-51 as diff against `source code` for late Vue/Mix frontend intent | Branding, Shopify storefront, HipChat-era ops |
| Proshop *concept*: staff-managed fonts/media/templates **inside** Platen admin later | Separate proshop/manual deployables |

### `ct55/` (SaaS-shaped L5.5)

| Steal | Leave |
|-------|-------|
| Cleanest **SaaS skeleton**: manufacturers→brands→packages→items, folders/sets, project layout = theme × media, Cashier-on-Account as future billing sketch | PDFlib binding, `Auth::loginUsingId(1)`, missing Retail model |
| Test/factory culture as a reminder Platen has none | PHP stack |

**Verdict:** Best conceptual model for Platen’s next schema expansions (layout, folders). Do not revive the app.

### `cx/alpha/` (enterprise import + templates)

| Steal | Leave |
|-------|-------|
| Import **workflow**: upload → map → validate → review → process; UUID import records; queued jobs | Dual manager/user portal complexity for SMB MVP |
| Awareness of chain/POS template diversity (hangtags, talkers, case cards…) | ~126 PDFlib template classes; Slack webhooks; Flysystem-era specifics |

**Verdict:** Platen PR #2 is a smart simplification of this. When import outgrows preview→import, steal the *state machine ideas*, not the PHP.

### `ct2/` (early shell + models package)

| Steal | Leave |
|-------|-------|
| Models package as domain archaeology (PdfGeneration logging, print jobs, richer Tag) | Incomplete app, Cashier stub without product |

### `ctnext/` (argo + grendel + beowulf + hrunting)

| Steal | Leave |
|-------|-------|
| API-first discipline (already approximated by Next route handlers) | Electron (beowulf), NativeScript (hrunting), Passport multi-client sprawl |
| grendel TagCaddy pages as UX inspiration for a **later** editor | “Four clients” platform fantasy |

### `tc-handoff/` (classic React editor)

| Steal | Leave |
|-------|-------|
| UX flows: folder/project explorer, tag table, generation trigger — for **parity checklist** when editor deepens | React 0.13 / Flux / webpack of 2019; do not revive |

### Cross-cutting leave list

- Commercial **PDFlib** unless a paying customer forces pixel parity that open tools cannot hit (locked: defer).
- DIY **SAML/SFTP** implementations.
- Multi-DB “SOT” experiments, HipChat/Pusher ops theater, marketing Shopify as core product.
- Any impulse to merge legacy trees into Platen.

---

## 5. Plan docs vs live app (gap matrix)

| Proposal capability | Priority | Status in Platen |
|---------------------|----------|------------------|
| Multi-tenant accounts + users/roles | Must | Accounts + users; **roles thin** (`isOwner` only) |
| Catalog manufacturers→brands→packages→items | Must | Brands→packages→items; manufacturer is a string field |
| Folders / sets | Must | **Missing** |
| Projects / tags; layout = theme × media | Must | Projects + items only; **no Tag, no layout** |
| PDF shelf / hang / price list | Must | **Shelf-like only** |
| Web editor (form + preview) | Must | Forms; **no preview** |
| Object storage | Must | **Missing** |
| CSV import map→review→process | Should (v1.1) | **Preview→import on `main`** (ahead of folders/preview) |
| Background jobs | Should | **Missing** |
| SFTP / SAML / billing / chain packs | Later | Correctly absent |

**Cross-check read:** Implementation raced ahead on catalog hierarchy + CSV (good for SMB demos) while skipping the locked “preview” and the structural Tag/layout model that makes PDF variety possible. Rebalance: **preview + template registry** before more import sophistication.

---

## 6. Risks

### Tech

- **Request-path Chromium** — timeouts, memory, cold start; hosting choice constrained.
- **No CI** — regressions will ship silently as agent PRs accelerate.
- **Schema softness** — no per-account unique SKU; no import audit table; JWT claims can drift from DB if user/account changes.
- **Auth.js beta + credentials** — session/security footguns; no email verification, reset, or invite.
- **Checkout/sync drift** — local vs GitHub vs tarball disagreement wastes review time.

### Product

- PDF looks “demo grocery,” not print-aisle ready; early users may bounce if preview/fidelity lag.
- Import without column mapping assumes *our* CSV template — real retailer files won’t match.
- SMB-first is locked, but legacy muscle memory may pull toward enterprise packs too early.

### Migration

- Greenfield is fine (proposal non-goal #7). If a legacy dump is later required, expect messy SKU/brand identity — design import idempotency (already started) and an `external_id` column *before* the first real migration attempt.
- Do not attempt big-bang data migration from Laravel MySQL into Platen as a launch blocker.

---

## 7. Recommended next technical bets (ordered, concrete)

1. **Align the trees + add a CI gate.** `git pull` local `platen` to `96ca3dc`; add GitHub Actions: `lint` + `tsc --noEmit` + `next build` on PR. Cheap insurance.
2. **In-browser tag preview + template registry.** Extract HTML/CSS templates from the inline string in `pdf.ts` into versioned templates (`shelf-basic`, later `hang-basic`). Project page shows preview (iframe or server-rendered HTML) before “Download PDF.” Honors the locked editor MVP.
3. **Schema hardening for catalog integrity.** Unique index on `(account_id, lower(sku))`; consider unique `(account_id, lower(name))` on brands; add `external_id` nullable for future imports; stop relying only on in-memory caches for identity.
4. **Async PDF (and large import) via jobs + object storage.** Put generated PDFs in R2/S3; return a signed URL; keep sync path only for tiny projects. Same queue later for CSV >1–2k rows. This is the affordability/ops bet that prevents a rewrite.
5. **Minimal Tag (or line-item) model + second template.** Even a thin `project_tags` (item_id, price_override, template_key, sort_order) unlocks promo pricing and hang vs shelf without a canvas editor. Steal the *idea* from ct55/tc-handoff, not the code.
6. **Auth & tenancy hygiene (parallelizable).** Use typed session helpers (kill `as any`); add `middleware.ts` matcher for `/dashboard` + `/api` (except auth); invite second user; gate destructive actions on `isOwner` or a real role enum.
7. **First real tests.** API tests for tenancy isolation (account A cannot read B’s items) and import upsert idempotency — highest ROI tests in this domain.
8. **Defer deliberately:** SAML, SFTP, Cashier/Stripe, chain PDFlib packs, Electron/mobile, folders until preview+PDF trust is real.

---

## 8. Open questions for Quinn / Meridian / Kern

**Quinn (product / GTM)**  
1. Is the next demo audience “owner uploads a CSV and prints shelf tags this week,” or “designer tweaks layout fidelity”? That chooses bet #2 vs deeper import mapping.  
2. Any named pilot chain whose art still matters in 2026, or is generic modern enough for 6–12 months?  
3. Confirm Platen as the external name (proposal still had a confirm question).

**Meridian (design / UX)**  
1. Preview fidelity bar: is HTML grid-on-letter acceptable for v1 print, or do we need die-cut / exact inch sizes immediately?  
2. Import UX: stick with fixed template, or invest in column-mapping (cx-style) soon?  
3. When folders appear, are they project organization, catalog organization, or both?

**Kern (platform / ops)**  
1. Target host (Fly / Railway / Render / other) given Playwright’s fat runtime — pick one and bake Chromium into the image.  
2. R2 vs S3 for first object store? Prefer whichever is cheapest + least IAM drama for a solo/small team.  
3. Job system preference: Inngest/Trigger.dev (less ops) vs BullMQ on the same box (more control)?  
4. Auth trajectory: stay on Auth.js through private beta, or jump to Clerk/WorkOS before first paying tenant?

---

## 9. Appendix — evidence snapshot

| Fact | Source |
|------|--------|
| Local HEAD | `cc250b9` Merge PR #1 brands→packages |
| Origin `main` | `96ca3dc` Merge PR #2 CSV import (2026-09-18 ~03:50 UTC / 11:50 PM ET Sep 17) |
| PR #2 files | `api/import/route.ts`, `dashboard/import/page.tsx`, Nav, papaparse, `fixtures/sample-catalog.csv`, README |
| CI | No `.github/workflows` on remote |
| Schema tables | accounts, users, brands, packages, items, projects, project_items |
| Legacy PDF scale | ~311 generator PHP in production suite; ~126 in cx; ~15 in ct55 |
| SAML/SFTP | Only under `prior_work/source code/erp/` |
| Proposal locks | SMB first; platform core; form+preview; open PDF; defer chain/PDFlib |

*Read-only assessment except creation of this file. No PRs opened. No secrets copied. Product branding in this document is Platen only.*
