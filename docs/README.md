# Documentation federation

This repository keeps its documentation in two git submodules so that public
product documentation and private program documentation have separate homes,
history and access control.

## Layout

| Path | Repository | Visibility | Contents |
| --- | --- | --- | --- |
| `docs/README.md` | this repository | public | This federation guide. |
| `docs/public/` | https://github.com/enerBydev/blood-Super-Skills-docs.git (HTTPS) | public | Product documentation for v0.2.1: requirements, architecture, API, testing, observability (5 pillars), harnesses, provenance, release, installation and publishing guides, versioning reference, ADRs (ADR-0001..ADR-0011), README index and manifest (25 files). |
| `docs/internal/` | git@github.com:enerBydev/blood-Super-Skills-docs-internal.git (SSH) | private | Program records for v0.2.1: program, roadmap, issue catalog with PR/merge SHAs (17 issues), file plan, quality gates with measured metrics, risk register with residuals, operations, decision log (D-001..D-028), evaluation log and `evidence/ISS-001..ISS-010` + `ISSUE-026/030/031/032/033/038/043/SUMMARY.md` plus manifest (33 files). |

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

`.gitmodules` declares `branch = main` for both docs submodules and
`update = none` for `docs/internal`. Recursive clones — including
`git clone --recurse-submodules`, `git clone --recurse-submodules --shallow-submodules`
(as used by Dependabot), and `git submodule update --init --recursive` — skip
`docs/internal` by policy, so they never fail on private SSH access and leave
the superproject clean.

Public documentation is served over HTTPS and needs no credentials:

```bash
git submodule update --init docs/public
```

Internal documentation requires SSH access to the private repository. Because
of `update = none`, initialize it explicitly by overriding the update policy
for that command:

```bash
git -c submodule.docs/internal.update=checkout submodule update --init docs/internal
```

To initialize both explicitly, override the policy and list both paths:

```bash
git -c submodule.docs/internal.update=checkout submodule update --init docs/public docs/internal
```

Public-only clones and CI should initialize `docs/public` explicitly with
`git submodule update --init docs/public`.

## Updating (pin by commit)

The superproject pins each docs repository to an exact commit through its gitlink;
both docs submodules declare branch `main` in `.gitmodules` (`docs/internal` also
declares `update = none`), but submodule contents are never edited directly from
this repository's commits.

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
  the SSH URL above, with no credentials embedded. Parsing follows git-config
  semantics: section and key names are case-insensitive, quoted values and
  inline `#`/`;` comments are handled, branch/update metadata keys are accepted,
  legacy dotted `[submodule.x]` sections are rejected, duplicate section names
  are rejected, and the file must declare exactly these two submodule sections
  (any unexpected extra submodule section fails).
- `docs/README.md` exists.
- Each audited docs repository has `README.md`, `FILE-MANIFEST.md` and its
  required files.
- `FILE-MANIFEST.md` covers every file in that repository exactly once (including
  itself), and every listed path exists. The inventory is the first Markdown
  table whose first header cell is a path-like name (`File`, `Files`, `Path`,
  `Paths`, `File path`, `Filepath`, `Relative path`; case-insensitive). If no
  table has such a header, the first Markdown table is used. Additional
  explanatory tables are ignored.
- Symlinks inside a docs repository are handled explicitly: in-repository
  symlinks are accepted and must be listed in `FILE-MANIFEST.md`; broken
  symlinks and symlinks whose target lexically or physically escapes the docs
  repository are rejected with `symlink-invalid`.
- Relative Markdown links resolve within the docs repository. Inline links and
  images are extracted with balanced bracket and parenthesis matching (link text
  may contain `[nested]` brackets and destinations may contain `(parentheses)`,
  including angle-bracket destinations with `)` and images nested inside
  clickable links), and reference definitions are checked. Local `.md`/`.markdown`
  targets validate their `#anchor` against GitHub-style heading slugs (fenced
  code ignored, intraword underscores preserved such as `snake_case_name`,
  emphasis markers removed, duplicate headings get `-1`/`-2` suffixes, setext
  headings and explicit `<a id>` supported); pure same-file `#anchors` are
  skipped. Links inside fenced code, indented code, inline code and HTML
  comments are ignored; CommonMark indentation is respected so nested list
  items, list continuations and 4-space/tab paragraph continuation lines stay
  prose (indented code cannot interrupt a paragraph), while indented code
  (including inside blockquotes) is ignored; an unindented ATX heading
  terminates a list. Relative links in the superproject's `docs/README.md` are
  audited too (resolved against the repository root, with the same anchor
  checks). External scheme URLs and `mailto:` are ignored.
- Placeholder detection is prose-only. Fenced code, indented code
  (CommonMark-aware, including nested lists/blockquotes, while paragraph
  continuation lines stay prose), inline code, HTML comments (including
  unterminated comments), URLs (scheme, `mailto:`, `www.` and bare domains),
  inline/image
  destinations and titles (including images nested inside clickable links),
  and reference-definition targets/titles are stripped before scanning; link text
  and image alt text remain prose. Markers are the uppercase placeholder tokens
  defined in `scripts/audit-docs.mjs` at token boundaries: ASCII letters and
  digits block a match, while underscore, punctuation and whitespace are
  boundaries. Thus underscore-delimited uppercase variants (a marker followed by
  `_ITEM`, for example) are flagged, while lowercase prose (`todo`), pluralized
  uppercase forms, marker words followed by a digit and words such as
  `mastodon` are not.

The repository integrity tests additionally assert `branch = main` on both docs
submodules, `update = none` on `docs/internal`, and that a recursive clone with
`update = none` skips an unreachable private-like submodule while leaving the
superproject clean.

By default `docs/public` is required and `docs/internal` is audited only when
initialized. `--require-internal` makes a missing `docs/internal` a failure;
`--public-only` skips `docs/internal` even when present; `--json` emits a
machine-readable report. Exit codes: `0` success, `1` audit failure, `2` usage
error.

The real-repository tests in `tests/docs-audit.test.mjs` skip the public check
when `docs/public` is not initialized and run the internal check only when
`docs/internal/README.md` exists, so public-only CI stays green. The governance
test `tests/governance.test.mjs` additionally verifies required public/internal
documents, ADR index consistency, templates, version consistency and secret /
placeholder hygiene in public docs when the submodules are initialized.
