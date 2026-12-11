import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SmartIcon, type SmartIconName } from "./SmartIcon";
import { getCloudSession } from "../lib/cloudApi";

type TourStep = {
  path: string;
  section: string;
  title: string;
  description: string;
  icon: SmartIconName;
};

const tourSteps: TourStep[] = [
  {
    path: "/",
    section: "Home",
    title: "Start from your daily dashboard.",
    description: "See today's plan, progress, habits, and useful shortcuts together. Use the dashboard to choose your next step.",
    icon: "home",
  },
  {
    path: "/tasks",
    section: "Tasks",
    title: "Turn plans into actionable tasks.",
    description: "Create tasks, set a date, time, priority, and duration, then mark each one complete. Use filters to find what needs attention.",
    icon: "tasks",
  },
  {
    path: "/calendar",
    section: "Calendar",
    title: "See how your work fits into time.",
    description: "Choose a date to review its tasks and add new work directly to that day.",
    icon: "calendar",
  },
  {
    path: "/categories",
    section: "Categories & projects",
    title: "Group related work together.",
    description: "Use categories for quick labels and projects for longer-term goals. Assign tasks to either to keep work organized.",
    icon: "category",
  },
  {
    path: "/habits",
    section: "Habits",
    title: "Make small actions repeatable.",
    description: "Log habits each day and build a visible record of consistency over time.",
    icon: "habit",
  },
  {
    path: "/routines",
    section: "Routines",
    title: "Save a sequence you want to repeat.",
    description: "Create routines from ordered steps, then track the days you complete them.",
    icon: "routine",
  },
  {
    path: "/focus",
    section: "Focus",
    title: "Give one task your attention.",
    description: "Run a focus timer, take a break between sessions, and review the sessions you've completed.",
    icon: "focus",
  },
  {
    path: "/reminders",
    section: "Reminders",
    title: "Keep one-time follow-ups in view.",
    description: "Add a reminder with a date and time. Browser notifications are optional and depend on your device settings.",
    icon: "reminder",
  },
  {
    path: "/alarms",
    section: "Alarms",
    title: "Set a repeating daily alarm.",
    description: "Create and manage daily alarms. Background delivery can be limited by browser and operating-system settings.",
    icon: "alarm",
  },
  {
    path: "/stats",
    section: "Analytics",
    title: "Review your progress.",
    description: "Use Analytics to look back at completed work and activity, and notice the progress adding up.",
    icon: "stats",
  },
  {
    path: "/assistant",
    section: "Smart assistant",
    title: "Get help planning your next step.",
    description: "Ask for practical planning ideas. You can use voice input or read-aloud where supported, and choose whether to share a limited task and habit summary.",
    icon: "sparkles",
  },
  {
    path: "/messages",
    section: "People & chat",
    title: "Connect with the Smart Day community.",
    description: "Find profiles and request a chat. After a request is accepted, exchange messages, files, images, and voice notes.",
    icon: "message",
  },
  {
    path: "/settings",
    section: "Settings",
    title: "Make Smart Day work for you.",
    description: "Personalize your profile and appearance, choose local or database storage, manage notifications, and export a backup.",
    icon: "settings",
  },
];

export default function GuidedFeatureTour() {
  const location = useLocation();
  const navigate = useNavigate();
  const userId = getCloudSession()?.user.id;
  const [stepIndex, setStepIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const startedForUser = useRef("");
  const forceTour = new URLSearchParams(location.search).get("tour") === "1";
  const completionKey = userId ? `smartday-guided-tour-complete:${userId}` : "";
  const step = tourSteps[stepIndex];

  useEffect(() => {
    if (!userId || !completionKey) return;
    if (!forceTour && localStorage.getItem(completionKey) === "true") return;
    if (!forceTour && startedForUser.current === userId) return;

    startedForUser.current = userId;
    setStepIndex(0);
    setVisible(true);
    if (location.pathname !== "/" || forceTour) navigate("/", { replace: true });
  }, [completionKey, forceTour, location.pathname, navigate, userId]);

  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    document.querySelector<HTMLElement>(".page-scroll")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [location.pathname, visible]);

  const finishTour = useCallback(() => {
    if (completionKey) localStorage.setItem(completionKey, "true");
    setVisible(false);
    navigate("/", { replace: true });
  }, [completionKey, navigate]);

  const showStep = (nextIndex: number) => {
    const next = tourSteps[nextIndex];
    if (!next) return;
    setStepIndex(nextIndex);
    navigate(next.path);
  };

  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finishTour();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [finishTour, visible]);

  if (!visible || !step) return null;

  return (
    <div className="guided-tour-backdrop">
      <section
        className="guided-tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tour-title"
        aria-describedby="guided-tour-description"
      >
        <div className="guided-tour-top">
          <span>SMART DAY TOUR · {String(stepIndex + 1).padStart(2, "0")} / {String(tourSteps.length).padStart(2, "0")}</span>
          <button type="button" className="guided-tour-skip" onClick={finishTour}>Skip tour</button>
        </div>
        <span className="guided-tour-icon"><SmartIcon name={step.icon} size={24} /></span>
        <p className="eyebrow">{step.section}</p>
        <h2 id="guided-tour-title">{step.title}</h2>
        <p id="guided-tour-description" className="guided-tour-description">{step.description}</p>
        <p className="guided-tour-hint"><SmartIcon name="menu" size={15} />We’ve opened this section so you can see where the feature lives.</p>
        <div className="guided-tour-progress" role="progressbar" aria-label="Tour progress" aria-valuemin={1} aria-valuemax={tourSteps.length} aria-valuenow={stepIndex + 1}>
          <span style={{ width: `${((stepIndex + 1) / tourSteps.length) * 100}%` }} />
        </div>
        <div className="guided-tour-actions">
          <button type="button" className="button button-quiet" onClick={() => showStep(stepIndex - 1)} disabled={stepIndex === 0}>Back</button>
          <button type="button" className="button button-primary" onClick={() => stepIndex === tourSteps.length - 1 ? finishTour() : showStep(stepIndex + 1)}>
            {stepIndex === tourSteps.length - 1 ? "Finish tour" : "Next"}
          </button>
        </div>
      </section>
    </div>
  );
}
