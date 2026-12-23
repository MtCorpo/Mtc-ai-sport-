# MK AI SPORT — MICROTECHCORPO

The application source is in `mk-ai-sport-—-microtechcorpo/`. The repository
root `index.html` forwards GitHub Pages visitors to its production build.

GitHub Pages currently publishes the repository root (`main:/`). Keep the
checked-in `mk-ai-sport-—-microtechcorpo/dist/` output up to date by building
the app before publishing source changes. The workflow in
`.github/workflows/pages.yml` verifies changes on all branches.

```sh
cd "mk-ai-sport-—-microtechcorpo"
npm install --legacy-peer-deps
npm run dev
```
