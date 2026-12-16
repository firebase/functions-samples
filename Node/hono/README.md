# Hono JSX with Firestore Enterprise Pipelines (2nd Gen)

Serves a [Hono](https://hono.dev/) JSX app through [Firebase Hosting](https://firebase.google.com/docs/hosting) from a 2nd-gen HTTPS Cloud Function (`dinosaurs`) using Firestore Enterprise [full-text search](https://firebase.google.com/docs/firestore/enterprise/text-search) over a `dinosaurs` collection. A Firestore trigger (`purgeHostingCache`) deployed alongside it clears the Hosting CDN cache whenever a dinosaur changes.

- `functions/app.tsx` is the Hono app: a shared layout, the list and detail pages, and the 404 and error pages.
- `functions/purge.ts` is the `purgeHostingCache` trigger.
- `functions/index.ts` exports the app as the `dinosaurs` function, plus the trigger.
- `firebase.json` rewrites every Hosting request that doesn't match a file in `public/` to the function. `pinTag` deploys the function with each Hosting release, so rollbacks and preview channels use the matching function version.
- `public/` holds static files (`favicon.svg`, `robots.txt`) that Hosting serves without invoking the function. Don't add an `index.html` there: Hosting serves static files before rewrites, so it would replace the function's home page.

## Prerequisites

- A Firebase project on the [Blaze plan](https://firebase.google.com/pricing).
- A Firestore Enterprise database in Native mode with a `dinosaurs` collection containing documents such as `{ "name": "T-Rex", "description": "Massive Cretaceous carnivore with powerful jaws and tiny arms." }`. If you use a named database instead of `(default)`, pass its ID to `getFirestore("your-db-id")` in `functions/app.tsx` and add `database: "your-db-id"` to the trigger options in `functions/purge.ts`.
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

- [Firebase CLI](https://firebase.google.com/docs/cli) (`firebase login`) and [Node.js](https://nodejs.org/) 24.

## Setup and deploy

```bash
cd functions
npm install
npm run compile
cd ..
firebase use --add
firebase deploy --only functions,hosting
```

Open your site's Hosting URL, printed by `firebase deploy`:

```text
https://<project-id>.web.app
```

## Caching

The pages, including the 404 page, send `Cache-Control: public, max-age=10, s-maxage=3600, stale-while-revalidate=60`. Browsers can reuse a page for 10 seconds, and the Firebase Hosting CDN serves it for up to an hour without running the function or querying Firestore, which absorbs traffic spikes. For a minute after either lifetime ends, `stale-while-revalidate` lets the browser or the CDN show the old page while it fetches a fresh one. The error page sends `Cache-Control: no-store`. See [Manage cache behavior](https://firebase.google.com/docs/hosting/manage-cache).

Hosting clears the CDN cache whenever it releases a new version, and it won't release the version that's already live, so `purgeHostingCache` clones the live version and releases the copy each time a document in `dinosaurs` is created, changed, or deleted. Changes then reach the CDN within seconds and browsers within about a minute. A few things to know:

- The long CDN lifetime depends on the trigger. If it fails, for example because it lacks permission, a change can take up to an hour to appear. Its errors show up in the function's logs.
- The trigger purges the project's default Hosting site, whose ID matches the project ID.
- It runs as the default compute service account, which needs permission to create Hosting versions and releases (the Firebase Hosting Admin role, which Editor includes).
- Each write creates a version and a release, so a bulk import creates one per document. If you write often, limit how many releases Hosting keeps in the release storage settings in the Firebase console.

## Run locally

After compiling, start the Functions and Hosting emulators:

```bash
firebase emulators:start --only functions,hosting
```

Then open the Hosting emulator URL (`http://127.0.0.1:5000` by default). The [Firestore emulator doesn't support the `search(...)` stage](https://cloud.google.com/firestore/native/docs/emulator), so this command leaves Firestore unemulated: the function reads and searches your real database, using your Firebase CLI login or Application Default Credentials. `purgeHostingCache` doesn't run locally, because Firestore isn't emulated.
