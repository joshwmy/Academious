/**
 * Setup: fields, topics, and whether to be emailed. Then a mix.
 *
 * An account is not needed for any of it. The first mix is made and kept on this
 * device, so a newcomer sees what they are being asked to sign up for. Only
 * someone who asks for emails is sent to make an account, and their mix is
 * waiting when they come back.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { makeFirstMix, saveAccountProfile, setMixEmail } from "../api/client";
import { ApiError } from "../api/errors";
import type { ProfileDraft } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { LogoLink } from "../components/Logo";
import { SetupSlots } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useLibrary } from "../library/context";
import { EMPTY_DRAFT, MAX_TOPIC_LENGTH, addTopic, hasInterests, toggleField } from "../lib/draft";
import { FIELDS } from "../lib/filters";
import { loadProfileDraft, saveProfileDraft, setWantsMixEmail } from "../lib/profileStorage";
import "./WelcomePage.css";

const SIDE = [
  "Each step fills in part of your first mix.",
  "Two or three topics is plenty to start.",
  "Your first mix looks back over the last 90 days, so it’s ready right away.",
];

function startingDraft(topic: string | null): { draft: ProfileDraft; text: string } {
  const draft = loadProfileDraft() ?? EMPTY_DRAFT;
  if (!topic) return { draft, text: "" };
  const added = addTopic(draft, topic);
  // One we cannot use yet is left in the box, where it can be finished.
  return added.problem ? { draft, text: topic.trim() } : { draft: added.draft, text: "" };
}

export function WelcomePage() {
  useDocumentTitle("Set up your mix");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const { account, ready, setDeviceMix } = useLibrary();
  const [start] = useState(() => startingDraft(params.get("topic")));
  const [draft, setDraft] = useState(start.draft);
  const [text, setText] = useState(start.text);
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const move = (to: number) => { setNote(""); setStep(to); };

  /** The draft with whatever is still in the box, or null if that needs work. */
  const withText = (): ProfileDraft | null => {
    const { draft: next, problem } = addTopic(draft, text);
    if (problem) {
      setNote(problem);
      return null;
    }
    setDraft(next);
    setText("");
    setNote("");
    return next;
  };

  const next = () => {
    if (step === 0) {
      if (draft.fields.length === 0 && draft.interests.length === 0 && !text) setNote("Pick at least one field.");
      else move(1);
    } else {
      const ready = withText();
      if (!ready) return;
      if (hasInterests(ready)) move(2);
      else setNote("Add a topic, or go back and pick a field.");
    }
  };

  const finish = async () => {
    setBusy(true);
    setNote("");
    try {
      const made = await makeFirstMix(draft);
      if (account) {
        await saveAccountProfile(made.draft);
        if (email !== null && email !== user?.mix_email) {
          await setMixEmail(email);
          await refresh();
        }
        void navigate("/mix", { replace: true });
        return;
      }
      saveProfileDraft(made.draft);
      setDeviceMix({ made_at: new Date().toISOString(), papers: made.papers });
      setWantsMixEmail(email === true);
      void navigate(email && !user ? "/signup" : "/mix", { replace: true });
    } catch (cause: unknown) {
      setNote(
        cause instanceof ApiError && cause.kind === "invalid_request" ? cause.message
          : cause instanceof ApiError && cause.kind === "network" ? "We can’t reach Academious. Check your connection."
            : "We couldn’t make your mix just now. Try again in a moment.",
      );
      setBusy(false);
    }
  };

  const done = [draft.fields.length > 0, draft.interests.length > 0, email !== null];
  return (
    <div className="welcome">
      <header className="welcome__top">
        <LogoLink />
        <p>Step {step + 1} of 3</p>
      </header>
      <main className="welcome__main">
        <div className="welcome__side">
          <SetupSlots done={done} />
          <p>{SIDE[step]}</p>
        </div>
        <section className="welcome__step slide-forward" key={step}>
          {step === 0 ? (
            <>
              <div className="page__head">
                <h1 ref={heading} tabIndex={-1}>What do you work on?</h1>
                <p className="lead">Pick up to eight fields. You can change these any time.</p>
              </div>
              <div className="chips" role="group" aria-label="Fields">
                {FIELDS.map((field) => (
                  <button key={field.slug} type="button" className="chip" aria-pressed={draft.fields.includes(field.slug)} onClick={() => {
                    const { draft: changed, problem } = toggleField(draft, field.slug);
                    setDraft(changed);
                    setNote(problem ?? "");
                  }}>{field.label}</button>
                ))}
              </div>
            </>
          ) : null}
          {step === 1 ? (
            <>
              <div className="page__head">
                <h1 ref={heading} tabIndex={-1}>Which topics do you follow?</h1>
                <p className="lead">Your own words work best. “Oversmoothing in graph networks” finds more than “AI”.</p>
              </div>
              <form className="welcome__add" onSubmit={(event: FormEvent) => { event.preventDefault(); withText(); }}>
                <input className="input" aria-label="Add a topic" placeholder="Add a topic" value={text} maxLength={MAX_TOPIC_LENGTH} autoComplete="off" onChange={(event) => { setText(event.target.value); setNote(""); }} />
                <button type="submit" className="button button--second button--square">Add</button>
              </form>
              <ul className="welcome__topics" aria-label="Your topics">
                {draft.interests.map((interest) => (
                  <li key={interest.text}>
                    <span>{interest.text}</span>
                    <button type="button" className="icon-button" aria-label={`Remove ${interest.text}`} onClick={() => setDraft({ ...draft, interests: draft.interests.filter((other) => other !== interest) })}><Icon name="close" /></button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <div className="page__head">
                <h1 ref={heading} tabIndex={-1}>Want to know when a mix is ready?</h1>
                <p className="lead">New mixes come when there’s enough good research, so they don’t keep to a schedule.</p>
              </div>
              <fieldset className="welcome__options">
                <legend className="sr-only">How to hear about new mixes</legend>
                <Option checked={email === true} onChoose={() => setEmail(true)} title="Email me each new mix">
                  {user ? "Only when one is ready." : "Only when one is ready. You’ll need an account, so we know where to send it."}
                </Option>
                <Option checked={email === false} onChoose={() => setEmail(false)} title="I’ll check myself">
                  No emails. Your latest mix is always here.
                </Option>
              </fieldset>
            </>
          ) : null}
        </section>
      </main>
      <div className="welcome__bar">
        {step > 0 ? <button type="button" className="text-button text-button--plain" onClick={() => move(step - 1)}>Back</button> : null}
        <p role="status">{note || (step === 0 && draft.fields.length > 0 ? `${String(draft.fields.length)} selected` : "")}</p>
        {step < 2 ? (
          <button type="button" className="button" onClick={next}>{step === 1 && draft.interests.length === 0 && !text ? "Skip" : "Continue"}</button>
        ) : (
          <button type="button" className="button" disabled={busy || !ready} onClick={() => void finish()}>
            {busy ? "Making your mix…" : email && !user ? "Create account" : "Show my mix"}
          </button>
        )}
      </div>
    </div>
  );
}

function Option({ checked, onChoose, title, children }: { checked: boolean; onChoose: () => void; title: string; children: React.ReactNode }) {
  return (
    <label className="option">
      <input type="radio" name="email" className="sr-only" checked={checked} onChange={onChoose} />
      <span className="option__title">{title}</span>
      <span className="option__detail">{children}</span>
    </label>
  );
}
