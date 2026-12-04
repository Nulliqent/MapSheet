# Wrangler Agent Guide

- **Domain vocabulary**: Read [GLOSSARY.md](./GLOSSARY.md) before naming types, modules, endpoints, or UI labels; use its canonical terms and update it when new domain concepts are introduced.
- **Architecture & boundaries**: Read [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) before adding or modifying modules, API routes, storage, or Docker config; update it in the same change whenever those boundaries shift.
- **Decision history**: Check [docs/adr/](./docs/adr/) before altering runtime, Excel processing, or persistence choices; supersede the ADR when a decision changes.
- **Coding standards (SOLID)**: Read [docs/CODING_STANDARDS.md](./docs/CODING_STANDARDS.md) before writing, modifying, or reviewing backend or frontend code; apply SOLID principles to all new and touched code.
- **Git & branching**: Read [docs/GIT_CONVENTIONS.md](./docs/GIT_CONVENTIONS.md) before creating branches, committing changes, or opening pull requests; every commit, branch, and PR title must follow Conventional Commits v1.0.0.
- **Product & UI design**: Read [PRODUCT.md](./PRODUCT.md) and [.impeccable/surfaces/workspace.md](./.impeccable/surfaces/workspace.md) before building or editing frontend UI; write `DESIGN.md` from the finished build.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues (`Nulliqent/Wrangler`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.

### Team roles

Five-member subagent workflow (Junior Engineer, Senior Engineer, Senior Cyber, Senior Code-Smell Reviewer, Git & PR Manager) with mandatory review-fail-to-developer loop. See `docs/agents/team.md`.

