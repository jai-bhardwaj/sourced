"use client";

import { AuthInput, Btn } from "./ax";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError, signOutSettled } from "@/lib/api";
import { afterExit, MOTION, useReducedMotion } from "@/lib/motion";
import { checkAuthFields, liveMismatch, MIN_PASSWORD, passwordRules, type AuthField, type FieldErrors } from "@/lib/authChecks";
import type { Block } from "@/lib/pageBlocks";
import { SERIF, sx } from "@/lib/sx";
import { CheckIcon, EyeIcon } from "./icons";
import { Page } from "./Page";
import { deadlineIn, Dots, shortWait, useSecondsLeft, Wordmark } from "./ui";

const STILL_MS = 6000;
const DEMO_PAGE: Block[] = [
  { t: "title", text: "Master Services Agreement (Revision 2)" },
  { t: "p", text: "This agreement is between Northwind Analytics Pvt. Ltd. (the Provider) and the Customer named in the order form." },
  { t: "h", text: "1. Term and termination" },
  { t: "p", text: "The agreement runs for twelve months from the effective date and renews automatically for further twelve-month terms. Either party may terminate for convenience by giving sixty (60) days written notice to the other party." },
  { t: "p", text: "Either party may terminate immediately if the other party commits a material breach that is not cured within fifteen days of written notice." },
  { t: "h", text: "2. Confidentiality" },
  { t: "p", text: "Each party will keep the other party's confidential information secret for five years after the agreement ends." },
];
const DEMO_QUOTES = ["giving sixty (60) days written notice"];
const FULL = "Either party can end the agreement by giving sixty (60) days written notice";

/** The prototype's demoVals(t): what the answer demo shows t ms in; it plays once and stays. */
export function demoFrame(t: number) {
  const streamStart = 2300;
  const streamEnd = 4200;
  const chars = t < streamStart ? 0 : Math.min(FULL.length, Math.round(((t - streamStart) / (streamEnd - streamStart)) * FULL.length));
  return {
    q: t > 500,
    dots: t > 1300 && t < streamStart,
    a: t >= streamStart,
    text: FULL.slice(0, chars),
    caret: t >= streamStart && chars < FULL.length,
    pill: chars >= FULL.length,
    pillOn: t > 4500,
    open: t > 4900,
    marked: t > 5400,
    ok: t > 5800,
  };
}

/** The animated answer on the right of the sign-in page. With reduced motion it is a still frame. */
export function AuthDemo({ at }: { at?: number }) {
  const reduced = useReducedMotion();
  const [t, setT] = useState(at ?? 0);
  useEffect(() => {
    if (reduced || at !== undefined) return;
    const start = Date.now();
    const iv = setInterval(() => {
      const now = Date.now() - start;
      setT(Math.min(now, STILL_MS));
      if (now >= STILL_MS) clearInterval(iv);
    }, 70);
    return () => clearInterval(iv);
  }, [reduced, at]);
  const d = demoFrame(at ?? (reduced ? STILL_MS : t));
  return (
    <div className="ademo" aria-hidden>
      <div className="aqa">
        <p className={`aq${d.q ? " on" : ""}`}>How much notice ends the contract?</p>
        <p className="aa">
          {d.dots && <Dots />}
          {d.a && d.text}
          {d.caret && <span className="caret" />}
          {d.pill && <span className="cite on">1</span>}
        </p>
      </div>
      <div className="asheet">
        <div className="asname">northwind-msa.pdf</div>
        <Page blocks={DEMO_PAGE} quotes={DEMO_QUOTES} active={d.marked ? 0 : -1} />
      </div>
    </div>
  );
}

const FIELD_ERROR = "display: block; margin: 6px 0 0; font-size: 13px; line-height: 1.45; color: var(--c-a1402e)";
type Field = AuthField;
/** The phone layout asks for the email first, then the password. */
type Step = "email" | "password";

/**
 * The sign-up password rules, shown before the form is sent and ticked as each is met. The server
 * also turns down common passwords, which can't be checked here, so the last line says so.
 */
