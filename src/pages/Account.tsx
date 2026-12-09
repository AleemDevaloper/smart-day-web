import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { createLocalAccount, getLocalAccount, hasLocalSession, loginLocalAccount, logoutLocalAccount } from "../lib/account";
import { clearCloudSession, getCloudSession, loginCloudAccount, registerCloudAccount, saveCloudSession } from "../lib/cloudApi";
import { markIntroSeen } from "../lib/storage";
import { smartDayAlarmSound } from "../lib/sound";
import { useSmartDay } from "../lib/useSmartDay";

export default function Account({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setData, switchStorageMode } = useSmartDay();
  const existingAccount = getLocalAccount();
  const existingCloudSession = getCloudSession();
  const [accountType, setAccountType] = useState<"local" | "database">(() => searchParams.get("account") === "database" ? "database" : "local");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if ((accountType === "local" && hasLocalSession()) || (accountType === "database" && existingCloudSession)) return <Navigate to="/" replace />;
  if (isSignup && accountType === "local" && existingAccount) return <Navigate to="/login" replace />;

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
      if (accountType === "database") {
        const session = isSignup
          ? await registerCloudAccount(name.trim(), email, password)
          : await loginCloudAccount(email, password);
        saveCloudSession(session);
        logoutLocalAccount();
      } else if (isSignup) {
        clearCloudSession();
        await switchStorageMode("local");
        await createLocalAccount(name, email, password);
        setData((current) => ({
          ...current,
          settings: {
            ...current.settings,
            userProfile: { name: name.trim(), email: email.trim().toLowerCase(), bio: current.settings.userProfile?.bio ?? "" },
          },
        }));
      } else {
        await loginLocalAccount(email, password);
        clearCloudSession();
        await switchStorageMode("local");
      }
      markIntroSeen();
      if (accountType === "database") {
        window.location.assign("/");
      } else {
        navigate("/", { replace: true });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save the local account.");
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
            <span><strong>Smart Day</strong><small>Own your day</small></span>
          </div>
          <p className="auth-eyebrow">{accountType === "database" ? "SMART DAY · ONLINE ACCOUNT" : "SMART DAY · THIS DEVICE ONLY"}</p>
          <h1 id="account-title">{isSignup ? "Start a fresh day." : "Pick up where you left off."}</h1>
          <p className="muted">
            {accountType === "database"
              ? "Your account is secured by the Smart Day server. Choose database storage in Settings to sync your tasks across devices."
              : "Your account and tasks stay in this browser. It does not sync to other devices or use a server. Anyone with access to this browser profile can access its local data."}
          </p>
          <div className="segmented-control auth-storage-choice" aria-label="Account type">
            <button type="button" className={accountType === "local" ? "selected" : ""} onClick={() => { setAccountType("local"); setError(""); }}>This device</button>
            <button type="button" className={accountType === "database" ? "selected" : ""} onClick={() => { setAccountType("database"); setError(""); }}>Database account</button>
          </div>
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            {isSignup && (
              <label>
                Name
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            {isSignup && (
              <label>
                Confirm password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </label>
            )}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? "Please wait…" : isSignup ? accountType === "database" ? "Create database account" : "Create local account" : "Log in"}
            </button>
          </form>
          <p className="auth-switch">
            {accountType === "database"
              ? isSignup
                ? <>Already have a database account? <Link to="/login?account=database">Log in</Link></>
                : <>New to Smart Day? <Link to="/signup?account=database">Create database account</Link></>
              : isSignup
                ? <>Already set up here? <Link to="/login">Log in</Link></>
                : existingAccount
                  ? "Your local account is ready on this device. Password recovery is not available for local-only accounts."
                  : <>New to Smart Day on this device? <Link to="/signup">Create account</Link></>}
          </p>
      </section>
    </main>
  );
}
