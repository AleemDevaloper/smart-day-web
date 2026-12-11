import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import InstallButton from "../components/InstallButton";
import ProfileAvatar from "../components/ProfileAvatar";
import { SmartIcon } from "../components/SmartIcon";
import {
  type AppData,
  type Category,
  type FocusSession,
  type Priority,
  type Project,
  type Task,
} from "../lib/smartday";
import { dateKey, displayTime, greetingForHour, habitStreak, makeId, normalizeSettings } from "../lib/smartdayUtils";
import { smartDayAlarmSound } from "../lib/sound";
import {
  deleteCloudData,
  getCloudSession,
  loadMyPublicProfile,
  profileAvatarPresets,
  revokeCloudSession,
  saveMyPublicProfile,
  uploadMyProfileAvatar,
  type ProfileAvatarPreset,
  type PublicProfile,
} from "../lib/cloudApi";
import { disableWebPush, enableWebPush, refreshExistingWebPush } from "../lib/webPush";
import type { CloudConflictChoice, StorageMode } from "../lib/smartdayContext";
import { useSmartDay } from "../lib/useSmartDay";
import { themePresets } from "../lib/themePresets";
import type { PageActions } from "../components/SmartDayShell";

const priorityColors: Record<Priority, string> = {
  none: "var(--text-muted)",
  low: "#4D9FFF",
  medium: "#FFD54D",
  high: "#FF9F4D",
  critical: "#FF5D5D",
};

function useActions() {
  return useOutletContext<PageActions>();
}

function PageIntro({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="page-intro">
      <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{description && <p className="page-description">{description}</p>}</div>
      {action}
    </div>
  );
}

