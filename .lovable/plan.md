

# Fix 404 errors on Vercel deployment

## Problem
Vercel returns 404 for any route other than `/` because it tries to find actual files for paths like `/dealer`, `/admin`, etc. Since this is a single-page app (SPA) using React Router for client-side routing, all requests need to be redirected to `index.html`.

## Solution
Create a `vercel.json` file in the project root with a rewrite rule that sends all requests to `index.html`.

### New file: `vercel.json`
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

This is a single-file change that will resolve the issue completely.

