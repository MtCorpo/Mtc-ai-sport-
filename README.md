<img width="756" height="1344" alt="6106" src="https://github.com/user-attachments/assets/35f66f9c-a9ed-47c6-a91b-0507c5f85727" />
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