function PasswordRules({ id, password, confirm, email, className }: { id: string; password: string; confirm: string; email: string; className?: string }) {
  return (
    <div id={id} className={`pwrules ${className ?? ""}`}>
      <ul aria-label="Password rules">
        {passwordRules(password, confirm, email).map((r) => (
          <li key={r.id} className={r.met ? "ok" : undefined}>
            <span className="pwr-mark" aria-hidden>
              {r.met && <CheckIcon size={9} />}
            </span>
            {r.label}
            <span className="srOnly">{r.met === true ? ", done" : r.met === false ? ", not yet" : ""}</span>
          </li>
        ))}
      </ul>
      <p>Common passwords like password123 are turned down.</p>
    </div>
  );
}

export { checkAuthFields };

export interface AuthPreview {
  /** Let the phone layout's Continue and Change move between the steps (nothing is ever sent). */
  steps?: boolean;
  busy?: boolean;
  /** A form-level error, as the server sends it. */
  error?: string;
  fields?: FieldErrors;
  email?: string;
  /** Phone layout only: which of the two steps to show (the email step if left out). */
  step?: Step;
  /** Sign up: what the two password fields hold, for the rules and the mismatch line. */
  password?: string;
  confirm?: string;
}

/** Which way the phone layout slides: forward to the password step or to the other form, or back. */
type Slide = "fwd" | "back";

/**
 * Set by the phone layout's "Sign in" / "Create an account" link just before it navigates, so the
 * other form slides in from the side the link points to instead of rising in as on a first visit.
 * Module state lives for the page's lifetime only; a fresh load starts it empty, so the server's
 * render and the first client render agree.
 */
let switchSlide: Slide | null = null;

/**
 * The phone layout's proof card: a question types in, the answer's quote appears and is
 * highlighted, then the green "Sourced" check. Pure CSS on an 8 s loop (.pc-* in globals.css);
 * with reduced motion the animations are off and the base styles are the final frame.
 */
function ProofCard({ className }: { className: string }) {
  return (
    <div className={`pcard ${className}`} role="img" aria-label="Example: the question What's the notice period gets an answer quoting the contract, marked Sourced.">
      <div className="pc-qrow">
        <span className="pc-q">
          <span className="pc-qt">{"What's the notice period?"}</span>
        </span>
      </div>
      <p className="pc-a">
        …by giving <mark className="pc-m">sixty (60) days written notice</mark>
      </p>
      <p className="pc-ok">
        <CheckIcon />
        Matches northwind-msa.pdf, page 1
      </p>
    </div>
  );
}

/**
 * Sign up and sign in. Desktop (768 px and up): the form on the left, the live answer demo on the
 * right. Phones: their own one-screen layout (.pauth), a small proof card above a two-step form,
 * the email first and then the password. Both layouts are in the page and CSS shows one, so the
 * server render is right for either; they share the request and its errors.
 */
