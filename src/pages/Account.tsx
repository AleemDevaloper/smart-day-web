import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { createLocalAccount, hasLocalSession, loginLocalAccount } from "../lib/account";
import { markIntroSeen } from "../lib/storage";
import { MainHeading } from "../components/ui";

export default function Account({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (hasLocalSession()) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (isSignup && !name.trim()) {
      setError("Enter your name to create your local profile.");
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

    setBusy(true);
    try {
      if (isSignup) await createLocalAccount(name, email, password);
      else await loginLocalAccount(email, password);
      markIntroSeen();
      navigate("/", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save the local account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phone account-phone">
      <main className="screen account-screen">
        <MainHeading heading={isSignup ? "Create your profile" : "Welcome back"} />
        <section className="account-card">
          <p className="account-kicker">SMART DAY · THIS DEVICE ONLY</p>
          <h2>{isSignup ? "Start a fresh day." : "Pick up where you left off."}</h2>
          <p className="muted">
            Your account and tasks stay in this browser. This local profile does not sync to other devices and is not
            server-backed.
          </p>
          <form className="form account-form" onSubmit={(event) => void submit(event)}>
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
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="solid wide" disabled={busy}>
              {busy ? "Please wait…" : isSignup ? "Create local account" : "Log in"}
            </button>
          </form>
          <p className="account-switch">
            {isSignup ? "Already set up here?" : "New to Smart Day on this device?"}{" "}
            <Link to={isSignup ? "/login" : "/signup"}>{isSignup ? "Log in" : "Create profile"}</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