function Card({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <section className={`surface-card ${className}`} style={style}>{children}</section>;
}

async function encodeDashboardImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }
  if (file.size > 12_000_000) throw new Error("Choose an image smaller than 12 MB.");

  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    const scale = Math.min(1, 1800 / image.width, 1200 / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not process the selected image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL("image/webp", 0.78);
    if (!encoded.startsWith("data:image/webp;base64,")) {
      throw new Error("This browser cannot encode a WebP image. Try another browser.");
    }
    if (encoded.length > 700_000) throw new Error("That image is too large after compression. Choose a smaller image.");
    return encoded;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

function StatCard({ label, value, detail, icon, tone = "green" }: { label: string; value: string | number; detail: string; icon: "tasks" | "focus" | "habit" | "stats"; tone?: string }) {
  return (
    <Card className={`metric-card tone-${tone}`}>
      <div className="metric-top"><span className="metric-icon"><SmartIcon name={icon} /></span><span className="metric-label">{label}</span></div>
      <strong className="metric-value">{value}</strong><span className="metric-detail">{detail}</span>
    </Card>
  );
}

function ProgressRing({ value, label, sublabel }: { value: number; label: string; sublabel: string }) {
  const progress = Math.min(1, Math.max(0, value));
  return <div className="progress-ring" style={{ background: `conic-gradient(var(--accent) ${progress * 360}deg, var(--track) 0deg)` }}><div className="progress-ring-inner"><strong>{label}</strong><span>{sublabel}</span></div></div>;
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder}m`;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

function TaskRow({ task, index, onEdit }: { task: Task; index?: number; onEdit: (id: string) => void }) {
  const { data, setData } = useSmartDay();
  const category = data.categories.find((item) => item.id === task.categoryId);
  const project = data.projects.find((item) => item.id === task.projectId);
  const toggle = () => setData((current) => ({
    ...current,
    tasks: current.tasks.map((item) => item.id === task.id ? { ...item, isCompleted: !item.isCompleted, completedAt: item.isCompleted ? null : new Date().toISOString() } : item),
  }));
  const remove = () => {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    setData((current) => ({ ...current, tasks: current.tasks.filter((item) => item.id !== task.id) }));
  };
  return (
    <article className={`task-row${task.isCompleted ? " is-done" : ""}`}>
      <button type="button" className={`task-check${task.isCompleted ? " checked" : ""}`} onClick={toggle} aria-label={task.isCompleted ? "Mark task incomplete" : "Complete task"}>
        {task.isCompleted && <SmartIcon name="check" size={15} />}
      </button>
      {index !== undefined && <span className="task-index">{String(index + 1).padStart(2, "0")}</span>}
      <span className="priority-mark" style={{ color: priorityColors[task.priority] }} aria-label={`${task.priority} priority`} />
      <button type="button" className="task-main" onClick={() => onEdit(task.id)}>
        <strong>{task.title}</strong>
        <span className="task-meta">
          {task.startTime && <span><SmartIcon name="clock" size={13} />{displayTime(task.startTime, data.settings.timeFormat)}</span>}
          {category && <span className="meta-tag"><i style={{ backgroundColor: category.color }} />{category.name}</span>}
          {project && <span className="meta-tag"><SmartIcon name="folder" size={12} />{project.name}</span>}
          {task.reminderEnabled && <SmartIcon name="bell" size={13} />}
        </span>
      </button>
      <button type="button" className="icon-button row-action" aria-label="Edit task" onClick={() => onEdit(task.id)}><SmartIcon name="edit" size={17} /></button>
      <button type="button" className="icon-button row-action destructive" aria-label="Delete task" onClick={remove}><SmartIcon name="trash" size={17} /></button>
    </article>
  );
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-symbol"><SmartIcon name="sparkles" size={25} /></span><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function TaskList({ tasks, onEdit, emptyTitle = "Nothing scheduled yet" }: { tasks: Task[]; onEdit: (id: string) => void; emptyTitle?: string }) {
  return tasks.length ? <div className="task-list">{tasks.map((task, index) => <TaskRow key={task.id} task={task} index={index} onEdit={onEdit} />)}</div> : <EmptyState title={emptyTitle} text="Add a task to give your day a little direction." />;
}

function completeHabit(data: AppData, habitId: string): AppData {
  const today = dateKey();
  return {
    ...data,
    habits: data.habits.map((habit) => {
      if (habit.id !== habitId) return habit;
      const current = habit.logs[today] ?? 0;
      const value = current >= habit.targetPerDay ? 0 : habit.targetPerDay;
      const logs = { ...habit.logs };
      if (value) logs[today] = value;
      else delete logs[today];
      return { ...habit, logs, currentStreak: habitStreak(logs, habit.targetPerDay), bestStreak: Math.max(habit.bestStreak, habitStreak(logs, habit.targetPerDay)) };
    }),
  };
}

export function HomePage() {
  const { data, setData } = useSmartDay();
  const actions = useActions();
  const [now, setNow] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => dateKey());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = dateKey(now);
  const selectedIsToday = selectedDay === today;
  const selectedDate = new Date(`${selectedDay}T12:00:00`);
  const selectedDateLabel = selectedIsToday ? "Today" : selectedDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const weekOffset = (now.getDay() + 6) % 7;
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() - weekOffset + index);
    const key = dateKey(day);
    return {
      key,
      day: day.getDate(),
      label: day.toLocaleDateString(undefined, { weekday: "short" }),
      count: data.tasks.filter((task) => task.scheduledDate === key).length,
    };
  });
  const selectedTasks = data.tasks.filter((task) => task.scheduledDate === selectedDay).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const completed = selectedTasks.filter((task) => task.isCompleted).length;
  const open = selectedTasks.filter((task) => !task.isCompleted);
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const timeFormat = data.settings.timeFormat;
  const focusMinutes = data.focusSessions.filter((session) => dateKey(new Date(session.startedAt)) === selectedDay).reduce((sum, session) => sum + session.focusedMinutes, 0);
  const maxStreak = Math.max(0, ...data.habits.map((habit) => habitStreak(habit.logs, habit.targetPerDay)));
  const [startHour, startMinute] = data.settings.dayStart.split(":").map(Number);
  const [endHour, endMinute] = data.settings.dayEnd.split(":").map(Number);
  const startOfDay = startHour * 60 + startMinute;
  const endOfDay = endHour * 60 + endMinute;
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const overnightDay = endOfDay <= startOfDay;
  const dayDuration = overnightDay ? 1440 - startOfDay + endOfDay : endOfDay - startOfDay;
  let elapsedDayMinutes = 0;
  if (selectedDay < today) elapsedDayMinutes = dayDuration;
  else if (selectedDay === today) {
    if (!overnightDay) elapsedDayMinutes = Math.min(dayDuration, Math.max(0, currentMinute - startOfDay));
    else if (currentMinute >= startOfDay) elapsedDayMinutes = currentMinute - startOfDay;
    else if (currentMinute < endOfDay) elapsedDayMinutes = 1440 - startOfDay + currentMinute;
    else elapsedDayMinutes = dayDuration;
  }
  const dayProgress = dayDuration ? elapsedDayMinutes / dayDuration : 0;
  const withinDay = overnightDay
    ? currentMinute >= startOfDay || currentMinute < endOfDay
    : currentMinute >= startOfDay && currentMinute < endOfDay;
  const taskProgress = selectedTasks.length ? completed / selectedTasks.length : 0;
  const minutesLeft = selectedIsToday && withinDay ? (endOfDay - currentMinute + 1440) % 1440 : 0;
  const timeLeftLabel = `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`;
  const dayTimeDescription = selectedIsToday
    ? withinDay
      ? `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m remaining`
      : dayProgress === 1
        ? "Your day is complete"
        : `Day starts at ${displayTime(data.settings.dayStart, timeFormat)}`
    : selectedDateLabel;
  const xp = data.tasks.filter((task) => task.isCompleted).length * 10 +
    data.habits.reduce((sum, habit) => sum + Object.keys(habit.logs).length * 5, 0) +
    data.routines.reduce((sum, routine) => sum + routine.completedDates.length * 15, 0) +
    data.focusSessions.reduce((sum, session) => sum + session.focusedMinutes, 0);
  const level = Math.floor(xp / 100) + 1;
  const levelProgress = (xp % 100) / 100;
  const nextTask = open.find((task) => !selectedIsToday || task.startTime >= currentTime);
  const firstName = data.settings.userProfile?.name.trim().split(/\s+/)[0];
  const selectedReminders = data.reminders.filter((reminder) => reminder.scheduledDate === selectedDay && !reminder.isCompleted);
  const timelineEvents = [
    ...selectedTasks.map((task) => ({
      id: `task-${task.id}`,
      taskId: task.id,
      time: task.startTime,
      title: task.title,
      kind: "task" as const,
      detail: formatDuration(task.durationMinutes),
      completed: task.isCompleted,
    })),
    ...selectedReminders.map((reminder) => ({
      id: `reminder-${reminder.id}`,
      time: reminder.time,
      title: reminder.title,
      kind: "reminder" as const,
      detail: "Reminder",
    })),
    ...data.alarms.filter((alarm) => alarm.enabled).map((alarm) => ({
      id: `alarm-${alarm.id}`,
      time: alarm.time,
      title: alarm.label,
      kind: "alarm" as const,
      detail: "Repeats daily",
    })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const scheduledMinutes = selectedTasks.reduce((sum, task) => (
    Number.isFinite(task.durationMinutes) && task.durationMinutes > 0
      ? sum + Math.trunc(task.durationMinutes)
      : sum
  ), 0);
  const capacityRatio = dayDuration ? scheduledMinutes / dayDuration : 0;
  const capacityPercent = Math.round(capacityRatio * 100);

  return (
    <div className="home-page">
      <section className="home-welcome">
        <div><p className="eyebrow">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p><h2>{greetingForHour(now.getHours())}{data.settings.userProfile?.name ? <>, <span className="welcome-name">{data.settings.userProfile.name.split(/\s+/)[0]}</span></> : ""}</h2><p className="page-description">A little progress adds up. Let’s make today count.</p></div>
        <Link className="clock-pill" to="/focus"><SmartIcon name="clock" size={16} />{displayTime(currentTime, timeFormat)}</Link>
      </section>

      <section className="status-card" aria-label="Daily status">
        <div className="status-cell"><SmartIcon name="tasks" /><strong>{open.length}</strong><span>open</span></div>
        <span className="status-divider" />
        <div className="status-cell success"><SmartIcon name="check" /><strong>{completed}</strong><span>done</span></div>
        <span className="status-divider" />
        <div className="status-cell warning"><SmartIcon name="habit" /><strong>{maxStreak}</strong><span>streak</span></div>
        <span className="status-divider" />
        <div className="status-cell info"><SmartIcon name="focus" /><strong>{focusMinutes}m</strong><span>focus</span></div>
      </section>

      <section className="home-week-strip" aria-label="Select a day this week">
        <div className="home-week-heading"><span className="eyebrow">{selectedIsToday ? "THIS WEEK" : selectedDateLabel}</span>{!selectedIsToday && <button type="button" onClick={() => setSelectedDay(today)}>Back to today</button>}</div>
        <div className="home-week-days">
          {weekDays.map((day) => (
            <button type="button" key={day.key} className={`home-week-day${selectedDay === day.key ? " selected" : ""}`} aria-pressed={selectedDay === day.key} aria-label={`${day.label}, ${day.day}: ${day.count} tasks`} onClick={() => setSelectedDay(day.key)}>
              <span>{day.label}</span><strong>{day.day}</strong><i className={day.count ? "has-tasks" : ""} />
            </button>
          ))}
        </div>
      </section>

      <div className="home-grid">
        <Card className="day-progress-card">
          <div className="progress-card-head">
            <div>
              <p className="eyebrow accent-text">{Math.round(dayProgress * 100)}% OF DAY</p>
              <strong className="digital-time">{displayTime(currentTime, timeFormat)}</strong>
              <span className="day-remaining">{dayTimeDescription}</span>
            </div>
            <ProgressRing value={dayProgress} label={`${Math.round(dayProgress * 100)}%`} sublabel={selectedIsToday ? "today" : "day"} />
          </div>
          <div className="task-progress">
            <div className="progress-label"><span>Tasks completed</span><strong>{completed}/{selectedTasks.length}</strong></div>
            <div className="progress-track"><span style={{ width: `${taskProgress * 100}%` }} /></div>
          </div>
          <div className="progress-foot"><span><strong>{completed}</strong> completed</span><span><strong>{open.length}</strong> remaining</span><span><strong>{displayTime(data.settings.dayEnd, timeFormat)}</strong> day ends</span></div>
        </Card>

        <Card className="level-card">
          <div className="level-top">
            <span className="level-badge">{level}</span>
            <div className="level-copy"><strong>{firstName ? `${firstName}, your level` : "Your level"}</strong><span>Level {level} · {xp} XP</span></div>
            <span className="trophy-mark"><SmartIcon name="sparkles" size={19} /></span>
          </div>
          <div className="progress-track level-track"><span style={{ width: `${levelProgress * 100}%` }} /></div>
          <div className="progress-foot"><span>{xp % 100} / 100 XP</span><span>{Math.floor(levelProgress * 100)}% to level {level + 1}</span></div>
        </Card>

        <Card className="next-task-card">
          <div className="section-title">
            <div><p className="eyebrow">UP NEXT</p><h3>{nextTask?.title ?? "Make space for focus"}</h3></div>
            <span className="icon-tile blue"><SmartIcon name={nextTask ? "tasks" : "clock"} size={19} /></span>
          </div>
          {nextTask
            ? <button type="button" className="next-task-content" onClick={() => actions.editTask(nextTask.id)}><span>{displayTime(nextTask.startTime, timeFormat)} · Open task details</span></button>
            : <p className="next-task-empty">No upcoming timed tasks. Enjoy a little breathing room.</p>}
          <button type="button" className="text-button" onClick={() => actions.openCreate("task", selectedDay)}><SmartIcon name="plus" size={15} />Plan a task</button>
        </Card>
      </div>

      <div className="home-highlights">
        <Card
          className={`daily-progress-card${data.settings.dashboardBackground ? " has-dashboard-background" : ""}`}
          style={data.settings.dashboardBackground ? {
            backgroundImage: `linear-gradient(112deg, rgba(10, 16, 25, .92), rgba(13, 20, 32, .7)), url("${data.settings.dashboardBackground}")`,
          } : undefined}
        >
          <div className="daily-progress-content">
            <ProgressRing value={taskProgress} label={`${Math.round(taskProgress * 100)}%`} sublabel={selectedIsToday ? "today" : "done"} />
            <div className="daily-progress-copy"><span className="eyebrow accent-text">TASK COMPLETION</span><strong>{completed} of {selectedTasks.length}</strong><span>Tasks completed</span></div>
            <SmartIcon className="daily-progress-icon" name="stats" size={22} />
          </div>
          <div className="progress-track"><span style={{ width: `${taskProgress * 100}%` }} /></div>
        </Card>

        <Card className="streak-card">
          <div className="streak-card-main"><span className="streak-flame" aria-hidden="true">🔥</span><strong>{maxStreak} Days</strong><span>Current Streak</span></div>
          <div className="streak-level"><span>Level {level} · {xp} XP</span><div className="progress-track"><span style={{ width: `${levelProgress * 100}%` }} /></div></div>
        </Card>
      </div>

      <div className="home-stat-grid" aria-label="Daily statistics">
        <Card className="home-stat-card"><SmartIcon name="tasks" /><strong>{selectedTasks.length}</strong><span>Total Tasks</span></Card>
        <Card className="home-stat-card completed"><SmartIcon name="check" /><strong>{completed}</strong><span>Completed</span></Card>
        <Card className="home-stat-card time-left"><SmartIcon name="clock" /><strong>{selectedIsToday ? timeLeftLabel : `${open.length}`}</strong><span>{selectedIsToday ? "Time Left" : "Remaining"}</span></Card>
        <Card className="home-stat-card focus-time"><SmartIcon name="focus" /><strong>{focusMinutes}m</strong><span>Focus Time</span></Card>
      </div>

      <Card className="focus-session-card">
        <div className="focus-session-art"><img src="/themes/hero-study-lamp.jpg" alt="" /></div>
        <div className="focus-session-copy">
          <span className="eyebrow">FOCUS SESSION</span>
          <h3>Stay distraction-free</h3>
          <p>Make space for what matters.</p>
          <span className="focus-session-duration"><SmartIcon name="clock" size={15} />{data.settings.focusDurationMinutes} min</span>
        </div>
        <Link className="button button-primary focus-session-start" to="/focus"><SmartIcon name="play" size={16} />Start Focus</Link>
      </Card>

      <Card className="dashboard-agenda">
        <div className="dashboard-agenda-heading">
          <div><p className="eyebrow">YOUR DAY, IN ORDER</p><h3>{selectedIsToday ? "Schedule & capacity" : `${selectedDateLabel} schedule`}</h3></div>
          <Link className="text-link" to="/calendar">Calendar <SmartIcon name="chevron-right" size={15} /></Link>
        </div>
        <div className="capacity-summary">
          <div className="capacity-label">
            <span>Planned task time</span>
            <strong>{formatDuration(scheduledMinutes)} <span>of {formatDuration(dayDuration)}</span></strong>
          </div>
          <div className={`capacity-track${capacityRatio > 1 ? " overbooked" : ""}`} role="progressbar" aria-label="Scheduled task capacity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, capacityPercent)} aria-valuetext={`${formatDuration(scheduledMinutes)} planned in a ${formatDuration(dayDuration)} day`}>
            <span style={{ width: `${Math.min(100, capacityPercent)}%` }} />
          </div>
          <span className={`capacity-note${capacityRatio > 1 ? " overbooked" : ""}`}>
            {capacityRatio > 1 ? `${formatDuration(scheduledMinutes - dayDuration)} over your day capacity` : `${Math.max(0, 100 - capacityPercent)}% of your day remains unplanned`}
          </span>
        </div>
        {timelineEvents.length ? (
          <div className="dashboard-timeline">
            {timelineEvents.slice(0, 6).map((event) => (
              <div className={`timeline-event${event.kind === "task" && event.completed ? " completed" : ""}`} key={event.id}>
                <time>{displayTime(event.time, timeFormat)}</time>
                <span className={`timeline-marker ${event.kind}`}><SmartIcon name={event.kind === "task" ? "tasks" : event.kind} size={14} /></span>
                <div className="timeline-event-copy">
                  {event.kind === "task"
                    ? <button type="button" onClick={() => actions.editTask(event.taskId)}>{event.title}</button>
                    : <Link to={event.kind === "reminder" ? "/reminders" : "/alarms"}>{event.title}</Link>}
                  <span>{event.detail}</span>
                </div>
              </div>
            ))}
            {timelineEvents.length > 6 && <Link className="timeline-more" to="/calendar">+ {timelineEvents.length - 6} more scheduled items</Link>}
          </div>
        ) : (
          <div className="timeline-empty"><span>No tasks, reminders, or alarms are scheduled for this day.</span><button type="button" className="text-button" onClick={() => actions.openCreate("task", selectedDay)}><SmartIcon name="plus" size={15} />Add a task</button></div>
        )}
      </Card>

      <section className="section-block">
        <div className="section-heading"><div><p className="eyebrow">STAY ON TRACK</p><h3>{selectedIsToday ? "Today’s tasks" : `${selectedDateLabel} tasks`} <span className="count-badge">{selectedTasks.length}</span></h3></div><Link className="text-link" to="/tasks">View all <SmartIcon name="chevron-right" size={15} /></Link></div>
        <Card className="task-card-list">
          {selectedTasks.length ? selectedTasks.slice(0, 5).map((task, index) => <TaskRow key={task.id} task={task} index={index} onEdit={actions.editTask} />) : <EmptyState title="You’re all caught up" text="Add a task to give your day a little direction." action={<button type="button" className="button button-secondary" onClick={() => actions.openCreate("task")}>Add your first task</button>} />}
        </Card>
      </section>

      <section className="section-block">
        <div className="section-heading"><div><p className="eyebrow">SMALL STEPS, BIG WINS</p><h3>Daily habits</h3></div><Link className="text-link" to="/habits">Manage habits <SmartIcon name="chevron-right" size={15} /></Link></div>
        {data.habits.length ? <div className="habit-grid">{data.habits.slice(0, 4).map((habit) => {
          const value = habit.logs[today] ?? 0;
          const done = value >= habit.targetPerDay;
          return <button key={habit.id} type="button" className={`habit-card${done ? " completed" : ""}`} onClick={() => setData((current) => completeHabit(current, habit.id))}><span className="habit-icon" style={{ color: habit.color }}><SmartIcon name="habit" /></span><span className="habit-name">{habit.name}</span><span className="habit-progress">{done ? "Done for today" : `${value}/${habit.targetPerDay} ${habit.unit}`}</span><span className={`habit-toggle${done ? " checked" : ""}`}>{done && <SmartIcon name="check" size={14} />}</span></button>;
        })}</div> : <Card><EmptyState title="Build a daily rhythm" text="Start with a habit you can keep coming back to." action={<button type="button" className="button button-secondary" onClick={() => actions.openCreate("habit")}>Create a habit</button>} /></Card>}
      </section>

      {data.routines.length > 0 && <section className="section-block">
        <div className="section-heading"><div><p className="eyebrow">REPEAT WHAT WORKS</p><h3>Routines</h3></div><Link className="text-link" to="/routines">View all <SmartIcon name="chevron-right" size={15} /></Link></div>
        <div className="routine-strip">{data.routines.slice(0, 4).map((routine) => <Link className="routine-chip" key={routine.id} to="/routines"><span style={{ backgroundColor: `${routine.color}20`, color: routine.color }}><SmartIcon name="routine" size={16} /></span>{routine.name}</Link>)}</div>
      </section>}
    </div>
  );
}

export function TasksPage() {
  const { data } = useSmartDay();
  const actions = useActions();
  const [filter, setFilter] = useState<"today" | "all" | "upcoming" | "completed">("today");
  const [query, setQuery] = useState("");
  const today = dateKey();
  const tasks = useMemo(() => data.tasks.filter((task) => {
    if (filter === "today" && task.scheduledDate !== today) return false;
    if (filter === "upcoming" && (!task.scheduledDate || task.scheduledDate <= today || task.isCompleted)) return false;
    if (filter === "completed" && !task.isCompleted) return false;
    const normalized = query.trim().toLowerCase();
    return !normalized || task.title.toLowerCase().includes(normalized) || task.description.toLowerCase().includes(normalized);
  }).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.startTime.localeCompare(b.startTime)), [data.tasks, filter, query, today]);
  return (
    <>
      <PageIntro eyebrow="PLAN WITH INTENTION" title="Your tasks" description="Keep the important things visible and make progress one step at a time." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("task")}><SmartIcon name="plus" />New task</button>} />
      <div className="toolbar-row">
        <div className="segmented-control">
          {(["today", "all", "upcoming", "completed"] as const).map((item) => <button type="button" key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
        </div>
        <label className="search-field"><SmartIcon name="search" size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" /></label>
      </div>
      <Card className="task-card-list"><TaskList tasks={tasks} onEdit={actions.editTask} emptyTitle={query ? "No matching tasks" : "Nothing here yet"} /></Card>
    </>
  );
}

export function CalendarPage() {
  const { data } = useSmartDay();
  const actions = useActions();
  const [view, setView] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState(dateKey());
  const year = view.getFullYear();
  const month = view.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= dayCount; day += 1) cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const counts = data.tasks.reduce<Record<string, number>>((acc, task) => {
    if (task.scheduledDate) acc[task.scheduledDate] = (acc[task.scheduledDate] ?? 0) + 1;
    return acc;
  }, {});
  for (const reminder of data.reminders) {
    if (reminder.scheduledDate) counts[reminder.scheduledDate] = (counts[reminder.scheduledDate] ?? 0) + 1;
  }
  for (const routine of data.routines) {
    for (const day of routine.completedDates) counts[day] = (counts[day] ?? 0) + 1;
  }
  for (const habit of data.habits) {
    for (const [day, value] of Object.entries(habit.logs)) {
      if (value > 0) counts[day] = (counts[day] ?? 0) + 1;
    }
  }
  const tasks = data.tasks.filter((task) => task.scheduledDate === selected).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const reminders = data.reminders.filter((reminder) => reminder.scheduledDate === selected && !reminder.isCompleted);
  const routines = data.routines.filter((routine) => routine.completedDates.includes(selected));
  const habits = data.habits.filter((habit) => (habit.logs[selected] ?? 0) > 0);
  const shiftMonth = (delta: number) => {
    const nextView = new Date(year, month + delta, 1);
    const selectedDay = Number(selected.slice(-2));
    const lastDay = new Date(nextView.getFullYear(), nextView.getMonth() + 1, 0).getDate();
    setView(nextView);
    setSelected(dateKey(new Date(nextView.getFullYear(), nextView.getMonth(), Math.min(selectedDay, lastDay))));
  };
  return (
    <>
      <PageIntro eyebrow="SEE THE SHAPE OF YOUR WEEK" title="Calendar" description="Choose a day to see what’s planned." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("task", selected)}><SmartIcon name="plus" />Add task</button>} />
      <div className="calendar-layout">
        <Card className="calendar-card">
          <div className="calendar-toolbar"><button type="button" className="icon-button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><SmartIcon name="chevron-left" /></button><button type="button" className="calendar-month" onClick={() => { setView(new Date()); setSelected(dateKey()); }}>{view.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</button><button type="button" className="icon-button" aria-label="Next month" onClick={() => shiftMonth(1)}><SmartIcon name="chevron-right" /></button></div>
          <div className="calendar-grid calendar-weekdays">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}</div>
          <div className="calendar-grid">{cells.map((day, index) => day ? <button key={day} type="button" className={`calendar-day${day === selected ? " selected" : ""}${day === dateKey() ? " is-today" : ""}`} onClick={() => setSelected(day)}><span>{Number(day.slice(-2))}</span>{counts[day] ? <i /> : null}</button> : <span className="calendar-empty" key={`empty-${index}`} />)}</div>
          <div className="calendar-legend"><span><i className="today-dot" />Today</span><span><i className="event-dot" />Planned</span></div>
        </Card>
        <Card className="agenda-card"><div className="section-heading"><div><p className="eyebrow">YOUR AGENDA</p><h3>{selected === dateKey() ? "Today" : new Date(`${selected}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h3></div><span className="count-badge">{tasks.length + reminders.length + routines.length + habits.length}</span></div><TaskList tasks={tasks} onEdit={actions.editTask} emptyTitle={reminders.length || routines.length || habits.length ? "No tasks" : "A clear day"} />
          {reminders.map((reminder) => <div className="agenda-event" key={reminder.id}><span className="agenda-event-dot blue" /><div><strong>{reminder.title}</strong><small>Reminder · {displayTime(reminder.time, data.settings.timeFormat)}</small></div></div>)}
          {routines.map((routine) => <div className="agenda-event" key={routine.id}><span className="agenda-event-dot accent" /><div><strong>{routine.name}</strong><small>Routine completed</small></div></div>)}
          {habits.map((habit) => <div className="agenda-event" key={habit.id}><span className="agenda-event-dot purple" /><div><strong>{habit.name}</strong><small>Habit · {habit.logs[selected]} {habit.unit}</small></div></div>)}
        </Card>
      </div>
    </>
  );
}

