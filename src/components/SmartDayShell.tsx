import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import InstallButton from "./InstallButton";
import { SmartIcon, type SmartIconName } from "./SmartIcon";
import { registerServiceWorker } from "../lib/notify";
import {
  type Alarm,
  type Habit,
  type Reminder,
  type Routine,
  type Task,
} from "../lib/smartday";
import { dateKey, makeId } from "../lib/smartdayUtils";
import { useSmartDay } from "../lib/useSmartDay";

export type CreateKind = "task" | "reminder" | "alarm" | "habit" | "routine";

export interface PageActions {
  openCreate: (kind?: CreateKind, date?: string) => void;
  editTask: (id: string) => void;
  notify: (message: string) => void;
}

type ModalState = { kind: CreateKind; taskId?: string; date?: string } | null;

const primaryLinks: { to: string; label: string; icon: SmartIconName }[] = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/tasks", label: "Tasks", icon: "tasks" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/stats", label: "Analytics", icon: "stats" },
  { to: "/focus", label: "Focus", icon: "focus" },
];

const moduleLinks: { to: string; label: string; icon: SmartIconName }[] = [
  { to: "/habits", label: "Habits", icon: "habit" },
  { to: "/routines", label: "Routines", icon: "routine" },
  { to: "/reminders", label: "Reminders", icon: "reminder" },
  { to: "/alarms", label: "Alarms", icon: "alarm" },
];

const pageTitles: Record<string, string> = {
  "/": "Your day",
  "/tasks": "Tasks",
  "/calendar": "Calendar",
  "/stats": "Analytics",
  "/focus": "Focus mode",
  "/habits": "Habits",
  "/routines": "Routines",
  "/reminders": "Reminders",
  "/alarms": "Alarms",
  "/categories": "Categories & projects",
  "/settings": "Settings",
};

function scheduledNow(time: string, leadMinutes = 0) {
  if (!time) return false;
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return false;
  const now = new Date();
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const targetMinute = hours * 60 + minutes - leadMinutes;
  return currentMinute >= targetMinute && currentMinute < targetMinute + 1;
}

