# Platen docs

Development documentation for the Platen app. **Convention:** see [CONVENTIONS.md](./CONVENTIONS.md).

Internal operations, business, go-to-market, finance, product planning, brand, and trust docs are kept separately in a private repository and are not part of this public repo.

## Index

### Engineering
- [Engineering assessment](./engineering/engineering-assessment.md): live app + legacy steal/leave, next bets
- [Phase 1 distributor MVP](./engineering/phase1-distributor-mvp.md)
- [Demo seeds](./engineering/demo-seeds.md): demo tenants and walkthroughs
- [Preview demo](./engineering/preview-demo.md)
- [E2E tests](./engineering/e2e.md)
- [PDF performance](./engineering/pdf-performance.md)
- [Print changed](./engineering/print-changed.md)
- [Shopify CSV import](./engineering/shopify-csv-import.md)
- [Template measurements](./engineering/template-measurements.md)
- [Theme gallery](./engineering/theme-gallery.md)
- [Theme gallery registry fit](./engineering/theme-gallery-registry-fit.md)

### Operations runbooks
- [Tenant onboarding](./eng/tenant-onboarding.md): invite-only tenant creation with `npm run tenant:create`
- [Post-deploy smoke check](./eng/smoke-check.md): `npm run smoke`

### Evals & agents
- [Eval harness](../evals/README.md): CSV graders + MCP/tool-use suite (`npm run eval`)
- [README — Agent interface (MCP)](../README.md#agent-interface-mcp): `npm run mcp`, tool table, client config
- [MCP server (engineering)](./engineering/mcp.md): architecture and safety defaults

## Security

See [SECURITY.md](../SECURITY.md) for how to report a vulnerability.
