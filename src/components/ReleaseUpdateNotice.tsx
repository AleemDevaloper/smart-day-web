import { useEffect, useState } from "react";

const VERSION_KEY = "smartday-app-version";

function isVersionPayload(value: unknown): value is { version: string } {
  return typeof value === "object" &&
    value !== null &&
    "version" in value &&
    typeof value.version === "string" &&
    /^[a-f0-9]{7,64}$/i.test(value.version);
}

export default function ReleaseUpdateNotice() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    let checking = false;

    const checkVersion = async () => {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch("/app-version.json", { cache: "no-store" });
        if (!response.ok) throw new Error(`Version check returned HTTP ${response.status}.`);
        const payload: unknown = await response.json();
        if (!isVersionPayload(payload)) throw new Error("The deployed app version response is invalid.");
        if (!active) return;

        const previousVersion = localStorage.getItem(VERSION_KEY);
        const existingInstall = [
          "smartday-v2-web",
          "smartday-supabase-session-cache",
          "smartday-web-push-device",
          "hasSeenGetStarted",
        ].some((key) => localStorage.getItem(key) !== null);
        localStorage.setItem(VERSION_KEY, payload.version);
        if (previousVersion ? previousVersion !== payload.version : existingInstall) setAvailable(true);
      } catch (error) {
        console.warn("Could not check for a Smart Day update.", error);
      } finally {
        checking = false;
      }
    };

    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") void checkVersion();
    };

    void checkVersion();
    const timer = window.setInterval(checkWhenVisible, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, []);

  if (!available) return null;

  return (
    <aside className="app-update-notice" role="status" aria-live="polite">
      <div>
        <strong>Smart Day has been updated</strong>
        <p>Refresh to load the latest version.</p>
      </div>
      <div className="app-update-actions">
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>Check now</button>
        <button type="button" className="button button-quiet" onClick={() => setAvailable(false)}>Later</button>
      </div>
    </aside>
  );
}
