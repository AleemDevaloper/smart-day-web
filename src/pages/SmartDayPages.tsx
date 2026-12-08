import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useOutletContext } from "react-router-dom";
import InstallButton from "../components/InstallButton";
import { SmartIcon } from "../components/SmartIcon";
import {
  type AppData,
  type Category,
  type FocusSession,
  type Priority,
  type Project,
  type Task,
} from "../lib/smartday";
import { dateKey, displayTime, greetingForHour, habitStreak, makeId } from "../lib/smartdayUtils";
import { useSmartDay } from "../lib/useSmartDay";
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

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`surface-card ${className}`}>{children}</section>;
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
          {task.startTime && <span><SmartIcon name="clock" size={13} />{displayTime(task.startTime)}</span>}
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
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = dateKey(now);
  const todayTasks = data.tasks.filter((task) => task.scheduledDate === today);
  const completed = todayTasks.filter((task) => task.isCompleted).length;
  const open = todayTasks.filter((task) => !task.isCompleted);
  const completeTasks = todayTasks.filter((task) => task.isCompleted);
  const timedTasks = open.filter((task) => task.startTime).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const nextTask = timedTasks.find((task) => task.startTime >= `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`) ?? timedTasks[0] ?? null;
  const focusMinutes = data.focusSessions.filter((session) => dateKey(new Date(session.startedAt)) === today).reduce((sum, session) => sum + session.focusedMinutes, 0);
  const maxStreak = Math.max(0, ...data.habits.map((habit) => habitStreak(habit.logs, habit.targetPerDay)));
  const [startHour, startMinute] = data.settings.dayStart.split(":").map(Number);
  const [endHour, endMinute] = data.settings.dayEnd.split(":").map(Number);
  const startOfDay = startHour * 60 + startMinute;
  const endOfDay = endHour * 60 + endMinute;
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const dayProgress = Math.min(1, Math.max(0, (currentMinute - startOfDay) / Math.max(1, endOfDay - startOfDay)));
  const minutesLeft = Math.max(0, endOfDay - currentMinute);
  const xp = data.tasks.filter((task) => task.isCompleted).length * 10 +
    data.habits.reduce((sum, habit) => sum + Object.keys(habit.logs).length * 5, 0) +
    data.routines.reduce((sum, routine) => sum + routine.completedDates.length * 15, 0) + focusMinutes;
  const level = Math.floor(xp / 100) + 1;
  const levelProgress = (xp % 100) / 100;

  return (
    <div className="home-page">
      <section className="home-welcome">
        <div><p className="eyebrow">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p><h2>{greetingForHour(now.getHours())}{data.settings.userProfile?.name ? `, ${data.settings.userProfile.name.split(/\s+/)[0]}` : ""}</h2><p className="page-description">A little progress adds up. Let’s make today count.</p></div>
        <Link className="clock-pill" to="/focus"><SmartIcon name="clock" size={16} />{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Link>
      </section>

      <div className="home-stats">
        <div className="status-card">
          <div className="status-cell"><SmartIcon name="tasks" /><strong>{open.length}</strong><span>open</span></div>
          <div className="status-divider" />
          <div className="status-cell success"><SmartIcon name="check" /><strong>{completed}</strong><span>done</span></div>
          <div className="status-divider" />
          <div className="status-cell warning"><SmartIcon name="habit" /><strong>{maxStreak}</strong><span>streak</span></div>
          <div className="status-divider" />
          <div className="status-cell info"><SmartIcon name="focus" /><strong>{focusMinutes}m</strong><span>focus</span></div>
        </div>
      </div>

      <div className="home-grid">
        <Card className="day-progress-card">
          <div className="progress-card-head"><div><span className="eyebrow accent-text">{Math.round(dayProgress * 100)}% OF DAY</span><strong className="digital-time">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><span className="muted">{Math.floor(minutesLeft / 60)}h {minutesLeft % 60}m remaining</span></div><ProgressRing value={dayProgress} label={`${Math.round(dayProgress * 100)}%`} sublabel="today" /></div>
          <div className="task-progress"><div className="progress-label"><span>Tasks completed</span><strong>{completed}/{todayTasks.length}</strong></div><div className="progress-track"><span style={{ width: `${todayTasks.length ? completed / todayTasks.length * 100 : 0}%` }} /></div></div>
          <div className="progress-foot"><span><strong>{completed}</strong> completed</span><span><strong>{open.length}</strong> remaining</span><span><strong>{displayTime(data.settings.dayEnd)}</strong> day ends</span></div>
        </Card>

        <Card className="level-card">
          <div className="level-top"><div className="level-badge">{level}</div><div className="level-copy"><strong>{data.settings.userProfile?.name ? `${data.settings.userProfile.name.split(/\s+/)[0]}, your level` : "Your level"}</strong><span>Level {level} · {xp} XP</span></div><span className="trophy-mark"><SmartIcon name="sparkles" size={23} /></span></div>
          <div className="progress-track level-track"><span style={{ width: `${levelProgress * 100}%` }} /></div>
          <div className="progress-foot"><span>{xp % 100} / 100 XP</span><span>{Math.round(levelProgress * 100)}% to level {level + 1}</span></div>
        </Card>

        <Card className="next-task-card">
          <div className="section-title"><div><span className="eyebrow">UP NEXT</span><h3>Make space for focus</h3></div><span className="icon-tile blue"><SmartIcon name="clock" /></span></div>
          {nextTask ? <button className="next-task-content" type="button" onClick={() => actions.editTask(nextTask.id)}><strong>{nextTask.title}</strong><span>{displayTime(nextTask.startTime)}{nextTask.durationMinutes ? ` · ${nextTask.durationMinutes} min` : ""}</span></button> : <p className="muted">No upcoming timed tasks. Enjoy a little breathing room.</p>}
          <button type="button" className="text-button" onClick={() => actions.openCreate("task")}>+ Plan a task</button>
        </Card>
      </div>

      <section className="section-block">
        <div className="section-heading"><div><p className="eyebrow">STAY ON TRACK</p><h3>Today’s tasks <span className="count-badge">{open.length}</span></h3></div><Link className="text-link" to="/tasks">View all <SmartIcon name="chevron-right" size={15} /></Link></div>
        <Card className="task-card-list">
          {open.length ? open.slice(0, 5).map((task, index) => <TaskRow key={task.id} task={task} index={index} onEdit={actions.editTask} />) : <EmptyState title="You’re all caught up" text="Add a task to give your day a little direction." action={<button type="button" className="button button-secondary" onClick={() => actions.openCreate("task")}>Add your first task</button>} />}
          {completeTasks.length > 0 && <div className="completed-summary"><SmartIcon name="check" size={16} />{completeTasks.length} completed today</div>}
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
  const shiftMonth = (delta: number) => setView(new Date(year, month + delta, 1));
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
          {reminders.map((reminder) => <div className="agenda-event" key={reminder.id}><span className="agenda-event-dot blue" /><div><strong>{reminder.title}</strong><small>Reminder · {displayTime(reminder.time)}</small></div></div>)}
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
      <Card className="entity-list">{reminders.length ? reminders.map((reminder) => <div className={`reminder-row${reminder.isCompleted ? " is-done" : ""}`} key={reminder.id}><button type="button" className={`task-check${reminder.isCompleted ? " checked" : ""}`} aria-label={reminder.isCompleted ? "Mark reminder incomplete" : "Complete reminder"} onClick={() => setData((current) => ({ ...current, reminders: current.reminders.map((item) => item.id === reminder.id ? { ...item, isCompleted: !item.isCompleted } : item) }))}>{reminder.isCompleted && <SmartIcon name="check" size={15} />}</button><span className="icon-tile blue"><SmartIcon name="reminder" /></span><div className="entity-list-main"><strong>{reminder.title}</strong><span>{new Date(`${reminder.scheduledDate}T12:00:00`).toLocaleDateString()} · {displayTime(reminder.time)}</span>{reminder.notes && <small>{reminder.notes}</small>}</div><button type="button" className="icon-button destructive" aria-label="Delete reminder" onClick={() => setData((current) => ({ ...current, reminders: current.reminders.filter((item) => item.id !== reminder.id) }))}><SmartIcon name="trash" size={17} /></button></div>) : <EmptyState title="No reminders yet" text="Add a date and time for a useful nudge." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("reminder")}>Add reminder</button>} />}</Card>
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
      <Card className="alarm-list">{data.alarms.length ? data.alarms.map((alarm) => <div className={`alarm-row${alarm.enabled ? "" : " disabled"}`} key={alarm.id}><span className="icon-tile orange"><SmartIcon name="alarm" /></span><div className="alarm-copy"><strong>{displayTime(alarm.time)}</strong><span>{alarm.label} · Repeats daily</span></div><label className="switch"><input type="checkbox" checked={alarm.enabled} onChange={(event) => setData((current) => ({ ...current, alarms: current.alarms.map((item) => item.id === alarm.id ? { ...item, enabled: event.target.checked } : item) }))} /><span /></label><button type="button" className="icon-button destructive" aria-label={`Delete ${alarm.label}`} onClick={() => setData((current) => ({ ...current, alarms: current.alarms.filter((item) => item.id !== alarm.id) }))}><SmartIcon name="trash" size={17} /></button></div>) : <EmptyState title="No alarms set" text="Create a daily alarm to get started." action={<button type="button" className="button button-primary" onClick={() => actions.openCreate("alarm")}>Set an alarm</button>} />}</Card>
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
  const { data, setData } = useSmartDay();
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const updateSettings = (partial: Partial<AppData["settings"]>) => setData((current) => ({ ...current, settings: { ...current.settings, ...partial } }));

  const requestNotifications = async () => {
    if (!("Notification" in window)) {
      setMessage("Notifications are not supported by this browser.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        updateSettings({ notificationsEnabled: false });
        setMessage(permission === "denied" ? "Notifications are blocked in browser settings." : "Notification permission was not granted.");
        return;
      }
      updateSettings({ notificationsEnabled: true });
      setMessage("Browser notifications are enabled.");
    } catch (reason) {
      console.error("Could not request notification permission.", reason);
      setMessage("The browser could not enable notifications.");
    }
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `smart-day-backup-${dateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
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
        settings: { ...current.settings, ...(incoming.settings ?? {}) },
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

  const deleteAll = () => {
    if (!window.confirm("Delete all Smart Day data saved in this browser? This cannot be undone.")) return;
    localStorage.removeItem("smartday-v2-web");
    window.location.reload();
  };

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      setMessage("Enter your name before saving your profile.");
      return;
    }
    updateSettings({ userProfile: { name, email: String(form.get("email") ?? "").trim(), bio: String(form.get("bio") ?? "").trim() } });
    setMessage("Profile saved.");
  };

  return (
    <>
      <PageIntro eyebrow="MAKE SMART DAY YOURS" title="Settings" description="Your data stays in this browser. Personalize the app and manage your local backup." />
      <div className="settings-layout">
        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">YOUR DETAILS</p><h3>Profile</h3></div></div><form className="data-form" onSubmit={saveProfile}><label className="field-label">Name<input name="name" defaultValue={data.settings.userProfile?.name ?? ""} placeholder="How should we greet you?" required maxLength={70} /></label><label className="field-label">Email <span className="field-help">Optional · stays on this device</span><input name="email" type="email" defaultValue={data.settings.userProfile?.email ?? ""} placeholder="you@example.com" /></label><label className="field-label">About you<textarea name="bio" defaultValue={data.settings.userProfile?.bio ?? ""} rows={2} placeholder="A short note to yourself" maxLength={240} /></label><button type="submit" className="button button-primary">Save profile</button></form></Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">MAKE IT COMFORTABLE</p><h3>Appearance</h3></div></div><div className="setting-block"><span className="setting-label">Color theme</span><div className="segmented-control three"><button type="button" className={data.settings.theme === "dark" ? "selected" : ""} onClick={() => updateSettings({ theme: "dark" })}><SmartIcon name="moon" size={15} />Dark</button><button type="button" className={data.settings.theme === "light" ? "selected" : ""} onClick={() => updateSettings({ theme: "light" })}><SmartIcon name="sun" size={15} />Light</button><button type="button" className={data.settings.theme === "system" ? "selected" : ""} onClick={() => updateSettings({ theme: "system" })}>System</button></div></div><div className="setting-block"><span className="setting-label">Surface style</span><div className="segmented-control three">{(["glass", "mixed", "simple"] as const).map((style) => <button type="button" key={style} className={data.settings.themeStyle === style ? "selected" : ""} onClick={() => updateSettings({ themeStyle: style })}>{style[0].toUpperCase() + style.slice(1)}</button>)}</div></div><div className="setting-block"><span className="setting-label">Accent color</span><div className="accent-picker">{["#0AF272", "#4D9FFF", "#9B7BFF", "#FF9F4D", "#FF5D5D", "#2DD4BF"].map((color) => <button type="button" key={color} aria-label={`Set accent ${color}`} aria-pressed={data.settings.accentColor === color} className={data.settings.accentColor === color ? "selected" : ""} style={{ background: color }} onClick={() => updateSettings({ accentColor: color })} />)}</div></div><label className="check-field"><input type="checkbox" checked={data.settings.compactMode} onChange={(event) => updateSettings({ compactMode: event.target.checked })} /><span>Compact task rows</span></label><label className="check-field"><input type="checkbox" checked={data.settings.largeText} onChange={(event) => updateSettings({ largeText: event.target.checked })} /><span>Larger interface text</span></label></Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">YOUR DAILY WINDOW</p><h3>Productivity</h3></div></div><div className="form-grid"><label className="field-label">Day starts at<input type="time" value={data.settings.dayStart} onChange={(event) => updateSettings({ dayStart: event.target.value })} /></label><label className="field-label">Day ends at<input type="time" value={data.settings.dayEnd} onChange={(event) => updateSettings({ dayEnd: event.target.value })} /></label><label className="field-label">Focus minutes<input type="number" min={5} max={120} value={data.settings.focusDurationMinutes} onChange={(event) => updateSettings({ focusDurationMinutes: Number(event.target.value) || 25 })} /></label><label className="field-label">Break minutes<input type="number" min={1} max={60} value={data.settings.focusBreakMinutes} onChange={(event) => updateSettings({ focusBreakMinutes: Number(event.target.value) || 5 })} /></label></div><div className="setting-footer"><Link className="settings-link" to="/categories"><SmartIcon name="category" />Manage categories and projects <SmartIcon name="chevron-right" size={16} /></Link><div className="settings-module-links"><Link to="/habits">Habits</Link><Link to="/routines">Routines</Link><Link to="/reminders">Reminders</Link><Link to="/alarms">Alarms</Link></div></div></Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">STAY IN THE LOOP</p><h3>Notifications</h3></div><span className={`permission-badge ${data.settings.notificationsEnabled ? "enabled" : ""}`}>{data.settings.notificationsEnabled ? "Enabled" : "Off"}</span></div><p className="muted">Browser notifications work on this device while the app is open. Your browser may limit alarms when the app is closed.</p><button type="button" className="button button-secondary" onClick={() => void requestNotifications()}><SmartIcon name="bell" />{data.settings.notificationsEnabled ? "Check permission" : "Enable notifications"}</button></Card>

        <Card className="settings-card"><div className="section-heading"><div><p className="eyebrow">YOUR DEVICE, YOUR DATA</p><h3>Backup & data</h3></div></div><p className="muted">Export a JSON backup to move your Smart Day data. Imports replace the saved data in this browser.</p><div className="settings-actions"><button type="button" className="button button-secondary" onClick={exportBackup}><SmartIcon name="download" />Export backup</button><button type="button" className="button button-secondary" onClick={() => fileInput.current?.click()}><SmartIcon name="folder" />Import backup</button><input ref={fileInput} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void importBackup(event.target.files?.[0])} /><button type="button" className="button button-quiet" onClick={clearCompleted}>Clear completed ({data.tasks.filter((task) => task.isCompleted).length})</button></div><div className="settings-actions"><InstallButton /><button type="button" className="button button-danger" onClick={deleteAll}><SmartIcon name="trash" />Delete all local data</button></div>{message && <p className="settings-message" role="status">{message}</p>}<p className="privacy-note"><SmartIcon name="user" size={16} />Smart Day stores your tasks, profile, and settings in browser local storage. No account or cloud sync is used.</p></Card>
      </div>
    </>
  );
}
