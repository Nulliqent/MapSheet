# Wrangler Coding Standards

All new and modified code in `backend/` and `frontend/` follows **SOLID** principles alongside the module boundaries in [docs/ARCHITECTURE.md](./ARCHITECTURE.md).

## SOLID Principles

### Single Responsibility (SRP)
- Give each module, class, React component, and hook one clear reason to change.
- Keep transport/routing (`backend/app/api/`), Excel parsing & cleanup (`backend/app/excel/`), mapping/validation (`backend/app/mapping/`), and persistence (`backend/app/storage/`) strictly separated.
- In `frontend/`, separate pure domain logic and state transformations (e.g., cleanup evaluators, parsers, formatters) into plain TypeScript modules under `frontend/src/utils/` or custom hooks, leaving React components focused on rendering and user interaction.
- Extract cohesive subcomponents when a view accumulates distinct responsibilities (e.g., banners, popovers, audit tables, pagination bars).

### Open/Closed (OCP)
- Extend behavior by adding new strategies, handlers, or rule evaluators rather than growing long `if`/`elif`/`switch` chains across existing callers.
- Model transform operations, **Merge Fill Rules**, **Row Ignore Rules**, and validation checks as composable, data-driven rules or registries so adding a new rule type leaves existing orchestration untouched.

### Liskov Substitution (LSP)
- Ensure any implementation of a shared protocol, interface, or base type honors its contract: same preconditions, postconditions, return shapes, and error semantics.
- Keep rule evaluators, repository adapters, and React component variants interchangeable wherever their base type is accepted.

### Interface Segregation (ISP)
- Keep interfaces, Python `Protocol`s, and React component prop types narrow and consumer-specific.
- Pass only the fields, callbacks, and slice of state a module or component actually uses rather than forwarding whole app-state objects or fat service facades.

### Dependency Inversion (DIP)
- Depend on abstractions (`Protocol` / narrow interfaces / injected callables or props) at architectural boundaries rather than hard-coding concrete storage, filesystem, or HTTP clients inside domain logic.
- Inject repositories, temp stores, and clocks/configs into FastAPI routes and services (via FastAPI dependencies or constructor/function arguments) so domain logic stays testable in isolation.
- In `frontend/`, keep API transport behind `frontend/src/api/` and pass data/callbacks into presentational components rather than coupling UI components directly to `fetch`.

## Applying Standards to Existing Code

- Apply these standards to all new code and to every module touched during a change.
- Prefer small, cohesive extractions in the files you modify rather than unrelated repo-wide rewrites.
