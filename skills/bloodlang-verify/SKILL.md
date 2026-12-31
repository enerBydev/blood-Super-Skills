---
name: bloodlang-verify
description: >-
  Verification, testing and security for Blood/BloodLang: test blocks, property-based tests with seeds/shrinking/replay, model checking with pkg/verify, deterministic task/clock simulation, fuzzing/differential/constant-time harnesses, TLS/cryptography audit status, GitHub Security Advisories, vulnerability disclosure, ownership-checker gaps, caps/FFI trust boundaries. Use before claiming Blood code is correct or safe, and for crypto/TLS/security questions. Para testing, verificacion y seguridad en Blood.
metadata:
  stack: bloodlang
  domain: verification-security
  blood_pinned: "v0.0.28"
---

# Blood verification & security skill

Load after `bloodlang` router for testing strategy, property/model verification,
security review, crypto/TLS questions or vulnerability handling.

## 1. Test pyramid in Blood

Canonical docs: `docs/guide/testing.md`, `pkg/verify/README.md`,
`docs/features/ownership-spec.md`, `.github/SECURITY.md` (all under
`knowledge/upstream/blood-core/`).

- **Unit tests:** sibling `*_tests.blood` or inline `test "name" { … }`; run
  `blood test [-k TEXT] [TARGET…]`. Non-test files trigger sibling tests + 1-hop
  callers; `--all-reaching` for huge selections.
- **Service replacement:** `provide { std.sys.MemFs }`,
  `provide { std.tasks.Tasks.Deterministic }` + `std.sys.Clock.Test/Fixed` make
  FS/time/concurrency deterministic.
- **Property tests:** `test "…" (seed: u64, mut random: std.Tape)` with
  `random.pick(...)`; failures shrink to minimal cases; rerun exact failure with
  the printed `--replay TOKEN` or `--seed N`; tune `--seeds`, `--trials`,
  `--shrink-probes`, `--fuzz N|Ns`.
- **Model checking / simulation:** `pkg/verify` explores every reachable state of
  finite models and runs simulation; see `pkg/verify/README.md` and the airlock
  example referenced by `site/llms.txt`.
- **Benchmarks as evidence:** `blood bench`, `--compare`, `--save`; repo-level
  reproducible receipts live in `anomalyco/blood-benchmarks` (route to ecosystem).
- **Fuzz/differential harnesses:** `tools/diff-fuzz` (cross-backend + incremental
  vs fresh), `tools/bsqlite-trust` (libFuzzer+ASan), `tools/mutants` (mutation
  catalog), `tools/own-shadow` (ownership verdict differential),
  `tools/mcp-conformance`, `tools/bconform` (CLI conformance).

## 2. What "verified" must mean in an answer

- Show the exact command and its output (`blood test`, `blood check`, `blood lint`,
  `blood build`). Do not claim tests pass without running them; if no toolchain,
  say **verification not run** and give the static reasoning only.
- `requires`/`ensures` are **runtime contracts, not proofs**.
- The ownership checker is pre-alpha and **accepts some unsafe programs**; a
  successful `blood check` is not a memory-safety proof. Known gaps are tracked in
  SECURITY.md and security advisories.
- `--dev` builds have no constant-time tests; never use real secrets in them.

## 3. Crypto / TLS: strict status

**Unaudited, do not use in production:** `std.crypto`, BLAKE3 in `std.hash`,
`pkg/bls`, `pkg/jwt`, `pkg/kzg`, `pkg/merkle`, `pkg/secp256k1`, `pkg/tls`,
`pkg/tls/io`, `pkg/http/tls`.

- Production path: provide `crypto.awslc.Sys/Live` and `tls.awslc.Sys/Live`
  (`allow_ffi: true`; wraps audited AWS-LC + Argon2; the Blood wrapper itself is
  new and not separately audited), or terminate TLS with Caddy/nginx/HAProxy/
  Cloudflare. Alternative: `tls.Disabled` for plain local HTTP.
- CI verification is **not an audit**: Wycheproof vectors (`tools/wycheproof`,
  C2SP), x509-limbo (`tools/tls-limbo`), BoGo (`tools/tls-bogo`), dynamic
  constant-time via `tools/ctgrind` (Valgrind) and binary-level `tools/binsec`.
  Gaps: no dynamic CT on arm64/hardware paths; Argon2 outside CT checks.
- Auditor onboarding: `pkg/tls/tls-audit-onboarding.md` (reproducible build,
  commit-freeze checklist, scope).

## 4. Security model and reporting

- Report vulnerabilities **privately** via
  <https://github.com/anomalyco/blood/security/advisories/new>; never public
  issues. Include component/version/commit, OS/arch, minimal reproducer, impact.
- **28 published GHSA** are captured in `knowledge/_meta/advisories.json` and
  summarized in the ecosystem dossier Appendix C. Review them before designing
  security-sensitive Blood code (recurring classes: view/lifetime UAF, capability
  escalation through derives/transitive deps, build-time code execution, symlink
  writes, TLS hostname/signature validation).
- Trust boundaries:
  - Downloaded packages cannot use `std.Unsafe` even with `allow_ffi`; only `std`,
    compiler and local FFI packages can. `allow_ffi: true` runs native code with
    full process privileges — it is not a sandbox.
  - Fetched packages requesting host services are refused unless granted;
    `caps` only constrain a package's own manifest, not caller-passed services.
  - Do not trust a repo-provided `.blood/` cache directory; delete and rebuild.
  - `~/.blood/calls.jsonl` is off unless `BLOOD_CALLS`; it records args/paths/
    timings/host/agent session id and is never transmitted.
  - `std.Map` has predictable hashing; use `std.SecureMap` for untrusted keys.
  - Windows support is experimental throughout 0.x.

## 5. Security/verification task workflow

1. Identify the claim class: memory safety, crypto/TLS, dependency capability,
   build/release, parser/untrusted input.
2. Read SECURITY.md + relevant GHSA + package README "CI verification coverage".
3. Propose the strongest available check: property/model test, fuzz harness,
   Wycheproof/Limbo/BoGo vector, CT analysis, or isolated build.
4. If the user asks for production crypto/TLS, give the AWS-LC/external-TLS
   guidance and the unaudited warning verbatim.
5. For compiler changes, add/extend the matching harness and run the finish gate
   from `bloodlang-compiler`.