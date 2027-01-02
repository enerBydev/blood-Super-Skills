<div align="center">

<img src="assets/blood-mark.svg" alt="Blood" width="96">

# Awesome Blood [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

A curated list of apps, libraries, tools, games and articles for the [Blood programming language](https://github.com/anomalyco/blood), a memory-safe systems language from [Anomaly](https://anoma.ly) that compiles to native code and WebAssembly.

[Get started](https://github.com/anomalyco/blood#get-started) · [Guide](https://github.com/anomalyco/blood/tree/HEAD/docs/guide) · [Packages](https://github.com/anomalyco/blood/tree/HEAD/pkg) · [Website](https://blood-lang.org) · [Add your project](#contributing)

<sub>Blood is open source and in early pre-alpha. Expect projects here to be experimental and to break between compiler releases.</sub>

</div>

<!-- This file is generated from README.template.md and projects.json. -->
[Programs](#programs) (114) · [Libraries](#libraries) (77) · [Tooling](#tooling) (14) · [Articles](#articles) (4) · [Resources](#resources) (10)

## Featured

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/context-dot-dev/blood-browser"><img src="https://github.com/context-dot-dev.png?size=128" width="96" height="96" alt=""></a><br>
<a href="https://github.com/context-dot-dev/blood-browser"><b>blood-browser</b></a><br>
<img src="assets/drops/drop-bright.png" height="44" align="middle" alt="6.2k stars"> <b>6.2k</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-browser.png?v=0dff161d90fc" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.14</code> 1d ago</sub><br>
<sub>A headless browser for scraping and automation that outputs HTML, Markdown and screenshots, and works with Playwright, Puppeteer, Selenium and MCP.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Heman10x-NGU/llama.blood"><img src="https://github.com/Heman10x-NGU.png?size=128" width="96" height="96" alt=""></a><br>
<a href="https://github.com/Heman10x-NGU/llama.blood"><b>llama.blood</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="331 stars"> <b>331</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/llama-blood.png?v=46f0b759e04d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.0.0</code> 5d ago</sub><br>
<sub>Runs GGUF language models on Apple Metal and NVIDIA CUDA, built for up to 16 local agents that share one long prompt.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Hona/marrow"><img src="https://raw.githubusercontent.com/Hona/marrow/HEAD/assets/brand/marrow-icon-256.png" width="96" height="96" alt=""></a><br>
<a href="https://github.com/Hona/marrow"><b>Marrow</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="80 stars"> <b>80</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/marrow.png?v=8f2a04e6fc14" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.31</code> today</sub><br>
<sub>A standalone Minecraft mod loader that attaches to unmodified vanilla Minecraft, with sandboxed mods and no Forge or Fabric.</sub>
</td>
</tr>
</table>

## Programs

[Command Line](#command-line) · [Developer Tools](#developer-tools) · [Productivity](#productivity) · [Media](#media) · [Games](#games) · [Demos & Examples](#demos--examples)

### Command Line

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/bawk"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/bawk"><b>bawk</b></a><br>
<sub>A POSIX awk with SIMD field scanning and a built-in lazy DFA regex engine, benchmarked against mawk and gawk.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/caspiano/blood-cloc"><img src="https://github.com/caspiano.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/caspiano/blood-cloc"><b>bcloc</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bcloc.png?v=b9fc2f9fb97f" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.1</code> 5d ago</sub><br>
<sub>Counts code, comments and blank lines by language.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bcsv"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bcsv"><b>bcsv</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bcsv.png?v=146b07b9c26c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Counts, selects, filters, slices and converts CSV and TSV files, and computes statistics on their numbers.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bdiff"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bdiff"><b>bdiff</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bdiff.png?v=56dff464a593" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>A diff that also shows files side by side, compares directories and applies unified patches.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/bdu"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/bdu"><b>bdu</b></a><br>
<sub>A disk usage analyzer with an interactive streaming TUI and scriptable modes, including JSON and ncdu export, with totals that match du to the byte.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/gonzalogjuka/bdupes"><img src="https://github.com/gonzalogjuka.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/gonzalogjuka/bdupes"><b>bdupes</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bdupes.png?v=46fc2dbd1abf" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 5d ago</sub><br>
<sub>Finds files with the same content on Windows, without changing or deleting anything.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/bfd"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/bfd"><b>bfd</b></a><br>
<sub>A parallel, drop-in replacement for fd that honours .gitignore, .ignore and .fdignore and supports fd&#x27;s file types, filters and exec.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/bgrep"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/bgrep"><b>bgrep</b></a><br>
<sub>A drop-in ripgrep replacement with rg&#x27;s flags and --json output, PCRE-style lookaround and backreferences, and built-in .gz and .zst search, with no C or PCRE2.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/bjq"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/bjq"><b>bjq</b></a><br>
<sub>A streaming jq with bindings, reduce and foreach, update operators, formatters and a pure-Blood regex engine, built for NDJSON.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ChaoticNebula5/bledout"><img src="https://github.com/ChaoticNebula5.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ChaoticNebula5/bledout"><b>bledout</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bledout.png?v=989ebe472241" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 7d ago</sub><br>
<sub>A timeline of when your Linux laptop was awake, asleep, off or died, with what sleep costs the battery, read from the systemd logs it already keeps.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/hyein-cbio/bless"><img src="https://github.com/hyein-cbio.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/hyein-cbio/bless"><b>bless</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bless.png?v=e0acec78167b" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.1</code> 8d ago</sub><br>
<sub>A terminal pager for fast navigation of large text and BGZF-compressed files.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps"><b>Blood apps</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-apps.png?v=50a0c8ab3f6c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>The official index of more than 20 command-line tools in the Blood repository, including versions of cat, sed and wc and a terminal app.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/mortezaom/bloodfetch"><img src="https://github.com/mortezaom.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/mortezaom/bloodfetch"><b>bloodfetch</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="10 stars"> <b>10</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodfetch.png?v=bb2c4fe3d67a" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.5</code> 4d ago</sub><br>
<sub>Shows OS, hardware and disk details next to your system&#x27;s logo on Windows, Linux and macOS.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/praveenperera/bloodground"><img src="https://github.com/praveenperera.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/praveenperera/bloodground"><b>Bloodground</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodground.png?v=fee8e801b103" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Five small standalone programs, including a graph auditor, a speaker diff for RTTM files and a Markdown indexer.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ilyasakin/bloodkit"><img src="https://raw.githubusercontent.com/ilyasakin/bloodkit/HEAD/docs/assets/bloodkit-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ilyasakin/bloodkit"><b>bloodkit</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="8 stars"> <b>8</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodkit.png?v=070ca2d5ebdf" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.2.0</code> 4d ago</sub><br>
<sub>A sandboxed Bash shell with an in-memory filesystem, for running scripts without touching the host. Try it at ilyasakin.dev/bloodkit.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bpm"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bpm"><b>bpm</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bpm.png?v=3f83ba5abaf9" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>An interactive process list you can sort, filter and view as a tree, and send signals from.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/gonzalogjuka/bport"><img src="https://github.com/gonzalogjuka.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/gonzalogjuka/bport"><b>bport</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bport.png?v=13c05360f476" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 5d ago</sub><br>
<sub>Shows which program is using a port on Windows, and closes it after asking.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bsort"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/bsort"><b>bsort</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bsort.png?v=55c18c6dd527" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Sorts text and binary records by field or byte offset, including files larger than memory.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/btoml"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/apps/btoml"><b>btoml</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/btoml.png?v=95f525cc4dc5" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Reads, queries and formats TOML files, and edits them without losing comments.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ishaan-jindal/btree"><img src="https://github.com/ishaan-jindal.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ishaan-jindal/btree"><b>btree</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/btree.png?v=54dd999912de" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.2</code> 9d ago</sub><br>
<sub>A rewrite of GNU tree that prints directory trees with tree&#x27;s flags, sorting and colours.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/gonzalogjuka/bwho"><img src="https://github.com/gonzalogjuka.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/gonzalogjuka/bwho"><b>bwho</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bwho.png?v=aafe1d23e450" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 5d ago</sub><br>
<sub>Shows which program is using a file or folder on Windows, and closes it after asking.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/aoprisan/ccsync/tree/main/blood"><img src="https://github.com/aoprisan.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/aoprisan/ccsync/tree/main/blood"><b>ccsync</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/ccsync.png?v=afb00f10b384" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 4d ago</sub><br>
<sub>Syncs and backs up Claude Code settings and sessions across machines. An experimental port of the Rust version, with unaudited encryption.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/nicolasLuduena/envbro"><img src="https://github.com/nicolasLuduena.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/nicolasLuduena/envbro"><b>envbro</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/envbro.png?v=2c8fe51bc925" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 9d ago</sub><br>
<sub>An encrypted local vault for development keys that you and your coding agents can look up or inject into commands.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/nicosuave/iceblood"><img src="https://github.com/nicosuave.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/nicosuave/iceblood"><b>Iceblood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="55 stars"> <b>55</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/iceblood.png?v=851be78c163e" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.5.0</code> today</sub><br>
<sub>Analytical SQL query engine for Apache Iceberg tables on object storage, written in Blood.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-lantern"><img src="https://raw.githubusercontent.com/OneNoted/blood-lantern/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-lantern"><b>Lantern</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/lantern.png?v=373ae8ec4246" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.14.0</code> 8d ago</sub><br>
<sub>A local full-text search engine for source trees, manuals and archives, with saved indexes.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Mvrxel/bloody-mrkdwn"><img src="https://raw.githubusercontent.com/Mvrxel/bloody-mrkdwn/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Mvrxel/bloody-mrkdwn"><b>mrkdwn</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/mrkdwn.png?v=0e18f543b8e6" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A fast CommonMark to HTML renderer that matches every CommonMark 0.31.2 example.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/raythurman2386/muninn-vault-lint"><img src="https://github.com/raythurman2386.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/raythurman2386/muninn-vault-lint"><b>muninn-vault-lint</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/muninn-vault-lint.png?v=d2ebad8081fe" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 9d ago</sub><br>
<sub>Finds broken wikilinks, missing headings and duplicate titles in a Markdown vault, without changing anything.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-quarry"><img src="https://raw.githubusercontent.com/OneNoted/blood-quarry/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-quarry"><b>Quarry</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/quarry.png?v=249f9bdd83f9" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.9.0</code> 8d ago</sub><br>
<sub>A small relational database that runs SQL queries over CSV files.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/raythurman2386/rook"><img src="https://github.com/raythurman2386.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/raythurman2386/rook"><b>rook</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/rook.png?v=39c8a00efe85" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A Starship-compatible cross-shell prompt in pure Blood, with 112 modules, TOML config, presets and shell hooks.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/satyakwok/runut"><img src="https://github.com/satyakwok.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/satyakwok/runut"><b>runut</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/runut.png?v=20b1e15d1acc" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.4.0</code> 5d ago</sub><br>
<sub>Finds failed requests in JSON and logfmt logs and groups them by the first problem seen.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/binoverfl0w/sennctl"><img src="https://github.com/binoverfl0w.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/binoverfl0w/sennctl"><b>sennctl</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/sennctl.png?v=db9661d50cba" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 7d ago</sub><br>
<sub>An unofficial Linux command line for Sennheiser MOMENTUM 5 headphones: noise control, equalizer, settings and devices.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Den1zzDev/Term1zz"><img src="https://github.com/Den1zzDev.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Den1zzDev/Term1zz"><b>Term1zz</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/term1zz.png?v=ca5c981d598e" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 7d ago</sub><br>
<sub>Sets up a terminal on Linux and macOS: installs command-line tools, applies themes and links dotfiles, with backups.</sub>
</td>
</tr>
</table>

### Developer Tools

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-atoll"><img src="https://raw.githubusercontent.com/OneNoted/blood-atoll/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-atoll"><b>Atoll</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/atoll.png?v=7461330e4f47" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.14.0</code> 8d ago</sub><br>
<sub>Builds, inspects and checks FAT disk images in regular files.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/saadel/bctx"><img src="https://github.com/saadel.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/saadel/bctx"><b>bctx</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bctx.png?v=2d5c6d5c38e0" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 4d ago</sub><br>
<sub>Indexes a codebase so coding agents can look up symbols, call graphs and the impact of a change, from the command line or over MCP.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ryuzcorp/blade"><img src="https://raw.githubusercontent.com/ryuzcorp/blade/HEAD/docs/logo.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ryuzcorp/blade"><b>BLADE</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="40 stars"> <b>40</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blade.png?v=653758d124d7" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A proof-of-concept Durable Objects runtime that runs JavaScript and TypeScript apps in PsychoScript, on one machine or on several sharing an S3 bucket.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Den1zzDev/bliggity"><img src="https://github.com/Den1zzDev.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Den1zzDev/bliggity"><b>bliggity</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="15 stars"> <b>15</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bliggity.png?v=76985bc6cfc5" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.1</code> 4d ago</sub><br>
<sub>A terminal Git client: an unofficial rewrite of ziggity that reads repositories without starting git.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-actionlint"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-actionlint"><b>blood-actionlint</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-actionlint.png?v=96ebe87dffd5" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Checks GitHub Actions workflow files, with actionlint&#x27;s messages.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/context-dot-dev/blood-browser"><img src="https://github.com/context-dot-dev.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/context-dot-dev/blood-browser"><b>blood-browser</b></a><br>
<img src="assets/drops/drop-bright.png" height="44" align="middle" alt="6.2k stars"> <b>6.2k</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-browser.png?v=0dff161d90fc" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.14</code> 1d ago</sub><br>
<sub>A headless browser for scraping and automation that outputs HTML, Markdown and screenshots, and works with Playwright, Puppeteer, Selenium and MCP.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood-discord-bot"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood-discord-bot"><b>blood-discord-bot</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-discord-bot.png?v=dfceb2117cc1" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Anomaly&#x27;s MCP server for Discord, with read-only, message or admin access set for each server.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-hadolint"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-hadolint"><b>blood-hadolint</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-hadolint.png?v=28d8b2cab6b7" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Finds common mistakes in Dockerfiles, using hadolint&#x27;s rule codes. Doesn&#x27;t include ShellCheck.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/socialitehermit/blood-infer"><img src="https://github.com/socialitehermit.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/socialitehermit/blood-infer"><b>blood-infer</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-infer.png?v=a4bf96091615" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Runs GGUF language models on the CPU, with single prompts or an interactive chat.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/QAInsights/blood-jmeter-poc"><img src="https://raw.githubusercontent.com/QAInsights/blood-jmeter-poc/HEAD/site/icon-512.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/QAInsights/blood-jmeter-poc"><b>blood-jmeter</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-jmeter.png?v=d58c858064bc" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A proof-of-concept load-test runner that takes Apache JMeter .jmx plans and writes .jtl results.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-load"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-load"><b>blood-load</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-load.png?v=008f021f6032" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Load-tests an HTTP server and reports requests per second, latency percentiles and errors.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/saadel/blood-react-compiler"><img src="https://github.com/saadel.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/saadel/blood-react-compiler"><b>blood-react-compiler</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="5 stars"> <b>5</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-react-compiler.png?v=3a9238ed4d54" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.7.0</code> 4d ago</sub><br>
<sub>Memoizes React components automatically, like the React Compiler, with a Vite plugin and a browser playground.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood-watch"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood-watch"><b>blood-watch</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="50 stars"> <b>50</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-watch.png?v=95ade88b2e69" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Anomaly&#x27;s tracker of public Blood repositories on GitHub, with counts, daily history, charts and CSV downloads.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-watchexec"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-watchexec"><b>blood-watchexec</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-watchexec.png?v=ebaf6c612ddb" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Runs a command again whenever files change, and restarts servers. A partial port of watchexec.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/shanmukh05/BloodLFM"><img src="https://github.com/shanmukh05.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/shanmukh05/BloodLFM"><b>BloodLFM</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodlfm.png?v=96ebe87dffd5" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Runs the LFM3-1.7B language model locally, with an HTTP server and a horror-themed chat page.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/mixlayer/bloody-tokens"><img src="https://github.com/mixlayer.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/mixlayer/bloody-tokens"><b>bloody-tokens</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloody-tokens.png?v=688b4ed568a7" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A terminal chat client and OpenAI-style API server for Qwen models, on the CPU or a Vulkan GPU.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/bpack"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/bpack"><b>bpack</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="36 stars"> <b>36</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bpack.png?v=4891c462be75" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Builds Linux OCI images from Dockerfiles without Docker, BuildKit or a daemon.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/casket"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/casket"><b>Casket</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="19 stars"> <b>19</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/casket.png?v=737091b9bb0d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 17d ago</sub><br>
<sub>A library and executable that runs a build in a fresh native workspace on Linux, macOS and Windows.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/duckblood"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/duckblood"><b>DuckBlood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/duckblood.png?v=bb1b03145751" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An analytical SQL database in the style of DuckDB, with geospatial functions and Parquet, Iceberg and object storage support.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-etch"><img src="https://raw.githubusercontent.com/OneNoted/blood-etch/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-etch"><b>Etch</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/etch.png?v=38e871ce70b7" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.26.0</code> 8d ago</sub><br>
<sub>A workshop for two-layer printed circuit boards, with routing, clearance checks and KiCad exchange.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-farad"><img src="https://raw.githubusercontent.com/OneNoted/blood-farad/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-farad"><b>Farad</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/farad.png?v=ccdabfc1f80e" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.13.0</code> 8d ago</sub><br>
<sub>A circuit simulator for exploring small analog designs described in text files.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/gambit-agent/gambit"><img src="https://github.com/gambit-agent.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/gambit-agent/gambit"><b>Gambit</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="45 stars"> <b>45</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/gambit.png?v=a2881e5027ff" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.34.2</code> today</sub><br>
<sub>A coding agent for the terminal that works with hosted or local models, runs teams of agents, and can undo a message together with the file changes it caused.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-hearth"><img src="https://raw.githubusercontent.com/OneNoted/blood-hearth/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-hearth"><b>Hearth</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/hearth.png?v=4e2c4157ce51" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.10.0</code> 8d ago</sub><br>
<sub>A WebAssembly workbench that traces exported values to the instructions and file offsets that produced them.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/aoprisan/hird/tree/HEAD/blood"><img src="https://github.com/aoprisan.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/aoprisan/hird/tree/HEAD/blood"><b>hird</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/hird.png?v=335c0e4775a8" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.1</code> 27d ago</sub><br>
<sub>An experimental shared task queue and memory for coding agents, with a CLI, terminal and web boards, an MCP server and an HTTP server, reimplemented from the Rust original.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/sim0wastaken/full-send/tree/HEAD/hbiy"><img src="https://github.com/sim0wastaken.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/sim0wastaken/full-send/tree/HEAD/hbiy"><b>How bad is yours?</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/how-bad-is-yours.png?v=09421399cbaa" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>hbiy-v0.2.0</code> 6d ago</sub><br>
<sub>An offline scanner for Claude Code and Codex logs that scores five habits of your coding agents and writes rules to fix them, as a command-line tool and a WebAssembly web page.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/terror/ichor"><img src="https://raw.githubusercontent.com/terror/ichor/HEAD/www/public/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/terror/ichor"><b>ichor</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/ichor.png?v=700802c374bb" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>0.2.0</code> 8d ago</sub><br>
<sub>A JavaScript engine in pure Blood.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-kestrel"><img src="https://raw.githubusercontent.com/OneNoted/blood-kestrel/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-kestrel"><b>Kestrel</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/kestrel.png?v=8785f28fd892" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.20.0</code> 8d ago</sub><br>
<sub>Tools for assembling, linking and testing small RISC-V firmware images.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Heman10x-NGU/llama.blood"><img src="https://github.com/Heman10x-NGU.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Heman10x-NGU/llama.blood"><b>llama.blood</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="331 stars"> <b>331</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/llama-blood.png?v=46f0b759e04d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.0.0</code> 5d ago</sub><br>
<sub>Runs GGUF language models on Apple Metal and NVIDIA CUDA, built for up to 16 local agents that share one long prompt.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/elberacasa/llama.blood"><img src="https://github.com/elberacasa.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/elberacasa/llama.blood"><b>llama.blood (elberacasa)</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/llama-blood-elberacasa.png?v=1a4e012e0214" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Runs GGUF language models on the CPU, from a command line, a server or the browser. Written to be read from start to finish.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Traves-Theberge/llama.blood"><img src="https://github.com/Traves-Theberge.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Traves-Theberge/llama.blood"><b>llama.blood (Traves-Theberge)</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="10 stars"> <b>10</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/llama-blood-traves-theberge.png?v=bd94b737c02e" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Runs GGUF language models of many architectures on x86-64 CPUs, NVIDIA GPUs and in the browser.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-lode"><img src="https://raw.githubusercontent.com/OneNoted/blood-lode/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-lode"><b>Lode</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/lode.png?v=3e7db49e7062" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.17.0</code> 8d ago</sub><br>
<sub>An offline reader for Git history and object files.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ricfulop/MIT-CBA-Glimmer15-Blood"><img src="https://github.com/ricfulop.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ricfulop/MIT-CBA-Glimmer15-Blood"><b>MIT-CBA-Glimmer15-Blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="15 stars"> <b>15</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/mit-cba-glimmer15-blood.png?v=22eb32e39939" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.1.0</code> 3d ago</sub><br>
<sub>Runs the Muse Glimmer 1.5 30B model on Apple silicon with Metal.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-ridgeline"><img src="https://raw.githubusercontent.com/OneNoted/blood-ridgeline/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-ridgeline"><b>Ridgeline</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/ridgeline.png?v=648b32bc5f93" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.24.0</code> 8d ago</sub><br>
<sub>A terrain workbench for elevation grids, with catchments, contours, routes and lines of sight.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-rivet"><img src="https://raw.githubusercontent.com/OneNoted/blood-rivet/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-rivet"><b>Rivet</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/rivet.png?v=ea6e62c42ae6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.15.0</code> 8d ago</sub><br>
<sub>A parametric solid modeler for parts, assemblies and technical drawings, with STL export.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-shuttle"><img src="https://raw.githubusercontent.com/OneNoted/blood-shuttle/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-shuttle"><b>Shuttle</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/shuttle.png?v=4b06db11d3f8" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.30.0</code> 8d ago</sub><br>
<sub>A grammar toolkit that generates standalone Blood parsers and helps debug LR conflicts.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/thermite"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/thermite"><b>Thermite</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="94 stars"> <b>94</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/thermite.png?v=ce3a3d082bdd" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.8</code> 2d ago</sub><br>
<sub>Anomaly&#x27;s infrastructure as code for agents: describe it in JavaScript or TypeScript, preview changes and resume interrupted deploys.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/thorn"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/thorn"><b>Thorn</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="176 stars"> <b>176</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/thorn.png?v=807dcab8793a" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.17</code> 2d ago</sub><br>
<sub>Anomaly&#x27;s package manager and build system for command-line tools, with JavaScript recipes and immutable installs.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/0xZKnw/trellis-blood"><img src="https://github.com/0xZKnw.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/0xZKnw/trellis-blood"><b>trellis-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/trellis-blood.png?v=90ae710170c2" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A macOS app and local API server that run language models on Apple silicon with Metal.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ljt019/tusk"><img src="https://github.com/ljt019.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ljt019/tusk"><b>tusk</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/tusk.png?v=5b249ade352c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.4.0</code> 9d ago</sub><br>
<sub>Runs Base Labs&#x27; SystemOne decision models on NVIDIA and AMD GPUs.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/eznix86/undermind"><img src="https://raw.githubusercontent.com/eznix86/undermind/HEAD/art/logo.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/eznix86/undermind"><b>undermind</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/undermind.png?v=2ab0a97fc663" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 1d ago</sub><br>
<sub>A process manager that runs a Procfile and cron jobs from one binary, restarts single processes on demand, and reaps zombies as PID 1 in containers.</sub>
</td>
</tr>
</table>

### Productivity

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/TylerJNewman/claret"><img src="https://github.com/TylerJNewman.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/TylerJNewman/claret"><b>Claret</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/claret.png?v=d155055cc446" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.16.1</code> 3d ago</sub><br>
<sub>A keyboard launcher for macOS that opens and switches between apps, finds files without Spotlight and tiles windows.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/crypt"><img src="https://raw.githubusercontent.com/anomalyco/crypt/HEAD/site/public/icon-192.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/crypt"><b>Crypt</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="361 stars"> <b>361</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/crypt.png?v=2be91d6516f6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.8</code> today</sub><br>
<sub>Anomaly&#x27;s local-first email client for the desktop and browser, with an MCP server.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-daybook"><img src="https://raw.githubusercontent.com/OneNoted/blood-daybook/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-daybook"><b>Daybook</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/daybook.png?v=6d868434100a" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.18.0</code> 8d ago</sub><br>
<sub>A local calendar planner that combines iCalendar schedules and finds meeting times across time zones.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-folio"><img src="https://raw.githubusercontent.com/OneNoted/blood-folio/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-folio"><b>Folio</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/folio.png?v=cbd53f6515a2" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.20.0</code> 8d ago</sub><br>
<sub>An offline spreadsheet with a browser editor and command line that exchanges live formulas with XLSX and ODS.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/turdutra/homelab-services-blood"><img src="https://github.com/turdutra.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/turdutra/homelab-services-blood"><b>homelab-services-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/homelab-services-blood.png?v=ab80f2046d2c" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Three small homelab services ported from Python: a CalDAV bridge and an update manager for Homarr dashboards, and Immich album sync by face.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/inxilpro/napkin"><img src="https://github.com/inxilpro.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/inxilpro/napkin"><b>Napkin</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/napkin.png?v=7a99adeae7ae" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.4.3</code> 8d ago</sub><br>
<sub>A notepad calculator for macOS in the spirit of Soulver and Numi: type maths in plain words and see answers as you go.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-nightjar"><img src="https://raw.githubusercontent.com/OneNoted/blood-nightjar/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-nightjar"><b>Nightjar</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/nightjar.png?v=c2c5a7970284" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.13.0</code> 8d ago</sub><br>
<sub>A public transport journey planner that runs locally on GTFS timetables.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ferdousbhai/omashop"><img src="https://raw.githubusercontent.com/ferdousbhai/omashop/HEAD/share/omashop.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ferdousbhai/omashop"><b>Omashop</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/omashop.png?v=e277619f9a5b" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.5</code> 1d ago</sub><br>
<sub>A shopping app for Linux and macOS with a curated set of animal-free products, search by image across Shopify stores and price-drop alerts.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/saeedvaziry/pipedown"><img src="https://raw.githubusercontent.com/saeedvaziry/pipedown/HEAD/assets/logo.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/saeedvaziry/pipedown"><b>PipeDown</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/pipedown.png?v=5fca6138ff6e" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.2.1</code> 9d ago</sub><br>
<sub>A macOS app that mutes every microphone when you squeeze your AirPods stem, in any app.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Den1zzDev/qr.den1zz.dev"><img src="https://raw.githubusercontent.com/Den1zzDev/qr.den1zz.dev/HEAD/packages/qr-frontend/web/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Den1zzDev/qr.den1zz.dev"><b>qr.den1zz.dev</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/qr-den1zz-dev.png?v=00aeb2a98296" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A QR code designer that runs in the browser, with custom styles, contrast checks and PNG and SVG export. Works offline.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/switchblade"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/switchblade"><b>Switchblade</b></a><br>
<img src="assets/drops/drop-bright.png" height="44" align="middle" alt="1.3k stars"> <b>1.3k</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/switchblade.png?v=918aeb113de7" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.39</code> today</sub><br>
<sub>Anomaly&#x27;s keyboard launcher for macOS, Windows and Linux: open apps, find files, search the clipboard and get quick answers.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/PranshuBasak/Traylit"><img src="https://raw.githubusercontent.com/PranshuBasak/Traylit/HEAD/assets/mark.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/PranshuBasak/Traylit"><b>Traylit</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/traylit.png?v=a7f89b72b130" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.1.0</code> today</sub><br>
<sub>A Windows tray app with sixty small tools for images, video, audio, text and files, rewritten from QUANT.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/turdutra/venna"><img src="https://raw.githubusercontent.com/turdutra/venna/HEAD/assets/venna-logo.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/turdutra/venna"><b>venna</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/venna.png?v=6156359a8a05" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A self-hosted feed reader that serves its streams as RSS, ranks posts to your taste with a language model and reads pages that have no feed.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/vixen"><img src="https://raw.githubusercontent.com/adonm/vixen/HEAD/assets/vixen.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/vixen"><b>Vixen</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="9 stars"> <b>9</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/vixen.png?v=3dc1e93834ab" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.14.0</code> 4d ago</sub><br>
<sub>An experimental web browser for reading, with its own HTML, CSS and JavaScript engines.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/shivkodam/whats-filling-my-mac"><img src="https://raw.githubusercontent.com/shivkodam/whats-filling-my-mac/HEAD/docs/icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/shivkodam/whats-filling-my-mac"><b>What&#x27;s filling my Mac?</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/what-s-filling-my-mac.png?v=ebaf6c612ddb" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.0.0</code> 7d ago</sub><br>
<sub>See what&#x27;s filling up your Mac, explained in plain words. It can&#x27;t delete anything.</sub>
</td>
</tr>
</table>

### Media

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/DuoSRX/artery"><img src="https://raw.githubusercontent.com/DuoSRX/artery/HEAD/docs/icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/DuoSRX/artery"><b>Artery</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/artery.png?v=cedf3ad09a7f" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 6d ago</sub><br>
<sub>A native macOS menu bar audio mixer with per-app volume, output routing, chat balance and multitrack WAV recording.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/saahiyo/BloodMesh"><img src="https://raw.githubusercontent.com/saahiyo/BloodMesh/HEAD/docs/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/saahiyo/BloodMesh"><b>BloodMesh</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodmesh.png?v=14170e021cac" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.4.0</code> 6d ago</sub><br>
<sub>Reconstructs photos one shape at a time in the browser using a Blood search engine compiled to WebAssembly.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/bloodshot"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/bloodshot"><b>Bloodshot</b></a><br>
<img src="assets/drops/drop-bright.png" height="44" align="middle" alt="8.9k stars"> <b>8.9k</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodshot.png?v=51c2543f8964" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.2</code> 1d ago</sub><br>
<sub>A film studio where you write films as code, with 3D modeling, path tracing, simulation, motion graphics, editing and sound.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OxFrancesco/blotion"><img src="https://github.com/OxFrancesco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OxFrancesco/blotion"><b>Blotion</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blotion.png?v=8dc7e34b66d8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial, early port of Remotion&#x27;s core idea: make videos with code, with no browser or GPU.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-galley"><img src="https://raw.githubusercontent.com/OneNoted/blood-galley/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-galley"><b>Galley</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/galley.png?v=1da47c022174" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.15.0</code> 8d ago</sub><br>
<sub>A typesetting engine that turns manuscripts into paginated, searchable PDFs.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-groove"><img src="https://raw.githubusercontent.com/OneNoted/blood-groove/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-groove"><b>Groove</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/groove.png?v=544f20aba7d7" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.29.0</code> 8d ago</sub><br>
<sub>A lossless audio workstation that encodes and decodes FLAC and edits recordings down to individual samples.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-optic"><img src="https://raw.githubusercontent.com/OneNoted/blood-optic/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-optic"><b>Optic</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/optic.png?v=7c30cc8f9098" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.10.0</code> 8d ago</sub><br>
<sub>A raster engine and image compositor driven by a text scene language.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/kkondaurov/rebound"><img src="https://github.com/kkondaurov.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/kkondaurov/rebound"><b>Rebound</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/rebound.png?v=0bf8110f56e0" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A kinetic string synthesizer in the browser, with matching Blood and Rust engines you can compare side by side.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-soundloom"><img src="https://raw.githubusercontent.com/OneNoted/blood-soundloom/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-soundloom"><b>Soundloom</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/soundloom.png?v=44187ae703a6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.29.0</code> 8d ago</sub><br>
<sub>A text score sequencer and synthesizer that renders music to audio.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/GabrielCoelhoCruz/systole"><img src="https://github.com/GabrielCoelhoCruz.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/GabrielCoelhoCruz/systole"><b>Systole</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/systole.png?v=a20c453799ef" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A native macOS player for Spotify, Audius and local files, with timed lyrics and a small player in the menu bar.</sub>
</td>
</tr>
</table>

### Games

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-apogee"><img src="https://raw.githubusercontent.com/OneNoted/blood-apogee/HEAD/site/art/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-apogee"><b>Apogee</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/apogee.png?v=44383a56f67a" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.8.0</code> 8d ago</sub><br>
<sub>A 3D mountain flight game about flying a mail courier, exported as a single offline HTML file.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/luiscleto/bloodbender"><img src="https://github.com/luiscleto.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/luiscleto/bloodbender"><b>bloodbender</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodbender.png?v=6fb0612c978f" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Minesweeper with a no-guess assist, interface included. Playable in the browser at cleto.dev/bloodbender.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ilyasakin/blooddoom"><img src="https://raw.githubusercontent.com/ilyasakin/blooddoom/HEAD/docs/assets/blooddoom-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ilyasakin/blooddoom"><b>blooddoom</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blooddoom.png?v=1115214f680a" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A DOOM engine written from scratch that plays .wad files in the terminal or the browser, at ilyasakin.dev/blooddoom.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/SuarezPM/bloodopolis"><img src="https://raw.githubusercontent.com/SuarezPM/bloodopolis/HEAD/docs/social-card.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/SuarezPM/bloodopolis"><b>Bloodopolis</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodopolis.png?v=456259af3c74" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A port of the Micropolis city simulation that runs 1,000 cities at once in a browser tab, at bloodopolis.vercel.app.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-bonk"><img src="https://raw.githubusercontent.com/OneNoted/blood-bonk/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-bonk"><b>Bonk</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bonk.png?v=7ef991d0ffdd" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A multiplayer incremental game about bonking a drop of blood, compiled to WebAssembly and playable at blood.notes.supply.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-cartograph"><img src="https://raw.githubusercontent.com/OneNoted/blood-cartograph/HEAD/site/static/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-cartograph"><b>Cartograph</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/cartograph.png?v=7f555ec60f95" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.8.0</code> 8d ago</sub><br>
<sub>A single-player sailing and trading game set in a deterministic island world, playable offline in the browser.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/raythurman2386/dropet"><img src="https://github.com/raythurman2386.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/raythurman2386/dropet"><b>dropet</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/dropet.png?v=682914992c4d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A desktop pet: a pixel-art drop of blood that grows as you feed and play with it, in the terminal, a desktop widget or the browser.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Hona/marrow"><img src="https://raw.githubusercontent.com/Hona/marrow/HEAD/assets/brand/marrow-icon-256.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Hona/marrow"><b>Marrow</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="80 stars"> <b>80</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/marrow.png?v=8f2a04e6fc14" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.31</code> today</sub><br>
<sub>A standalone Minecraft mod loader that attaches to unmodified vanilla Minecraft, with sandboxed mods and no Forge or Fabric.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/nathanqueme/santa-vs-everybody"><img src="https://github.com/nathanqueme.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/nathanqueme/santa-vs-everybody"><b>Santa vs Everybody</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/santa-vs-everybody.png?v=a7c8f8360592" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A 3D boxing game where Santa fights elves, a reindeer and two kids, compiled to WebAssembly and playable at santa-vs-everybody.vercel.app.</sub>
</td>
</tr>
</table>

### Demos & Examples

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/cmdr-chara/blood-glass"><img src="https://github.com/cmdr-chara.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/cmdr-chara/blood-glass"><b>Blood Glass</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-glass.png?v=821b5d3f042d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A macOS app that draws Liquid Glass from scratch in Blood and Metal, with draggable panes, a control gallery and pixel comparisons against macOS.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ChannelMinusOne/rain"><img src="https://raw.githubusercontent.com/ChannelMinusOne/rain/HEAD/page/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ChannelMinusOne/rain"><b>Blood Rain</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-rain.png?v=aff8c336050b" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Red Matrix rain in the browser where every column is a poem, written as it falls by a very small language model.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/UnderLotus/bloodkey-rp2350"><img src="https://github.com/UnderLotus.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/UnderLotus/bloodkey-rp2350"><b>bloodkey-rp2350</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodkey-rp2350.png?v=dff8adf35f84" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Experimental FIDO2/CTAP2 Passkey and ClientPIN USB security key firmware written in stock Blood for Raspberry Pi RP2350 (Hazard3 RISC-V), verified with pkg/verify.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-firefly"><img src="https://raw.githubusercontent.com/OneNoted/blood-firefly/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-firefly"><b>Firefly</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/firefly.png?v=c0fa13e7ba80" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.18.0</code> 8d ago</sub><br>
<sub>A headless 16-bit computer with 4,096 words of RAM that you can step one instruction at a time.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-fulcrum"><img src="https://raw.githubusercontent.com/OneNoted/blood-fulcrum/HEAD/site/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-fulcrum"><b>Fulcrum</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/fulcrum.png?v=4b522e15caaf" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.10.0</code> 8d ago</sub><br>
<sub>A 2D rigid body physics engine and interactive mechanics workshop that runs offline in the browser.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/fbehrens/mandelblood"><img src="https://github.com/fbehrens.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/fbehrens/mandelblood"><b>mandelblood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/mandelblood.png?v=f0353f927f18" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A deep-zoom Mandelbrot explorer with arbitrary-precision maths in a 19 KB WebAssembly module, live at mandelblood.aufb.de.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/artisan-build/php-blood"><img src="https://github.com/artisan-build.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/artisan-build/php-blood"><b>php-blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="15 stars"> <b>15</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/php-blood.png?v=e473e481c5d5" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An experiment in reproducing PHP 8.5&#x27;s value model and shared references, able to run a small subset of PHP.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-spruce"><img src="https://raw.githubusercontent.com/OneNoted/blood-spruce/HEAD/site/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-spruce"><b>Spruce</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/spruce.png?v=5fcf77bb8861" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.11.0</code> 8d ago</sub><br>
<sub>A scripting language with a bytecode compiler, stack machine and diagnostics.</sub>
</td>
</tr>
</table>

## Libraries

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/orhun/batatui"><img src="https://github.com/orhun.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/orhun/batatui"><b>Batatui</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="132 stars"> <b>132</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/batatui.png?v=34ebc2bebe77" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 3d ago</sub><br>
<sub>An experimental port of Ratatui for building terminal user interfaces, with widget examples and demo apps.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/bentonow/bento-blood"><img src="https://github.com/bentonow.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/bentonow/bento-blood"><b>Bento for Blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bento-for-blood.png?v=0bf8110f56e0" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An experimental SDK for the Bento email API: send mail, manage subscribers and track events.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Joseluk/bgpu"><img src="https://raw.githubusercontent.com/Joseluk/bgpu/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Joseluk/bgpu"><b>bgpu</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="85 stars"> <b>85</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bgpu.png?v=5c5227ba59d2" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.5</code> 2d ago</sub><br>
<sub>A port of wgpu that draws with Vulkan, Direct3D 12, Metal and OpenGL. Its API may still change.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/erkamyaman/blood-native"><img src="https://raw.githubusercontent.com/erkamyaman/blood-native/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/erkamyaman/blood-native"><b>Blood Native</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="777 stars"> <b>777</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-native.png?v=5c4a320a44a4" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.2</code> 5d ago</sub><br>
<sub>An early alpha library for iOS and Android apps in Blood. It draws real native views through React Native&#x27;s renderer, and Expo runs and builds the app.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/pkg"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/pkg"><b>Blood packages</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-packages.png?v=ca66ae505e91" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>The official package index: more than 90 libraries for UI, SQL, HTTP, data formats, compression, text, graphics and more.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/logres-io/blood-actor"><img src="https://github.com/logres-io.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/logres-io/blood-actor"><b>blood-actor</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-actor.png?v=68939df7238c" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Durable actors in SQLite or PostgreSQL that handle one message at a time and save state, messages and timers together. Experimental.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-aws"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-aws"><b>blood-aws</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-aws.png?v=3d4ee2c7ad84" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Signs AWS requests and presigned URLs, and builds and reads S3 requests.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-bm25"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-bm25"><b>blood-bm25</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-bm25.png?v=f90bfb7d445b" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A full-text search index with BM25 ranking and phrase, prefix and fuzzy queries.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/arch-fan/blood-brotli"><img src="https://github.com/arch-fan.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/arch-fan/blood-brotli"><b>blood-brotli</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-brotli.png?v=3c3a899a6c4d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.5.3</code> 2d ago</sub><br>
<sub>A Brotli encoder with levels 0 to 11, streams and dictionaries. It can also be built as a C library with the functions of libbrotlienc.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-contrib"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-contrib"><b>blood-contrib</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="9 stars"> <b>9</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-contrib.png?v=25eca4b5733c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 1d ago</sub><br>
<sub>Community packages for Blood in one repository that takes pull requests.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-data"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-data"><b>blood-data</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-data.png?v=68cdbaa515f8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Data lake building blocks: Parquet, CSV, JSON and Arrow files, Iceberg, Delta and DuckLake tables, and a cache for object storage.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/logres-io/blood-datastar"><img src="https://github.com/logres-io.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/logres-io/blood-datastar"><b>blood-datastar</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-datastar.png?v=e865f89ffa58" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial Datastar package that updates pages with HTML and signals over Blood&#x27;s own HTTP server. Experimental.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/oieduardorabelo/blood-dotenv"><img src="https://github.com/oieduardorabelo.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/oieduardorabelo/blood-dotenv"><b>blood-dotenv</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-dotenv.png?v=69a1c9000980" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Reads environment variables with .env file fallback, or parses .env text directly, with a small CLI to get, set and run.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/lassenordahl/blood-earcut"><img src="https://raw.githubusercontent.com/lassenordahl/blood-earcut/HEAD/site/preview/apple-touch-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/lassenordahl/blood-earcut"><b>blood-earcut</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-earcut.png?v=69db66d3e8e4" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.1</code> 2d ago</sub><br>
<sub>Cuts polygons with holes into triangles, flat or in 3D, and extrudes them into meshes. A port of Mapbox&#x27;s earcut, with a browser demo.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-font-raster"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-font-raster"><b>blood-font-raster</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-font-raster.png?v=633841fbd677" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 8d ago</sub><br>
<sub>Draws anti-aliased text from TrueType, OpenType and WOFF fonts, with glyph caching and CSS-style font selection.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-geo"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-geo"><b>blood-geo</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-geo.png?v=7264dfd00aa6" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Geospatial packages: geometry, projections and H3 cells, map file formats such as GeoPackage, Shapefile and GeoTIFF, and PMTiles archives.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yusakman/blood-gltf"><img src="https://github.com/yusakman.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yusakman/blood-gltf"><b>blood-gltf</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-gltf.png?v=fd52b386c8e2" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Reads glTF 2.0 and GLB 3D models and prepares their vertices for a renderer.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-hnsw"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-hnsw"><b>blood-hnsw</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-hnsw.png?v=a7f23ec78ae2" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Nearest-neighbour search over vectors with an HNSW index, optional 8-bit quantization and saving to disk.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/logres-io/blood-inertia"><img src="https://github.com/logres-io.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/logres-io/blood-inertia"><b>blood-inertia</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-inertia.png?v=bb928b16accd" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial Inertia adapter for React, Vue and Svelte pages, with partial reloads and deferred props. Experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-inet"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-inet"><b>blood-inet</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-inet.png?v=0baf881bf6f3" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Parses, formats and compares IPv4 and IPv6 addresses and subnets.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/atbender/blood-kernels"><img src="https://github.com/atbender.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/atbender/blood-kernels"><b>blood-kernels</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-kernels.png?v=9cdbdf63db76" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Write NVIDIA GPU kernels in Blood, inspect their PTX and launch them through the CUDA driver API.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yusakman/blood-math3d"><img src="https://github.com/yusakman.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yusakman/blood-math3d"><b>blood-math3d</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="3 stars"> <b>3</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-math3d.png?v=0f6e29621b71" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Dependency-free 3D math with column-major Mat4, Vec3, quaternions, scalar helpers and a spherical camera rig.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/0xZKnw/blood-metal"><img src="https://github.com/0xZKnw.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/0xZKnw/blood-metal"><b>blood-metal</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-metal.png?v=0bf8110f56e0" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 9d ago</sub><br>
<sub>Typed Apple Metal compute bindings, with precompiled kernels and benchmarks.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/baronunread/blood-oath"><img src="https://raw.githubusercontent.com/baronunread/blood-oath/HEAD/docs/public/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/baronunread/blood-oath"><b>blood-oath</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="43 stars"> <b>43</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-oath.png?v=77ec12865739" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 1d ago</sub><br>
<sub>Accounts and sign-in for Blood apps, in the spirit of Better Auth: passwords, sessions and GitHub sign-in in your own SQLite or PostgreSQL. Early, not for production.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-qr"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-qr"><b>blood-qr</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-qr.png?v=a6a4a3740712" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 8d ago</sub><br>
<sub>Makes small QR codes, up to 230 bytes, and prints them in the terminal.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/logres-io/blood-raft"><img src="https://github.com/logres-io.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/logres-io/blood-raft"><b>blood-raft</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-raft.png?v=8deaa0ebc9b8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Raft consensus with elections, snapshots and a crash-safe file store; the core does no I/O, so you bring the network. Experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-sql"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-sql"><b>blood-sql</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-sql.png?v=693e5f831b9f" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A DuckDB SQL parser, with the Quack and Chargewire protocols for serving queries to database clients.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/y0u-0/blood-supercluster"><img src="https://github.com/y0u-0.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/y0u-0/blood-supercluster"><b>blood-supercluster</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="24 stars"> <b>24</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-supercluster.png?v=5cd1b443c88a" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Groups nearby map points into clusters: Mapbox&#x27;s supercluster with its loading rewritten in Blood, as an npm package for browsers and Node.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/y0u-0/blood-vad"><img src="https://github.com/y0u-0.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/y0u-0/blood-vad"><b>blood-vad</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="3 stars"> <b>3</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-vad.png?v=aff8c336050b" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 5d ago</sub><br>
<sub>Detects speech in live audio and recordings: Silero VAD as an npm package for browsers and Node, with a native library for servers.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-wayland-shm"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-wayland-shm"><b>blood-wayland-shm</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-wayland-shm.png?v=98081542b206" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 8d ago</sub><br>
<sub>A Wayland window backend for Blood&#x27;s ui package that draws in software, without a GPU.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-web"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-web"><b>blood-web</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-web.png?v=e04c00b14a08" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.9.0</code> 8d ago</sub><br>
<sub>The browser engine behind Vixen as ten packages: HTML, CSS, layout, painting, JavaScript, storage and an embeddable headless browser.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood-web"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood-web"><b>blood-web</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="568 stars"> <b>568</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-web-2.png?v=d94b990b7f4d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Anomaly&#x27;s experimental web framework: static pages, server rendering and WebAssembly islands, all written in Blood.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yusakman/blood-webgl"><img src="https://github.com/yusakman.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yusakman/blood-webgl"><b>blood-webgl</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="3 stars"> <b>3</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-webgl.png?v=9c55c8ad05f9" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 3d ago</sub><br>
<sub>WebGL2 bindings for 3D scenes, with a recorder that tests drawing calls without a browser.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-woff"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-woff"><b>blood-woff</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-woff.png?v=15829f709b43" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.1</code> 8d ago</sub><br>
<sub>Decodes WOFF and WOFF2 web fonts to OpenType.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/adonm/blood-xlsx"><img src="https://github.com/adonm.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/adonm/blood-xlsx"><b>blood-xlsx</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-xlsx.png?v=fe6043afd44e" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Reads and writes Excel .xlsx workbooks.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/sapatevaibhav/blood2D"><img src="https://raw.githubusercontent.com/sapatevaibhav/blood2D/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/sapatevaibhav/blood2D"><b>Blood2D</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood2d.png?v=87aa5915f8b8" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 1d ago</sub><br>
<sub>A code-first framework for 2D Android games, with Aseprite sprites, physics, saves and sound.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/pabloprx/bloodborm"><img src="https://github.com/pabloprx.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/pabloprx/bloodborm"><b>bloodbORM</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodborm.png?v=9d1e11e3adc8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Experimental SQLite schema migrations generated from Blood structs, as a library and command-line tool.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Logan9312/Bloodcord"><img src="https://github.com/Logan9312.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Logan9312/Bloodcord"><b>Bloodcord</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodcord.png?v=3134f29c6bdf" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.7.1</code> 5d ago</sub><br>
<sub>A Discord library that stays close to Discord&#x27;s own API, with typed slash commands, buttons and modals, automatic rate limiting and sharding, and an optional server cache.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/oieduardorabelo/bloodgraph"><img src="https://github.com/oieduardorabelo.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/oieduardorabelo/bloodgraph"><b>BloodGraph</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="8 stars"> <b>8</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodgraph.png?v=452472321510" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A typed graph runtime for durable workflows that survive a crash, inspired by LangGraph.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/snkh0111/BloodModel"><img src="https://github.com/snkh0111.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/snkh0111/BloodModel"><b>BloodModel</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodmodel.png?v=cdf8f6ed0468" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 5d ago</sub><br>
<sub>Ranks options scored on several criteria, using entropy weighting and TOPSIS.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/orkuhh/bloodrdp"><img src="https://github.com/orkuhh.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/orkuhh/bloodrdp"><b>BloodRDP</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodrdp.png?v=e07a88c817e8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An early pre-alpha Remote Desktop Protocol client library, with an example viewer. Its cryptography is unaudited.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/lassenordahl/bloodvh"><img src="https://raw.githubusercontent.com/lassenordahl/bloodvh/HEAD/site/preview/apple-touch-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/lassenordahl/bloodvh"><b>bloodvh</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodvh.png?v=c4344b8df3ec" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.2</code> 2d ago</sub><br>
<sub>A mesh BVH for raycasts, mouse picking, closest points and collision tests, with scenes of many meshes and a browser demo.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/hlix-ai/bloody-agents"><img src="https://github.com/hlix-ai.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/hlix-ai/bloody-agents"><b>bloody-agents</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloody-agents.png?v=2988728de694" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.0</code> 5d ago</sub><br>
<sub>A framework for durable agents, workflows and graphs that runs natively and on Cloudflare Workers, Vercel, Netlify and Deno.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/ilyasakin/bloodywasm"><img src="https://raw.githubusercontent.com/ilyasakin/bloodywasm/HEAD/docs/assets/bloodywasm-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/ilyasakin/bloodywasm"><b>bloodywasm</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodywasm.png?v=e3f914bcdde0" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.0.0</code> 4d ago</sub><br>
<sub>A WebAssembly 1.0 and WASI Preview 1 runtime, as a command-line tool and a C library. It can also run inside WebAssembly, at ilyasakin.dev/bloodywasm.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/cortesi/blu"><img src="https://raw.githubusercontent.com/cortesi/blu/HEAD/sandbox/web/mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/cortesi/blu"><b>blu</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="9 stars"> <b>9</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blu.png?v=5c667eca60b1" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An embeddable Luau runtime written in Blood, with a type checker, bytecode compiler and virtual machine.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/superintelligenceco/bpe"><img src="https://github.com/superintelligenceco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/superintelligenceco/bpe"><b>bpe</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bpe.png?v=a4bf96091615" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 9d ago</sub><br>
<sub>A tokenizer that matches OpenAI&#x27;s tiktoken for the GPT-2 to GPT-4o vocabularies.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/infinitytmbots/bson.blood"><img src="https://github.com/infinitytmbots.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/infinitytmbots/bson.blood"><b>bson.blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bson-blood.png?v=6c892df5a91b" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.5</code> 2d ago</sub><br>
<sub>MongoDB&#x27;s BSON and Extended JSON, with mapping to your own structs and strict limits for untrusted input.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/dallas-ng/bsoup"><img src="https://github.com/dallas-ng.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/dallas-ng/bsoup"><b>bsoup</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bsoup.png?v=885f2f3f2ecc" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.3</code> 2d ago</sub><br>
<sub>A port of Python&#x27;s Beautiful Soup that parses, searches, edits and prints HTML, even when it is broken.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/MiraBuildsAI/capillary"><img src="https://github.com/MiraBuildsAI.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/MiraBuildsAI/capillary"><b>capillary</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/capillary.png?v=a146f03a2eaa" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.2.2</code> today</sub><br>
<sub>An embedded graph database that keeps nodes and links on disk, with typed queries, shortest paths and a small part of Cypher. Early and experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/michidk/clot"><img src="https://github.com/michidk.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/michidk/clot"><b>clot</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/clot.png?v=d774f0cee4da" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 8d ago</sub><br>
<sub>Adds env-variable fallbacks, config files, validation rules, richer help and dynamic completions for six shells to std.cli.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/infinitytmbots/discord.blood"><img src="https://github.com/infinitytmbots.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/infinitytmbots/discord.blood"><b>discord.blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="24 stars"> <b>24</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/discord-blood.png?v=860fbf8c04f0" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.7.0</code> 1d ago</sub><br>
<sub>A Discord bot library with typed gateway events, slash commands, interactive components, automatic sharding, optional Redis support and offline testing.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/aoprisan/dreyri"><img src="https://github.com/aoprisan.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/aoprisan/dreyri"><b>dreyri</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/dreyri.png?v=b66675a62a87" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.10.0</code> 2d ago</sub><br>
<sub>Live web apps in the style of Elm that run on the server and keep every open tab in sync, with no JavaScript to write. Experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Den1zzDev/gdblood"><img src="https://raw.githubusercontent.com/Den1zzDev/gdblood/HEAD/assets/gdblood.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Den1zzDev/gdblood"><b>gdblood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="3 stars"> <b>3</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/gdblood.png?v=5b6b2b9b34e4" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Proof-of-concept GDExtension bindings that connect Blood to Godot 4.8.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/bl42/graphql-blood"><img src="https://github.com/bl42.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/bl42/graphql-blood"><b>graphql-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/graphql-blood.png?v=a044f26d1071" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.6.1</code> today</sub><br>
<sub>An experimental GraphQL server library with typed resolvers, DataLoader batching and HTTP routing.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/superintelligenceco/hnsw"><img src="https://github.com/superintelligenceco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/superintelligenceco/hnsw"><b>hnsw</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/hnsw.png?v=fee8e801b103" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 9d ago</sub><br>
<sub>Nearest-neighbour search over vectors with an HNSW index, for embeddings and semantic search.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/distortriver/html-sanitizer.blood"><img src="https://github.com/distortriver.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/distortriver/html-sanitizer.blood"><b>html-sanitizer.blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/html-sanitizer-blood.png?v=db3ff3a2d7ec" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 7d ago</sub><br>
<sub>Cleans untrusted HTML against an allowlist to prevent XSS, with policies for comments and rendered Markdown.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/infinitytmbots/humanize.blood"><img src="https://github.com/infinitytmbots.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/infinitytmbots/humanize.blood"><b>humanize</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/humanize.png?v=497f2f5a6e57" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.4</code> 2d ago</sub><br>
<sub>Formats and parses human-readable numbers, sizes and durations, and displays relative times.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/inboxjot/inboxjot-blood"><img src="https://inboxjot.com/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/inboxjot/inboxjot-blood"><b>Inboxjot for Blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/inboxjot-for-blood.png?v=1df8d00b3e3d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An experimental SDK for the Inboxjot email API: send mail, manage contacts and campaigns, read inboxes and verify webhooks.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/distortriver/libphonenumber.blood"><img src="https://github.com/distortriver.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/distortriver/libphonenumber.blood"><b>libphonenumber.blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/libphonenumber-blood.png?v=5f98486c95f6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 7d ago</sub><br>
<sub>A port of Google&#x27;s libphonenumber that parses, validates and formats phone numbers of every country.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/pottekkat/macml-blood"><img src="https://github.com/pottekkat.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/pottekkat/macml-blood"><b>macml-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="5 stars"> <b>5</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/macml-blood.png?v=b5570e38cc13" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 8d ago</sub><br>
<sub>Apple&#x27;s on-device text recognition, speech transcription, translation, language analysis and language model on macOS, ported from the Go library macml.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/codepawl/marrow"><img src="https://github.com/codepawl.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/codepawl/marrow"><b>marrow</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="31 stars"> <b>31</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/marrow-2.png?v=3da5b346303d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.8</code> today</sub><br>
<sub>A machine learning framework in Blood with tensors, autograd, neural network layers, optimizers, and tokenizers.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/infinitytmbots/mongo.blood"><img src="https://github.com/infinitytmbots.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/infinitytmbots/mongo.blood"><b>mongo.blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="13 stars"> <b>13</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/mongo-blood.png?v=a13d6d88ca14" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.3.0</code> 2d ago</sub><br>
<sub>An early MongoDB client in pure Blood, with transactions, change streams, connection pooling and replica set failover.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/oieduardorabelo/openrouter-blood-sdk"><img src="https://github.com/oieduardorabelo.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/oieduardorabelo/openrouter-blood-sdk"><b>openrouter-blood-sdk</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/openrouter-blood-sdk.png?v=bb69b282aaf7" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial OpenRouter SDK with chat, streaming, embeddings, images, audio, video, files and batches.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/parlajs/parla-blood"><img src="https://raw.githubusercontent.com/parlajs/parla-blood/HEAD/.github/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/parlajs/parla-blood"><b>parla</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/parla.png?v=9163e831c0d0" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.12.0</code> today</sub><br>
<sub>Experimental typed i18n: a macro reads ICU or MessageFormat 2 messages at compile time, with plurals and number grouping for each locale.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/satyakwok/partial_json"><img src="https://github.com/satyakwok.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/satyakwok/partial_json"><b>partial_json</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/partial-json.png?v=360225c344fa" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 6d ago</sub><br>
<sub>Reads JSON while it is still arriving, one chunk at a time. Experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/postshiba/postshiba-blood"><img src="https://github.com/postshiba.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/postshiba/postshiba-blood"><b>PostShiba for Blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/postshiba-for-blood.png?v=299491c89f75" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An experimental client for the PostShiba email API, with stubs for testing sends offline.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/satyakwok/progress_bar"><img src="https://github.com/satyakwok.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/satyakwok/progress_bar"><b>progress_bar</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/progress-bar.png?v=ebaf6c612ddb" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 6d ago</sub><br>
<sub>Progress bars and spinners for the terminal. Experimental.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/psychoscript/tree/HEAD/blood"><img src="https://raw.githubusercontent.com/anomalyco/psychoscript/HEAD/website/site/art/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/psychoscript/tree/HEAD/blood"><b>PsychoScript</b></a><br>
<img src="assets/drops/drop-red.png" height="44" align="middle" alt="969 stars"> <b>969</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/psychoscript.png?v=7a872c5fdd99" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.22.0</code> 4d ago</sub><br>
<sub>The pure-Blood version of Anomaly&#x27;s confined, resumable JavaScript interpreter, with a CLI and C library.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/michidk/pulse"><img src="https://raw.githubusercontent.com/michidk/pulse/HEAD/site/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/michidk/pulse"><b>Pulse</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="7 stars"> <b>7</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/pulse.png?v=46afb0fda29d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A Vulkan-first 3D game engine that draws through bgpu, with Rapier physics and glTF scenes, and a command line that lets coding agents drive, inspect and test a running game. Its examples run in the browser at michidk.github.io/pulse.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/rvcas/spatter"><img src="https://raw.githubusercontent.com/rvcas/spatter/main/docs/public/spatter-icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/rvcas/spatter"><b>Spatter</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="13 stars"> <b>13</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/spatter.png?v=09fa9f877717" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A typed SQL query builder in the style of Drizzle for PostgreSQL, MySQL and SQLite, checked at compile time.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/OneNoted/blood-strata"><img src="https://raw.githubusercontent.com/OneNoted/blood-strata/HEAD/site/touch.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/OneNoted/blood-strata"><b>Strata</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/strata.png?v=7d765e4c9d4b" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.7.0</code> 8d ago</sub><br>
<sub>A power-cut tolerant NOR flash journal for sensor readings, with a small file store.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/distortriver/telegram-bot.blood"><img src="https://github.com/distortriver.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/distortriver/telegram-bot.blood"><b>telegram-bot.blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="4 stars"> <b>4</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/telegram-bot-blood.png?v=c1aee4889fb6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 7d ago</sub><br>
<sub>A Telegram Bot API library with every method and type, long polling, webhooks, file uploads and offline testing.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/jmeyers35/temporal-blood"><img src="https://github.com/jmeyers35.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/jmeyers35/temporal-blood"><b>temporal-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/temporal-blood.png?v=9e81121c1327" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An experimental Temporal SDK: write workflows in Blood and connect directly over gRPC.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/neiii/blood-totem"><img src="https://raw.githubusercontent.com/neiii/blood-totem/HEAD/assets/icon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/neiii/blood-totem"><b>totem</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="6 stars"> <b>6</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/totem.png?v=a5ba45bd3dbb" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial port of TOTEMui: 13 inputs and 31 readouts for native windows, including faders, encoders, meters and scopes, drawn with Blood&#x27;s ui package.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/Siemko/uap-blood"><img src="https://github.com/Siemko.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/Siemko/uap-blood"><b>uap-blood</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/uap-blood.png?v=1c26484c3525" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Browser, operating system and device detection from user agent strings, ported from uap-go.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/superintelligenceco/uuid"><img src="https://github.com/superintelligenceco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/superintelligenceco/uuid"><b>uuid</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/uuid.png?v=0e18f543b8e6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 9d ago</sub><br>
<sub>Makes and parses UUIDs (v4, v5 and v7), ULIDs and NanoIDs.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/raythurman2386/blood-wikilink"><img src="https://github.com/raythurman2386.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/raythurman2386/blood-wikilink"><b>wikilink</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/wikilink.png?v=f7b8acb491fa" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Finds Obsidian-style wikilinks, headings and block references in Markdown, with their positions in the source.</sub>
</td>
</tr>
</table>

## Tooling

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/homebrew-tap"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/homebrew-tap"><b>Anomaly Homebrew tap</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="17 stars"> <b>17</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/anomaly-homebrew-tap.png?v=11399d9e41a1" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Homebrew formulae for each Blood tool, plus blood-tools to install all five at once: brew install anomalyco/tap/blood-tools.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/cmdr-chara/blood-anything"><img src="https://github.com/cmdr-chara.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/cmdr-chara/blood-anything"><b>Blood Anything</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="78 stars"> <b>78</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-anything.png?v=c59d666886c9" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.4.0</code> 1d ago</sub><br>
<sub>A coding agent skill, CLI and MCP server for building Blood apps, generating FFI bindings and testing ports against the original code.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/komplexkonjugat/blood-oath"><img src="https://raw.githubusercontent.com/komplexkonjugat/blood-oath/gh-pages/favicon.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/komplexkonjugat/blood-oath"><b>Blood Oath</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="24 stars"> <b>24</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-oath-2.png?v=e6ef63d60ee5" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.9.1</code> today</sub><br>
<sub>Proves that Blood functions keep their contracts on every permitted input, or shows an input that breaks them. Experimental.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-apidiff"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-apidiff"><b>blood-apidiff</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-apidiff.png?v=96ebe87dffd5" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Compares two versions of a Blood package and reports which API changes break its users, with rules checked against the compiler.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/DiegoCraft26/blood-bindgen"><img src="https://github.com/DiegoCraft26.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/DiegoCraft26/blood-bindgen"><b>blood-bindgen</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="2 stars"> <b>2</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-bindgen.png?v=d167532c42ce" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v1.0.0</code> today</sub><br>
<sub>Generates Blood bindings from a C header and verifies struct layouts and calls against C.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/yuseferi/blood-compat"><img src="https://github.com/yuseferi.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/yuseferi/blood-compat"><b>blood-compat</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-compat.png?v=28d8b2cab6b7" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Type-checks community projects with several Blood releases and compares the results, to show which ones a new release broke.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/itsethandev/blood-flake"><img src="https://github.com/itsethandev.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/itsethandev/blood-flake"><b>blood-flake</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-flake.png?v=57c1e8424dca" height="32" alt="Commits per day over the last 28 days"><br>
<sub>A Nix flake for the Blood compiler and standard library on x86-64 Linux.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/MoviaQ/blood-repl"><img src="https://github.com/MoviaQ.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/MoviaQ/blood-repl"><b>blood-repl</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="1 star"> <b>1</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-repl.png?v=5b249ade352c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 9d ago</sub><br>
<sub>An interactive prompt for Blood that evaluates expressions and keeps your definitions between lines.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood-textmate"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood-textmate"><b>blood-textmate</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="8 stars"> <b>8</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-textmate.png?v=cc8172c97e9d" height="32" alt="Commits per day over the last 28 days"><br>
<sub>The official TextMate grammar, for VS Code and highlighters such as Shiki.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/gonzalogjuka/bloodup"><img src="https://github.com/gonzalogjuka.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/gonzalogjuka/bloodup"><b>bloodup</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/bloodup.png?v=96ebe87dffd5" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.1.0</code> 6d ago</sub><br>
<sub>Installs, updates and switches Blood versions on Windows, and checks what is missing to build programs. Unofficial, written in Go.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/editors"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/editors"><b>Editor support</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/editor-support.png?v=754f6e48d7aa" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Official syntax support for Zed, Neovim and VS Code, from the Blood repository.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/RoiSoleil/eripgrep"><img src="https://raw.githubusercontent.com/RoiSoleil/eripgrep/HEAD/bundles/org.eclipse.eripgrep/icons/eripgrep.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/RoiSoleil/eripgrep"><b>ERipGrep</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="3 stars"> <b>3</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/eripgrep.png?v=2d0e817ae8d8" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Eclipse search view backed by ripgrep or bgrep, with multiline and regex search, replace with preview and file filters. Auto mode prefers bgrep.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/haalp/paint2blood"><img src="https://raw.githubusercontent.com/haalp/paint2blood/HEAD/assets/icon.png" width="56" height="56" alt=""></a><br>
<a href="https://github.com/haalp/paint2blood"><b>paint2blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="27 stars"> <b>27</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/paint2blood.png?v=7d8def94f080" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.5.2</code> 2d ago</sub><br>
<sub>Ports pure Python, Go, TypeScript and Rust functions to Blood, checks each against the original and benchmarks both. Written in Blood.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/tree-sitter-blood"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/tree-sitter-blood"><b>tree-sitter-blood</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="17 stars"> <b>17</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/tree-sitter-blood.png?v=51b8e5e81f07" height="32" alt="Commits per day over the last 28 days"><br>
<sub>The official Tree-sitter grammar, with the generated parser.</sub>
</td>
</tr>
</table>

## Articles

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://simonebova.com/en/writing/how-bad-is-yours"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://simonebova.com/en/writing/how-bad-is-yours"><b>511 Requests in 26 Seconds</b></a><br>
<sub>How coding agents built a log scanner in Blood and called it done twice with 93% of the Codex logs missing, and what planting bugs in it on purpose did and didn&#x27;t catch.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://lucumr.pocoo.org/2026/12/13/a-language-for-nobody/"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://lucumr.pocoo.org/2026/12/13/a-language-for-nobody/"><b>A Language For Nobody</b></a><br>
<sub>Armin Ronacher on the languages now being built with and for coding agents, with Blood as a leading example.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://zenn.dev/soyukke/articles/blood-lang-bgrep-vs-kizu-kgrep"><img src="https://static.zenn.studio/images/icon.png" width="56" height="56" alt=""></a><br>
<a href="https://zenn.dev/soyukke/articles/blood-lang-bgrep-vs-kizu-kgrep"><b>Blood (bgrep) vs Kizu</b></a><br>
<sub>A Japanese walkthrough of Blood and bgrep that compares their design and measured performance with the author&#x27;s own self-hosted language, Kizu.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://news.ycombinator.com/item?id=51013015"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://news.ycombinator.com/item?id=51013015"><b>Blood on Hacker News</b></a><br>
<sub>The Hacker News discussion of Blood&#x27;s open-source release.</sub>
</td>
</tr>
</table>

## Resources

<table>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://awesome-blood.pages.dev/"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://awesome-blood.pages.dev/"><b>Awesome Blood Verified</b></a><br>
<sub>Community CI compatibility matrix running blood check against public Blood repositories on the latest official Linux x86_64 release, with captured diagnostics and open JSON data.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood"><b>Blood</b></a><br>
<img src="assets/drops/drop-bright.png" height="44" align="middle" alt="34.5k stars"> <b>34.5k</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood.png?v=c740c1dafc8d" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>The official repository: the self-hosting compiler, standard library, first-party packages and apps, and the issue tracker.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood-benchmarks"><img src="https://github.com/anomalyco.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood-benchmarks"><b>Blood benchmarks</b></a><br>
<img src="assets/drops/drop-dark.png" height="44" align="middle" alt="54 stars"> <b>54</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-benchmarks.png?v=34f889bb18bf" height="32" alt="Commits per day over the last 28 days"><br>
<sub>Anomaly&#x27;s reproducible benchmarks against Rust, C, C++, Go, Zig and Rattle, including the losses.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/examples"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/examples"><b>Blood examples</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-examples.png?v=d985476938d6" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Official starter programs, smallest first, plus larger standalone examples.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/docs/guide"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/docs/guide"><b>Blood guide</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-guide.png?v=e8697cb46c7c" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>The official guide to the language, effects, ownership, concurrency, testing, packages and performance.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://github.com/anomalyco/blood/tree/HEAD/skills/blood"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://github.com/anomalyco/blood/tree/HEAD/skills/blood"><b>Blood skill</b></a><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-skill.png?v=f1fb85702715" height="32" alt="Commits per day over the last 28 days"><br>
<sub><code>v0.0.30</code> today</sub><br>
<sub>Official instructions and checked examples that teach coding agents to write Blood.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://github.com/TheAakashSingh/blood-seekho"><img src="https://github.com/TheAakashSingh.png?size=128" width="56" height="56" alt=""></a><br>
<a href="https://github.com/TheAakashSingh/blood-seekho"><b>Blood सीखो</b></a><br>
<img src="assets/drops/drop-dried.png" height="44" align="middle" alt="0 stars"> <b>0</b><br>
<img src="https://raw.githubusercontent.com/neiii/awesome-blood/assets/charts/blood-2.png?v=0654edb82921" height="32" alt="Commits per day over the last 28 days"><br>
<sub>An unofficial Blood course in Hindi and Hinglish: fifteen tested lessons with JavaScript comparisons, real compiler errors and a rangoli drawn live by Blood.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/"><b>blood-lang.org</b></a><br>
<sub>The Blood website: language overview, checked examples, and Blood&#x27;s command-line tools with their benchmarks and installers.</sub>
</td>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/changelog"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/changelog"><b>Changelog</b></a><br>
<sub>Release notes and checksums for every Blood tool, also published as a JSON feed.</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<a href="https://blood-lang.org/llms.txt"><img src="assets/blood-mark.svg" width="56" height="56" alt=""></a><br>
<a href="https://blood-lang.org/llms.txt"><b>llms.txt</b></a><br>
<sub>Every public Blood page as Markdown for coding agents, with llms-full.txt combining them into one file.</sub>
</td>
</tr>
</table>

<sub>Stars, by drop: dried under 10, dark 10+, red 100+, bright 1k+. Bars: commits per day over the last 28 days, oldest on the left; a droplet is a quiet day.</sub>

## Contributing

To add a project, edit [`projects.json`](projects.json) and open a pull request. `README.md` is generated.

Entries are sorted by category, subcategory, then name, ignoring case. Categories and subcategories go in the order this page shows them.

A bot checks every submission:

- Fill in the pull request's checklist and add one project at a time. You have 24 hours to fix either.
- The project's repository must be at least 5 days old. Younger ones are closed, and you can submit again once it is old enough.
- Programs and libraries must be at least 25% Blood, by size of source code. Under 50%, a maintainer decides.
- Keep one submission open at a time.

Tag your repository with the `blood-lang` topic so people can find it in GitHub search.

## License

The list is [CC0 1.0](LICENSE). The badge renderer and Blood's mark keep their own licenses; see [`NOTICE.md`](NOTICE.md).