export function AuthForm({ mode, demoAt, preview }: { mode: "login" | "signup"; demoAt?: number; preview?: AuthPreview }) {
  const router = useRouter();
  const ids = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const pEmailRef = useRef<HTMLInputElement>(null);
  const pPasswordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const pConfirmRef = useRef<HTMLInputElement>(null);
  // Sign up: the typed values, only to tick the rules and show a mismatch as it happens. What is
  // sent is read from the form, so autofill that skips the change event still goes through.
  const [emailValue, setEmailValue] = useState(preview?.email ?? "");
  const [pwValue, setPwValue] = useState(preview?.password ?? "");
  const [confirmValue, setConfirmValue] = useState(preview?.confirm ?? "");
  const [error, setError] = useState<string | null>(preview?.error ?? null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(preview?.fields ?? {});
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(preview?.busy ?? false);
  const [leaving, setLeaving] = useState(false);
  // Set when the server locks sign-in (too many failed attempts) or rate-limits it.
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const waitLeft = useSecondsLeft(waitUntil);
  const isSignup = mode === "signup";
  // Phone layout: the step on show, the email the first step accepted, and the field to focus
  // once a step change has rendered (the field isn't in the page until then).
  const [step, setStep] = useState<Step>(preview?.step ?? "email");
  const [phoneEmail, setPhoneEmail] = useState(preview?.email ?? "");
  const focusAfterStep = useRef<Field | null>(null);
  // Phone layout: how the current content came in. null: a first visit (it rises in, staggered);
  // otherwise it slid in from the side, after a step change or the switch from the other form.
  const [arrived] = useState<Slide | null>(() => switchSlide);
  const [slide, setSlide] = useState<Slide | null>(null);
  useEffect(() => {
    switchSlide = null;
  }, []);

  useEffect(() => {
    const f = focusAfterStep.current;
    if (!f) return;
    focusAfterStep.current = null;
    (f === "email" ? pEmailRef : f === "confirm" ? pConfirmRef : pPasswordRef).current?.focus();
  }, [step]);

  const focusField = (f: Field) => (f === "email" ? emailRef : f === "confirm" ? confirmRef : passwordRef).current?.focus();
  const clearField = (f: Field) => {
    if (fieldErrors[f]) setFieldErrors((errs) => ({ ...errs, [f]: undefined }));
  };

  /** The request both layouts make once their own checks pass. onFieldError gets the field a 400 names. */
  async function send(email: string, password: string, onFieldError: (f: Field) => void) {
    setBusy(true);
    try {
      await signOutSettled();
      await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify({ email, password }) });
      setLeaving(true);
      await afterExit(MOTION.screen);
      router.replace("/");
    } catch (err) {
      const field = err instanceof ApiError && err.status === 400 && (err.field === "email" || err.field === "password") ? err.field : null;
      if (field) {
        setFieldErrors({ [field]: (err as Error).message });
        onFieldError(field);
      } else {
        setError((err as Error).message);
      }
      setWaitUntil(err instanceof ApiError && err.status === 429 && err.retryAfter ? deadlineIn(err.retryAfter) : null);
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || preview) return;
    // Read the fields from the form itself, not from React state: browser autofill
    // and password managers can fill a field without firing the change event.
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = isSignup ? String(form.get("confirm") ?? "") : undefined;
    const problems = checkAuthFields(mode, email, password, confirm);
    setFieldErrors(problems);
    setError(null);
    const first = (["email", "password", "confirm"] as const).find((f) => problems[f]);
    if (first) {
      focusField(first);
      return;
    }
    await send(email, password, focusField);
  }

  /**
   * Go to the other phone step and focus its field once it has rendered. The step changes at once
   * (only the new step slides in), so focus moves within the same tap and the keyboard stays up.
   */
  function goToStep(next: Step) {
    focusAfterStep.current = next;
    if (next !== step) setSlide(next === "password" ? "fwd" : "back");
    setStep(next);
  }

  /** Phone: the email step checks only the email and moves on; the password step sends. */
  async function phoneSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (preview && !preview.steps)) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    setError(null);
    if (step === "email") {
      const emailProblem = checkAuthFields(mode, email, "").email;
      setFieldErrors(emailProblem ? { email: emailProblem } : {});
      if (emailProblem) {
        pEmailRef.current?.focus();
        return;
      }
      setPhoneEmail(email);
      goToStep("password");
      return;
    }
    const password = String(form.get("password") ?? "");
    const confirm = isSignup ? String(form.get("confirm") ?? "") : undefined;
    const problems = checkAuthFields(mode, email, password, confirm);
    setFieldErrors(problems);
    if (problems.email) {
      goToStep("email");
      return;
    }
    if (problems.password) {
      pPasswordRef.current?.focus();
      return;
    }
    if (problems.confirm) {
      pConfirmRef.current?.focus();
      return;
    }
    if (preview) return;
    // An email the server turns down is shown under the email field, on the first step.
    await send(email, password, (f) => (f === "email" ? goToStep("email") : pPasswordRef.current?.focus()));
  }

  /** Phone: "Change" goes back to the email step with the email still filled in. */
  function changeEmail() {
    setFieldErrors({});
    setError(null);
    goToStep("email");
  }

  const label = waitLeft > 0 ? `Try again in ${shortWait(waitLeft)}` : busy ? (isSignup ? "Creating account" : "Signing in") : isSignup ? "Create account" : "Sign in";
  const emailErrId = `${ids}-email-error`;
  const passwordId = `${ids}-password`;
  const passwordNoteId = `${ids}-password-note`;
  const passwordErrId = `${ids}-password-error`;
  const passwordDescribedBy = [fieldErrors.password ? passwordErrId : null, isSignup ? passwordNoteId : null].filter(Boolean).join(" ") || undefined;
  const confirmId = `${ids}-confirm`;
  const confirmErrId = `${ids}-confirm-error`;
  const pConfirmId = `${ids}-p-confirm`;
  const pConfirmErrId = `${ids}-p-confirm-error`;
  // The mismatch line: the one the last send found, or the one typing shows.
  const confirmError = fieldErrors.confirm ?? liveMismatch(pwValue, confirmValue);
  const onPassword = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPwValue(e.target.value);
    clearField("password");
  };
  const onConfirm = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConfirmValue(e.target.value);
    clearField("confirm");
  };

  const screen = leaving ? "leave" : "screen";
  const onPasswordStep = step === "password";
  const pEmailErrId = `${ids}-p-email-error`;
  const pPasswordId = `${ids}-p-password`;
  const pPasswordNoteId = `${ids}-p-password-note`;
  const pPasswordErrId = `${ids}-p-password-error`;
  const pPasswordDescribedBy = [fieldErrors.password ? pPasswordErrId : null, isSignup ? pPasswordNoteId : null].filter(Boolean).join(" ") || undefined;
  const pLabel = onPasswordStep ? label : "Continue";
  // First visit: the staggered rise. After a step change, the step's own content slides in; after the
  // switch from the other form, everything below the logo does.
  const enter = (d: number) => (slide || arrived ? "" : `rise d${d}`);
  const stepIn = slide ? `stepin${slide === "back" ? " back" : ""}` : "";
  const switchIn = arrived ? `stepin${arrived === "back" ? " back" : ""}` : "";

  return (
    <main style={sx("min-height: 100dvh; color: var(--c-1d1c1a); font-size: 14px; background: var(--c-faf9f6)")}>
      {/* Phones (under 768 px). Hidden on desktop by CSS; see .pauth in globals.css. */}
      <div className={`pauth ${leaving ? "leave" : arrived ? "" : "screen"}${isSignup && onPasswordStep ? " pa-tall" : ""}`} data-noscroll="">
        <div className={`pa-top ${arrived ? "" : "rise d1"}`}>
          <Wordmark size={24} />
        </div>
        <div className={`pa-main ${switchIn}`}>
          <ProofCard className={arrived ? "" : "rise d2"} />
          <h1 key={`h-${step}`} className={`pa-h ${enter(3)} ${stepIn}`}>
            {onPasswordStep ? (isSignup ? "Create a password" : "Enter your password") : isSignup ? "Create your account" : "Sign in"}
          </h1>
          {onPasswordStep ? (
            <p key="s-password" className={`pa-chip ${enter(3)} ${stepIn}`}>
              <span className="pa-chipmail">{phoneEmail}</span>
              <Btn type="button" className="pa-change" onClick={changeEmail} disabled={busy} aria-label={`Change email (${phoneEmail})`}>
                Change
              </Btn>
            </p>
          ) : (
            <p key="s-email" className={`pa-sub ${enter(3)} ${stepIn}`}>
              {isSignup ? "Ask your documents. Every answer shows its source." : "Sign in to ask your documents."}
            </p>
          )}
          <form className={`pa-form ${enter(4)}`} noValidate onSubmit={phoneSubmit} aria-busy={busy}>
            {onPasswordStep ? (
              <div key="f-password" className={stepIn}>
                {/* The accepted email, kept in the form for the request and for password managers. */}
                <input className="srOnly" type="email" name="email" autoComplete="username" value={phoneEmail} readOnly tabIndex={-1} aria-hidden />
                <div style={sx("position: relative")}>
                  <AuthInput label="Password"
                      ref={pPasswordRef}
                      id={pPasswordId}
                      className="authin pw pa-in"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      minLength={isSignup ? MIN_PASSWORD : undefined}
                      maxLength={isSignup ? 128 : 256}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      enterKeyHint={isSignup ? "next" : "go"}
                      placeholder={isSignup ? "At least 10 characters" : "Your password"}
                      defaultValue={preview?.password}
                      aria-invalid={fieldErrors.password ? true : undefined}
                      aria-describedby={pPasswordDescribedBy}
                      onChange={onPassword}
                    />
                  <Btn
                    type="button"
                    className="pwtog pa-tog"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-controls={isSignup ? `${pPasswordId} ${pConfirmId}` : pPasswordId}
                  >
                    <EyeIcon off={showPassword} />
                  </Btn>
                </div>
                {fieldErrors.password && (
                  <span id={pPasswordErrId} className="pa-err">
                    {fieldErrors.password}
                  </span>
                )}
                {isSignup && (
                  <>
                    <AuthInput label="Confirm password"
                        ref={pConfirmRef}
                        id={pConfirmId}
                        className="authin pa-in"
                        type={showPassword ? "text" : "password"}
                        name="confirm"
                        maxLength={128}
                        autoComplete="new-password"
                        enterKeyHint="go"
                        placeholder="Type it again"
                        defaultValue={preview?.confirm}
                        aria-invalid={confirmError ? true : undefined}
                        aria-describedby={[confirmError ? pConfirmErrId : null, pPasswordNoteId].filter(Boolean).join(" ")}
                        onChange={onConfirm}
                      />
                    {confirmError && (
                      <span id={pConfirmErrId} className="pa-err">
                        {confirmError}
                      </span>
                    )}
                    <PasswordRules id={pPasswordNoteId} password={pwValue} confirm={confirmValue} email={phoneEmail} className="pa-rules" />
                  </>
                )}
              </div>
            ) : (
              <div key="f-email" className={stepIn}>
                <AuthInput label="Email"
                    ref={pEmailRef}
                    className="authin pa-in"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    enterKeyHint="next"
                    maxLength={254}
                    defaultValue={phoneEmail}
                    placeholder="you@company.com"
                    aria-invalid={fieldErrors.email ? true : undefined}
                    aria-describedby={fieldErrors.email ? pEmailErrId : undefined}
                    onChange={() => clearField("email")}
                  />
                {fieldErrors.email && (
                  <span id={pEmailErrId} className="pa-err">
                    {fieldErrors.email}
                  </span>
                )}
              </div>
            )}
            {/* Kept in the page, empty, so screen readers announce an error when one appears. */}
            <div role="alert">{error && <p className="pa-banner rise">{error}</p>}</div>
            <Btn type="submit" className="btn pa-btn" disabled={busy || (onPasswordStep && waitLeft > 0)} style={{ opacity: onPasswordStep && waitLeft > 0 ? 0.6 : 1 }}>
              {busy && <Dots color="var(--c-faf9f6)" />}
              {pLabel}
            </Btn>
          </form>
          {!onPasswordStep && (
            <p className={`pa-switch ${enter(5)}`}>
              {isSignup ? "Already have an account?" : "New here?"}{" "}
              <Link
                href={isSignup ? "/login" : "/signup"}
                className="pa-link"
                onClick={() => {
                  // Sign up sits to the right of sign in.
                  switchSlide = isSignup ? "back" : "fwd";
                }}
              >
                {isSignup ? "Sign in" : "Create an account"}
              </Link>
            </p>
          )}
        </div>
        <p className="pa-foot">Private to your account. Every quote is checked against your file.</p>
      </div>
      {/* Desktop (768 px and up). */}
      <div className={`dauth ${screen}`} style={sx("min-height: 100dvh; display: flex; flex-wrap: wrap")}>
        <section className="authcol" style={sx("flex: 1 1 460px; display: flex; justify-content: center")}>
          <div style={sx("width: 100%; max-width: 360px")}>
            <div className="rise d1 wide">
              <Wordmark size={26} />
            </div>
            <h1 className="rise d2 authh" style={{ ...sx("font-weight: 400; line-height: 1.05; letter-spacing: -0.01em"), fontFamily: SERIF }}>
              {isSignup ? "Create your account" : "Sign in"}
            </h1>
            <p className="rise d3 wide" style={sx("margin: 10px 0 0; color: var(--c-6e6a64); line-height: 1.55")}>
              Ask your own documents. Every answer opens the page it came from.
            </p>
            <form className="rise d4 authform" noValidate onSubmit={submit} aria-busy={busy} style={sx("display: flex; flex-direction: column; gap: 14px")}>
              <div>
                <AuthInput label="Email"
                    ref={emailRef}
                    className="authin"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    enterKeyHint="go"
                    maxLength={254}
                    defaultValue={preview?.email}
                    autoFocus={!preview}
                    placeholder="you@company.com"
                    aria-invalid={fieldErrors.email ? true : undefined}
                    aria-describedby={fieldErrors.email ? emailErrId : undefined}
                    onChange={(e) => {
                      setEmailValue(e.target.value);
                      clearField("email");
                    }}
                  />
                {fieldErrors.email && (
                  <span id={emailErrId} style={sx(FIELD_ERROR)}>
                    {fieldErrors.email}
                  </span>
                )}
              </div>
              <div>
                {/* The show/hide button sits over the field's right end, outside the label. */}
                <div style={sx("position: relative")}>
                  <AuthInput label="Password"
                      ref={passwordRef}
                      id={passwordId}
                      className="authin pw"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      minLength={isSignup ? MIN_PASSWORD : undefined}
                      maxLength={isSignup ? 128 : 256}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      enterKeyHint={isSignup ? "next" : "go"}
                      placeholder={isSignup ? "At least 10 characters" : "Your password"}
                      defaultValue={preview?.password}
                      aria-invalid={fieldErrors.password ? true : undefined}
                      aria-describedby={passwordDescribedBy}
                      onChange={onPassword}
                    />
                  <Btn
                    type="button"
                    className="pwtog"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-controls={isSignup ? `${passwordId} ${confirmId}` : passwordId}
                  >
                    <EyeIcon off={showPassword} />
                  </Btn>
                </div>
                {fieldErrors.password && (
                  <span id={passwordErrId} style={sx(FIELD_ERROR)}>
                    {fieldErrors.password}
                  </span>
                )}
              </div>
              {isSignup && (
                <div>
                  <AuthInput label="Confirm password"
                      ref={confirmRef}
                      id={confirmId}
                      className="authin"
                      type={showPassword ? "text" : "password"}
                      name="confirm"
                      maxLength={128}
                      autoComplete="new-password"
                      enterKeyHint="go"
                      placeholder="Type it again"
                      defaultValue={preview?.confirm}
                      aria-invalid={confirmError ? true : undefined}
                      aria-describedby={[confirmError ? confirmErrId : null, passwordNoteId].filter(Boolean).join(" ")}
                      onChange={onConfirm}
                    />
                  {confirmError && (
                    <span id={confirmErrId} style={sx(FIELD_ERROR)}>
                      {confirmError}
                    </span>
                  )}
                  <PasswordRules id={passwordNoteId} password={pwValue} confirm={confirmValue} email={emailValue} />
                </div>
              )}
              <div>
                {/* Kept in the page, empty, so screen readers announce an error when one appears. */}
                <div role="alert">
                  {error && (
                    <p className="rise" style={sx("margin: 0 0 12px; font-size: 13px; line-height: 1.5; color: var(--c-a1402e); background: var(--c-fbedea); border: 1px solid var(--c-f2d3cc); border-radius: 8px; padding: 8px 12px")}>
                      {error}
                    </p>
                  )}
                </div>
                <Btn
                  type="submit"
                  className="btn tap authbtn"
                  disabled={busy || waitLeft > 0}
                  style={sx(
                    `width: 100%; border: 0; border-radius: 8px; background: var(--c-1d1c1a); color: var(--c-faf9f6); font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 10px; opacity: ${waitLeft > 0 ? 0.6 : 1}`,
                  )}
                >
                  {busy && <Dots color="var(--c-faf9f6)" />}
                  {label}
                </Btn>
              </div>
            </form>
            <p className="rise d5 authswitch" style={sx("margin: 22px 0 0; font-size: 13px; color: var(--c-6e6a64)")}>
              {isSignup ? "Already have an account?" : "New here?"}{" "}
              <Link
                href={isSignup ? "/login" : "/signup"}
                className="authlink"
                style={sx("font-weight: 500; color: var(--c-1d1c1a); text-decoration: underline; text-decoration-color: var(--c-d9d5cd); text-underline-offset: 4px")}
              >
                {isSignup ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </div>
        </section>
        <section className="wide aside">
          <AuthDemo at={demoAt} />
        </section>
      </div>
    </main>
  );
}
