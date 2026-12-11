import { useState } from "react";
import { loginWithCloudProvider } from "../lib/cloudApi";
import { smartDayAlarmSound } from "../lib/sound";

export default function AuthProviderOptions({ disabled = false }: { disabled?: boolean }) {
  const [busyProvider, setBusyProvider] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState("");

  const startSignIn = async (provider: "google" | "apple") => {
    setError("");
    setBusyProvider(provider);
    smartDayAlarmSound.unlock();
    try {
      await loginWithCloudProvider(provider);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Unable to continue with ${provider === "apple" ? "Apple" : "Google"}.`);
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <>
      <div className="auth-provider-divider"><span>or continue with</span></div>
      <div className="auth-provider-actions">
        <button
          type="button"
          className="button button-secondary auth-provider-button"
          disabled={disabled || busyProvider !== null}
          onClick={() => void startSignIn("google")}
        >
          <ProviderMark provider="google" />Continue with Google
        </button>
        <button
          type="button"
          className="button button-secondary auth-provider-button"
          disabled={disabled || busyProvider !== null}
          onClick={() => void startSignIn("apple")}
        >
          <ProviderMark provider="apple" />Continue with Apple
        </button>
      </div>
      {error && <p className="auth-error auth-provider-error" role="alert">{error}</p>}
    </>
  );
}

function ProviderMark({ provider }: { provider: "google" | "apple" }) {
  if (provider === "google") {
    return <span className="auth-provider-mark google" aria-hidden="true">G</span>;
  }
  return (
    <span className="auth-provider-mark apple" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M16.7 12.6c0-2 1.6-3 1.7-3.1-.9-1.3-2.3-1.5-2.8-1.5-1.2-.1-2.3.7-2.9.7-.6 0-1.5-.7-2.5-.7-1.3 0-2.5.8-3.2 2-1.4 2.4-.4 6 1 7.9.7.9 1.5 1.9 2.5 1.9 1 0 1.4-.6 2.6-.6 1.2 0 1.6.6 2.6.6s1.7-.9 2.4-1.8c.8-1 1.1-2 1.1-2.1-.1 0-2.5-1-2.5-3.3zM14.8 6.8c.6-.7.9-1.6.8-2.5-.8 0-1.7.5-2.3 1.1-.5.6-.9 1.5-.8 2.4.9.1 1.8-.4 2.3-1z" />
      </svg>
    </span>
  );
}
