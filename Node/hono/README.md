# Hono JSX with Firestore Enterprise Pipelines (2nd Gen)

Serves a [Hono](https://hono.dev/) JSX app from a 2nd-gen HTTPS Cloud Function (`dinosaurs`) using Firestore Enterprise [full-text search](https://firebase.google.com/docs/firestore/enterprise/text-search) over a `dinosaurs` collection.

## Prerequisites

- A Firebase project on the [Blaze plan](https://firebase.google.com/pricing).
- A Firestore Enterprise database in Native mode with a `dinosaurs` collection containing documents such as `{ "name": "T-Rex", "description": "Massive Cretaceous carnivore with powerful jaws and tiny arms." }`. If you use a named database instead of `(default)`, pass its ID to `getFirestore("your-db-id")` in `functions/index.tsx`.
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
firebase deploy --only functions
```

Open the deployed `run.app` function URL printed by `firebase deploy` to list up to 20 dinosaurs, search with a query parameter (`/?q=carnivore`), or open a detail page (`/t-rex`):

```text
https://dinosaurs-<random-hash>-<region>.a.run.app?q=carnivore
```

> Root-relative links assume an origin-root URL (the deployed `run.app` URL or a Firebase Hosting `/**` rewrite); they drop the function path prefix on `cloudfunctions.net/dinosaurs` and in the Functions Emulator.
