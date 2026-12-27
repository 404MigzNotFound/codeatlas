[![CodeAtlas — Explore your repository as a 3D city](data/cover.svg)](https://404migznotfound.github.io/codeatlas/)

# CodeAtlas

Pick a building to see the file behind it. Follow its imports across the city or compare two commits to see which parts of the project changed.

**[Explore the live city](https://404migznotfound.github.io/codeatlas/)** · [Trace PacketForge’s entry point](https://404migznotfound.github.io/codeatlas/#repo=demo&mode=imports&file=app.js) · [Compare revisions](https://404migznotfound.github.io/codeatlas/#repo=demo&mode=history) · [Map CodeAtlas itself](https://404migznotfound.github.io/codeatlas/#repo=404MigzNotFound/codeatlas)

## A first investigation

The included [PacketForge snapshot](https://github.com/404MigzNotFound/packetforge/tree/9fbb3538572b438896b7e5d0999f155d4448cce5) contains 102 files and 230 resolved references. Open **Imports** and search for `core/simulation.js`. Follow the link to `core/routes.js` and look at which other modules use it. Open **History** to see the ten paths that changed in the latest included commit.

| View | How to read it |
| --- | --- |
| City | Each top-level folder forms a district. A building represents one file. Its height defaults to file size on a compressed scale. Use Map settings to switch to lines, connections or estimated complexity. |
| Imports | Select a file to isolate its neighborhood. Cyan arrows go to dependencies. Gold arrows come from files that reference the selection. Use the inspector for the complete list of resolved neighbors. |
| History | Choose a revision on the timeline and a comparison baseline. Added files appear green, modified files amber and removed files red. Open the counts for a path-by-path comparison. |

Drag to orbit, shift-drag to pan, and scroll or pinch to zoom. Press `/` to search, `0` to reset and `?` for help. Use **Map settings → Save image** to export a PNG. Shared links use public repository names and file paths.

## Bring a project

- **Public GitHub repositories** load directly from GitHub. Paste a repository URL or `owner/repo`. Each map uses a pinned commit. Opening a fresh link starts from the current default branch. The timeline covers up to 20 recent commits, or 12 bundled commits for PacketForge. GitHub applies [request limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).
- **Local folders and ZIPs** are processed in browser memory. Local source files are never uploaded. ZIPs must be unencrypted, stored or deflated, up to 128 MB. Use the folder picker for larger projects. History and link sharing require a public repository.
- **File explanations** always include a static summary. If a compatible [on-device browser model](https://developer.chrome.com/docs/ai/prompt-api) is already available, **Source → Explain file** can summarize the first 6,000 characters locally. No model is downloaded by the app. Check generated explanations against the source.

## Architecture and trade-offs

The site runs on GitHub Pages with no build step, backend, package installation, access token or paid service. The initial map uses bundled metadata. Source previews for public repositories are requested on demand.

| Component | Responsibility |
| --- | --- |
| [Repository readers](src/repository.mjs) | Read pinned Git trees, local folders and bounded ZIP entries. Limit background source requests to four at a time. |
| [Analysis](src/analysis.mjs) | Resolve file references, connect forward and reverse links, estimate branches and compare paths by blob ID. |
| [City renderer](src/city.mjs) | Partition the ground by folder weight, project 3D lots onto a Canvas, depth-sort faces and hit-test visible buildings. Redraw on interaction or resize. |
| [Workspace](src/app.mjs) | Coordinate exploration, search, source previews, history and cancellation when switching projects. |

Maps include up to 3,000 files. Incomplete trees are marked and excluded from comparisons. Common dependency, cache and credential paths are skipped. Automatic analysis samples up to 96 online files within 6 MB or 1,200 local files within 16 MB. Select a supported text file up to 512 KB for on-demand inspection.

Import detection uses static patterns for JS, TS, Vue, Svelte, Python, HTML and CSS. It can miss aliases and dynamic paths. Function references use matching names and may be ambiguous. The complexity estimate counts common branch and boolean tokens. It is useful for comparing files and can include matches in literals. Unanalyzed files use minimum height for derived metrics. The overview draws up to 160 links, and the focused map draws up to 120.

## Run locally

Serve this directory over HTTP, for example with `python -m http.server 8000`, and open [localhost](http://localhost:8000/). Run the test suite with Node.js 24 or newer.

```sh
node --test tests/atlas.test.mjs
```

The tests cover module resolution, graph direction, snapshot reconstruction, file changes, city geometry, local privacy, ZIP handling, GitHub errors and revision caching.
