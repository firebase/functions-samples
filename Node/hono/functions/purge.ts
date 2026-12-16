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

import {applicationDefault} from "firebase-admin/app";
import {onDocumentWritten} from "firebase-functions/firestore";
import * as logger from "firebase-functions/logger";
import {projectID} from "firebase-functions/params";

type Operation = {
  name: string;
  done?: boolean;
  error?: {message: string};
  response?: {name: string};
};

// Calls the Firebase Hosting REST API and throws on an error response.
async function hostingApi<T>(
  path: string,
  method = "GET",
  body?: object,
): Promise<T> {
  const {access_token: token} = await applicationDefault().getAccessToken();
  const res = await fetch(
    `https://firebasehosting.googleapis.com/v1beta1/${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    },
  );
  if (!res.ok) {
    throw new Error(
      `${method} ${path} failed: ${res.status} ${await res.text()}`,
    );
  }
  return (await res.json()) as T;
}

// Firebase Hosting clears its CDN cache whenever it releases a new version, so
// releasing a copy of the live version makes a dinosaur change show up at once.
export const purgeHostingCache = onDocumentWritten(
  "dinosaurs/{id}",
  async () => {
    // The project's default Hosting site has the same ID as the project.
    const site = `sites/${projectID.value()}`;
    const {release} = await hostingApi<{release: {version: {name: string}}}>(
      `${site}/channels/live`,
    );

    // Hosting won't release the version that's already live, so clone it first.
    let clone = await hostingApi<Operation>(`${site}/versions:clone`, "POST", {
      sourceVersion: release.version.name,
      finalize: true,
    });
    for (let i = 0; !clone.done && i < 30; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      clone = await hostingApi<Operation>(clone.name);
    }
    if (!clone.response) {
      throw new Error(
        `Cloning ${release.version.name} failed: ${clone.error?.message ?? "timed out"}`,
      );
    }

    const version = clone.response.name;
    await hostingApi(
      `${site}/channels/live/releases?versionName=${encodeURIComponent(version)}`,
      "POST",
      {message: "Clear the CDN cache after a change to dinosaurs"},
    );
    logger.info(`Released ${version} to clear the Hosting cache.`);
  },
);
