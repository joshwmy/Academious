/**
 * Sign up, sign in and choosing a new password.
 *
 * Someone signing up has usually just made a mix without an account, so that is
 * where they go back to; without one they go to setup. The server lets an
 * unconfirmed account sign in, so nobody is stopped at "check your email". Until
 * it is confirmed everything stays on this device, and the mix page says so.
 */

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { forgotPassword, loginAccount, registerAccount, requestVerification, resetPassword } from "../api/client";
import { ApiError } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { ACCOUNT_SESSION_MARKER } from "../auth/session";
import { LogoLink } from "../components/Logo";
import { Wall, type WallPick } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { loadProfileDraft, setWantsMixEmail, wantsMixEmail } from "../lib/profileStorage";
import "./AuthPage.css";

const MIN_PASSWORD = 12;

const GRAPHS: WallPick[] = [{ at: [1, 1], tile: 0 }, { at: [4, 3], tile: 2 }, { at: [2, 6], tile: 4 }];
const MICROBES: WallPick[] = [{ at: [3, 1], tile: 1 }, { at: [1, 4], tile: 3 }, { at: [4, 6], tile: 5 }];
/** The phone shows two rows of the wall as a band across the top. */
const band = (picks: WallPick[]): WallPick[] =>
  picks.map(({ tile }, n) => ({ at: [n * 3 - (n === 2 ? 1 : 0) + 1, n % 2], tile }));

function AuthLayout({ title, lead, children, footer, picks }: { title: string; lead: string; children: ReactNode; footer: ReactNode; picks: WallPick[] }) {
  return (
    <div className="auth">
      <div className="auth__art" aria-hidden="true">
        <div className="auth__wall"><Wall columns={6} rows={8} picks={picks} /></div>
        <div className="auth__band"><Wall columns={8} rows={2} picks={band(picks)} /></div>
      </div>
      <div className="auth__side">
        <LogoLink />
        <main className="auth__main">
          <div className="page__head"><h1>{title}</h1><p className="lead">{lead}</p></div>
          {children}
          <p className="auth__footer">{footer}</p>
        </main>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="auth__field">
      {label}
      {children}
      {hint ? <span className="auth__hint">{hint}</span> : null}
    </label>
  );
}

function PasswordField({ label, hint, value, onChange, autoComplete }: { label: string; hint?: string; value: string; onChange: (value: string) => void; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="auth__field">
      <label htmlFor={id}>{label}</label>
      <span className="auth__password">
        <input id={id} className="input" type={shown ? "text" : "password"} autoComplete={autoComplete} {...(autoComplete === "new-password" ? { minLength: MIN_PASSWORD } : {})} aria-describedby={hint ? `${id}-hint` : undefined} value={value} required onChange={(event) => onChange(event.target.value)} />
        <button type="button" aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</button>
      </span>
      {hint ? <span className="auth__hint" id={`${id}-hint`}>{hint}</span> : null}
    </div>
  );
}

/** fastapi-users answers with bare codes; a reader should never see one. */
const AUTH_CODES: Record<string, string> = {
  RESET_PASSWORD_BAD_TOKEN: "This reset link is invalid or has expired. Request a new one from the sign-in page.",
  RESET_PASSWORD_INVALID_PASSWORD: `Choose a password of at least ${MIN_PASSWORD} characters.`,
  REGISTER_USER_ALREADY_EXISTS: "An account with that email already exists. Try signing in.",
  REGISTER_INVALID_PASSWORD: `Choose a password of at least ${MIN_PASSWORD} characters that doesn’t contain your email.`,
  LOGIN_BAD_CREDENTIALS: "That email and password don’t match.",
  LOGIN_USER_NOT_VERIFIED: "Confirm your email first. The link is in your inbox.",
};

function describe(cause: unknown, fallback: string): string {
  if (!(cause instanceof ApiError)) return fallback;
  const code = Object.keys(AUTH_CODES).find((key) => cause.message.includes(key));
  if (code) return AUTH_CODES[code] ?? fallback;
  if (cause.kind === "rate_limited") return "Too many attempts. Wait a minute and try again.";
  if (cause.kind === "network") return "We can’t reach Academious. Check your connection.";
  return /^[A-Z_]+$/.test(cause.message) ? fallback : cause.message;
}

