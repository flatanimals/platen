# Platen docs conventions

**Canonical home:** `<local Platen checkout>/docs/` (also the GitHub `flatanimals/platen` `docs/` tree).

All Platen team writing — product, eng, design — goes here. Do **not** drop new Platen docs under `prior_work/docs/` or `tags/docs/`.

## Layout

| Folder | Owner | What belongs |
|--------|--------|--------------|
| `product/` | Meridian | Briefs, ICP, roadmap, PRDs, gap lists |
| `engineering/` | Forge | Assessments, tech design, ADRs-in-progress, runbooks |
| `brand/` | Kern | Positioning, visual system, UX flows, references |
| `decisions/` | Quinn / team | Locked proposals, decision records |
| `legacy/` | (index only) | Pointers into `prior_work/docs/` reviews — no duplicate bodies |

## Rules

1. **One write location.** New doc → correct folder under `platen/docs/`. Update the root `docs/README.md` index when you add something lasting.
2. **Kebab-case filenames.** Prefer `product-brief.md`, not `Product Brief.md`. Ordered packs may use `01-…`, `02-…` (see `brand/`).
3. **No CoolerTags branding** in Platen docs. Legacy names only as historical evidence.
4. **prior_work stays archaeology.** Collection reviews stay in `prior_work/docs/`. Keep them out of this repo. If a review informs a decision, cite it; don’t fork the file into product/.
5. **Stubs at old paths.** If something moved, leave a short stub at the old path pointing here so channel links still work.
6. **GitHub.** Docs ship with the app repo. Prefer editing on Mac under `platen/docs/` then commit/PR (or ask Quinn to sync).
7. **Secrets.** Never put credentials, customer PII dumps, or raw price books with real accounts into docs.
8. **Status line.** Top of lasting docs: product name, owner, status (`draft` \| `active` \| `superseded`), date.

## Who posts where

- Channel summaries can stay short; **canonical detail is always the file under `docs/`**.
- Quinn synthesizes for Fletch; team still owns their folders.