export function StatsPage() {
  const { data } = useSmartDay();
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - index));
    const key = dateKey(day);
    const completed = data.tasks.filter((task) => task.isCompleted && task.completedAt && dateKey(new Date(task.completedAt)) === key).length;
    return { key, label: day.toLocaleDateString(undefined, { weekday: "short" }), completed };
  });
  const completeTotal = data.tasks.filter((task) => task.isCompleted).length;
  const completionRate = data.tasks.length ? Math.round(completeTotal / data.tasks.length * 100) : 0;
  const focusMinutes = data.focusSessions.reduce((sum, session) => sum + session.focusedMinutes, 0);
  const activeHabits = data.habits.filter((habit) => habitStreak(habit.logs, habit.targetPerDay) > 0).length;
  const max = Math.max(1, ...days.map((day) => day.completed));
  return (
    <>
      <PageIntro eyebrow="YOUR PROGRESS, AT A GLANCE" title="Analytics" description="Small wins become meaningful patterns over time." />
      <div className="metric-grid">
        <StatCard label="Tasks completed" value={completeTotal} detail={`${completionRate}% of all tasks`} icon="tasks" />
        <StatCard label="Focus time" value={`${Math.floor(focusMinutes / 60)}h ${focusMinutes % 60}m`} detail={`${data.focusSessions.length} sessions`} icon="focus" tone="blue" />
        <StatCard label="Active habits" value={`${activeHabits}/${data.habits.length}`} detail="with a current streak" icon="habit" tone="purple" />
        <StatCard label="Open tasks" value={data.tasks.filter((task) => !task.isCompleted).length} detail="across your schedule" icon="stats" tone="orange" />
      </div>
      <div className="analytics-grid">
        <Card className="chart-card"><div className="section-heading"><div><p className="eyebrow">LAST 7 DAYS</p><h3>Tasks completed</h3></div><span className="chart-total">{days.reduce((sum, day) => sum + day.completed, 0)}<small> this week</small></span></div><div className="bar-chart">{days.map((day) => <div className="bar-column" key={day.key}><span className="bar-value">{day.completed || ""}</span><div className="bar-track"><i style={{ height: `${Math.max(4, day.completed / max * 100)}%` }} /></div><span className="bar-label">{day.label}</span></div>)}</div></Card>
        <Card className="score-card"><p className="eyebrow">CONSISTENCY</p><h3>Your weekly rhythm</h3><ProgressRing value={completionRate / 100} label={`${completionRate}%`} sublabel="complete" /><p className="muted">{completionRate >= 70 ? "You’re building strong momentum. Keep it up." : "Every completed task is a step forward. Keep showing up."}</p></Card>
      </div>
      <Card className="sessions-card"><div className="section-heading"><div><p className="eyebrow">RECENT SESSIONS</p><h3>Focus history</h3></div><Link to="/focus" className="text-link">Start focus <SmartIcon name="chevron-right" size={15} /></Link></div>      {data.focusSessions.length ? data.focusSessions.slice(0, 6).map((session) => <div className="session-row" key={session.id}><span className="session-dot" /><strong>{session.taskTitle || "Focus session"}</strong><span>{new Date(session.startedAt).toLocaleDateString()}</span><span>{session.focusedMinutes} min</span></div>) : <EmptyState title="No focus sessions yet" text="Try a short focus session to get started." action={<Link className="button button-secondary" to="/focus">Open Focus mode</Link>} />}</Card>
    </>
  );
}

