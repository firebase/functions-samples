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

import { documentMatches, score } from "@google-cloud/firestore/pipelines";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import { Hono } from "hono";
import { jsxRenderer } from "hono/jsx-renderer";

// Lets each page pass a <title> to the layout through c.render().
declare module "hono" {
  interface ContextRenderer {
    (content: string | Promise<string>, props: { title: string }): Response | Promise<Response>;
  }
}

initializeApp();
const db = getFirestore();
const app = new Hono();

app.use(
  jsxRenderer(({ children, title }) => (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <title>{title}</title>
      </head>
      <body>{children}</body>
    </html>
  ))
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

  return c.render(
    <>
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
          return <li>{id ? <a href={`/${encodeURIComponent(id)}`}>{name}</a> : name}</li>;
        })}
      </ul>
    </>,
    { title: "Dinosaurs" }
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
  return c.render(
    <>
      <h1>{name}</h1>
      <p>{description}</p>
      <a href="/">Back to all dinosaurs</a>
    </>,
    { title: name }
  );
});

app.notFound((c) => {
  c.status(404);
  return c.render(
    <>
      <h1>Not found</h1>
      <a href="/">Back to all dinosaurs</a>
    </>,
    { title: "Not found" }
  );
});

app.onError((err, c) => {
  logger.error(err);
  c.status(500);
  return c.render(
    <>
      <h1>Something went wrong</h1>
      <a href="/">Back to all dinosaurs</a>
    </>,
    { title: "Something went wrong" }
  );
});

export default app;
