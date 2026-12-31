# Contribution guidelines

Suggest a resource by opening an issue or editing [README.md](README.md) in a pull request. Include the link and a short note about what you tried, learned or built with it.

## What belongs here

- Recommend something specifically for the [Blood programming language](https://blood-lang.org). A small example that explains one tricky concept is welcome.
- Check that the resource is public, documented, and still usable. For a tool or library, look for a working example or clear setup instructions.
- Search the list for the project and its URL. If a similar entry exists, explain what the new one helps readers do differently.
- Mention any compiler version or platform you tested in your issue or pull request. Blood changes quickly, so flag any known compatibility limits.

## How to add an item

Pick the most specific section and use the project’s own name. Keep each section in alphabetical order, except for Official resources, which follows the steps of a first project. Getting started collects guides written for Awesome Blood. Add third-party lessons under Tutorials and exercises.

Link to the original documentation, repository or tutorial. Describe one concrete use in a short sentence that starts with a capital letter and ends with a period.

```markdown
- [Bloodlings](https://github.com/matsilva/bloodlings) - Fix one compiler error or failing test at a time in a local editor.
```

Keep each entry on one line. Leave out rankings, star counts and promotional claims. If you add a section, update **Contents** and check its link in the Markdown preview.

## How to update or remove an item

For a broken link, renamed project, or outdated description, send the correction directly. If a project has moved, link to its maintained home.

## The website

Use Node.js 24 and run `npm ci` followed by `npm run dev`. Run `npm run lint`, `npm run check`, `npm test` and `npm run build` before submitting a change. Then use `npm run check:dist` to check the generated sitemap, canonical URLs, structured data, internal links and assets. Use `npm run preview` to inspect the static output.

### Directory and content

[Written in Blood](https://awesome-blood.com/written-in-blood/) uses the resource list in [README.md](README.md). Every `##` resource section has a matching file in [src/categories](src/categories). For example, [code-examples.md](src/categories/code-examples.md) supplies the search title, description, topic and questions for Code examples. A `###` heading in the README adds a subgroup to its category sidebar.

Link to a GitHub repository root to generate a project page under `/written-in-blood/owner/project/`. Links to individual files, issues, README anchors and external websites keep their original destinations.

Publish [guides](src/guides), [comparisons](src/comparisons) and [documents](src/documents) as Astro content entries. The filename supplies the URL. The guide and comparison indexes update automatically. Use [the ownership guide](src/guides/ownership.md) as a template. To feature a guide in the list too, add its full `https://awesome-blood.com/` address under [Getting started](README.md#getting-started).

List related README entries by their exact names in `resources`. Link between articles with relative paths such as `../compiler-errors/`. A category page sits one level deeper, so use `../../compiler-errors/` there. The site resolves links to its own articles in the README under the deployment path.

Edit [the general questions](src/sections/questions.md) or [the cheatsheet](src/documents/cheatsheet.md) directly. Check code samples against the Blood version named on the page.

### Topics, types and tasks

List a project once under its primary resource type. The website can show it in several [topics](https://awesome-blood.com/written-in-blood/) while keeping one project URL. The [repository explorer](https://awesome-blood.com/written-in-blood/repositories/) includes every repository, even when its topic or platform is unknown.

The [classifier](src/classify.ts) uses README groups, project names, descriptions and GitHub tags. To correct a type, add a topic or specify supported platforms and targets, edit [classifications.json](src/data/classifications.json). Use the exact GitHub owner and project name. For example, the following entry places a framework in two topics.

```json
{
  "erkamyaman/blood-native": {
    "type": "Framework",
    "topics": ["mobile-development", "desktop-gui"],
    "platforms": ["iOS", "Android"],
    "targets": ["Native"]
  }
}
```

Only supply fields you know. Each explicit field replaces the automatic labels for that field. The site also includes projects chosen as [topic starting points](src/discovery.ts) at the top of each topic.

Each [task collection](src/tasks.ts) groups existing project and guide links by what a reader wants to accomplish. Reference a project by `owner/repo` or a local guide by its path, such as `/databases/`. Give each choice a short explanation of when to use it and finish the collection with something readers can try.

### Repository coverage

The [README](README.md) lists projects by category with a short description of each. The [supplemental index](src/data/repositories.md) also covers experiments, archived repositories and projects that use Blood for only part of their codebase. Both lists feed directory search, repository pages and stats. A listing does not establish that the code builds or runs with your compiler.

We checked GitHub's canonical owner and name, public availability and default branch. We merged aliases and skipped unavailable links, redundant copies, superseded components and projects outside the list's scope. We included tools specifically for Blood, such as editor extensions, even when they use another implementation language.

To feature an indexed repository, move its link from `src/data/repositories.md` to the appropriate README section and add a description. To extend the index, add a line in the form `- [owner/name](https://github.com/owner/name)` under the owner's initial and refresh the snapshot to record the Blood files. Check both lists for duplicates, including changes in capitalization. Builds only refresh measurements for listed repositories.

### Playground

The [playground examples](src/playground/examples.ts) run in a Web Worker with the [browser standard library](playground/std) and a WebAssembly build of the Blood compiler. The static site includes the compressed compiler. Running the site or the tests requires no local Blood installation.

To rebuild the compiler, use Blood 0.0.26, Clang with WebAssembly support and `wasm-ld` on your path. Check out [this exact Blood revision](https://github.com/anomalyco/blood/tree/5e39bf1df33b6f948a10ad29dc8060682bf0233d) and run `playground/build.sh /path/to/blood` from this project. The script uses a temporary copy. It reuses compiler test helpers at specific line numbers, so review those ranges before upgrading. Run `npm test` to check the resulting module against the examples.

The [WebAssembly guide](src/guides/webassembly.md) uses a separate precompiled scoring function. If you change that example, follow the guide and copy the resulting `score.wasm` to `public/examples/`. Check the slider at four, five and six hits against the [playground walkthrough](src/guides/playground.md).

### GitHub stats and deployment

The build reads `GITHUB_TOKEN` or `GH_TOKEN` to refresh [the public repository snapshot](src/data/repositories.json). Keep credentials in the build environment. GitHub Pages supplies its read-only token automatically. Without a token, local builds use the saved snapshot.

The [collector](scripts/refresh-stats.ts) requests GitHub metadata in batches and reuses source counts for unchanged commits. For changed repositories it reads the default branch at a specific commit without running project code. Each project page links to the revision measured. Failed requests preserve the previous observation. A dash in the table means a measurement is unavailable.

Stats count physical lines in `.blood` files, including comments and blank lines. Shared files count in every repository that contains them.

The Pages workflow sets `SITE_URL` to `https://awesome-blood.com/` for the build and the pre-upload checks. The custom domain serves the site from the root. If you deploy a fork under a project path, change `SITE_URL` in the workflow to the full public URL including that path.

## Written in Blood badges

Any Blood project can use these badges. Paste the Markdown for your preferred style into your README. Awesome Blood hosts the SVG and the badge links back to the resource list.

| Style | Preview | Markdown for your README |
| --- | --- | --- |
| Classic | ![Written in Blood](public/badges/written-in-blood.svg) | `[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/)` |
| Dark | ![Written in Blood](public/badges/written-in-blood-dark.svg) | `[![Written in Blood](https://awesome-blood.com/badges/written-in-blood-dark.svg)](https://awesome-blood.com/)` |
| Light | ![Written in Blood](public/badges/written-in-blood-light.svg) | `[![Written in Blood](https://awesome-blood.com/badges/written-in-blood-light.svg)](https://awesome-blood.com/)` |

Use the [badge picker](https://awesome-blood.com/badges/) to copy HTML or download a standalone SVG.

## Mentioned in Awesome Blood

Listed projects can also use `[![Mentioned in Awesome Blood](https://awesome.re/mentioned-badge.svg)](https://awesome-blood.com/)` in their README.
