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

The repository root page forwards visitors to this app's `dist/` output.
GitHub Pages currently publishes from the repository root, so include updated
`dist/` build output when publishing source changes:

```sh
npm run build
```

The repository workflow at `.github/workflows/pages.yml` verifies tests and
builds on every branch. Image and PWA asset paths are relative so the
application works from the repository subpath.
