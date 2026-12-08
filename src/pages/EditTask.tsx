import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BackButton, Glow, MainHeading, Pill } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { attachAlarm } from "../lib/alarms";
import { getTasks, setTasks } from "../lib/storage";
import { fromTimeInput, toTimeInput } from "../lib/time";
import type { TaskBucket } from "../types/task";

export default function EditTask() {
  const { bucket = "", id = "" } = useParams();
  const storageKey = bucket as TaskBucket;
  const navigate = useNavigate();
  const { primeSound, refresh } = useAlarms();
  const existing = getTasks(storageKey).find((task) => task.id === Number(id));
  const canEditTimeline = storageKey === "sectasks";

  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [hasTimeline, setHasTimeline] = useState(existing?.hasTimeline ?? canEditTimeline);
  const [from, setFrom] = useState(toTimeInput(existing?.from));
  const [to, setTo] = useState(toTimeInput(existing?.to));
  const [error, setError] = useState("");

  if (!existing) {
    return (
      <>
        <MainHeading heading="Edit Your Tasks" />
        <p className="empty">Task not found.</p>
        <button type="button" className="solid wide" onClick={() => navigate(-1)}>Go back</button>
      </>
    );
  }

  const update = () => {
    primeSound();
    if (!name.trim() || !description.trim()) {
      setError("Task name and description are required");
      return;
    }
    if (canEditTimeline && hasTimeline && (!from || !to)) {
      setError("Choose a start and end time");
      return;
    }
    const tasks = getTasks(storageKey).map((task) => {
      if (task.id !== existing.id) return task;
      return attachAlarm({
        ...task,
        name: name.trim(),
        description: description.trim(),
        hasTimeline: canEditTimeline ? hasTimeline : false,
        from: canEditTimeline && hasTimeline ? fromTimeInput(from) : undefined,
        to: canEditTimeline && hasTimeline ? fromTimeInput(to) : undefined,
      });
    });
    setTasks(storageKey, tasks);
    refresh();
    navigate(-1);
  };

  return (
    <>
      <MainHeading heading="Edit Your Tasks" />
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          update();
        }}
      >
        <Glow />
        <div className="toolbar">
          <BackButton />
          <Pill title="Edit Task :" />
        </div>
        <label>
          Task Name:
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Task Name" />
        </label>
        <label>
          Task Description:
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description" rows={3} />
        </label>
        {canEditTimeline && (
          <label className="row">
            <span>Timeline</span>
            <input type="checkbox" checked={hasTimeline} onChange={(event) => setHasTimeline(event.target.checked)} />
          </label>
        )}
        {canEditTimeline && hasTimeline && (
          <>
            <label>
              From:
              <input type="time" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              To:
              <input type="time" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="solid wide">Update Task</button>
      </form>
    </>
  );
}
