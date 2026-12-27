[![CodeAtlas — Explore a city of source files](data/cover.svg)](https://404migznotfound.github.io/codeatlas/#welcome=1)

# CodeAtlas

[Explore the live map](https://404migznotfound.github.io/codeatlas/) · [Take the tour](https://404migznotfound.github.io/codeatlas/#welcome=1) · [Map CodeAtlas itself](https://404migznotfound.github.io/codeatlas/#repo=404MigzNotFound/codeatlas) · [Checks](https://github.com/404MigzNotFound/codeatlas/actions/workflows/checks.yml) · [Releases](https://github.com/404MigzNotFound/codeatlas/releases)

CodeAtlas helps developers explore an unfamiliar repository. Pick a building, follow its imports, check which files depend on it and replay changes over time. The application runs on GitHub Pages. It needs no account, access token, build step, paid API or application server.

## Trace a change in under a minute

1. [Open the PacketForge entry point](https://404migznotfound.github.io/codeatlas/#repo=demo&mode=imports&file=app.js). Cyan links lead to dependencies. Gold links lead back to consumers.
2. Find `core/simulation.js`, open **Impact** and choose a consumer. Distance counts the shortest path back through the imports.
3. Open **Insights** to find cycles, repeated code, unused names and high branch counts. Switch to the complexity heatmap to locate those files.
4. [Replay the demo](https://404migznotfound.github.io/codeatlas/#repo=demo&mode=history) with **Play**. Select the change count to inspect individual paths.

The [bundled snapshot](https://github.com/404MigzNotFound/packetforge/tree/9fbb3538572b438896b7e5d0999f155d4448cce5) includes 102 files, 230 resolved references, 75 JavaScript syntax-tree analyses and 12 revisions. Click the CodeAtlas logo to return to the start page. On smaller screens, **Tools** also opens the guided tour, insights and assistant.

## Choose a view

| Map | What to look for |
| --- | --- |
| [Cyberpunk city](https://404migznotfound.github.io/codeatlas/#view=city) | Top-level folders form districts. Switch building height between size, lines, connections and estimated complexity. |
| [Floating islands](https://404migznotfound.github.io/codeatlas/#view=islands) | Bridges connect folders with resolved references. |
| [Galaxy](https://404migznotfound.github.io/codeatlas/#view=galaxy) | Files orbit their folder. Larger planets represent larger files. |
| [Neural network](https://404migznotfound.github.io/codeatlas/#view=network) | Nodes with many incoming references stand out. Select one to isolate its connections. |
| [Blueprint](https://404migznotfound.github.io/codeatlas/#view=plan) | Inspect the district layout from above without taller buildings obscuring neighbors. |
| [Treemap](https://404migznotfound.github.io/codeatlas/#view=area) | Compare storage by rectangle area. Empty files get a minimal weight. |
| [History](https://404migznotfound.github.io/codeatlas/#repo=demo&mode=history) | Green marks additions, amber modifications and red removals. **Author** colors changed paths by the selected commit's author. |

Drag to orbit, shift-drag or use the hand tool to pan, and scroll or pinch to zoom. Press `/` to search, `0` to reset and `?` for help. In **Map settings** try day, sunset or night lighting, rain, mist, traffic, the minimap or a flyover. Choose **Walk** in the city and use W/S to move, A/D to turn, the arrow keys or the on-screen controls.

## Open a repository

**Public GitHub.** Paste an `owner/repo` pair or repository URL. CodeAtlas reads the current default branch through GitHub's API and pins source reads to the selected snapshot. The first 20 commits are available in History. **Load older** requests up to 30 more at a time. **Branches** compares the file trees at two public branch tips from the first 100 branches. Large or incomplete GitHub trees are marked partial and excluded from comparisons. [GitHub API request limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) apply.

**Local folder or ZIP.** Files stay in the browser. Use an extracted folder for large projects. The ZIP reader accepts unencrypted stored or deflated entries up to 128 MB per archive and 40,000 entries. Common credential, cache and dependency paths are skipped. Review any report, screenshot, video or URL before sharing it.

**Local Git history.** Run the optional helper from a checkout of CodeAtlas with Git and Node.js installed.

```sh
node scripts/history.mjs /path/to/project 100
```

Open the target project with the **folder** picker. The map shows the current workspace. History compares recorded commits along the first-parent chain, excluding uncommitted changes. Replace the count with `all` for a small repository. The helper stops above 32 MB and refuses to overwrite an existing file. Keep the generated `.codeatlas-history.json` out of version control. It contains author names, commit subjects, paths, sizes and abbreviated object IDs. Delete it when finished.

## Analyze, compare and share

| Tool | Use |
| --- | --- |
| Ask Atlas | Ask “Where do I start?” or “What depends on simulation.js?” Follow the results or fly to a file. Graph queries work without a model. Optional on-device generation uses an already available browser LanguageModel and selected graph metadata. |
| Source | Read syntax-highlighted text, jump to a detected symbol or use **Explain file**. A compatible installed model can summarize the first 6,000 characters locally. Check generated text against the source. |
| Compare source | Pick two supported files. Synchronized panes highlight differing line positions for up to 3,000 lines. Insertions can shift subsequent lines. |
| Export report | Download an SVG or a Markdown diagram for a README. Use **Print / PDF** to save the analysis through the browser's print dialog. Use **Save image** for a PNG of the map. |
| History recording | **Record** captures the loaded timeline at a requested 1280 × 720 and 24 fps. The browser selects WebM or MP4. Canvas capture and MediaRecorder support are required. |
| Workspace | Bookmark up to 40 camera views on this device. Public links include the repository, view, selection or comparison, camera and optional plain-text note. A fresh public map follows the current default branch. Reopen local folders to use their bookmarks. Local sharing is disabled. |

The service worker caches the application and demo on HTTPS after the first successful install. Reopen the site offline to explore the snapshot or local files. Public source previews, live repositories and new history requests require connectivity. IndexedDB caches public analysis results. Local source is kept in memory. Bookmarks can persist folder names, paths and notes in local storage.

### VS Code

The [companion extension](extension/) ships as source for VS Code 1.85 or newer. Launch an Extension Development Host from the CodeAtlas checkout with `code --extensionDevelopmentPath=/absolute/path/to/codeatlas/extension`. Run **CodeAtlas: Explore Public Repository** or **CodeAtlas: Locate Active File** from the Command Palette. Confirm the public repository and relative path before opening the browser. The extension sends no file contents.

## Architecture

```mermaid
flowchart TD
    A["GitHub tree"] --> C["Repository reader"]
    B["Folder or ZIP"] --> C
    C --> D["Analysis worker"]
    D --> E["Import graph"]
    D <--> F["Public analysis cache"]
    E --> G["Maps and inspector"]
    E --> H["Insights and reports"]
    C --> I["Revision comparison"]
    I --> G
```

[Repository readers](src/repository.mjs) bound file reads and cancel outstanding work when switching projects. [Acorn](vendor/acorn.mjs) parses JavaScript inside the [analysis worker](src/worker.mjs). Its MIT license is included in the vendored file. [Graph analysis](src/intelligence.mjs) uses breadth-first traversal for change impact and iterative strongly connected components for cycles. [Pattern analysis](src/analysis.mjs) covers unsupported syntax and common TypeScript, Vue, Svelte, Python, HTML and CSS references.

[City geometry](src/city.mjs) partitions the ground by folder weight. [Dense maps](src/performance.mjs) use WebGL2 instancing and depth testing above 360 lots where available. Canvas provides the fallback. The renderer culls off-screen geometry, reduces detail at distance and adjusts pixel density during slow interactions. [Motion](src/motion.mjs), [alternate maps](src/views.mjs) and [replay](src/replay.mjs) share the same workspace. [Studio](src/studio.mjs) handles questions, reports, source tools and bookmarks.

### Reading the results

Maps index up to 100,000 paths. Above 1,200 files the renderer combines files into selectable groups. Search for an individual file to isolate it. The Explorer limits visible rows, and overview links are capped for legibility. Automatic analysis samples up to 96 public files within 6 MB or 1,200 local files within 16 MB. Select a supported file up to 512 KB for on-demand inspection. Source previews show up to 5,000 lines.

Analysis is static. Computed imports, package aliases, shadowed names and runtime registration can affect results. The branch estimate starts at one. Dynamic calls and framework detection rely on names and project markers. Treat unused symbols and matching five-line fingerprints as review candidates. Unscanned files have minimum height for unknown metrics. History compares paths and Git objects, so a rename can appear as a deletion and addition.

## Run and verify

Serve the root with `python -m http.server 8000` and open [localhost](http://localhost:8000/). Publish the root of `main` with GitHub Pages. The [checks workflow](.github/workflows/checks.yml) runs tests and the benchmark on standard Linux runners.

```sh
node --test tests/atlas.test.mjs
node scripts/benchmark.mjs
```

| Workload | Reference median |
| --- | ---: |
| Index and lay out 100,000 synthetic paths across 200 folders, producing 1,192 visible lots | 95.1 ms |
| Parse and fingerprint ten CodeAtlas modules | 32.3 ms |

Measured with Node.js 26.13.1 on Windows over five warm runs after one warm-up. Results vary by machine. The benchmark excludes networking, browser painting and GPU time. Smooth 60 fps interaction is a design target and depends on the device and scene.
