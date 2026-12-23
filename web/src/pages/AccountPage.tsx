import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { deleteAccount, requestVerification, setMixEmail, stopMixEmails, verifyAccount } from "../api/client";
import type { AccountUser } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ACCOUNT_SESSION_MARKER } from "../auth/session";
import { Loading, Message } from "../components/States";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { ResetPasswordPage } from "./AuthPage";
import "./AccountPage.css";

export function AccountPage() {
  useDocumentTitle("Your account");
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const resetToken = params.get("reset_token");

  // The reset email lands here, and has to work whoever is signed in.
  if (resetToken) return <ResetPasswordPage token={resetToken} />;
  if (loading) return <div className="page"><Loading label="Checking your account" count={1} /></div>;
  return user ? <Account user={user} /> : <Navigate to="/signin" replace />;
}

function Account({ user }: { user: AccountUser }) {
  const { logout } = useAuth();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const remove = () => {
    setDeleting(true);
    deleteAccount().then(
      () => {
        localStorage.removeItem(ACCOUNT_SESSION_MARKER);
        window.location.assign("/");
      },
      () => {
        setProblem("We couldn’t delete your account. Nothing has been removed. Try again.");
        setDeleting(false);
      },
    );
  };

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1>Your account</h1>
        <p className="lead">{user.display_name}, {user.email}</p>
      </header>
      {user.is_verified ? null : <ConfirmEmail email={user.email} />}
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
      <div>
        <Row title="Email me each new mix" detail="One email when a mix is ready. No other mail, apart from account messages.">
          <EmailSwitch user={user} onProblem={setProblem} />
        </Row>
        {user.is_verified ? (
          <Row title="Previous mixes" detail="Every mix you’ve had, newest first.">
            <Link className="text-link" to="/mixes">See previous mixes</Link>
          </Row>
        ) : null}
        <Row title="Sign out" detail="You’ll need your password to come back.">
          <button type="button" className="button button--second" onClick={() => {
            logout().catch(() => setProblem("We couldn’t sign you out. Check your connection and try again."));
          }}>Sign out</button>
        </Row>
        <Row title="Delete account and data" detail="Removes your profile, saves and history for good.">
          <button type="button" className="button button--danger-second" aria-expanded={asking} onClick={() => setAsking(!asking)}>Delete account</button>
        </Row>
        {asking ? (
          <section className="account__ask" role="alertdialog" aria-labelledby="delete-title" aria-describedby="delete-detail">
            <h3 id="delete-title">Delete your account?</h3>
            <p id="delete-detail">This removes your profile, mixes, saves and recommendation history. It can’t be undone.</p>
            <div>
              <button type="button" className="button button--danger" disabled={deleting} onClick={remove}>{deleting ? "Deleting…" : "Delete everything"}</button>
              <button type="button" className="button button--second" autoFocus onClick={() => setAsking(false)}>Keep my account</button>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function Row({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <section className="account__row">
      <div><h2>{title}</h2><p className="muted">{detail}</p></div>
      {children}
    </section>
  );
}

function EmailSwitch({ user, onProblem }: { user: AccountUser; onProblem: (text: string | null) => void }) {
  const { refresh } = useAuth();
  const [pending, setPending] = useState<boolean | null>(null);
  const on = pending ?? user.mix_email;
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Email me each new mix" className="switch" onClick={() => {
      if (pending !== null) return;
      onProblem(null);
      setPending(!on);
      setMixEmail(!on)
        .then(refresh)
        .catch(() => onProblem("We couldn’t change that. Check your connection and try again."))
        .finally(() => setPending(null));
    }}><span><span /></span></button>
  );
}

function ConfirmEmail({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sent" | "failed">("idle");
  return (
    <section className="yellow-note">
      <div>
        <h2>Confirm your email</h2>
        <p role="status">
          {state === "sent" ? "Sent. Open the link in the email to finish."
            : state === "failed" ? "We couldn’t send it just now. Try again in a moment."
              : "Until you do, your mix, saves and interests stay on this device."}
        </p>
      </div>
      <button type="button" className="button button--night" onClick={() => {
        requestVerification(email).then(() => setState("sent"), () => setState("failed"));
      }}>{state === "sent" ? "Send again" : "Send the link"}</button>
    </section>
  );
}

/** Reached from the confirmation email. */
export function VerifyPage() {
  useDocumentTitle("Confirm your email");
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const token = params.get("token");
  const [state, setState] = useState<"working" | "done" | "expired">(token ? "working" : "expired");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!token) return;
    let current = true;
    verifyAccount(token).then(refresh).then(
      () => { if (current) setState("done"); },
      () => { if (current) setState("expired"); },
    );
    return () => { current = false; };
  }, [token, refresh]);

  if (state === "working") return <div className="page"><Loading label="Confirming your email" count={1} /></div>;
  // Links work once, and mail programs like to open them first. If the account
  // is confirmed, that is the answer, whatever this second visit was told.
  if (state === "done" || user?.is_verified) {
    return (
      <div className="page">
        <Message level={1} title="Your email is confirmed" role="status" action={<Link className="button" to={user ? "/mix" : "/signin"}>{user ? "Go to your mix" : "Sign in"}</Link>}>
          <p>Your mix and saves now follow you to any device.</p>
        </Message>
      </div>
    );
  }
  return (
    <div className="page">
      <Message level={1} title="This link has expired" role="alert" action={
        user ? (
          <button type="button" className="button" disabled={sent} onClick={() => void requestVerification(user.email).then(() => setSent(true), () => undefined)}>{sent ? "Sent. Check your inbox" : "Send a new link"}</button>
        ) : <Link className="button" to="/signin">Sign in to get a new link</Link>
      }>
        <p>Links only work for a while. We can send a fresh one.</p>
      </Message>
    </div>
  );
}

/** Reached from "Stop these emails". Waits for a press: scanners open links. */
export function StopEmailsPage() {
  useDocumentTitle("Stop these emails");
  const [params] = useSearchParams();
  const { refresh, user } = useAuth();
  const token = params.get("token");
  const [state, setState] = useState<"ask" | "busy" | "done" | "bad">(token ? "ask" : "bad");
  if (state === "done") {
    return (
      <div className="page">
        <Message level={1} title="We won’t email you about new mixes" role="status" action={<Link className="button" to="/mix">Go to your mix</Link>}>
          <p>Mixes still arrive here. You can turn the emails back on in your account.</p>
        </Message>
      </div>
    );
  }
  if (state === "bad" || !token) {
    return (
      <div className="page">
        <Message level={1} title="That link didn’t work" role="alert" action={<Link className="button" to="/account">Go to your account</Link>}>
          <p>You can turn these emails off in your account.</p>
        </Message>
      </div>
    );
  }
  return (
    <div className="page">
      <Message level={1} title="Stop emails about new mixes?" action={
        <button type="button" className="button" disabled={state === "busy"} onClick={() => {
          setState("busy");
          stopMixEmails(token).then(() => {
            setState("done");
            if (user) void refresh();
          }, () => setState("bad"));
        }}>Stop these emails</button>
      }>
        <p>Your mixes carry on. You’ll just have to look in for them.</p>
      </Message>
    </div>
  );
}
