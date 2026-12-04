# Git & Branching Conventions

All commits, branches, and pull request titles in Wrangler follow [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/#specification).

## Commit Messages

Structure every commit message as:

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

### Specification Rules

1. **Type (REQUIRED)**: Start with a lowercase noun indicating the kind of change:
   - `feat`: introduces a new feature (correlates with SemVer `MINOR`).
   - `fix`: patches a bug (correlates with SemVer `PATCH`).
   - Additional allowed types: `build`, `chore`, `ci`, `docs`, `perf`, `refactor`, `revert`, `style`, `test`.
2. **Scope (OPTIONAL)**: A lowercase noun (or comma-separated nouns) in parentheses naming the affected codebase area, e.g., `feat(upload):`, `fix(json-compare):`, `feat(upload,export):`.
3. **Breaking Indicator (OPTIONAL)**: Append `!` immediately before `:` when the commit introduces a breaking change, e.g., `feat(api)!: remove legacy v1 export endpoint`.
4. **Colon & Space (REQUIRED)**: Follow the type/scope/! prefix with `: ` (colon and single space).
5. **Description (REQUIRED)**: A concise, imperative summary immediately after `: ` (e.g., `add output scope selector`), with no trailing period.
6. **Body (OPTIONAL)**: Provide additional context separated from the description by one blank line. May contain multiple newline-separated paragraphs.
7. **Footers (OPTIONAL)**: Separate from the body (or description if no body) by one blank line. Use git trailer format `<token>: <value>` or `<token> #<value>` where `<token>` uses `-` instead of spaces (e.g., `Refs: #33`, `Closes: #28`, `Reviewed-by: Senior Cyber`).
8. **Breaking Changes**: Indicate breaking changes via `!` in the header, a `BREAKING CHANGE: <description>` (or `BREAKING-CHANGE: <description>`) footer, or both (correlates with SemVer `MAJOR`). `BREAKING CHANGE` / `BREAKING-CHANGE` MUST be uppercase.
9. **Atomic Commits**: Split changes that span multiple commit types into separate commits rather than combining unrelated types.
10. **Reverts**: Use type `revert` with a footer referencing the reverted commit SHA(s), e.g., `Refs: 676104e`.

### Examples

```text
feat(upload,export): auto-select new Source Files and add Output Scope selector
```

```text
fix(json-compare): keep sticky table header aligned during horizontal scroll

Closes: #28
```

```text
feat(api)!: require schema_id on transform requests

BREAKING CHANGE: `/api/transform` no longer accepts inline schema definitions.
```

## Branch Naming

Create a dedicated branch from an up-to-date `main` for every change using the format:

```text
<type>/<kebab-case-description>
```

Optionally include the GitHub issue number when tied to an issue:

```text
<type>/<issue-number>-<kebab-case-description>
```

### Branch Rules

- `<type>` MUST be a valid Conventional Commits type (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`, `style`, `revert`).
- Use lowercase letters, digits, and hyphens only (`[a-z0-9-]+`).
- Examples: `feat/multi-file-output-scope`, `fix/28-json-compare-scrolling`, `docs/conventional-commits`.
- Delete merged branches after the Pull Request lands.

## Pull Requests

- Format every Pull Request title as a valid Conventional Commits header (`<type>[optional scope][!]: <description>`) so squash merges preserve a spec-compliant commit history on `main`.
- Reference closing issues in the PR body (e.g., `Closes #28`).
