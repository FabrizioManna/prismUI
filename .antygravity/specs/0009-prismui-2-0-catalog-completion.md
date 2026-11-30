# Spec: PrismUI 2.0 Catalog Completion and npm Release

**Date**: 2026-11-30
**Status**: Complete
**Sequence**: 0009

## Goal
Complete the 2.0 component catalog listed in `README.md` (section "Component catalog (2.0 target)"), merge
`feat/glassmorphism-framework` into `main` and publish `@fabrizio.manna/prismui@2.0.0` to npm under the `latest` tag.

## Scope

### 1. Missing components
All components follow the 2.0 rules in `CONTRIBUTING.md` (controlled, `static tagName` + `define.ts`, `prism-*`
events from `src/core/events.ts` only, tokens only, mobile first, WCAG 2.2 AA, English + Italian strings). APIs follow
`MIGRATION.md` §5–§7 and `docs/getting-started.md`.

| Entry | Elements | Notes |
|---|---|---|
| `avatar` | `prism-avatar`, `prism-avatar-group` | `src`, `name`, `initials`, `size: xs…xl`; image → initials → icon fallback; `prism-load` / `prism-error`; group with `max` and "+N" overflow |
| `divider` | `prism-divider` | horizontal / vertical, optional label, separator semantics |
| `visually-hidden` | `prism-visually-hidden` | screen-reader-only content, optional focusable mode (skip links) |
| `stat` | `prism-stat` | `label`, `value` + `formatOptions`, `delta`, `trend: up \| down \| flat`, `invert-trend`, `description`; trend never by colour alone; no events |
| `progress` | `prism-progress` | `value`, `min`, `max`, `label`, `indeterminate`, `variant`, `tone`; `role="progressbar"` |
| `slider` | `prism-slider` | form-associated; single or range; marks; `prism-input` while dragging, `prism-change` on release; APG keyboard |
| `file-upload` | `prism-file-upload` | form-associated; uploads nothing; `files` and `fileStates` owned by the app; `prism-change` (`pick`/`drop`/`paste`/`remove`/`reset`), `prism-remove` |
| `calendar` | `prism-calendar` | APG date grid; controlled `value` and `view-month` (`prism-view-change`) |
| `date-picker` | `prism-date-picker` | form-associated; native picker on coarse pointers, calendar popover otherwise; `prism-invalid` for rejected text |
| `time-picker` | `prism-time-picker` | form-associated; native picker on coarse pointers, listbox popover otherwise |

Each component ships with a browser acceptance suite (`AC-<NAME>-NN`), axe checks and a Storybook story.

### 2. Integration
- Register every new entry in `src/index.ts`.
- Update `README.md`, `MIGRATION.md` and `docs/getting-started.md`: the catalog is complete and 2.0.0 is on npm.

### 3. Release
- `npm run check` green.
- Fast-forward `main` to the feature branch and push it.
- Remove `"private": true`, add `publishConfig.access: public`, publish `2.0.0` with the `latest` dist-tag.

## Acceptance criteria
- [x] All entries above exist under `src/components/` and are exported from `src/index.ts`.
- [x] `npm run check` passes.
- [ ] `main` contains the 2.0 work and is pushed to `origin`.
- [ ] `npm view @fabrizio.manna/prismui dist-tags.latest` returns `2.0.0`.