export default function SmartDayShell() {
  const { data, setData, storageError } = useSmartDay();
  const location = useLocation();
  const navigate = useNavigate();
  const [modal, setModal] = useState<ModalState>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [now, setNow] = useState(() => new Date());
  const settings = data.settings;
  const dark = settings.theme === "dark" || (settings.theme === "system" && systemDark);
  const title = pageTitles[location.pathname] ?? "Smart Day";
  const firstName = settings.userProfile?.name.trim().split(/\s+/)[0] ?? "";
  const selectedTab = location.pathname === "/calendar" ? "calendar" : location.pathname === "/stats" ? "stats" : location.pathname === "/settings" ? "settings" : "home";

  useEffect(() => {
    void registerServiceWorker();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!settings.notificationsEnabled || !("Notification" in window) || Notification.permission !== "granted") return;
    const poll = () => {
      const today = dateKey();
      const due: { id: string; title: string; body: string }[] = [];
      for (const task of data.tasks) {
        if (task.isCompleted || !task.reminderEnabled || task.scheduledDate !== today || !scheduledNow(task.startTime, 15)) continue;
        due.push({ id: `task:${task.id}:${today}`, title: task.title, body: "Your task is coming up." });
      }
      for (const reminder of data.reminders) {
        if (reminder.isCompleted || reminder.scheduledDate !== today || !scheduledNow(reminder.time)) continue;
        due.push({ id: `reminder:${reminder.id}:${today}`, title: reminder.title, body: reminder.notes || "Your reminder is due." });
      }
      for (const alarm of data.alarms) {
        if (!alarm.enabled || !scheduledNow(alarm.time)) continue;
        due.push({ id: `alarm:${alarm.id}:${today}`, title: alarm.label || "Smart Day alarm", body: `It's ${alarm.time}.` });
      }
      const fresh = due.filter((item) => !data.handledAlerts.includes(item.id));
      if (!fresh.length) return;
      for (const item of fresh) {
        try {
          new Notification(item.title, { body: item.body, tag: item.id, requireInteraction: true });
        } catch (reason) {
          console.error("Could not display a browser notification.", reason);
          setNotice("A notification was due, but this browser could not display it.");
        }
      }
      setData((current) => ({ ...current, handledAlerts: [...current.handledAlerts, ...fresh.map((item) => item.id)].slice(-500) }));
    };
    poll();
    const timer = window.setInterval(poll, 15_000);
    return () => window.clearInterval(timer);
  }, [data, setData, settings.notificationsEnabled]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const actions: PageActions = useMemo(() => ({
    openCreate: (kind = "task", date) => setModal({ kind, date }),
    editTask: (id) => setModal({ kind: "task", taskId: id }),
    notify: setNotice,
  }), []);

  const themeStyle = settings.themeStyle;
  const shellStyle = { "--accent": settings.accentColor } as CSSProperties;

  const handleQuickAction = (kind: CreateKind | "focus" | "tasks") => {
    setQuickOpen(false);
    if (kind === "focus" || kind === "tasks") {
      navigate(`/${kind}`);
      return;
    }
    setModal({ kind });
  };

  return (
    <div className={`app-shell ${dark ? "theme-dark" : "theme-light"} style-${themeStyle}`} style={shellStyle}>
      <aside className="sidebar">
        <NavLink to="/" className="brand-lockup" aria-label="Smart Day home">
          <span className="brand-mark"><SmartIcon name="check" size={20} /></span>
          <span><strong>Smart Day</strong><small>Own your day</small></span>
        </NavLink>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <p className="nav-caption">WORKSPACE</p>
          {primaryLinks.map((item) => <SidebarLink key={item.to} {...item} />)}
          <p className="nav-caption nav-caption-spaced">YOUR ROUTINES</p>
          {moduleLinks.map((item) => <SidebarLink key={item.to} {...item} />)}
          <SidebarLink to="/categories" label="Categories" icon="category" />
        </nav>
        <div className="sidebar-bottom">
          <div className="local-note"><span className="online-dot" />Stored on this device</div>
          <SidebarLink to="/settings" label="Settings" icon="settings" />
        </div>
      </aside>

      <div className="app-column">
        <header className="topbar">
          <div className="topbar-title">
            <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
            <h1>{location.pathname === "/" ? `${now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : now.getHours() < 21 ? "Good evening" : "Good night"}${firstName ? `, ${firstName}` : ""}` : title}</h1>
          </div>
          <div className="topbar-actions">
            <button type="button" className="icon-button top-search" aria-label="Search tasks" onClick={() => navigate("/tasks")}>
              <SmartIcon name="search" />
            </button>
            <InstallButton />
            <button type="button" className="profile-chip" onClick={() => navigate("/settings")} aria-label="Open profile and settings">
              <span className="avatar">{(settings.userProfile?.name.trim()[0] || "S").toUpperCase()}</span>
              <span className="profile-name">{settings.userProfile?.name || "Profile"}</span>
            </button>
          </div>
        </header>

        {storageError && <div className="storage-warning" role="alert">{storageError}</div>}
        <main className="page-scroll"><div className="page-content"><Outlet context={actions} /></div></main>
      </div>

      <nav className="mobile-tabs" aria-label="Main navigation">
        <MobileLink to="/" label="Home" icon="home" active={selectedTab === "home"} />
        <MobileLink to="/calendar" label="Calendar" icon="calendar" active={selectedTab === "calendar"} />
        <MobileLink to="/stats" label="Stats" icon="stats" active={selectedTab === "stats"} />
        <button type="button" className={`mobile-tab mobile-add ${quickOpen ? "active" : ""}`} onClick={() => setQuickOpen((open) => !open)} aria-label="Quick actions">
          <SmartIcon name={quickOpen ? "close" : "plus"} size={24} />
        </button>
        <MobileLink to="/settings" label="Settings" icon="settings" active={selectedTab === "settings"} />
      </nav>

      {quickOpen && (
        <div className="quick-layer" role="presentation" onClick={() => setQuickOpen(false)}>
          <div className="quick-sheet" role="dialog" aria-modal="true" aria-label="Quick actions" onClick={(event) => event.stopPropagation()}>
            <div className="quick-handle" />
            <div className="quick-heading"><h2>Quick actions</h2><p>Choose what you want to add.</p></div>
            <div className="quick-grid">
              <QuickAction icon="tasks" label="New task" onClick={() => handleQuickAction("task")} />
              <QuickAction icon="reminder" label="Reminder" onClick={() => handleQuickAction("reminder")} />
              <QuickAction icon="alarm" label="Alarm" onClick={() => handleQuickAction("alarm")} />
              <QuickAction icon="habit" label="Habit" onClick={() => handleQuickAction("habit")} />
              <QuickAction icon="routine" label="Routine" onClick={() => handleQuickAction("routine")} />
              <QuickAction icon="focus" label="Focus session" onClick={() => handleQuickAction("focus")} />
            </div>
          </div>
        </div>
      )}

      {modal && <QuickCreateModal modal={modal} close={() => setModal(null)} />}
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  );
}

