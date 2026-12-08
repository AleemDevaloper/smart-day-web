import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { isIos, isStandalone } from "../lib/notify";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function InstallButton() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setShowHelp(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!prompt) {
      setShowHelp(true);
      return;
    }

    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setPrompt(null);
      if (choice.outcome === "accepted") setInstalled(true);
      else setShowHelp(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The install prompt could not be opened.");
      setShowHelp(true);
    }
  };

  if (installed) return null;

  return (
    <>
      <button type="button" className="install-button" onClick={() => void install()}>
        <Icon name="download" size={18} />
        <span>Install app</span>
      </button>
      {showHelp && (
        <div className="dialog-layer" role="presentation" onClick={() => setShowHelp(false)}>
          <section
            className="dialog install-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="dialog-close" aria-label="Close install instructions" onClick={() => setShowHelp(false)}>
              ×
            </button>
            <p className="account-kicker">SMART DAY · INSTALL</p>
            <h2 id="install-title">Add Smart Day to your device</h2>
            {isIos() ? (
              <ol>
                <li>Open this page in Safari.</li>
                <li>Tap the Share button.</li>
                <li>Choose <strong>Add to Home Screen</strong>, then tap Add.</li>
              </ol>
            ) : (
              <ol>
                <li>Open your browser menu.</li>
                <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm the prompt to finish installing.</li>
              </ol>
            )}
            <p className="muted">Installation is available over HTTPS (or localhost) in a supported browser.</p>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="button" className="solid wide" onClick={() => setShowHelp(false)}>Got it</button>
          </section>
        </div>
      )}
    </>
  );
}
