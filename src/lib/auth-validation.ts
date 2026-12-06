/** Client-side checks for the sign-in / sign-up form and a friendly wording for the errors the auth server returns. */
export const MIN_PASSWORD = 8;
/** bcrypt, which the auth server uses, only looks at the first 72 bytes. */
export const MAX_PASSWORD_BYTES = 72;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type Mode = "signin" | "signup";

/** What is sent to the server: no stray spaces, lower case (the auth server stores it that way). */
export const normalizeEmail = (value: string) => value.trim().toLowerCase();

export function emailError(value: string): string | null {
  const v = value.trim();
  if (!v) return "Enter your email.";
  if (v.length > 254 || !EMAIL.test(v)) return "Enter a valid email address, like you@example.com.";
  return null;
}

export function passwordError(value: string, mode: Mode): string | null {
  if (!value) return mode === "signup" ? "Choose a password." : "Enter your password.";
  // Signing in only needs "something": an older account may have a shorter password than the rule for new ones.
  if (mode === "signin") return null;
  if (value.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(value).length > MAX_PASSWORD_BYTES) return `Use at most ${MAX_PASSWORD_BYTES} characters.`;
  if (!value.trim()) return "The password cannot be only spaces.";
  return null;
}

/** The new password of someone who is already signed in: same rules as a new account, and it must differ from the current one. */
export function newPasswordError(current: string, next: string): string | null {
  const rule = passwordError(next, "signup");
  if (rule) return rule;
  return next === current ? "Choose a password different from your current one." : null;
}

export function confirmError(password: string, confirm: string): string | null {
  if (!confirm) return "Re-enter your password.";
  return confirm === password ? null : "Passwords do not match.";
}

type AuthLikeError = { code?: string; status?: number; name?: string; message?: string };

/** Short, plain wording for what the auth server said. Unknown errors never show their raw text. */
export function authErrorMessage(error: AuthLikeError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Email or password is incorrect.";
    case "email_not_confirmed":
      return "Confirm your email first: open the link we sent you, then sign in.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Try signing in instead.";
    case "same_password":
      return "Choose a password different from your current one.";
    case "reauthentication_needed":
      return "Please sign in again, then change your password.";
    case "weak_password":
      return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`;
    case "email_address_invalid":
    case "validation_failed":
      return "Enter a valid email address, like you@example.com.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
    case "over_sms_send_rate_limit":
      return "Too many attempts. Please wait a minute and try again.";
    case "signup_disabled":
      return "New sign-ups are turned off right now.";
    case "user_banned":
      return "This account is disabled.";
  }
  if (error.status === 429) return "Too many attempts. Please wait a minute and try again.";
  if (error.name === "AuthRetryableFetchError" || error.status === 0 || /failed to fetch|network/i.test(error.message ?? "")) {
    return "Could not reach the server. Check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
