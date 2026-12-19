# Security Policy

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security problems.

Email **support@goplaten.com** with:

- A short description of the issue and impact
- Steps to reproduce (or a proof of concept)
- Affected version / commit if known

We will acknowledge receipt and work with you on a fix and disclosure timeline.

## Secrets and local config

- Copy `.env.example` to `.env.local` — never commit `.env`, `.env.local`, or real credentials.
- Demo seed logins in the README are for local/dev only; rotate anything that ever touches a shared environment.
- Production uses Auth.js sessions, CSRF origin checks on mutating API routes, password rules, and tenant-scoped queries. See `docs/eng/deploy-plan.md` and Trust docs under `docs/trust/`.

## Scope notes for researchers

- Multi-tenant isolation (account-scoped queries) is in scope.
- Demo passwords (`demo123`) and fixture catalogs are intentional and out of scope as “credential leaks.”
- Do not test against production tenants you do not own.
