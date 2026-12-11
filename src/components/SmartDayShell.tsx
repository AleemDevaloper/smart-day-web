import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import InstallButton from "./InstallButton";
import GuidedFeatureTour from "./GuidedFeatureTour";
import { SmartIcon, type SmartIconName } from "./SmartIcon";
import { registerServiceWorker, showSystemNotification } from "../lib/notify";
import { getCloudSession, syncWebPushSchedule } from "../lib/cloudApi";
import { smartDayAlarmSound } from "../lib/sound";
import { buildWebPushSchedule } from "../lib/webPush";
import {
  type Alarm,
  type Habit,
  type Reminder,
  type Routine,
  type Task,
} from "../lib/smartday";
import { dateKey, displayTime, makeId } from "../lib/smartdayUtils";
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
  { to: "/messages", label: "People & chat", icon: "message" },
  { to: "/assistant", label: "Smart assistant", icon: "sparkles" },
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
  "/messages": "People & chat",
  "/assistant": "Smart assistant",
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
  return currentMinute >= targetMinute && currentMinute <= targetMinute + 2;
}

type DueAlert = { id: string; title: string; body: string; rings?: boolean; notificationTag?: string };

export default function SmartDayShell() {
  const { data, setData, storageError, storageMode, storageStatus } = useSmartDay();
  const location = useLocation();
  const navigate = useNavigate();
  const account = getCloudSession()?.user;
  const [modal, setModal] = useState<ModalState>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [ringing, setRinging] = useState<DueAlert | null>(null);
  const ringingRef = useRef<DueAlert | null>(null);
  const ringQueue = useRef<DueAlert[]>([]);
  const lastPushSync = useRef("");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [now, setNow] = useState(() => new Date());
  const settings = data.settings;
  const dark = settings.theme === "dark" || (settings.theme === "system" && systemDark);
  const title = pageTitles[location.pathname] ?? "Smart Day";
  const displayName = settings.userProfile?.name || account?.name || "";
  const firstName = displayName.trim().split(/\s+/)[0] ?? "";
  const selectedTab = location.pathname === "/" ? "home" : location.pathname === "/calendar" ? "calendar" : location.pathname === "/stats" ? "stats" : location.pathname === "/settings" || location.pathname === "/categories" ? "settings" : "";

  useEffect(() => {
    if (import.meta.env.PROD) void registerServiceWorker();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => () => smartDayAlarmSound.stop(), []);

  useEffect(() => {
    const poll = () => {
      const today = dateKey();
      const due: DueAlert[] = [];
      for (const task of data.tasks) {
        if (!settings.taskAlarmsEnabled || task.isCompleted || !task.reminderEnabled || task.scheduledDate !== today) continue;
        if (scheduledNow(task.startTime, 15)) due.push({ id: `task:${task.id}:pre:${today}`, title: task.title, body: "Your task starts in 15 minutes." });
        if (scheduledNow(task.startTime)) due.push({ id: `task:${task.id}:start:${today}`, title: task.title, body: "It is time to start your task.", rings: true });
      }
      for (const reminder of data.reminders) {
        if (!settings.reminderAlarmsEnabled || reminder.isCompleted || reminder.scheduledDate !== today || !scheduledNow(reminder.time)) continue;
        due.push({ id: `reminder:${reminder.id}:${today}`, title: reminder.title, body: reminder.notes || "Your reminder is due." });
      }
      for (const alarm of data.alarms) {
        if (!settings.dailyAlarmsEnabled || !alarm.enabled || !scheduledNow(alarm.time)) continue;
        due.push({ id: `alarm:${alarm.id}:${today}`, notificationTag: `alarm:${alarm.id}`, title: alarm.label || "Smart Day alarm", body: `It's ${displayTime(alarm.time, settings.timeFormat)}.` });
      }
      const fresh = due.filter((item) => !data.handledAlerts.includes(item.id));
      if (!fresh.length) return;
      const systemNotificationsAllowed = settings.notificationsEnabled && "Notification" in window && Notification.permission === "granted";
      const ringingAlerts = fresh.filter((item) => item.rings);
      if (ringingAlerts.length) {
        ringQueue.current.push(...ringingAlerts);
        if (!ringingRef.current) {
          const next = ringQueue.current.shift() ?? null;
          ringingRef.current = next;
          setRinging(next);
          if (next) smartDayAlarmSound.start({
            tone: settings.alarmSound,
            soundEnabled: settings.alarmSoundEnabled,
            vibrationEnabled: settings.alarmVibrationEnabled,
          });
        }
      }
      if (systemNotificationsAllowed) {
        for (const item of fresh) void showSystemNotification(item, { vibrationEnabled: settings.alarmVibrationEnabled, tag: item.notificationTag });
      }
      const inAppAlert = fresh.find((item) => !item.rings);
      if (!systemNotificationsAllowed && inAppAlert) {
        setNotice(fresh.filter((item) => !item.rings).length === 1 ? `${inAppAlert.title}: ${inAppAlert.body}` : `${fresh.filter((item) => !item.rings).length} reminders are due.`);
      }
      setData((current) => ({ ...current, handledAlerts: [...current.handledAlerts, ...fresh.map((item) => item.id)].slice(-500) }));
    };
    poll();
    const timer = window.setInterval(poll, 15_000);
    return () => window.clearInterval(timer);
  }, [
    data,
    setData,
    settings.notificationsEnabled,
    settings.taskAlarmsEnabled,
    settings.reminderAlarmsEnabled,
    settings.dailyAlarmsEnabled,
    settings.alarmSound,
    settings.alarmSoundEnabled,
    settings.alarmVibrationEnabled,
    settings.timeFormat,
  ]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (
      !settings.notificationsEnabled ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      !("serviceWorker" in navigator)
    ) return;

    let active = true;
    const sync = async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) return;
      const schedule = buildWebPushSchedule(data);
      const signature = `${subscription.endpoint}:${JSON.stringify(schedule)}`;
      if (lastPushSync.current === signature) return;

      const deviceToken = localStorage.getItem("smartday-web-push-device");
      if (!deviceToken) return;
      const value = subscription.toJSON();
      const p256dh = value.keys?.p256dh;
      const auth = value.keys?.auth;
      if (!value.endpoint || !p256dh || !auth) {
        throw new Error("The browser returned an incomplete push subscription.");
      }

      await syncWebPushSchedule(deviceToken, {
        endpoint: value.endpoint,
        keys: { p256dh, auth },
      }, schedule);
      if (active) lastPushSync.current = signature;
    };

    void sync().catch((reason: unknown) => {
      if (!active) return;
      console.error("Could not sync background alarm schedules.", reason);
      const detail = reason instanceof Error ? ` ${reason.message}` : "";
      setNotice(`Background alarms could not be updated.${detail}`);
    });
    return () => { active = false; };
  }, [data, settings.notificationsEnabled]);

  const actions: PageActions = useMemo(() => ({
    openCreate: (kind = "task", date) => setModal({ kind, date }),
    editTask: (id) => setModal({ kind: "task", taskId: id }),
    notify: setNotice,
  }), []);

  const themeStyle = settings.themeStyle;
  const shellStyle = { "--accent": settings.accentColor } as CSSProperties;

  const handleQuickAction = (kind: CreateKind | "focus" | "tasks" | "assistant" | "messages") => {
    setQuickOpen(false);
    if (kind === "assistant" || kind === "messages") {
      navigate(`/${kind}`);
      return;
    }
    if (kind === "focus" || kind === "tasks") {
      navigate(`/${kind}`);
      return;
    }
    setModal({ kind });
  };

  const dismissAlarm = () => {
    smartDayAlarmSound.stop();
    const next = ringQueue.current.shift() ?? null;
    ringingRef.current = next;
    setRinging(next);
    if (next) smartDayAlarmSound.start({
      tone: settings.alarmSound,
      soundEnabled: settings.alarmSoundEnabled,
      vibrationEnabled: settings.alarmVibrationEnabled,
    });
  };

  return (
    <div className={`app-shell ${dark ? "theme-dark" : "theme-light"}${settings.theme === "mixed" ? " theme-mixed" : ""} style-${themeStyle}${settings.compactMode ? " compact-mode" : ""}${settings.largeText ? " large-text" : ""}`} data-theme-preset={settings.themePreset} style={shellStyle} onPointerDownCapture={() => smartDayAlarmSound.unlock()}>
      <aside className="sidebar">
        <NavLink to="/" className="brand-lockup" aria-label="Smart Day home">
          <span className="brand-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg></span>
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
          <div className="local-note"><span className="online-dot" />{storageMode === "database" ? storageStatus === "syncing" ? "Syncing to database…" : "Saved to database" : "Stored on this device"}</div>
          <SidebarLink to="/settings" label="Settings" icon="settings" />
        </div>
      </aside>

      <div className="app-column">
        <header className={`topbar${location.pathname === "/" ? " home-topbar" : ""}`}>
          {location.pathname === "/" && <NavLink to="/" className="mobile-home-brand" aria-label="Smart Day home">
            <span className="brand-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 12.5 5 4.5L20 6.5" /></svg></span>
            <span><strong>Smart Day</strong><small>Plan · Focus · Achieve</small></span>
          </NavLink>}
          <div className="topbar-title">
            <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
            <h1>{location.pathname === "/" ? `${now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : now.getHours() < 21 ? "Good evening" : "Good night"}${firstName ? `, ${firstName}` : ""}` : title}</h1>
          </div>
          <div className="topbar-actions">
            <button type="button" className="icon-button top-search" aria-label="Search tasks" onClick={() => navigate("/tasks")}>
              <SmartIcon name="search" />
            </button>
            <button type="button" className={`icon-button top-chat${location.pathname === "/messages" ? " active" : ""}`} aria-label="Open people and chats" title="People & chat" onClick={() => navigate("/messages")}>
              <SmartIcon name="message" />
            </button>
            <InstallButton />
            <button type="button" className="profile-chip" onClick={() => navigate("/settings")} aria-label="Open profile and settings">
              <span className="avatar">{(displayName.trim()[0] || "S").toUpperCase()}</span>
              <span className="profile-name">{displayName || "Profile"}</span>
            </button>
          </div>
        </header>

        {storageError && <div className="storage-warning" role="alert">{storageError}</div>}
        <main className="page-scroll"><div className="page-content"><Outlet context={actions} /></div></main>
      </div>

      {location.pathname !== "/assistant" && (
        <button type="button" className={`assistant-fab${location.pathname === "/settings" ? " assistant-fab-settings" : ""}`} onClick={() => navigate("/assistant")} aria-label="Open AI assistant" title="Open AI assistant">
          <SmartIcon name="sparkles" size={21} />
        </button>
      )}

      <nav className="mobile-tabs" aria-label="Main navigation">
        <MobileLink to="/" label="Today" icon="home" active={selectedTab === "home"} />
        <MobileLink to="/calendar" label="Calendar" icon="calendar" active={selectedTab === "calendar"} />
        <button type="button" className={`mobile-tab mobile-add ${quickOpen ? "active" : ""}`} onClick={() => setQuickOpen((open) => !open)} aria-label="Quick actions" aria-expanded={quickOpen} aria-controls="mobile-quick-actions">
          <SmartIcon name={quickOpen ? "close" : "plus"} size={24} />
        </button>
        <MobileLink to="/stats" label="Insights" icon="stats" active={selectedTab === "stats"} />
        <MobileLink to="/settings" label="Profile" icon="user" active={selectedTab === "settings"} />
      </nav>

      {quickOpen && (
        <div className="quick-layer" role="presentation" onClick={() => setQuickOpen(false)}>
          <div id="mobile-quick-actions" className="quick-sheet" role="dialog" aria-modal="true" aria-label="Quick actions" onClick={(event) => event.stopPropagation()}>
            <div className="quick-handle" />
            <div className="quick-heading"><h2>Quick actions</h2><p>Add something or open a shortcut.</p></div>
            <div className="quick-grid">
              <QuickAction icon="tasks" label="New task" onClick={() => handleQuickAction("task")} />
              <QuickAction icon="reminder" label="Reminder" onClick={() => handleQuickAction("reminder")} />
              <QuickAction icon="alarm" label="Alarm" onClick={() => handleQuickAction("alarm")} />
              <QuickAction icon="habit" label="Habit" onClick={() => handleQuickAction("habit")} />
              <QuickAction icon="routine" label="Routine" onClick={() => handleQuickAction("routine")} />
              <QuickAction icon="focus" label="Focus session" onClick={() => handleQuickAction("focus")} />
              <QuickAction icon="message" label="People & chat" onClick={() => handleQuickAction("messages")} />
              <QuickAction icon="sparkles" label="AI assistant" onClick={() => handleQuickAction("assistant")} />
            </div>
          </div>
        </div>
      )}

      {modal && <QuickCreateModal modal={modal} close={() => setModal(null)} />}
      <GuidedFeatureTour />
      {notice && <div className="toast" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}><SmartIcon name="close" size={16} /></button></div>}
      {ringing && <div className="modal-backdrop alarm-backdrop"><section className="dialog-card alarm-dialog" role="dialog" aria-modal="true" aria-labelledby="alarm-title"><span className="alarm-dialog-icon"><SmartIcon name="alarm" size={25} /></span><p className="eyebrow">SMART DAY ALARM</p><h2 id="alarm-title">{ringing.title}</h2><p>{ringing.body}</p><button type="button" className="button button-primary" onClick={dismissAlarm}>Dismiss alarm</button></section></div>}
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
  const [reminderEnabled, setReminderEnabled] = useState(editing?.reminderEnabled ?? true);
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
            <label className="check-field"><input type="checkbox" checked={reminderEnabled} onChange={(event) => setReminderEnabled(event.target.checked)} /><span>Alarm me 15 minutes before and at start</span></label>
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
