# Frontend

React, TypeScript and Vite, with MediaPipe hand detection in the browser. See the [main README](../README.md) for the demo and results.

## Setup

Use Node.js 24. From `frontend/`:

```bash
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. The camera works only on localhost or HTTPS.

`npm ci` also copies the MediaPipe files and downloads the hand detector into `public/mediapipe/`. If that step is interrupted, run `npm run assets`.

## Settings

The app uses the hosted API by default. To use a local backend, create `.env.local` and restart Vite:

```ini
VITE_API_BASE_URL=http://127.0.0.1:8000
```

## Testing

```bash
npm test
npm run build
```

The build also checks TypeScript types. Use `npm run preview` to open the production build.

## Deployment

Deploy `dist/` to any static host and set `VITE_API_BASE_URL` before building. Add the site's address to the backend's `ALLOWED_ORIGINS`, without a trailing slash, and redeploy the backend.
