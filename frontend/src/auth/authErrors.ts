/** Turn Firebase Authentication errors into clear, friendly messages. */

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't match. Please try again.",
  "auth/wrong-password": "That email and password don't match. Please try again.",
  "auth/user-not-found": "That email and password don't match. Please try again.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/missing-email": "Please enter your email address.",
  "auth/missing-password": "Please enter your password.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in instead.",
  "auth/weak-password": "Please choose a stronger password (at least 8 characters).",
  "auth/password-does-not-meet-requirements": "Please choose a stronger password (at least 8 characters).",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/network-request-failed": "Can't reach the sign-in service. Check your connection and try again.",
  "auth/operation-not-allowed": "Email sign-in isn't enabled for this app yet.",
  "auth/internal-error": "The sign-in service had a problem. Please try again.",
};

export function firebaseErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

export function authErrorMessage(error: unknown): string {
  const code = firebaseErrorCode(error);
  return (code && MESSAGES[code]) || "Something went wrong while signing in. Please try again.";
}