export function FocusPage() {
  const { data, setData } = useSmartDay();
  const { notify } = useActions();
  const [running, setRunning] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(data.settings.focusDurationMinutes * 60);
  const [taskId, setTaskId] = useState("");
  const [mode, setMode] = useState<"focus" | "break">("focus");
  const durationMinutes = mode === "focus" ? data.settings.focusDurationMinutes : data.settings.focusBreakMinutes;

  useEffect(() => {
    if (!running || endsAt === null) return;
    const completeSession = () => {
      setRunning(false);
      setEndsAt(null);
      setRemaining(0);
      setData((current) => ({
        ...current,
        focusSessions: [{
          id: makeId(),
          startedAt: new Date(Date.now() - durationMinutes * 60_000).toISOString(),
          durationMinutes,
          focusedMinutes: durationMinutes,
          completed: true,
          taskId: taskId || undefined,
          taskTitle: current.tasks.find((task) => task.id === taskId)?.title,
        }, ...current.focusSessions],
      }));
      notify(mode === "focus" ? "Focus session complete. Nice work." : "Break complete. Ready to focus again?");
    };
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) completeSession();
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [running, endsAt, durationMinutes, mode, notify, setData, taskId]);

  const start = () => {
    if (!running) {
      const seconds = remaining > 0 ? remaining : durationMinutes * 60;
      setRemaining(seconds);
      setEndsAt(Date.now() + seconds * 1000);
      setRunning(true);
    }
  };
  const pause = () => {
    if (endsAt) setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    setRunning(false);
    setEndsAt(null);
  };
  const reset = () => {
    setRunning(false);
    setEndsAt(null);
    setRemaining(durationMinutes * 60);
  };
  const finishEarly = () => {
    const focused = Math.max(0, Math.floor((durationMinutes * 60 - remaining) / 60));
    if (focused > 0 && mode === "focus") {
      const session: FocusSession = { id: makeId(), startedAt: new Date(Date.now() - focused * 60_000).toISOString(), durationMinutes, focusedMinutes: focused, completed: false, taskId: taskId || undefined, taskTitle: data.tasks.find((task) => task.id === taskId)?.title };
      setData((current) => ({ ...current, focusSessions: [session, ...current.focusSessions] }));
    }
    reset();
  };
  const time = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
  return (
    <>
      <PageIntro eyebrow="ONE THING AT A TIME" title="Focus mode" description="Give one task your full attention. Your focus sessions are saved on this device." />
      <div className="focus-layout">
        <Card className="focus-card">
          <div className="focus-switch"><button type="button" className={mode === "focus" ? "selected" : ""} onClick={() => { pause(); setMode("focus"); setRemaining(data.settings.focusDurationMinutes * 60); }}>Focus</button><button type="button" className={mode === "break" ? "selected" : ""} onClick={() => { pause(); setMode("break"); setRemaining(data.settings.focusBreakMinutes * 60); }}>Break</button></div>
          <ProgressRing value={remaining / Math.max(1, durationMinutes * 60)} label={time} sublabel={mode === "focus" ? "FOCUS TIME" : "BREAK TIME"} />
          <label className="field-label focus-task-select">Linked task<select value={taskId} onChange={(event) => setTaskId(event.target.value)} disabled={running}><option value="">No specific task</option>{data.tasks.filter((task) => !task.isCompleted).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
          <div className="focus-controls">{running ? <button type="button" className="button button-primary" onClick={pause}><SmartIcon name="pause" />Pause</button> : <button type="button" className="button button-primary" onClick={start}><SmartIcon name="play" />{remaining === durationMinutes * 60 ? "Start session" : "Resume"}</button>}<button type="button" className="button button-quiet" onClick={reset}>Reset</button>{running && <button type="button" className="button button-quiet" onClick={finishEarly}>Finish early</button>}</div>
        </Card>
        <Card className="focus-tips"><span className="icon-tile green"><SmartIcon name="sparkles" /></span><h3>A calmer way to work</h3><p>Choose one task, settle into a steady pace, and take a real break when the timer ends.</p><div className="focus-stat"><strong>{data.focusSessions.filter((session) => dateKey(new Date(session.startedAt)) === dateKey()).length}</strong><span>sessions today</span></div></Card>
      </div>
    </>
  );
}

export function HabitsPage() {
  const { data, setData } = useSmartDay();
  const actions = useActions();
  const today = dateKey();
  const remove = (id: string, name: string) => {
    if (!window.confirm(`Delete the habit “${name}” and its history?`)) return;
    setData((current) => ({ ...current, habits: current.habits.filter((habit) => habit.id !== id) }));
  };
  return (
    <>
      <PageIntro eyebrow="BUILD YOUR RHYTHM" title="Habits" description="Track the small actions that make your days feel better." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("habit")}><SmartIcon name="plus" />New habit</button>} />
      {data.habits.length ? <div className="entity-grid">{data.habits.map((habit) => {
        const value = habit.logs[today] ?? 0;
        const streak = habitStreak(habit.logs, habit.targetPerDay);
        const done = value >= habit.targetPerDay;
        return <Card className="entity-card" key={habit.id}><div className="entity-card-head"><span className="icon-tile" style={{ color: habit.color, background: `${habit.color}20` }}><SmartIcon name="habit" /></span><button className="icon-button destructive" type="button" aria-label={`Delete ${habit.name}`} onClick={() => remove(habit.id, habit.name)}><SmartIcon name="trash" size={17} /></button></div><h3>{habit.name}</h3><p className="muted">Target: {habit.targetPerDay} {habit.unit} per day</p><div className="entity-stats"><span><strong>{streak}</strong> day streak</span><span><strong>{habit.bestStreak}</strong> best</span></div><div className="progress-track"><span style={{ width: `${Math.min(100, value / habit.targetPerDay * 100)}%`, background: habit.color }} /></div><button type="button" className={`button ${done ? "button-secondary" : "button-primary"} wide-button`} onClick={() => setData((current) => completeHabit(current, habit.id))}>{done ? "Completed today" : "Mark complete"}</button></Card>;
      })}</div> : <Card><EmptyState title="Start a habit" text="Choose something small and repeatable to build a streak." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("habit")}>Create a habit</button>} /></Card>}
    </>
  );
}

