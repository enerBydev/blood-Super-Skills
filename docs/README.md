# Documentation federation

This repository keeps its documentation in two git submodules so that public
product documentation and private program documentation have separate homes,
history and access control.

## Layout

| Path | Repository | Visibility | Contents |
| --- | --- | --- | --- |
| `docs/README.md` | this repository | public | This federation guide. |
| `docs/public/` | https://github.com/enerBydev/blood-Super-Skills-docs.git (HTTPS) | public | Product documentation: architecture, installation and publishing guides, versioning reference, ADRs. |
| `docs/internal/` | git@github.com:enerBydev/blood-Super-Skills-docs-internal.git (SSH) | private | Program records: program, quality, operations, evidence and evaluation indexes. |

Each docs repository inventories every one of its own files in its
`FILE-MANIFEST.md` (`docs/public/FILE-MANIFEST.md` and
`docs/internal/FILE-MANIFEST.md`). Manifest updates belong in the docs repository
commit, not in this repository.

## Public vs internal classification

- If a document describes **how the product works** (architecture, behavior,
  interfaces, installation, publishing, versioning, decisions that shape the
  product), it belongs in `docs/public/`.
- If a document describes **how the program is run, measured or evaluated**
  (phases, issue catalog, schedules, quality gates, review protocols, operations,
  evidence logs, risk registers, evaluation plans and results), it belongs in
  `docs/internal/`.
- When in doubt, classify as internal. Moving a document from internal to public
  later is a deliberate, reviewable change; leaking program details is not.

Never commit secrets, credentials or internal-only program details to
`docs/public/`.

## Initialization

Public documentation is served over HTTPS and needs no credentials:

```bash
git submodule update --init docs/public
```

Internal documentation requires SSH access to the private repository:

```bash
git submodule update --init docs/internal
```

Both can be initialized explicitly in one command:

```bash
git submodule update --init docs/public docs/internal
```

> Warning: `git clone --recurse-submodules` and `git submodule update --init --recursive`
> also initialize the private internal repository. If SSH authentication for
> `docs/internal` fails, the command can abort before or while checking out the
> public documentation. Public-only clones and CI should initialize `docs/public`
> explicitly with `git submodule update --init docs/public`.

## Updating (pin by commit)

The superproject pins each docs repository to an exact commit through its gitlink;
submodule contents are never edited directly from this repository's commits.

Update order:

1. Merge the documentation change in the docs repository (`docs/public` first, then
   `docs/internal` if it depends on the public change; each commit updates that
   repository's `FILE-MANIFEST.md` when files change).
2. In this repository, check out the exact merged commit inside each submodule:
   ```bash
   git -C docs/public fetch origin
   git -C docs/public checkout <public-commit-sha>
   git -C docs/internal fetch origin
   git -C docs/internal checkout <internal-commit-sha>
   ```
3. Run the docs audit and the regular gates:
   ```bash
   npm run docs:audit          # public + internal when initialized
   npm run docs:audit:public   # public only (no private access required)
   npm run docs:audit:internal # requires both, including internal
   npm test
   ```
4. Stage the new gitlinks and commit this repository:
   ```bash
   git add docs/public docs/internal
   git commit -m "docs: pin docs submodules"
   ```
   Record both pinned commits in the commit message or handoff. Avoid relying on
   branch tips or `git submodule update --remote` in automation: the committed
   gitlink is the source of truth.

If only one docs repository changed, update and commit just that gitlink in the
same way.

## Audit rules

`node scripts/audit-docs.mjs` (zero dependencies) validates:

- `.gitmodules` maps `docs/public` to the HTTPS URL above and `docs/internal` to
  the SSH URL above, with no credentials embedded.
- `docs/README.md` exists.
- Each audited docs repository has `README.md`, `FILE-MANIFEST.md` and its
  required files.
- `FILE-MANIFEST.md` covers every file in that repository exactly once (including
  itself), and every listed path exists.
- Relative Markdown links resolve within the docs repository (HTTP/HTTPS,
  mailto and anchor links are ignored).
- No pending placeholder markers remain (the uppercase placeholder tokens defined by
  `scripts/audit-docs.mjs`).

By default `docs/public` is required and `docs/internal` is audited only when
initialized. `--require-internal` makes a missing `docs/internal` a failure;
`--public-only` skips `docs/internal` even when present; `--json` emits a
machine-readable report. Exit codes: `0` success, `1` audit failure, `2` usage
error.
