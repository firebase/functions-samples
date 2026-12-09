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

import { constant, field } from "@google-cloud/firestore/pipelines";
import { getRequestListener } from "@hono/node-server";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/https";
import { Hono } from "hono";

initializeApp();
const db = getFirestore();
const app = new Hono();

app.get("/", async (c) => {
  const diet = c.req.query("diet");

  let query = db.pipeline().collection("dinosaurs");
  if (diet) {
    query = query.where(field("diet").equal(constant(diet)));
  }
  const snapshot = await query.limit(20).execute();

  return c.html(
    <html>
      <body>
        <h1>Dinosaurs</h1>
        <form method="get">
          <label>
            Diet <input name="diet" value={diet} />
          </label>
          <button type="submit">Filter</button>
        </form>
        <ul>
          {snapshot.results.map((doc) => {
            const id = doc.id;
            const name = String(doc.get("name") ?? "");
            const docDiet = String(doc.get("diet") ?? "");
            return (
              <li>
                {id ? <a href={`/${encodeURIComponent(id)}`}>{name}</a> : name} ({docDiet})
              </li>
            );
          })}
        </ul>
      </body>
    </html>
  );
});

app.get("/:id", async (c) => {
  const doc = await db.collection("dinosaurs").doc(c.req.param("id")).get();
  if (!doc.exists) {
    return c.notFound();
  }

  const name = String(doc.get("name") ?? "");
  const diet = String(doc.get("diet") ?? "");
  return c.html(
    <html>
      <body>
        <h1>{name}</h1>
        <p>Diet: {diet}</p>
        <a href="/">Back to all dinosaurs</a>
      </body>
    </html>
  );
});

export const dinosaurs = onRequest(getRequestListener(app.fetch));
