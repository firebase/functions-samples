/**
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {documentMatches, score} from "@google-cloud/firestore/pipelines";
import {initializeApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import {Hono} from "hono";
import {HTTPException} from "hono/http-exception";
import {jsxRenderer} from "hono/jsx-renderer";

initializeApp();
const db = getFirestore();
const app = new Hono();

// Lets browsers reuse a page for 10 seconds and Firebase Hosting's CDN serve it
// for an hour without running the function, then show the old page for up to a
// minute while fetching a fresh one. purgeHostingCache (purge.ts) clears the
// CDN cache whenever a dinosaur changes.
const pageCacheControl =
  "public, max-age=10, s-maxage=3600, stale-while-revalidate=60";

// Pages set their own <title>, which Hono JSX hoists into <head>.
app.use(
  jsxRenderer(({children}) => (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body>{children}</body>
    </html>
  )),
);

app.get("/", async (c) => {
  const q = c.req.query("q")?.trim();
  const base = db.pipeline().collection("dinosaurs");
  const query = q
    ? base.search({
        query: documentMatches(q),
        sort: score().descending(),
        limit: 20,
      })
    : base.limit(20);
  const snapshot = await query.execute();

  c.header("Cache-Control", pageCacheControl);
  return c.render(
    <>
      <title>Dinosaurs</title>
      <h1>Dinosaurs</h1>
      <form method="get">
        <label>
          Search <input name="q" value={q} />
        </label>
        <button type="submit">Search</button>
      </form>
      <ul>
        {snapshot.results.map((doc) => {
          const id = doc.id;
          const name = String(doc.get("name") ?? "");
          return (
            <li>
              {id ? <a href={`/${encodeURIComponent(id)}`}>{name}</a> : name}
            </li>
          );
        })}
      </ul>
    </>,
  );
});

app.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (id.includes("/") || id === "." || id === "..") {
    return c.notFound();
  }
  const doc = await db.collection("dinosaurs").doc(id).get();
  if (!doc.exists) {
    return c.notFound();
  }

  const name = String(doc.get("name") ?? "");
  const description = String(doc.get("description") ?? "");
  c.header("Cache-Control", pageCacheControl);
  return c.render(
    <>
      <title>{name}</title>
      <h1>{name}</h1>
      <p>{description}</p>
      <a href="/">Back to all dinosaurs</a>
    </>,
  );
});

app.notFound((c) => {
  c.status(404);
  // Replaces Hosting's 10-minute default for 404s, so purgeHostingCache also
  // decides when a new dinosaur's URL stops returning 404.
  c.header("Cache-Control", pageCacheControl);
  return c.render(
    <>
      <title>Not found</title>
      <h1>Not found</h1>
      <a href="/">Back to all dinosaurs</a>
    </>,
  );
});

app.onError((err, c) => {
  // Keep the status and headers of errors that Hono and its middleware throw.
  if (err instanceof HTTPException) {
    return err.getResponse();
  }
  logger.error(err);
  c.status(500);
  c.header("Cache-Control", "no-store");
  return c.render(
    <>
      <title>Something went wrong</title>
      <h1>Something went wrong</h1>
      <a href="/">Back to all dinosaurs</a>
    </>,
  );
});

export default app;