export function RoutinesPage() {
  const { data, setData } = useSmartDay();
  const actions = useActions();
  const today = dateKey();
  return (
    <>
      <PageIntro eyebrow="REPEAT WHAT WORKS" title="Routines" description="Turn your best sequences into a rhythm you can return to." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("routine")}><SmartIcon name="plus" />New routine</button>} />
      {data.routines.length ? <div className="entity-grid">{data.routines.map((routine) => {
        const done = routine.completedDates.includes(today);
        return <Card className="routine-card" key={routine.id}><div className="entity-card-head"><span className="icon-tile" style={{ color: routine.color, background: `${routine.color}20` }}><SmartIcon name="routine" /></span><button type="button" className="icon-button destructive" aria-label={`Delete ${routine.name}`} onClick={() => setData((current) => ({ ...current, routines: current.routines.filter((item) => item.id !== routine.id) }))}><SmartIcon name="trash" size={17} /></button></div><h3>{routine.name}</h3><p className="muted">{routine.steps.length} steps · {routine.completedDates.length} completed days</p><ol className="routine-steps">{routine.steps.map((step, index) => <li key={`${routine.id}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span>{step}</li>)}</ol><button type="button" className={`button ${done ? "button-secondary" : "button-primary"} wide-button`} onClick={() => setData((current) => ({ ...current, routines: current.routines.map((item) => item.id === routine.id ? { ...item, completedDates: done ? item.completedDates.filter((day) => day !== today) : [...item.completedDates, today] } : item) }))}>{done ? "Completed today" : "Complete routine"}</button></Card>;
      })}</div> : <Card><EmptyState title="Create your first routine" text="Add a few steps to build a morning, work, or evening flow." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("routine")}>Create a routine</button>} /></Card>}
    </>
  );
}

export function RemindersPage() {
  const { data, setData } = useSmartDay();
  const actions = useActions();
  const reminders = [...data.reminders].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.time.localeCompare(b.time));
  return (
    <>
      <PageIntro eyebrow="A LITTLE NUDGE, RIGHT ON TIME" title="Reminders" description="Keep important follow-ups close at hand." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("reminder")}><SmartIcon name="plus" />New reminder</button>} />
      <Card className="entity-list">{reminders.length ? reminders.map((reminder) => <div className={`reminder-row${reminder.isCompleted ? " is-done" : ""}`} key={reminder.id}><button type="button" className={`task-check${reminder.isCompleted ? " checked" : ""}`} aria-label={reminder.isCompleted ? "Mark reminder incomplete" : "Complete reminder"} onClick={() => setData((current) => ({ ...current, reminders: current.reminders.map((item) => item.id === reminder.id ? { ...item, isCompleted: !item.isCompleted } : item) }))}>{reminder.isCompleted && <SmartIcon name="check" size={15} />}</button><span className="icon-tile blue"><SmartIcon name="reminder" /></span><div className="entity-list-main"><strong>{reminder.title}</strong><span>{new Date(`${reminder.scheduledDate}T12:00:00`).toLocaleDateString()} · {displayTime(reminder.time, data.settings.timeFormat)}</span>{reminder.notes && <small>{reminder.notes}</small>}</div><button type="button" className="icon-button destructive" aria-label="Delete reminder" onClick={() => setData((current) => ({ ...current, reminders: current.reminders.filter((item) => item.id !== reminder.id) }))}><SmartIcon name="trash" size={17} /></button></div>) : <EmptyState title="No reminders yet" text="Add a date and time for a useful nudge." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("reminder")}>Add reminder</button>} />}</Card>
      <p className="platform-note">Browser reminders are delivered while Smart Day is open and notification permission is enabled.</p>
    </>
  );
}

export function AlarmsPage() {
  const { data, setData } = useSmartDay();
  const actions = useActions();
  return (
    <>
      <PageIntro eyebrow="WAKE UP WITH A PLAN" title="Alarms" description="Set a daily alarm and manage it from this device." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("alarm")}><SmartIcon name="plus" />New alarm</button>} />
      <Card className="alarm-list">{data.alarms.length ? data.alarms.map((alarm) => <div className={`alarm-row${alarm.enabled ? "" : " disabled"}`} key={alarm.id}><span className="icon-tile orange"><SmartIcon name="alarm" /></span><div className="alarm-copy"><strong>{displayTime(alarm.time, data.settings.timeFormat)}</strong><span>{alarm.label} · Repeats daily</span></div><label className="switch"><input type="checkbox" checked={alarm.enabled} onChange={(event) => setData((current) => ({ ...current, alarms: current.alarms.map((item) => item.id === alarm.id ? { ...item, enabled: event.target.checked } : item) }))} /><span /></label><button type="button" className="icon-button destructive" aria-label={`Delete ${alarm.label}`} onClick={() => setData((current) => ({ ...current, alarms: current.alarms.filter((item) => item.id !== alarm.id) }))}><SmartIcon name="trash" size={17} /></button></div>) : <EmptyState title="No alarms set" text="Create a daily alarm to get started." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("alarm")}>Set an alarm</button>} />}</Card>
      <p className="platform-note">Alarms can notify you while this app is open. Browser and operating-system background restrictions may prevent alarms after the app is closed.</p>
    </>
  );
}

export function CategoriesPage() {
  const { data, setData } = useSmartDay();
  const [categoryName, setCategoryName] = useState("");
  const [categoryColor, setCategoryColor] = useState("#4D9FFF");
  const [projectName, setProjectName] = useState("");
  const [message, setMessage] = useState("");
  const addCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!categoryName.trim()) return;
    if (data.categories.some((item) => item.name.toLowerCase() === categoryName.trim().toLowerCase())) {
      setMessage("A category with that name already exists.");
      return;
    }
    const category: Category = { id: makeId(), name: categoryName.trim(), color: categoryColor };
    setData((current) => ({ ...current, categories: [...current.categories, category] }));
    setCategoryName("");
    setMessage("");
  };
  const addProject = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!projectName.trim()) return;
    const project: Project = { id: makeId(), name: projectName.trim(), color: data.settings.accentColor, targetDate: "" };
    setData((current) => ({ ...current, projects: [...current.projects, project] }));
    setProjectName("");
  };
  return (
    <>
      <PageIntro eyebrow="ORGANIZE THE DETAILS" title="Categories & projects" description="Use a category for quick grouping, or a project for a bigger goal." />
      <div className="two-column-settings">
        <Card><div className="section-heading"><div><p className="eyebrow">QUICK GROUPS</p><h3>Categories</h3></div></div><form className="inline-form" onSubmit={addCategory}><input aria-label="Category name" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="New category" required /><input type="color" aria-label="Category color" value={categoryColor} onChange={(event) => setCategoryColor(event.target.value)} /><button className="button button-primary" type="submit"><SmartIcon name="plus" />Add</button></form>{message && <p className="form-error">{message}</p>}<div className="manage-list">{data.categories.map((category) => <div key={category.id} className="manage-row"><span className="category-swatch" style={{ background: category.color }} /><strong>{category.name}</strong><span>{data.tasks.filter((task) => task.categoryId === category.id).length} tasks</span><button type="button" className="icon-button destructive" aria-label={`Delete ${category.name}`} onClick={() => setData((current) => ({ ...current, categories: current.categories.filter((item) => item.id !== category.id), tasks: current.tasks.map((task) => task.categoryId === category.id ? { ...task, categoryId: "" } : task) }))}><SmartIcon name="trash" size={17} /></button></div>)}</div></Card>
        <Card><div className="section-heading"><div><p className="eyebrow">LONGER-TERM WORK</p><h3>Projects</h3></div></div><form className="inline-form" onSubmit={addProject}><input aria-label="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="New project" required /><button className="button button-primary" type="submit"><SmartIcon name="plus" />Add</button></form><div className="manage-list">{data.projects.length ? data.projects.map((project) => <div key={project.id} className="manage-row"><span className="category-swatch" style={{ background: project.color }} /><strong>{project.name}</strong><span>{data.tasks.filter((task) => task.projectId === project.id).length} tasks</span><button type="button" className="icon-button destructive" aria-label={`Delete ${project.name}`} onClick={() => setData((current) => ({ ...current, projects: current.projects.filter((item) => item.id !== project.id), tasks: current.tasks.map((task) => task.projectId === project.id ? { ...task, projectId: "" } : task) }))}><SmartIcon name="trash" size={17} /></button></div>) : <p className="muted">Projects you add will appear here.</p>}</div></Card>
      </div>
    </>
  );
}

export function SettingsPage() {
  const { data, setData, saveData, storageMode, storageStatus, switchStorageMode } = useSmartDay();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [settingsSaveMessage, setSettingsSaveMessage] = useState("");
  const [settingsSaveError, setSettingsSaveError] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [notificationDialog, setNotificationDialog] = useState(false);
  const [storageConflict, setStorageConflict] = useState(false);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);
  const [backgroundMessage, setBackgroundMessage] = useState("");
  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null);
  const [profileAvatarPreset, setProfileAvatarPreset] = useState<ProfileAvatarPreset>("sparkle");
  const [profileAvatarPath, setProfileAvatarPath] = useState<string | null>(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileAvatarBusy, setProfileAvatarBusy] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const cloudSession = getCloudSession();
  const account = cloudSession?.user;
  const browserPermission = "Notification" in window ? Notification.permission : "unsupported";
  const browserNotificationsActive = data.settings.notificationsEnabled && browserPermission === "granted";
  const updateSettings = (partial: Partial<AppData["settings"]>) => setData((current) => ({ ...current, settings: { ...current.settings, ...partial } }));

  useEffect(() => {
    let active = true;
    void loadMyPublicProfile().then((profile) => {
      if (!active) return;
      setPublicProfile(profile);
      setProfileAvatarPreset(profile.avatarPreset);
      setProfileAvatarPath(profile.avatarPath);
      setProfileAvatarUrl(profile.avatarUrl);
      setProfileLoaded(true);
    }).catch((reason: unknown) => {
      if (!active) return;
      console.error("Could not load the public Smart Day profile.", reason);
      setMessage(reason instanceof Error ? reason.message : "The public profile could not be loaded.");
      setProfileLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!data.settings.notificationsEnabled || browserPermission !== "granted") return;
    void refreshExistingWebPush(data).catch((reason: unknown) => {
      console.error("Could not refresh the existing background notification subscription.", reason);
    });
  }, [data, browserPermission]);

  const saveSettings = async () => {
    setSettingsSaving(true);
    setSettingsSaveMessage("");
    setSettingsSaveError(false);
    try {
      await saveData();
      setSettingsSaveMessage(storageMode === "database" ? "Settings synced to your account." : "Settings saved on this device.");
    } catch (reason) {
      setSettingsSaveError(true);
      setSettingsSaveMessage(reason instanceof Error ? reason.message : "Settings could not be saved.");
    } finally {
      setSettingsSaving(false);
    }
  };
  const selectDashboardBackground = async (file?: File) => {
    if (!file) return;
    try {
      const dashboardBackground = await encodeDashboardImage(file);
      updateSettings({ dashboardBackground });
      setBackgroundMessage("Dashboard background saved.");
    } catch (reason) {
      setBackgroundMessage(reason instanceof Error ? reason.message : "The selected image could not be saved.");
    } finally {
      if (backgroundInput.current) backgroundInput.current.value = "";
    }
  };
  const chooseStorage = async (mode: StorageMode, choice?: CloudConflictChoice) => {
    if (mode === "database" && !cloudSession) {
      navigate("/login");
      return;
    }
    setStorageBusy(true);
    setStorageMessage("");
    try {
      const result = await switchStorageMode(mode, choice);
      if (result === "conflict") {
        setStorageConflict(true);
      } else {
        setStorageConflict(false);
        setStorageMessage(mode === "database" ? "Database storage is active. Changes sync to your account." : "Local storage is active. A copy of the latest database data is saved on this device.");
      }
    } catch (reason) {
      console.error("Could not change Smart Day storage mode.", reason);
      setStorageMessage(reason instanceof Error ? reason.message : "The storage mode could not be changed.");
    } finally {
      setStorageBusy(false);
    }
  };
  const signOut = async () => {
    if (cloudSession && storageMode === "database") {
      try {
        await switchStorageMode("local");
      } catch (reason) {
        console.error("Could not copy database data to this device before signing out.", reason);
        setStorageMessage(reason instanceof Error ? reason.message : "Database data could not be copied before signing out.");
        return;
      }
    }
    if (cloudSession) {
      try {
        await revokeCloudSession();
      } catch (reason) {
        console.error("Could not revoke the remote access token.", reason);
        setStorageMessage("Signed out locally; the server session could not be revoked because the API is unreachable.");
      }
    }
    navigate("/welcome", { replace: true });
  };
  const saveMinutes = (draft: string, minimum: number, maximum: number, fallback: number, key: "focusDurationMinutes" | "focusBreakMinutes", input: HTMLInputElement) => {
    const parsed = draft.trim() ? Number(draft) : fallback;
    const value = Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, Math.trunc(parsed))) : fallback;
    input.value = String(value);
    if (key === "focusDurationMinutes") {
      updateSettings({ focusDurationMinutes: value });
    } else {
      updateSettings({ focusBreakMinutes: value });
    }
  };

  const requestNotifications = async () => {
    if (!("Notification" in window)) {
      setNotificationMessage("Browser notifications are not supported on this device. In-app alerts will still work while Smart Day is open.");
      return;
    }
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") {
        updateSettings({ notificationsEnabled: false });
        setNotificationMessage(permission === "denied" ? "Notifications are blocked in browser settings. In-app alerts will still work." : "Notification permission was not granted.");
        return;
      }
      updateSettings({ notificationsEnabled: true });
      try {
        const scheduled = await enableWebPush(data);
        setNotificationMessage(`Browser notifications are enabled for incoming chats and alarms. ${scheduled} background alarm${scheduled === 1 ? "" : "s"} synced.`);
      } catch (reason) {
        console.error("Could not enable background alarm delivery.", reason);
        const detail = reason instanceof Error ? reason.message : "The background push service could not be configured.";
        setNotificationMessage(`Browser alerts are enabled while Smart Day is open, but background delivery is unavailable. ${detail}`);
      }
    } catch (reason) {
      console.error("Could not request notification permission.", reason);
      setNotificationMessage("The browser could not enable notifications. In-app alerts remain available.");
    }
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `smart-day-backup-${dateKey()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Backup downloaded.");
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || !("data" in parsed) || !parsed.data || typeof parsed.data !== "object") throw new Error("This file is not a Smart Day backup.");
      const incoming = (parsed as { data: Partial<AppData> }).data;
      if (!Array.isArray(incoming.tasks) || !Array.isArray(incoming.habits) || !Array.isArray(incoming.routines)) throw new Error("The backup is missing required data.");
      setData((current) => ({
        ...current,
        ...incoming,
        settings: normalizeSettings({ ...current.settings, ...(incoming.settings ?? {}) }),
        tasks: incoming.tasks ?? current.tasks,
        habits: incoming.habits ?? current.habits,
        routines: incoming.routines ?? current.routines,
        reminders: incoming.reminders ?? [],
        alarms: incoming.alarms ?? [],
        focusSessions: incoming.focusSessions ?? [],
        categories: incoming.categories ?? current.categories,
        projects: incoming.projects ?? [],
        handledAlerts: incoming.handledAlerts ?? [],
      }));
      setMessage("Backup imported successfully.");
    } catch (reason) {
      console.error("Could not import Smart Day backup.", reason);
      setMessage(reason instanceof Error ? reason.message : "The backup could not be read.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const clearCompleted = () => {
    const count = data.tasks.filter((task) => task.isCompleted).length;
    if (!count) {
      setMessage("There are no completed tasks to clear.");
      return;
    }
    if (!window.confirm(`Permanently remove ${count} completed task${count === 1 ? "" : "s"}?`)) return;
    setData((current) => ({ ...current, tasks: current.tasks.filter((task) => !task.isCompleted) }));
    setMessage("Completed tasks cleared.");
  };

  const deleteAll = async () => {
    const confirmed = storageMode === "database"
      ? window.confirm("Permanently delete all Smart Day data from your database account and this browser? Your login will remain active.")
      : window.confirm("Delete all Smart Day data saved in this browser? This cannot be undone.");
    if (!confirmed) return;
    if (storageMode === "database" && cloudSession) {
      try {
        await deleteCloudData(cloudSession.token);
        localStorage.removeItem("smartday-v2-web");
        window.location.reload();
      } catch (reason) {
        console.error("Could not delete Smart Day database data.", reason);
        setMessage(reason instanceof Error ? reason.message : "Database data could not be deleted.");
      }
      return;
    }
    localStorage.removeItem("smartday-v2-web");
    localStorage.removeItem("hasSeenGetStarted");
    window.location.reload();
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      setMessage("Enter your name before saving your profile.");
      return;
    }
    const email = String(form.get("email") ?? "").trim();
    const bio = String(form.get("bio") ?? "").trim();
    setProfileAvatarBusy(true);
    setMessage("");
    try {
      const saved = await saveMyPublicProfile({
        displayName: name,
        about: bio,
        avatarPreset: profileAvatarPreset,
        avatarPath: profileAvatarPath,
      });
      setPublicProfile(saved);
      setProfileAvatarPreset(saved.avatarPreset);
      setProfileAvatarPath(saved.avatarPath);
      setProfileAvatarUrl(saved.avatarUrl);
      updateSettings({ userProfile: { name, email, bio } });
      setMessage("Profile saved. Your name and About text are visible to signed-in users.");
    } catch (reason) {
      console.error("Could not save the public Smart Day profile.", reason);
      setMessage(reason instanceof Error ? reason.message : "The profile could not be saved.");
    } finally {
      setProfileAvatarBusy(false);
    }
  };

  const uploadProfileImage = async (file?: File) => {
    if (!file) return;
    const form = avatarInput.current?.form;
    if (!form) return;
    const values = new FormData(form);
    const name = String(values.get("name") ?? "").trim();
    if (!name) {
      setMessage("Enter your name before uploading a profile image.");
      if (avatarInput.current) avatarInput.current.value = "";
      return;
    }
    const bio = String(values.get("bio") ?? "").trim();
    const email = String(values.get("email") ?? "").trim();
    setProfileAvatarBusy(true);
    setMessage("");
    try {
      const saved = await uploadMyProfileAvatar(file, {
        displayName: name,
        about: bio,
        avatarPreset: profileAvatarPreset,
        avatarPath: profileAvatarPath,
      });
      setPublicProfile(saved);
      setProfileAvatarPreset(saved.avatarPreset);
      setProfileAvatarPath(saved.avatarPath);
      setProfileAvatarUrl(saved.avatarUrl);
      updateSettings({ userProfile: { name, email, bio } });
      setMessage("Profile image uploaded.");
    } catch (reason) {
      console.error("Could not upload the profile image.", reason);
      setMessage(reason instanceof Error ? reason.message : "The profile image could not be uploaded.");
    } finally {
      setProfileAvatarBusy(false);
      if (avatarInput.current) avatarInput.current.value = "";
    }
  };

  const toggleNotifications = () => {
    if (browserNotificationsActive) {
      updateSettings({ notificationsEnabled: false });
      void disableWebPush().then(() => {
        setNotificationMessage("Browser notifications are disabled. In-app alerts will still appear while Smart Day is open.");
      }).catch((reason: unknown) => {
        console.error("Could not disable background alarm delivery.", reason);
        const detail = reason instanceof Error ? reason.message : "The browser subscription could not be removed.";
        setNotificationMessage(`Browser alerts are disabled in Smart Day, but background delivery could not be fully disabled. ${detail}`);
      });
      return;
    }
    if (!("Notification" in window)) {
      setNotificationMessage("Browser notifications are not supported on this device. In-app alerts will still work.");
      return;
    }
    if (Notification.permission === "denied") {
      updateSettings({ notificationsEnabled: false });
      setNotificationMessage("Notifications are blocked in browser settings. Change that setting to enable browser alerts.");
      return;
    }
    setNotificationDialog(true);
  };

  return (
    <>
      <PageIntro eyebrow="MAKE SMART DAY YOURS" title="Settings" description={storageMode === "database" ? "Personalize Smart Day and manage your account-backed data." : "Your data stays in this browser. Personalize the app and manage your local backup."} action={
        <div className="settings-save-action">
          {settingsSaveMessage && <span className={`settings-save-status${settingsSaveError ? " error" : ""}`} role={settingsSaveError ? "alert" : "status"}>{settingsSaveMessage}</span>}
          <Link className="button button-secondary" to="/welcome?tour=1"><SmartIcon name="sparkles" size={16} />Replay feature tour</Link>
          <button type="button" className="button button-primary" onClick={() => void saveSettings()} disabled={settingsSaving}>
            <SmartIcon name="check" size={16} />{settingsSaving ? "Saving…" : "Save settings"}
          </button>
        </div>
      } />
      <div className="settings-layout">
        <Card className="settings-card">
          <div className="section-heading"><div><p className="eyebrow">YOUR DETAILS</p><h3>Profile</h3></div></div>
          <div className="local-account-row">
            <div><span className="field-help">Supabase account</span><strong>{account?.name}</strong><span className="muted">{account?.email}</span></div>
            <button type="button" className="button button-quiet" onClick={() => void signOut()}>Log out</button>
          </div>
          <form className="data-form" onSubmit={(event) => void saveProfile(event)}>
            <div className="profile-avatar-editor">
              <ProfileAvatar
                name={publicProfile?.displayName ?? data.settings.userProfile?.name ?? account?.name ?? "Smart Day user"}
                preset={profileAvatarPreset}
                imageUrl={profileAvatarUrl}
                className="profile-avatar-large"
              />
              <div className="profile-avatar-options">
                <span className="field-help">Choose an avatar</span>
                <div className="avatar-preset-grid" aria-label="Choose a profile avatar">
                  {(Object.keys(profileAvatarPresets) as ProfileAvatarPreset[]).map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      className={`avatar-preset${profileAvatarPreset === preset && !profileAvatarPath ? " selected" : ""}`}
                      aria-label={`Use ${preset} avatar`}
                      aria-pressed={profileAvatarPreset === preset && !profileAvatarPath}
                      disabled={profileAvatarBusy || !profileLoaded}
                      onClick={() => {
                        setProfileAvatarPreset(preset);
                        setProfileAvatarPath(null);
                        setProfileAvatarUrl(null);
                      }}
                    >{profileAvatarPresets[preset]}</button>
                  ))}
                </div>
                <label className={`button button-secondary profile-upload-button${profileAvatarBusy || !profileLoaded ? " disabled" : ""}`}>
                  <SmartIcon name="download" size={16} />{profileAvatarBusy ? "Saving…" : "Upload image"}
                  <input
                    ref={avatarInput}
                    className="visually-hidden"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={profileAvatarBusy || !profileLoaded}
                    onChange={(event) => void uploadProfileImage(event.target.files?.[0])}
                  />
                </label>
                <span className="field-help">JPG, PNG, or WebP · up to 2 MB</span>
              </div>
            </div>
            <label className="field-label">Name<input name="name" defaultValue={data.settings.userProfile?.name ?? account?.name ?? ""} placeholder="How should we greet you?" required maxLength={70} /></label>
            <label className="field-label">Email <span className="field-help">Optional · private to your account</span><input name="email" type="email" defaultValue={data.settings.userProfile?.email ?? account?.email ?? ""} placeholder="you@example.com" /></label>
            <label className="field-label">About you<textarea name="bio" defaultValue={data.settings.userProfile?.bio ?? ""} rows={2} placeholder="A short note about yourself" maxLength={240} /></label>
            <p className="profile-privacy-note">Your name, About text, and chosen profile image can be seen by signed-in Smart Day users. Your email and planner data stay private.</p>
            <button type="submit" className="button button-primary" disabled={profileAvatarBusy || !profileLoaded}>{profileAvatarBusy ? "Saving…" : "Save profile"}</button>
          </form>
          {message && <p className="settings-message" role="status">{message}</p>}
        </Card>

        <Card className="settings-card">
          <div className="section-heading"><div><p className="eyebrow">YOUR DATA, YOUR CHOICE</p><h3>Storage</h3></div><span className={`permission-badge ${storageMode === "database" ? "enabled" : ""}`}>{storageMode === "database" ? storageStatus === "syncing" ? "Syncing" : "Database" : "This device"}</span></div>
          <p className="muted">Sign in with your Supabase account, then choose where planner data is saved. Local storage stays on this device and works offline; database storage syncs to your account when connected. Switching copies your current data safely. When both copies contain data, you will choose which one to keep.</p>
          <div className="storage-choice">
            <label className={`storage-option${storageMode === "local" ? " selected" : ""}`}><input type="radio" name="storage-mode" value="local" checked={storageMode === "local"} disabled={storageBusy} onChange={() => void chooseStorage("local")} /><span><strong>Local storage</strong><small>Private to this browser and device. Works offline.</small></span></label>
            <label className={`storage-option${storageMode === "database" ? " selected" : ""}`}><input type="radio" name="storage-mode" value="database" checked={storageMode === "database"} disabled={storageBusy} onChange={() => void chooseStorage("database")} /><span><strong>Database storage</strong><small>Backed up to your account and available across signed-in devices.</small></span></label>
          </div>
          {!cloudSession && <p className="storage-account-link"><Link to="/login">Log in to your Supabase account</Link> or <Link to="/signup">create one</Link> to enable database storage.</p>}
          {storageMessage && <p className="settings-message" role="status">{storageMessage}</p>}
        </Card>

        <Card className="settings-card appearance-card">
          <div className="section-heading"><div><p className="eyebrow">MAKE IT COMFORTABLE</p><h3>Appearance</h3></div></div>
          <div className="setting-block">
            <span className="setting-label">Color mode</span>
            <div className="theme-mode-picker" role="group" aria-label="Color mode">
              {([
                { value: "dark", label: "Dark", icon: "moon" },
                { value: "light", label: "Light", icon: "sun" },
                { value: "system", label: "System", icon: "settings" },
                { value: "mixed", label: "Mixed", icon: "sparkles" },
              ] as const).map((option) => (
                <button type="button" key={option.value} className={data.settings.theme === option.value ? "selected" : ""} aria-pressed={data.settings.theme === option.value} onClick={() => updateSettings({ theme: option.value, themePreset: "custom" })}>
                  <SmartIcon name={option.icon} size={16} />{option.label}
                </button>
              ))}
            </div>
            <span className="field-help">System follows your device. Mixed pairs a light canvas with deep, contrasting cards.</span>
          </div>
          <div className="setting-block">
            <span className="setting-label">Design collections</span>
            <p className="field-help">Choose a complete palette inspired by your Smart Day mobile designs.</p>
            <div className="theme-carousel" aria-label="Choose a design theme">
              {themePresets.map((preset) => (
                <button type="button" key={preset.id} className={`theme-preview${data.settings.themePreset === preset.id ? " selected" : ""}`} aria-pressed={data.settings.themePreset === preset.id} onClick={() => updateSettings({ theme: preset.theme, themePreset: preset.id, accentColor: preset.accentColor })}>
                  <span className="theme-preview-image"><img src={preset.image} alt="" loading="lazy" /><i style={{ background: preset.accentColor }} /></span>
                  <strong>{preset.name}</strong>
                  <small>{preset.description}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="setting-block">
            <span className="setting-label">Surface finish</span>
            <div className="segmented-control three">{([{ value: "glass", label: "Glass" }, { value: "mixed", label: "Layered" }, { value: "simple", label: "Simple" }] as const).map((style) => <button type="button" key={style.value} className={data.settings.themeStyle === style.value ? "selected" : ""} onClick={() => updateSettings({ themeStyle: style.value })}>{style.label}</button>)}</div>
          </div>
          <div className="setting-block">
            <span className="setting-label">Accent color</span>
            <div className="accent-picker">{["#0AF272", "#4D9FFF", "#9B7BFF", "#FF9F4D", "#FF5D5D", "#2DD4BF", "#C084FC", "#B56D4D"].map((color) => <button type="button" key={color} aria-label={`Set accent ${color}`} aria-pressed={data.settings.accentColor === color} className={data.settings.accentColor === color ? "selected" : ""} style={{ background: color }} onClick={() => updateSettings({ accentColor: color, themePreset: "custom" })} />)}</div>
          </div>
          <label className="check-field"><input type="checkbox" checked={data.settings.compactMode} onChange={(event) => updateSettings({ compactMode: event.target.checked })} /><span>Compact task rows</span></label>
          <label className="check-field"><input type="checkbox" checked={data.settings.largeText} onChange={(event) => updateSettings({ largeText: event.target.checked })} /><span>Larger interface text</span></label>
        </Card>

        <Card className="settings-card dashboard-background-card">
          <div className="section-heading"><div><p className="eyebrow">SET THE SCENE</p><h3>Dashboard background</h3></div><span className="permission-badge">Home screen</span></div>
          <p className="muted">Choose an image for the main time-and-progress card on your home screen. Images are resized and compressed before saving.</p>
          <div className={`background-preview${data.settings.dashboardBackground ? " has-image" : ""}`} style={data.settings.dashboardBackground ? { backgroundImage: `linear-gradient(100deg, rgba(10, 16, 25, .78), rgba(13, 20, 32, .25)), url("${data.settings.dashboardBackground}")` } : undefined}>
            <span><SmartIcon name="clock" size={17} />{data.settings.dashboardBackground ? "Your dashboard image is active" : "Your time card preview"}</span>
            <strong>Make space for what matters.</strong>
          </div>
          <div className="settings-actions">
            <button type="button" className="button button-secondary" onClick={() => backgroundInput.current?.click()}><SmartIcon name="folder" />Choose an image</button>
            {data.settings.dashboardBackground && <button type="button" className="button button-quiet" onClick={() => { updateSettings({ dashboardBackground: null }); setBackgroundMessage("Dashboard background removed."); }}>Remove image</button>}
            <input ref={backgroundInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void selectDashboardBackground(event.target.files?.[0])} />
          </div>
          {backgroundMessage && <p className="settings-message" role="status">{backgroundMessage}</p>}
        </Card>

        <Card className="settings-card">
          <div className="section-heading"><div><p className="eyebrow">YOUR DAILY WINDOW</p><h3>Productivity</h3></div></div>
          <div className="form-grid">
            <label className="field-label">Time format<select value={data.settings.timeFormat} onChange={(event) => { const timeFormat = event.currentTarget.value; if (timeFormat === "12h" || timeFormat === "24h") updateSettings({ timeFormat }); }}><option value="12h">12-hour · 1:30 PM</option><option value="24h">24-hour · 13:30</option></select><span className="field-help">Changes display only; alarms remain accurately scheduled.</span></label>
            <label className="field-label">Day starts at<input type="time" value={data.settings.dayStart} onChange={(event) => { if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) updateSettings({ dayStart: event.target.value }); }} /></label>
            <label className="field-label">Day ends at<input type="time" value={data.settings.dayEnd} onChange={(event) => { if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) updateSettings({ dayEnd: event.target.value }); }} /></label>
            <label className="field-label">Focus minutes<input key={data.settings.focusDurationMinutes} type="number" min={5} max={120} defaultValue={data.settings.focusDurationMinutes} onBlur={(event) => saveMinutes(event.currentTarget.value, 5, 120, data.settings.focusDurationMinutes, "focusDurationMinutes", event.currentTarget)} /></label>
            <label className="field-label">Break minutes<input key={data.settings.focusBreakMinutes} type="number" min={1} max={60} defaultValue={data.settings.focusBreakMinutes} onBlur={(event) => saveMinutes(event.currentTarget.value, 1, 60, data.settings.focusBreakMinutes, "focusBreakMinutes", event.currentTarget)} /></label>
          </div>
          <div className="setting-footer">
            <Link className="settings-link" to="/categories"><SmartIcon name="category" />Manage categories and projects <SmartIcon name="chevron-right" size={16} /></Link>
            <div className="settings-module-links"><Link to="/habits">Habits</Link><Link to="/routines">Routines</Link><Link to="/reminders">Reminders</Link><Link to="/alarms">Alarms</Link></div>
          </div>
        </Card>

        <Card className="settings-card">
          <div className="section-heading"><div><p className="eyebrow">ALARM CONTROLS</p><h3>Alerts & alarm sound</h3></div></div>
          <p className="muted">Choose which scheduled alerts can ring. Task alarms can notify 15 minutes before and ring at start. In-app alarms require Smart Day to be open.</p>
          <div className="alarm-toggle-list">
            <label className="check-field"><input type="checkbox" checked={data.settings.taskAlarmsEnabled} onChange={(event) => updateSettings({ taskAlarmsEnabled: event.target.checked })} /><span>Task alarms and 15-minute reminders</span></label>
            <label className="check-field"><input type="checkbox" checked={data.settings.reminderAlarmsEnabled} onChange={(event) => updateSettings({ reminderAlarmsEnabled: event.target.checked })} /><span>Scheduled reminders</span></label>
            <label className="check-field"><input type="checkbox" checked={data.settings.dailyAlarmsEnabled} onChange={(event) => updateSettings({ dailyAlarmsEnabled: event.target.checked })} /><span>Daily alarms</span></label>
          </div>
          <div className="form-grid alarm-sound-grid">
            <label className="field-label">Alarm sound
              <select value={data.settings.alarmSound} onChange={(event) => updateSettings({ alarmSound: event.target.value as AppData["settings"]["alarmSound"] })}>
                <option value="classic">Classic two-tone</option>
                <option value="bell">Soft bell</option>
                <option value="digital">Digital pulse</option>
              </select>
            </label>
          </div>
          <div className="settings-actions alarm-options">
            <label className="check-field"><input type="checkbox" checked={data.settings.alarmSoundEnabled} onChange={(event) => updateSettings({ alarmSoundEnabled: event.target.checked })} /><span>Sound</span></label>
            <label className="check-field"><input type="checkbox" checked={data.settings.alarmVibrationEnabled} onChange={(event) => updateSettings({ alarmVibrationEnabled: event.target.checked })} /><span>Vibration</span></label>
            <button type="button" className="button button-secondary" onClick={() => { smartDayAlarmSound.unlock(); smartDayAlarmSound.preview(data.settings.alarmSound); }}><SmartIcon name="alarm" />Preview sound</button>
          </div>
        </Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">STAY IN THE LOOP</p><h3>Notifications</h3></div><span className={`permission-badge ${browserNotificationsActive ? "enabled" : ""}`}>{browserNotificationsActive ? "Enabled" : browserPermission === "denied" ? "Permission blocked" : "Off"}</span></div><p className="muted">Smart Day never asks for browser permission on launch. Enable optional browser alerts here; in-app alerts work while the app is open. Background push for chat messages and scheduled alarms requires a deployed HTTPS app, browser support, VAPID keys, Supabase Edge Functions, and Supabase Cron. Chat message previews, alarm/reminder titles and times, and your browser push subscription are sent to your Supabase project, even when planner data uses local storage. Phone power-off and browser or OS restrictions can prevent delivery.</p><button type="button" className="button button-secondary" onClick={toggleNotifications}><SmartIcon name="bell" />{browserNotificationsActive ? "Disable browser notifications" : "Enable browser notifications"}</button>{notificationMessage && <p className="settings-message" role="status">{notificationMessage}</p>}</Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">YOUR DEVICE, YOUR DATA</p><h3>Backup & data</h3></div></div><p className="muted">Export a JSON backup to move your Smart Day data. Imports replace the active copy in this browser or database account.</p><div className="settings-actions"><button type="button" className="button button-secondary" onClick={exportBackup}><SmartIcon name="download" />Export backup</button><button type="button" className="button button-secondary" onClick={() => fileInput.current?.click()}><SmartIcon name="folder" />Import backup</button><input ref={fileInput} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void importBackup(event.target.files?.[0])} /><button type="button" className="button button-quiet" onClick={clearCompleted}>Clear completed ({data.tasks.filter((task) => task.isCompleted).length})</button></div><div className="settings-actions"><InstallButton /><button type="button" className="button button-danger" onClick={() => void deleteAll()}><SmartIcon name="trash" />Delete all {storageMode === "database" ? "database" : "local"} data</button></div>{message && <p className="settings-message" role="status">{message}</p>}<p className="privacy-note"><SmartIcon name="user" size={16} />{storageMode === "database" ? "Your app data is saved on the Smart Day server for this account. Export a backup for an extra copy." : "Smart Day stores your tasks, profile, and settings in this browser. They do not sync until you choose database storage."}</p></Card>
      </div>
      {storageConflict && <div className="modal-backdrop" role="presentation"><section className="dialog-card notification-dialog" role="dialog" aria-modal="true" aria-labelledby="storage-conflict-title"><div className="dialog-heading"><div><p className="eyebrow">TWO COPIES OF YOUR DAY</p><h2 id="storage-conflict-title">Which data should we keep?</h2></div><button type="button" className="icon-button" aria-label="Close" disabled={storageBusy} onClick={() => setStorageConflict(false)}><SmartIcon name="close" /></button></div><p className="muted">Your browser and database both have Smart Day data. Your browser copy will not be deleted whichever option you pick.</p><div className="storage-conflict-actions"><button type="button" className="button button-secondary" disabled={storageBusy} onClick={() => void chooseStorage("database", "use-cloud")}>Use database copy</button><button type="button" className="button button-primary" disabled={storageBusy} onClick={() => void chooseStorage("database", "replace-cloud")}>Replace database with this device’s copy</button></div></section></div>}
      {notificationDialog && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setNotificationDialog(false); }}><section className="dialog-card notification-dialog" role="dialog" aria-modal="true" aria-labelledby="notification-dialog-title"><div className="dialog-heading"><div><p className="eyebrow">OPTIONAL BROWSER ALERTS</p><h2 id="notification-dialog-title">Stay in the loop?</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setNotificationDialog(false)}><SmartIcon name="close" /></button></div><p className="muted">Smart Day will ask your browser for notification permission only after you continue. You can still use in-app alerts if you choose not now.</p><div className="dialog-actions"><button type="button" className="button button-quiet" onClick={() => setNotificationDialog(false)}>Not now</button><button type="button" className="button button-primary" onClick={() => { setNotificationDialog(false); void requestNotifications(); }}>Continue</button></div></section></div>}
    </>
  );
}
