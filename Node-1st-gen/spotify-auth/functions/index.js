/**
 * Copyright 2016 Google Inc. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
"use strict";

const functions = require("firebase-functions/v1");
const {onInit} = require("firebase-functions/v1");
const {defineSecret} = require("firebase-functions/params");
const cookieParser = require("cookie-parser");
const crypto = require("node:crypto");

// Firebase Setup
const {initializeApp, cert} = require("firebase-admin/app");
const {getDatabase} = require("firebase-admin/database");
const {getAuth} = require("firebase-admin/auth");
// @ts-ignore
const serviceAccount = require("./service-account.json");
initializeApp({
  credential: cert(serviceAccount),
  databaseURL: `https://${process.env.GCLOUD_PROJECT}.firebaseio.com`,
});

const spotifyClientId = defineSecret("SPOTIFY_CLIENT_ID");
const spotifyClientSecret = defineSecret("SPOTIFY_CLIENT_SECRET");

// Spotify OAuth 2 setup
// TODO: Configure the `spotifyClientId` and `spotifyClientSecret` secrets.
const SpotifyWebApi = require("spotify-web-api-node");

let Spotify;
onInit(() => {
  Spotify = new SpotifyWebApi({
    clientId: spotifyClientId.value(),
    clientSecret: spotifyClientSecret.value(),
    redirectUri: `https://${process.env.GCLOUD_PROJECT}.firebaseapp.com/popup.html`,
  });
});

// Scopes to request.
const OAUTH_SCOPES = ["user-read-email"];

/**
 * Redirects the User to the Spotify authentication consent screen. Also the '__session' cookie is set to the state
 * value for later state verification.
 */
exports.redirect = functions
  .runWith({secrets: [spotifyClientId, spotifyClientSecret]})
  .https.onRequest((req, res) => {
    cookieParser()(req, res, () => {
      const state =
        req.cookies.__session || crypto.randomBytes(20).toString("hex");
      functions.logger.log("Setting verification state:", state);
      // Firebase Hosting only forwards the `__session` cookie to functions, so the state must be stored there.
      // See https://firebase.google.com/docs/hosting/manage-cache#using_cookies
      res.cookie("__session", state.toString(), {
        maxAge: 3600000,
        secure: true,
        httpOnly: true,
      });
      const authorizeURL = Spotify.createAuthorizeURL(
        OAUTH_SCOPES,
        state.toString(),
      );
      res.redirect(authorizeURL);
    });
  });

/**
 * Exchanges a given Spotify auth code passed in the 'code' URL query parameter for a Firebase auth token.
 * The request also needs to specify a 'state' query parameter which will be checked against the '__session' cookie.
 * The Firebase custom auth token is sent back in a JSONP callback function with function name defined by the
 * 'callback' query parameter.
 */
exports.token = functions
  .runWith({secrets: [spotifyClientId, spotifyClientSecret]})
  .https.onRequest((req, res) => {
    try {
      cookieParser()(req, res, () => {
        functions.logger.log(
          "Received verification state:",
          req.cookies.__session,
        );
        functions.logger.log("Received state:", req.query.state);
        if (!req.cookies.__session) {
          throw new Error(
            "State cookie not set or expired. Maybe you took too long to authorize. Please try again.",
          );
        } else if (req.cookies.__session !== req.query.state) {
          throw new Error("State validation failed");
        }
        functions.logger.log("Received auth code:", req.query.code);
        Spotify.authorizationCodeGrant(req.query.code, (error, data) => {
          if (error) {
            throw error;
          }
          functions.logger.log(
            "Received Access Token:",
            data.body["access_token"],
          );
          Spotify.setAccessToken(data.body["access_token"]);

          Spotify.getMe(async (error, userResults) => {
            if (error) {
              throw error;
            }
            functions.logger.log(
              "Auth code exchange result received:",
              userResults,
            );
            // We have a Spotify access token and the user identity now.
            const accessToken = data.body["access_token"];
            const spotifyUserID = userResults.body["id"];
            const profilePic = userResults.body["images"][0]["url"];
            const userName = userResults.body["display_name"];
            const email = userResults.body["email"];

            // Create a Firebase account and get the Custom Auth Token.
            const firebaseToken = await createFirebaseAccount(
              spotifyUserID,
              userName,
              profilePic,
              email,
              accessToken,
            );
            // Serve an HTML page that signs the user in and updates the user profile.
            res.jsonp({token: firebaseToken});
          });
        });
      });
    } catch (error) {
      res.jsonp({error: error.toString()});
    }
    return null;
  });

/**
 * Creates a Firebase account with the given user profile and returns a custom auth token allowing
 * signing-in this account.
 * Also saves the accessToken to the datastore at /spotifyAccessToken/$uid
 *
 * @returns {Promise<string>} The Firebase custom auth token in a promise.
 */
async function createFirebaseAccount(
  spotifyID,
  displayName,
  photoURL,
  email,
  accessToken,
) {
  // The UID we'll assign to the user.
  const uid = `spotify:${spotifyID}`;

  // Save the access token to the Firebase Realtime Database.
  const databaseTask = getDatabase()
    .ref(`/spotifyAccessToken/${uid}`)
    .set(accessToken);

  // Create or update the user account.
  const userCreationTask = getAuth()
    .updateUser(uid, {
      displayName: displayName,
      photoURL: photoURL,
      email: email,
      emailVerified: false,
    })
    .catch((error) => {
      // If user does not exists we create it.
      if (error.code === "auth/user-not-found") {
        return getAuth().createUser({
          uid: uid,
          displayName: displayName,
          photoURL: photoURL,
          email: email,
          emailVerified: false,
        });
      }
      throw error;
    });

  // Wait for all async tasks to complete, then generate and return a custom auth token.
  await Promise.all([userCreationTask, databaseTask]);
  // Create a Firebase custom auth token.
  const token = await getAuth().createCustomToken(uid);
  functions.logger.log(
    'Created Custom token for UID "',
    uid,
    '" Token:',
    token,
  );
  return token;
}