function SidebarLink({ to, label, icon }: { to: string; label: string; icon: SmartIconName }) {
  return (
    <NavLink to={to} end={to === "/"} className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
      <SmartIcon name={icon} size={19} /><span>{label}</span>
    </NavLink>
  );
}

function MobileLink({ to, label, icon, active }: { to: string; label: string; icon: SmartIconName; active: boolean }) {
  return (
    <NavLink to={to} end={to === "/"} className={`mobile-tab${active ? " active" : ""}`} aria-label={label}>
      <SmartIcon name={icon} size={20} /><span>{label}</span>
    </NavLink>
  );
}

function QuickAction({ icon, label, onClick }: { icon: SmartIconName; label: string; onClick: () => void }) {
  return <button type="button" className="quick-action" onClick={onClick}><span><SmartIcon name={icon} size={21} /></span>{label}</button>;
}

function QuickCreateModal({ modal, close }: { modal: Exclude<ModalState, null>; close: () => void }) {
  const { data, setData } = useSmartDay();
  const editing = modal.taskId ? data.tasks.find((task) => task.id === modal.taskId) : undefined;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [date, setDate] = useState(editing?.scheduledDate ?? modal.date ?? dateKey());
  const [time, setTime] = useState(editing?.startTime ?? "09:00");
  const [priority, setPriority] = useState<Task["priority"]>(editing?.priority ?? "medium");
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? "");
  const [projectId, setProjectId] = useState(editing?.projectId ?? "");
  const [reminderEnabled, setReminderEnabled] = useState(editing?.reminderEnabled ?? false);
  const [duration, setDuration] = useState(editing?.durationMinutes ?? 30);
  const [unit, setUnit] = useState("times");
  const [target, setTarget] = useState(1);
  const [stepsText, setStepsText] = useState("");
  const [error, setError] = useState("");
  const titleForKind: Record<CreateKind, string> = {
    task: editing ? "Edit task" : "Create a task",
    reminder: "Create a reminder",
    alarm: "Create an alarm",
    habit: "Create a habit",
    routine: "Create a routine",
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Enter a name before saving.");
      return;
    }
    const now = new Date().toISOString();
    if (modal.kind === "task") {
      const task: Task = {
        id: editing?.id ?? makeId(),
        title: cleanTitle,
        description: description.trim(),
        priority,
        categoryId,
        projectId,
        scheduledDate: date,
        startTime: time,
        durationMinutes: Math.max(5, Number(duration) || 30),
        isCompleted: editing?.isCompleted ?? false,
        completedAt: editing?.completedAt ?? null,
        reminderEnabled,
        createdAt: editing?.createdAt ?? now,
      };
      setData((current) => ({
        ...current,
        tasks: editing ? current.tasks.map((item) => item.id === editing.id ? task : item) : [task, ...current.tasks],
      }));
    } else if (modal.kind === "reminder") {
      const reminder: Reminder = { id: makeId(), title: cleanTitle, notes: description.trim(), scheduledDate: date, time, isCompleted: false };
      setData((current) => ({ ...current, reminders: [reminder, ...current.reminders] }));
    } else if (modal.kind === "alarm") {
      const alarm: Alarm = { id: makeId(), label: cleanTitle, time, enabled: true };
      setData((current) => ({ ...current, alarms: [alarm, ...current.alarms] }));
    } else if (modal.kind === "habit") {
      const habit: Habit = {
        id: makeId(), name: cleanTitle, color: data.settings.accentColor, unit: unit.trim() || "times",
        targetPerDay: Math.max(1, Number(target) || 1), currentStreak: 0, bestStreak: 0, logs: {},
      };
      setData((current) => ({ ...current, habits: [habit, ...current.habits] }));
    } else {
      const steps = stepsText.split(/\r?\n/).map((step) => step.trim()).filter(Boolean);
      const routine: Routine = { id: makeId(), name: cleanTitle, color: data.settings.accentColor, steps, completedDates: [] };
      setData((current) => ({ ...current, routines: [routine, ...current.routines] }));
    }
    close();
  };

  const kindLabel = modal.kind === "task" ? "Task details" : modal.kind === "reminder" ? "Reminder details" : modal.kind === "alarm" ? "Alarm details" : modal.kind === "habit" ? "Habit details" : "Routine details";

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="dialog-card create-dialog" role="dialog" aria-modal="true" aria-labelledby="create-title">
        <div className="dialog-heading">
          <div><p className="eyebrow">{kindLabel}</p><h2 id="create-title">{titleForKind[modal.kind]}</h2></div>
          <button type="button" className="icon-button" onClick={close} aria-label="Close"><SmartIcon name="close" /></button>
        </div>
        <form className="data-form" onSubmit={save}>
          <label className="field-label">{modal.kind === "alarm" ? "Alarm label" : modal.kind === "habit" ? "Habit name" : modal.kind === "routine" ? "Routine name" : modal.kind === "task" ? "Task name" : "Reminder title"}
            <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} required placeholder="What would you like to do?" />
          </label>
          {(modal.kind === "task" || modal.kind === "reminder") && (
            <label className="field-label">{modal.kind === "task" ? "Description" : "Notes"}
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={500} placeholder="Add a few details (optional)" />
            </label>
          )}
          {(modal.kind === "task" || modal.kind === "reminder") && (
            <div className="form-grid">
              <label className="field-label">Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
              <label className="field-label">Time<input type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>
            </div>
          )}
          {modal.kind === "alarm" && <label className="field-label">Time<input type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>}
          {modal.kind === "task" && <>
            <div className="form-grid">
              <label className="field-label">Priority
                <select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])}>
                  {(["none", "low", "medium", "high", "critical"] as const).map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
                </select>
              </label>
              <label className="field-label">Duration (min)<input type="number" min={5} max={720} step={5} value={duration} onChange={(event) => setDuration(Number(event.target.value))} /></label>
            </div>
            <div className="form-grid">
              <label className="field-label">Category
                <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                  <option value="">No category</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="field-label">Project
                <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                  <option value="">No project</option>{data.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            </div>
            <label className="check-field"><input type="checkbox" checked={reminderEnabled} onChange={(event) => setReminderEnabled(event.target.checked)} /><span>Notify me 15 minutes before</span></label>
          </>}
          {modal.kind === "habit" && <div className="form-grid">
            <label className="field-label">Daily target<input type="number" min={1} max={100} value={target} onChange={(event) => setTarget(Number(event.target.value))} /></label>
            <label className="field-label">Unit<input value={unit} onChange={(event) => setUnit(event.target.value)} maxLength={24} /></label>
          </div>}
          {modal.kind === "routine" && <label className="field-label">Steps <span className="field-help">One step per line</span>
            <textarea value={stepsText} onChange={(event) => setStepsText(event.target.value)} rows={4} maxLength={800} placeholder={"Plan the day\nReview priorities\nStart focused work"} />
          </label>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="button button-quiet" onClick={close}>Cancel</button>
            <button type="submit" className="button button-primary">{editing ? "Save changes" : "Create"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
