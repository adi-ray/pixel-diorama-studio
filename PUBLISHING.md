# Deploying and publishing

## Website on Vercel (deploys on every push)

1. On https://vercel.com, click **Add New → Project** and import `adi-ray/pixel-diorama-studio`.
2. Leave every setting as it is. `vercel.json` already tells Vercel to run `npm ci`, then `npm run build`, and to serve `site/dist`.
3. Click **Deploy**.

After that, every push to `main` goes live, and every pull request gets its own preview link. A custom domain can be added under **Project → Settings → Domains**.

## Checks on GitHub (CI)

`.github/workflows/ci.yml` runs on every push to `main` and on every pull request:

1. clean install
2. lint (catches names that aren't defined)
3. build
4. a smoke test in headless Chromium: describe a scene, paint a prop, build a recipe prop and record a video from the component

Any page error fails the run. Run the same checks locally with `npm run lint && npm run build && npm test`. If Playwright's browser isn't installed, run `npx playwright-core install chromium` first, or point `CHROME_PATH` at a local Chrome.

## npm package (publishes on every GitHub release)

1. On npmjs.com, create an **Automation** access token (Account → Access Tokens).
2. In the GitHub repo, go to **Settings → Secrets and variables → Actions** and add it as `NPM_TOKEN`.
3. Bump the version: `npm version patch` (or `minor` / `major`), then `git push --follow-tags`.
4. On GitHub, create a **Release** from that tag. `.github/workflows/publish.yml` lints, builds and runs `npm publish --provenance`.

The name `pixel-diorama` was free when this was set up. If it's taken by then, change `"name"` in `package.json`, for example to `@adi-ray/pixel-diorama`.

## Folder map

- `src/`: the source. `engine.js` draws scenes and Shorts, `library.js` holds the props and the stack renderer, `voxels.js` is the drawing API, `recipes.js` the recipes, `describe.js` the words-to-scene parser, `studio.js` the studio, `element.js` the two web components.
- `assets/`: the built-in prop atlas (`atlas.png`), its glowing parts (`emissive.png`) and `props.json`. `scripts/build.mjs` embeds them into `src/assets.js`, which is generated and not committed.
- `site/template.html`: the website. The build writes the one-file site to `site/dist/index.html`.
- `tests/`: the smoke test and its component page.
- `tools/`: the Python scripts that built the atlas with the sprite-stacking skill (`npx skills add danielwh2/sprite-stacking` inside `tools/`). You only need them to change the built-in props.
- `types/`: TypeScript types.
