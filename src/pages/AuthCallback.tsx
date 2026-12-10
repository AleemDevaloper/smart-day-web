import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SmartIcon } from "../components/SmartIcon";
import { completeAuthRedirect } from "../lib/cloudApi";
import { markIntroSeen } from "../lib/storage";

type CallbackState = { status: "checking" } | { status: "success" } | { status: "error"; message: string };

function getRedirectError(): string | null {
  const params = new URLSearchParams(window.location.search);
  new URLSearchParams(window.location.hash.slice(1)).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  if (!params.has("error") && !params.has("error_code")) return null;
  return "This verification link is invalid or expired. Request a new confirmation email and try again.";
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const [state, setState] = useState<CallbackState>({ status: "checking" });

  useEffect(() => {
    let active = true;
    const error = getRedirectError();

    void (async () => {
      try {
        if (error) throw new Error(error);
        await completeAuthRedirect();
        markIntroSeen();
        if (active) setState({ status: "success" });
      } catch (reason) {
        window.history.replaceState({}, document.title, window.location.pathname);
        console.error("Could not complete the Supabase email verification.", reason);
        if (active) {
          setState({
            status: "error",
            message: reason instanceof Error ? reason.message : "Email verification could not be completed.",
          });
        }
      }
    })();

    return () => { active = false; };
  }, []);

  return (
    <main className="auth-page">
      <section className="auth-card auth-callback-card" aria-live="polite">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg>
          </span>
          <span><strong>Smart <em>Day</em></strong><small>Plan · Focus · Achieve</small></span>
        </div>
        {state.status === "checking" ? (
          <>
            <p className="auth-eyebrow">VERIFYING YOUR EMAIL</p>
            <h1>One moment.</h1>
            <p className="auth-description">We’re securely checking your confirmation link.</p>
            <div className="auth-callback-progress" role="status"><span /></div>
          </>
        ) : state.status === "success" ? (
          <div className="auth-confirmation-sent">
            <span className="auth-confirmation-icon success" aria-hidden="true"><SmartIcon name="check" size={24} /></span>
            <p className="auth-eyebrow">EMAIL VERIFIED</p>
            <h1>You’re all set.</h1>
            <p>Your email is confirmed. Your Smart Day account is ready.</p>
            <button type="button" className="button button-primary" onClick={() => navigate("/", { replace: true })}>Open Smart Day</button>
          </div>
        ) : (
          <div className="auth-confirmation-sent">
            <span className="auth-confirmation-icon error" aria-hidden="true"><SmartIcon name="close" size={22} /></span>
            <p className="auth-eyebrow">VERIFICATION ISSUE</p>
            <h1>Link couldn’t be used.</h1>
            <p className="auth-error" role="alert">{state.message}</p>
            <Link className="button button-primary" to="/signup">Create account or request a new link</Link>
            <Link className="auth-switch-link" to="/login">Back to log in</Link>
          </div>
        )}
      </section>
    </main>
  );
}
