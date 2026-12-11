import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import AuthProviderOptions from "../components/AuthProviderOptions";
import { SmartIcon } from "../components/SmartIcon";
import { getCloudSession } from "../lib/cloudApi";
import { smartDayAlarmSound } from "../lib/sound";
import { markIntroSeen, seenIntro } from "../lib/storage";
import { useSmartDay } from "../lib/useSmartDay";

const welcomePages = [
  {
    icon: "home" as const,
    eyebrow: "YOUR DAILY DASHBOARD",
    title: "See your day at a glance.",
    description: "Home brings together today's priorities, progress, habits, and helpful shortcuts so you know where to begin.",
  },
  {
    icon: "tasks" as const,
    eyebrow: "TASKS THAT FIT YOUR DAY",
    title: "Turn plans into next steps.",
    description: "Create tasks, set priorities and schedules, organize your list, and mark work complete as you go.",
  },
  {
    icon: "calendar" as const,
    eyebrow: "A CLEAR VIEW OF TIME",
    title: "Plan from your calendar.",
    description: "Browse the calendar by date and see the tasks planned for each day. Add a task right where it belongs.",
  },
  {
    icon: "category" as const,
    eyebrow: "KEEP WORK ORGANIZED",
    title: "Group tasks into goals.",
    description: "Use categories for quick grouping and projects for longer-term work, then connect tasks to the right group.",
  },
  {
    icon: "habit" as const,
    eyebrow: "SMALL STEPS, BIG WINS",
    title: "Build habits and routines.",
    description: "Log repeatable habits and track your consistency. Save routines for sequences you want to follow again.",
  },
  {
    icon: "focus" as const,
    eyebrow: "ONE THING AT A TIME",
    title: "Make space to focus.",
    description: "Run a focus timer, take a planned break, and keep track of the sessions you complete.",
  },
  {
    icon: "alarm" as const,
    eyebrow: "REMEMBER WHAT MATTERS",
    title: "Set reminders and alarms.",
    description: "Schedule one-time reminders or repeating daily alarms. Browser notifications are optional; delivery depends on your device and browser.",
  },
  {
    icon: "stats" as const,
    eyebrow: "NOTICE YOUR PROGRESS",
    title: "Celebrate steady progress.",
    description: "Analytics helps you review completed tasks and activity over time, so small wins are easier to see.",
  },
  {
    icon: "sparkles" as const,
    eyebrow: "A HELPFUL PLANNING PARTNER",
    title: "Think it through with the assistant.",
    description: "Ask for practical planning ideas, use voice input or read-aloud where your browser supports it, and choose whether to include a limited summary of today's tasks and habits.",
  },
  {
    icon: "message" as const,
    eyebrow: "PEOPLE & CHAT",
    title: "Stay connected in Smart Day.",
    description: "Find community profiles, request a chat, and exchange messages, files, images, and voice notes after a request is accepted.",
  },
  {
    icon: "settings" as const,
    eyebrow: "MAKE IT YOURS",
    title: "Choose how Smart Day works for you.",
    description: "Personalize themes and your profile, choose local or database storage, manage notifications, and export or import a backup in Settings.",
  },
];

export default function AccountStart() {
  const { setData } = useSmartDay();
  const cloudSession = getCloudSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tourMode = searchParams.get("tour") === "1";
  const [step, setStep] = useState(0);
  const [introComplete, setIntroComplete] = useState(() => tourMode ? false : seenIntro());
  const [notificationMessage, setNotificationMessage] = useState("");
  if (cloudSession && !tourMode) return <Navigate to="/" replace />;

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
    <main className="auth-page auth-page-welcome">
      <section className="auth-card" aria-labelledby="auth-start-title">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg>
          </span>
          <span><strong>Smart <em>Day</em></strong><small>Plan · Focus · Achieve</small></span>
        </div>
        {!introComplete ? (
          <>
            <div className="onboarding-top"><p className="auth-eyebrow">WELCOME TO SMART DAY · {String(step + 1).padStart(2, "0")} / {String(welcomePages.length).padStart(2, "0")}</p><button type="button" className="onboarding-skip" onClick={finishIntro}>Skip</button></div>
            <div className="onboarding-visual" data-slide={step} aria-hidden="true">
              <span className="onboarding-visual-icon"><SmartIcon name={welcomePages[step].icon} size={25} /></span>
              <span className="onboarding-visual-caption">{welcomePages[step].eyebrow}</span>
            </div>
            <div key={step} aria-live="polite">
              <p className="auth-eyebrow">{welcomePages[step].eyebrow}</p>
              <h1 id="auth-start-title">{welcomePages[step].title}</h1>
              <p className="auth-description">{welcomePages[step].description}</p>
            </div>
            {step === welcomePages.length - 1 && <div className="onboarding-permission"><button type="button" className="button button-secondary" onClick={() => void enableNotifications()}><SmartIcon name="bell" size={17} />Enable browser notifications</button><p>Only tapping this button can open your browser's permission prompt. You can skip it and decide later.</p>{notificationMessage && <p className="settings-message" role="status">{notificationMessage}</p>}</div>}
            <div className="onboarding-progress" aria-label={`Welcome page ${step + 1} of ${welcomePages.length}`}>
              {welcomePages.map((item, index) => <span key={item.eyebrow} className={index === step ? "current" : index < step ? "complete" : ""} />)}
            </div>
            <div className="auth-actions onboarding-actions">
              {step > 0 && <button type="button" className="button button-secondary" onClick={() => setStep((current) => current - 1)}>Back</button>}
              <button type="button" className="button button-primary" onClick={() => { if (step === welcomePages.length - 1) finishIntro(); else { smartDayAlarmSound.unlock(); setStep((current) => current + 1); } }}>{step === welcomePages.length - 1 ? "Continue" : "Next"}</button>
            </div>
          </>
        ) : tourMode && cloudSession ? (
          <>
            <p className="auth-eyebrow">SMART DAY TOUR COMPLETE</p>
            <h1 id="auth-start-title">You’re ready to begin.</h1>
            <p className="auth-description">You can revisit this tour any time from Settings.</p>
            <div className="auth-actions">
              <button type="button" className="button button-primary" onClick={() => navigate("/", { replace: true })}>Return to Smart Day</button>
            </div>
          </>
        ) : (
          <>
            <p className="auth-eyebrow">YOUR DAY, YOUR CHOICE</p>
            <h1 id="auth-start-title">Make today <em>count.</em></h1>
            <p className="auth-description">Sign in with your Supabase account. In Settings, choose whether your planner data stays on this device or syncs to your database.</p>
            <div className="auth-actions">
              <Link className="button button-primary" to="/signup">Create account</Link>
              <Link className="button button-secondary" to="/login">Log in</Link>
            </div>
            <AuthProviderOptions />
            <button type="button" className="button button-quiet auth-tour-replay" onClick={() => { setStep(0); setIntroComplete(false); }}>
              Explore app features
            </button>
            <p className="auth-privacy">Your Supabase session is remembered on this device. You can log out at any time in Settings.</p>
          </>
        )}
      </section>
    </main>
  );
}
