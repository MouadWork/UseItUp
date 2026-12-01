/**
 * Firebase on the client = Authentication only.
 *
 * The browser never talks to Firestore: all data goes through the Python
 * FastAPI backend. Only the @firebase/app and @firebase/auth modules are
 * installed, so the Firestore SDK is not even part of the bundle.
 */
import { initializeApp, type FirebaseApp } from "@firebase/app";
import { getAuth, type Auth } from "@firebase/auth";

import { getEnv } from "../config/env";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (!auth) {
    app = initializeApp(getEnv().firebase);
    auth = getAuth(app);
  }
  return auth;
}
