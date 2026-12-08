import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import { BackButton, Glow, MainHeading, Pill } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { getTasks, setTasks } from "../lib/storage";
import { todayKey, tomorrowKey } from "../lib/time";
import type { Task } from "../types/task";

export default function PermanentTasks() {
  const navigate = useNavigate();
  const { refresh } = useAlarms();
  const [todayTasks, setTodayTasks] = useState<Task[]>([]);
  const [tomorrowTasks, setTomorrowTasks] = useState<Task[]>([]);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  const load = () => {
    const all = getTasks("tasks");
    const today = todayKey();
    const tomorrow = tomorrowKey();
    setTodayTasks(all.filter((task) => task.isPermanent && task.date === today));
    setTomorrowTasks(all.filter((task) => task.isPermanent && task.date === tomorrow));
  };

  useEffect(() => {
    load();
  }, []);

  const moveToTomorrow = (task: Task) => {
    const all = getTasks("tasks").map((item) =>
      item.id === task.id ? { ...item, date: tomorrowKey(), completed: false, completedDate: undefined } : item,
    );
    setTasks("tasks", all);
    refresh();
    load();
  };

  const toggleCompleted = (task: Task) => {
    const completed = !(task.completedDate === todayKey() || (!task.completedDate && task.completed));
    const all = getTasks("tasks").map((item) =>
      item.id === task.id
        ? { ...item, completed, completedDate: completed ? todayKey() : undefined }
        : item,
    );
    setTasks("tasks", all);
    refresh();
    load();
  };

  const remove = (id: number) => {
    setTasks("tasks", getTasks("tasks").filter((task) => task.id !== id));
    refresh();
    load();
    setPendingDelete(null);
  };

  const renderTask = (task: Task, isToday: boolean) => (
    <article key={task.id} className={`task-card${task.completedDate === todayKey() || (!task.completedDate && task.completed) ? " is-done" : ""}`}>
      <div>
        <h3>{task.name}</h3>
        <p>{task.description}</p>
      </div>
      <div className="actions">
        <button
          type="button"
          aria-label={task.completedDate === todayKey() ? "Mark incomplete" : "Mark complete"}
          aria-pressed={task.completedDate === todayKey()}
          onClick={() => toggleCompleted(task)}
        >
          <Icon name="check" size={24} />
        </button>
        {isToday && (
          <button type="button" aria-label="Move to tomorrow" onClick={() => moveToTomorrow(task)}>
            <Icon name="calendar" size={22} />
          </button>
        )}
        <button type="button" aria-label="Edit" onClick={() => navigate(`/edit/tasks/${task.id}`)}>
          <Icon name="edit" size={24} />
        </button>
        <button type="button" aria-label="Delete" onClick={() => setPendingDelete(task.id)}>
          <Icon name="trash" size={24} />
        </button>
      </div>
    </article>
  );

  return (
    <>
      <MainHeading heading="Your Permanent Tasks" />
      <Glow />
      <div className="toolbar">
        <BackButton />
        <Pill title="Tasks List :" />
      </div>
      <div className="list-panel">
        <section>
          <h2><Icon name="today" size={22} /> Today&apos;s Tasks ({todayTasks.length})</h2>
          {todayTasks.length ? todayTasks.map((task) => renderTask(task, true)) : <p className="empty">No tasks for today</p>}
        </section>
        <section>
          <h2><Icon name="calendar" size={22} /> Tomorrow&apos;s Tasks ({tomorrowTasks.length})</h2>
          {tomorrowTasks.length ? tomorrowTasks.map((task) => renderTask(task, false)) : <p className="empty">No tasks for tomorrow</p>}
        </section>
      </div>
      {pendingDelete != null && (
        <div className="dialog-layer">
          <div className="dialog">
            <h3>Delete Task</h3>
            <p>Are you sure?</p>
            <div className="alarm-actions">
              <button type="button" className="ghost" onClick={() => setPendingDelete(null)}>Cancel</button>
              <button type="button" className="solid danger" onClick={() => remove(pendingDelete)}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
