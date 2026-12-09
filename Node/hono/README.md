# Hono JSX with Firestore Enterprise Pipelines (2nd Gen)

Serves a [Hono](https://hono.dev/) JSX page from a 2nd-gen HTTPS Cloud Function (`dinosaurs`) that runs a Firestore Enterprise pipeline query against a `dinosaurs` collection.

## Prerequisites

- A Firebase project on the [Blaze plan](https://firebase.google.com/pricing).
- A Firestore Enterprise database in Native mode with a `dinosaurs` collection containing documents such as `{ "name": "T-Rex", "diet": "carnivore" }`. If you use a named database instead of `(default)`, pass its ID to `getFirestore("your-db-id")` in `functions/index.tsx`.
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

Open the deployed function URL to list up to 20 dinosaurs, filter with a query parameter (`/?diet=carnivore`), or open a detail page (`/t-rex`):

```text
https://<region>-<project-id>.cloudfunctions.net/dinosaurs?diet=carnivore
```
