# Platen docs

Single home for Platen product documentation. **Convention:** see [CONVENTIONS.md](./CONVENTIONS.md).

## Index

### Product (Meridian)
- [Product brief](./product/product-brief.md) — ICP (beer wholesale), journeys, gaps, roadmap, non-goals
- [Shopify retailer skin PRD](./product/shopify-retailer-skin.md) — Shopify-first v1 scope + acceptance (sprint 2026-09-29)
- [Shopify catalog field map](./product/shopify-catalog-mapping.md) — Shopify CSV/GraphQL → brand/package/item, header aliases, gaps (Ops)
- [v1.1 "Print changed" PRD](./product/v1-1-print-changed.md) — change set from last import, review screen, acceptance
- [QA sweep 2026-09-29](./product/qa-sweep-2026-09-29.md) — 5-tenant pass/fail matrix on `a1d2afc`, issues #43–#53
- [Square + Lightspeed follow-on brief](./product/square-lightspeed-follow-on.md) — skins #2/#3: APIs, fees, field deltas, gated sequence (no build)
- [Pilot plan](./product/pilot-plan.md) — distributors + Shopify stores: cohort, onboarding script, metrics, must-ship
- [Demo script](./product/demo-script.md) — Live demo for sales calls (5-min distributor, 5-min Shopify, 60-sec short)
- [Demo video plan](./product/demo-video-plan-3min.md) — Shot-by-shot plan for 3-minute recorded demo

### Engineering (Forge)
- [Engineering assessment](./engineering/engineering-assessment.md) — live app + legacy steal/leave, next bets

### Brand & UX (Kern)
- [Brand pack](./brand/README.md)
  - [Positioning & voice](./brand/01-positioning-voice.md)
  - [Visual system](./brand/02-visual-system.md)
  - [UX flows](./brand/03-ux-flows.md)
  - [References](./brand/04-references.md)

### Finance (Platen Finance)
- [Phase 1 distributor price + infra](./finance/phase1-price-infra.md): $79/tenant lock, comps, lean stack
- [Unified pricing model](./finance/unified-pricing-model.md): both skins, one engine, two meters
- [Shopify retailer pricing model](./finance/shopify-retailer-pricing-model.md): per-location draft, Shopify billing, break-even
- [12-month P&L scenario](./finance/pnl-12mo-scenario.md): low/base/high illustrative ramps
- [Infra cost at 10 / 100 / 1,000 tenants](./finance/infra-cost-10-100-1000.md): sourced unit prices, sizing assumptions

### Trust (Platen Trust)
- [trust/phase1-data-inventory.md](trust/phase1-data-inventory.md): Phase 1 data inventory and must-nots
- [trust/shopify-waitlist-must-nots.md](trust/shopify-waitlist-must-nots.md): Shopify experiment 1 waitlist rules
- [trust/shopify-data-use-policy.md](trust/shopify-data-use-policy.md): Shopify minimum scopes, retention summary, listing data line
- [trust/shopify-webhook-spec.md](trust/shopify-webhook-spec.md): compliance and lifecycle webhook behavior and acceptance checks
- [trust/data-retention-matrix.md](trust/data-retention-matrix.md): every table, why it's kept, and when it's deleted
- [trust/privacy-policy-draft.md](trust/privacy-policy-draft.md): privacy policy for both skins (draft, needs counsel)
- [trust/terms-of-service-draft.md](trust/terms-of-service-draft.md): terms of service for both skins (draft, needs counsel)

### Decisions
- [Proposal / locked bets](./decisions/proposal.md)

### Legacy prior art (read-only index)
- [Legacy review index](./legacy/README.md) → bodies under `prior_work/docs/`

## Paths

- Local: `<local Platen checkout>/docs/`
- GitHub: `flatanimals/platen` → `docs/`
