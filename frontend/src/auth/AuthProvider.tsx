/**
 * Authentication state for the whole app.
 *
 * - Firebase Authentication handles registration, sign-in and sign-out.
 * - The user's profile (name, time zone, currency) is read from and saved
 *   through the FastAPI backend (/api/users/me). Firestore is never accessed
 *   from the browser.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile as updateFirebaseProfile,
  type User,
} from "@firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ApiError, onSessionExpired } from "../lib/api";
import { api } from "../lib/endpoints";
import { getFirebaseAuth } from "../lib/firebase";
import { getBrowserTimeZone } from "../lib/timezone";
import type { Profile, ProfileUpdate } from "../types/api";

export type AuthStatus = "loading" | "signedIn" | "signedOut";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  profile: Profile | null;
  profileError: ApiError | null;
  /** True after the API rejected the session; shown on the login page. */
  sessionExpired: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Resolves with a warning message if the account was created but settings couldn't be saved. */
  register: (input: RegisterInput) => Promise<string | null>;
  signOut: () => Promise<void>;
  reloadProfile: () => void;
  setProfile: (profile: Profile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function asApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, "unexpected_error", "Couldn't load your profile. Please try again.");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = getFirebaseAuth();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<ApiError | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  // While registering, the profile is created by register() itself (with the
  // user's name and time zone), so the automatic profile load must wait.
  const registering = useRef(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (nextUser) => {
        setUser(nextUser);
        setStatus(nextUser ? "signedIn" : "signedOut");
        if (!nextUser) {
          setProfileState(null);
          setProfileError(null);
        }
      }),
    [auth],
  );

  useEffect(() => onSessionExpired(() => setSessionExpired(true)), []);

  const uid = user?.uid ?? null;
  const profileUid = profile?.uid ?? null;

  // Load the profile once per signed-in user (and on reloadProfile()).
  useEffect(() => {
    if (!uid || registering.current || profileUid === uid) return;
    const controller = new AbortController();
    setProfileError(null);
    api
      .me({ signal: controller.signal })
      .then((p) => {
        if (controller.signal.aborted) return;
        setProfileState(p);
        // Repair: if sign-up was interrupted (e.g. a reload) before the name was
        // saved to the backend profile, copy it from the Firebase account once.
        const firebaseName = auth.currentUser?.displayName?.trim();
        if (!p.display_name && firebaseName) {
          api
            .updateMe({ display_name: firebaseName.slice(0, 80) })
            .then((fixed) => setProfileState((current) => (current?.uid === fixed.uid ? fixed : current)))
            .catch(() => {
              // Not critical: the user can still set a name in Profile & settings.
            });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setProfileError(asApiError(error));
      });
    return () => controller.abort();
  }, [auth, uid, profileUid, reloadNonce]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setSessionExpired(false);
    },
    [auth],
  );

  const register = useCallback(
    async ({ name, email, password }: RegisterInput): Promise<string | null> => {
      registering.current = true;
      try {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        setSessionExpired(false);
        const displayName = name.trim();
        try {
          await updateFirebaseProfile(credential.user, { displayName });
        } catch {
          // Cosmetic only: the backend profile below is the source of truth.
        }

        const timezone = getBrowserTimeZone();
        const update: ProfileUpdate = { display_name: displayName, ...(timezone ? { timezone } : {}) };
        try {
          setProfileState(await api.updateMe(update));
          return null;
        } catch (error) {
          // If only the time zone was rejected, save the name and keep the default (UTC).
          if (error instanceof ApiError && error.status === 422 && timezone) {
            try {
              setProfileState(await api.updateMe({ display_name: displayName }));
              return "We couldn't detect your time zone. You can set it in Profile & settings.";
            } catch {
              /* fall through */
            }
          }
          return "Your account was created, but we couldn't save your name and time zone yet. You can update them in Profile & settings.";
        }
      } finally {
        registering.current = false;
        setReloadNonce((n) => n + 1); // load the profile if register() couldn't set it
      }
    },
    [auth],
  );

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setSessionExpired(false);
  }, [auth]);

  const reloadProfile = useCallback(() => {
    setProfileError(null);
    setReloadNonce((n) => n + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      profile,
      profileError,
      sessionExpired,
      signIn,
      register,
      signOut,
      reloadProfile,
      setProfile: setProfileState,
    }),
    [status, user, profile, profileError, sessionExpired, signIn, register, signOut, reloadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
