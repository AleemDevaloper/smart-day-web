import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { BackButton, Glow, MainHeading, Pill } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { getTasks, setTasks, TASKS_EVENT } from "../lib/storage";
import { todayKey } from "../lib/time";
import type { Task, TaskBucket } from "../types/task";

const titles: Record<string, { heading: string; key: TaskBucket }> = {
  secondary: { heading: "Your Secondary Tasks", key: "sectasks" },
  other: { heading: "Your Other Tasks", key: "othtasks" },
};

export default function TaskTable() {
  const { bucket = "" } = useParams();
  const config = titles[bucket];
  const navigate = useNavigate();
  const { refresh } = useAlarms();
  const [tasks, setLocal] = useState<Task[]>([]);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  useEffect(() => {
    if (!config) return;
    const load = () => setLocal(getTasks(config.key));
    load();
    window.addEventListener(TASKS_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(TASKS_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, [config]);

  if (!config) return null;
  const showTimeline = config.key === "sectasks";
  const isDone = (task: Task) =>
    config.key === "othtasks"
      ? !!task.completed
      : task.completedDate === todayKey() || (!task.completedDate && !!task.completed);

  const toggleCompleted = (task: Task) => {
    const completed = !isDone(task);
    const next = tasks.map((item) =>
      item.id === task.id
        ? { ...item, completed, completedDate: completed && config.key !== "othtasks" ? todayKey() : undefined }
        : item,
    );
    setLocal(next);
    setTasks(config.key, next);
    refresh();
  };

  const remove = (id: number) => {
    const next = tasks.filter((task) => task.id !== id);
    setLocal(next);
    setTasks(config.key, next);
    refresh();
    setPendingDelete(null);
  };

  return (
    <>
      <MainHeading heading={config.heading} />
      <Glow />
      <div className="toolbar">
        <BackButton />
        <Pill title="Task List :" />
      </div>
      <div className="list-panel">
        {tasks.length === 0 && <p className="empty">No tasks found</p>}
        {tasks.map((task) => (
          <article key={task.id} className={`task-row${isDone(task) ? " is-done" : ""}`}>
            <div>
              <h3>{task.name}</h3>
              <p>{task.description}</p>
              {showTimeline && (
                <p className="timeline">
                  <Icon name="time" size={16} /> {task.hasTimeline && task.from && task.to ? `${task.from} - ${task.to}` : "No timeline"}
                </p>
              )}
            </div>
            <div className="actions">
              <button
                type="button"
                aria-label={isDone(task) ? "Mark incomplete" : "Mark complete"}
                aria-pressed={isDone(task)}
                onClick={() => toggleCompleted(task)}
              >
                <Icon name="check" size={23} />
              </button>
              <button type="button" aria-label="Edit" onClick={() => navigate(`/edit/${config.key}/${task.id}`)}>
                <Icon name="edit" size={24} />
              </button>
              <button type="button" aria-label="Delete" onClick={() => setPendingDelete(task.id)}>
                <Icon name="trash" size={24} />
              </button>
            </div>
          </article>
        ))}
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