export function SignUpPage() {
  useDocumentTitle("Create account");
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [mixWaiting] = useState(() => loadProfileDraft() !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!consent) {
      setError("Tick the box to let us personalise your mix.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await registerAccount({ email, password, display_name: name.trim(), mix_email: wantsMixEmail() });
      setWantsMixEmail(false);
      await loginAccount(email, password);
      localStorage.setItem(ACCOUNT_SESSION_MARKER, "true");
      // Navigate before the session user lands: /signup is guest-only, and a
      // signed-in user arriving first would be sent on before this could say where.
      void navigate(loadProfileDraft() ? "/mix" : "/welcome", { replace: true });
      void refresh();
      // Best effort: the account works without it, and a failed send is
      // retried from the account page.
      void requestVerification(email).catch(() => undefined);
    } catch (cause: unknown) {
      setError(describe(cause, "We couldn’t create your account. Try again in a moment."));
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      picks={MICROBES}
      title={mixWaiting ? "Keep your mix" : "Create your account"}
      lead={mixWaiting ? "Create an account so your mix, saves and interests follow you to any device." : "Then tell us what you study, and get your first mix."}
      footer={<>Already have an account? <Link className="text-link" to="/signin">Sign in</Link></>}
    >
      {error ? <p className="problem" role="alert">{error}</p> : null}
      <form className="auth__form" onSubmit={(event) => void submit(event)}>
        <Field label="Name">
          <input className="input" autoComplete="name" value={name} required maxLength={120} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <PasswordField label="Password" hint={`At least ${MIN_PASSWORD} characters.`} value={password} onChange={setPassword} autoComplete="new-password" />
        <label className="auth__consent">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>
            Personalise my mix. Academious stores my interests, saves and feedback to do this. I can
            delete all of it at any time.
          </span>
        </label>
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Creating your account…" : "Create account"}
        </button>
        <p className="auth__legal">
          By creating an account you agree to the{" "}
          <Link to="/terms" target="_blank" rel="noopener">terms of use</Link> and confirm you’ve
          read the <Link to="/privacy" target="_blank" rel="noopener">privacy policy</Link>.
        </p>
      </form>
    </AuthLayout>
  );
}

export function SignInPage() {
  useDocumentTitle("Sign in");
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [notice, setNotice] = useState<string | null>(
    params.get("reset") === "done" ? "Password changed. Sign in with your new one." : null,
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await loginAccount(email, password);
      localStorage.setItem(ACCOUNT_SESSION_MARKER, "true");
      void navigate("/mix", { replace: true });
      void refresh();
    } catch (cause: unknown) {
      setError(describe(cause, "We couldn’t sign you in. Try again in a moment."));
      setBusy(false);
    }
  };

  const reset = () => {
    if (!email) {
      setError("Type your email first, then press “Forgot your password?” again.");
      return;
    }
    setError(null);
    const done = () => setNotice("Check your inbox. If that address has an account, a link to reset your password is on its way.");
    void forgotPassword(email).then(done, done);
  };

  return (
    <AuthLayout
      picks={GRAPHS}
      title="Welcome back"
      lead="Sign in to pick up your mix."
      footer={<>New here? <Link className="text-link" to="/welcome">Make your first mix</Link></>}
    >
      {error ? <p className="problem" role="alert">{error}</p> : null}
      {notice ? <p className="auth__notice" role="status">{notice}</p> : null}
      <form className="auth__form" onSubmit={(event) => void submit(event)}>
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <button type="button" className="text-link auth__forgot" onClick={reset}>Forgot your password?</button>
      </form>
    </AuthLayout>
  );
}

/** Reached from the password-reset email, via /account?reset_token=... */
export function ResetPasswordPage({ token }: { token: string }) {
  useDocumentTitle("Choose a new password");
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, password);
      void navigate("/signin?reset=done", { replace: true });
    } catch (cause: unknown) {
      setError(describe(cause, "This reset link is invalid or has expired. Request a new one from the sign-in page."));
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      picks={GRAPHS}
      title="Choose a new password"
      lead={`Use at least ${MIN_PASSWORD} characters.`}
      footer={<>Remembered it? <Link className="text-link" to="/signin">Sign in</Link></>}
    >
      {error ? <p className="problem" role="alert">{error}</p> : null}
      <form className="auth__form" onSubmit={(event) => void submit(event)}>
        <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Set new password"}
        </button>
      </form>
    </AuthLayout>
  );
}
