# blood-sync

Update the BloodLang knowledge bundle from upstream and verify it.

Run inside the `blood-super-skill` repository:

```sh
node tools/cli.mjs sync      # fetch + SHA-verify upstream, rebuild index
npm test                    # deterministic test suite
node tools/cli.mjs validate # bundle/frontmatter/index checks
node tools/cli.mjs eval     # routing + golden QA
```

Then review `shared/source-lock.json` and `knowledge/manifest.json`, update
`VERSION`/`CHANGELOG.md`, and commit. The scheduled GitHub Actions workflow
`.github/workflows/blood-sync.yml` performs the same steps and opens a PR.