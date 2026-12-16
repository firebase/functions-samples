# Hono JSX with Firestore Enterprise Pipelines (2nd Gen)

Serves a [Hono](https://hono.dev/) JSX app through [Firebase Hosting](https://firebase.google.com/docs/hosting) from a 2nd-gen HTTPS Cloud Function (`dinosaurs`) using Firestore Enterprise [full-text search](https://firebase.google.com/docs/firestore/enterprise/text-search) over a `dinosaurs` collection.

- `functions/app.tsx` is the Hono app: a shared layout, the list and detail pages, and the 404 and error pages.
- `functions/index.ts` exports the app as the `dinosaurs` function.
- `firebase.json` rewrites every Hosting request that doesn't match a file in `public/` to the function. `pinTag` deploys the function with each Hosting release, so rollbacks and preview channels use the matching function version.
- `public/` holds static files (`favicon.svg`, `robots.txt`) that Hosting serves without invoking the function. Don't add an `index.html` there: Hosting serves static files before rewrites, so it would replace the function's home page.

## Prerequisites

- A Firebase project on the [Blaze plan](https://firebase.google.com/pricing).
- A Firestore Enterprise database in Native mode with a `dinosaurs` collection containing documents such as `{ "name": "T-Rex", "description": "Massive Cretaceous carnivore with powerful jaws and tiny arms." }`. If you use a named database instead of `(default)`, pass its ID to `getFirestore("your-db-id")` in `functions/app.tsx`.
- A single text index covering `name` and `description` (replace `(default)` if using a named database):

  ```bash
  gcloud firestore indexes composite create \
    --database='(default)' \
    --collection-group=dinosaurs \
    --field-config=field-path=name,search-config='{"text-spec": {"index-specs": [{"index-type": "tokenized", "match-type": "match-globally"}]}}' \
    --field-config=field-path=description,search-config='{"text-spec": {"index-specs": [{"index-type": "tokenized", "match-type": "match-globally"}]}}' \
    --search-index-options=text-language=en \
    --async
  ```

- [Firebase CLI](https://firebase.google.com/docs/cli) (`firebase login`) and [pnpm](https://pnpm.io/).

## Setup and deploy

```bash
cd functions
pnpm install
pnpm run compile
cd ..
firebase use --add
firebase deploy --only functions,hosting
```

Open your site's Hosting URL, printed by `firebase deploy`:

```text
https://<project-id>.web.app
```

## Caching

The list, search, and detail pages send `Cache-Control: public, max-age=300, s-maxage=600`. Browsers can reuse a page for 5 minutes, and the Firebase Hosting CDN serves it for 10 minutes without running the function or querying Firestore, so edits to the `dinosaurs` collection can take that long to appear. Deploying Hosting clears the CDN cache. Hosting also caches the 404 page for 10 minutes by default, and the error page sends `Cache-Control: no-store`. See [Manage cache behavior](https://firebase.google.com/docs/hosting/manage-cache).

## Run locally

After compiling, start the Functions and Hosting emulators:

```bash
firebase emulators:start --only functions,hosting
```

Then open the Hosting emulator URL (`http://127.0.0.1:5000` by default). The [Firestore emulator doesn't support the `search(...)` stage](https://cloud.google.com/firestore/native/docs/emulator), so this command leaves Firestore unemulated: the function reads and searches your real database, using your Firebase CLI login or Application Default Credentials.
