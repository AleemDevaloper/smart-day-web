import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import AuthProviderOptions from "../components/AuthProviderOptions";
import { SmartIcon } from "../components/SmartIcon";
import { getCloudSession, loginCloudAccount, registerCloudAccount, saveCloudSession } from "../lib/cloudApi";
import { markIntroSeen } from "../lib/storage";
import { smartDayAlarmSound } from "../lib/sound";

export default function Account({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const existingCloudSession = getCloudSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (existingCloudSession) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (isSignup && !name.trim()) {
      setError("Enter your name to create your account.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (isSignup && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    smartDayAlarmSound.unlock();
    setBusy(true);
    try {
      const session = isSignup
        ? await registerCloudAccount(name.trim(), email, password)
        : await loginCloudAccount(email, password);
      if (!session) {
        setConfirmationSent(true);
        return;
      }
      saveCloudSession(session);
      markIntroSeen();
      window.location.assign("/");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in to your Supabase account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="account-title">
          <div className="auth-brand">
            <span className="auth-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg>
            </span>
            <span><strong>Smart <em>Day</em></strong><small>Plan · Focus · Achieve</small></span>
          </div>
          <p className="auth-eyebrow">SMART DAY · SUPABASE ACCOUNT</p>
          <h1 id="account-title">
            {isSignup ? <>Create your <em>Smart Day.</em></> : <>Welcome <em>back.</em></>}
          </h1>
          <p className="muted">
            Sign in with your Supabase account. Your planner can still use local browser storage or database storage; choose in Settings.
          </p>
          {confirmationSent ? (
            <div className="auth-confirmation-sent" role="status">
              <span className="auth-confirmation-icon" aria-hidden="true"><SmartIcon name="bell" size={23} /></span>
              <h2>Check your email</h2>
              <p>We sent a confirmation link if this address can be registered. Open it to verify your email and finish signing in.</p>
              <Link className="button button-primary" to="/login">Go to log in</Link>
            </div>
          ) : <form className="auth-form" onSubmit={(event) => void submit(event)}>
            {isSignup && (
              <label>
                Name
                <span className="auth-input-wrap">
                  <SmartIcon name="user" size={18} />
                  <input autoComplete="name" placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} required />
                </span>
              </label>
            )}
            <label>
              Email
              <span className="auth-input-wrap">
                <SmartIcon name="mail" size={18} />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Password
              <span className="auth-password-field">
                <SmartIcon name="lock" size={18} />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  minLength={8}
                  placeholder={isSignup ? "Create a password" : "Enter your password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  <SmartIcon name={showPassword ? "eye-off" : "eye"} size={19} />
                </button>
              </span>
            </label>
            {isSignup && (
              <label>
                Confirm password
                <span className="auth-password-field">
                  <SmartIcon name="lock" size={18} />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Enter your password again"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"}
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                  >
                    <SmartIcon name={showConfirmPassword ? "eye-off" : "eye"} size={19} />
                  </button>
                </span>
              </label>
            )}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? "Please wait…" : isSignup ? "Create Supabase account" : "Log in"}
            </button>
          </form>}
          {!confirmationSent && (
            <AuthProviderOptions disabled={busy} />
          )}
          {!confirmationSent && <p className="auth-switch">
            {isSignup
              ? <>Already have an account? <Link to="/login">Log in</Link></>
              : <>New to Smart Day? <Link to="/signup">Create an account</Link></>}
          </p>}
      </section>
    </main>
  );
}
