# MK AI SPORT — MICROTECHCORPO

Responsive sports and wellness platform for training plans, AI coaching,
nutrition, pantry scanning, activity history, wearable devices, SOS tools, and
the connected MICROTECHCORPO marketplace. The interface supports desktop,
tablet, and phone layouts, including landscape orientation.

## Run locally

**Requirements:** Node.js 22 or later.

```sh
npm install --legacy-peer-deps
npm run dev
```

Set `GEMINI_API_KEY` in a local `.env.local` file to enable Gemini-powered
features. Do not commit credentials.

## Verify changes

```sh
npm test
npm run lint
npm run build
```

## GitHub Pages

The repository-level workflow at `.github/workflows/pages.yml` builds this
directory and deploys `dist/` to GitHub Pages. Image and PWA asset paths are
relative so the application also works from the repository subpath.
