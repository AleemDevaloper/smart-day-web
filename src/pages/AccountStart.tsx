import { useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { SmartIcon } from "../components/SmartIcon";
import { getLocalAccount, hasLocalSession } from "../lib/account";
import { getCloudSession } from "../lib/cloudApi";
import { smartDayAlarmSound } from "../lib/sound";
import { markIntroSeen, seenIntro } from "../lib/storage";
import { useSmartDay } from "../lib/useSmartDay";

const welcomePages = [
  {
    icon: "tasks" as const,
    eyebrow: "A CLEARER PLAN",
    title: "Make room for what matters.",
    description: "Plan the day with tasks, priorities, and a calendar that keeps everything in view.",
  },
  {
    icon: "habit" as const,
    eyebrow: "SMALL STEPS, BIG WINS",
    title: "Build a rhythm that lasts.",
    description: "Track habits and routines, celebrate progress, and make consistency feel achievable.",
  },
  {
    icon: "focus" as const,
    eyebrow: "FOCUS WITH CONFIDENCE",
    title: "Be there when it is time.",
    description: "Use focus sessions and optional alerts. In-app alarms work while Smart Day is open; browser alerts are optional.",
  },
];

export default function AccountStart() {
  const { setData } = useSmartDay();
  const account = getLocalAccount();
  const cloudSession = getCloudSession();
  const [step, setStep] = useState(0);
  const [introComplete, setIntroComplete] = useState(() => seenIntro() || Boolean(account));
  const [notificationMessage, setNotificationMessage] = useState("");
  if (hasLocalSession() || cloudSession) return <Navigate to="/" replace />;

  const finishIntro = () => {
    smartDayAlarmSound.unlock();
    markIntroSeen();
    setIntroComplete(true);
  };

  const enableNotifications = async () => {
    smartDayAlarmSound.unlock();
    if (!("Notification" in window)) {
      setNotificationMessage("Browser notifications are not supported. In-app alerts still work while the app is open.");
      return;
    }
    if (Notification.permission === "denied") {
      setNotificationMessage("Notifications are blocked in browser settings. You can enable them later in Settings.");
      return;
    }
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission === "granted") {
        setData((current) => ({ ...current, settings: { ...current.settings, notificationsEnabled: true } }));
        setNotificationMessage("Browser alerts are enabled for this device.");
      } else {
        setNotificationMessage("No problem. In-app alerts remain available while Smart Day is open.");
      }
    } catch (reason) {
      console.error("Could not request notification permission during onboarding.", reason);
      setNotificationMessage("The browser could not enable alerts. You can try again in Settings.");
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-start-title">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg>
          </span>
          <span><strong>Smart Day</strong><small>Own your day</small></span>
        </div>
        {!introComplete && !account ? (
          <>
            <div className="onboarding-top"><p className="auth-eyebrow">WELCOME TO SMART DAY · {String(step + 1).padStart(2, "0")} / 03</p><button type="button" className="onboarding-skip" onClick={finishIntro}>Skip</button></div>
            <div className="onboarding-visual"><SmartIcon name={welcomePages[step].icon} size={38} /></div>
            <p className="auth-eyebrow">{welcomePages[step].eyebrow}</p>
            <h1 id="auth-start-title">{welcomePages[step].title}</h1>
            <p className="auth-description">{welcomePages[step].description}</p>
            {step === welcomePages.length - 1 && <div className="onboarding-permission"><button type="button" className="button button-secondary" onClick={() => void enableNotifications()}><SmartIcon name="bell" size={17} />Enable browser notifications</button><p>Only tapping this button can open your browser's permission prompt. You can skip it and decide later.</p>{notificationMessage && <p className="settings-message" role="status">{notificationMessage}</p>}</div>}
            <div className="onboarding-progress" aria-label={`Welcome page ${step + 1} of ${welcomePages.length}`}>
              {welcomePages.map((item, index) => <span key={item.eyebrow} className={index === step ? "current" : index < step ? "complete" : ""} />)}
            </div>
            <div className="auth-actions onboarding-actions">
              {step > 0 && <button type="button" className="button button-secondary" onClick={() => setStep((current) => current - 1)}>Back</button>}
              <button type="button" className="button button-primary" onClick={() => { if (step === welcomePages.length - 1) finishIntro(); else { smartDayAlarmSound.unlock(); setStep((current) => current + 1); } }}>{step === welcomePages.length - 1 ? "Continue" : "Next"}</button>
            </div>
          </>
        ) : (
          <>
            <p className="auth-eyebrow">YOUR DAY, ON YOUR DEVICE</p>
            <h1 id="auth-start-title">{account ? "Welcome back." : "Make today count."}</h1>
            <p className="auth-description">{account ? "Log in to your local account, or choose a database account to sync between devices." : "Create a local account for this device or a database account that can sync between devices."}</p>
            <div className="auth-actions">
              {account ? (
                <Link className="button button-primary" to="/login">Log in</Link>
              ) : (
                <>
                  <Link className="button button-primary" to="/signup">Create account</Link>
                  <Link className="button button-secondary" to="/login">Log in</Link>
                </>
              )}
            </div>
            <p className="auth-privacy">Local accounts stay on this device. Database accounts use the Smart Day backend; choose your storage mode later in Settings.</p>
          </>
        )}
      </section>
    </main>
  );
}
