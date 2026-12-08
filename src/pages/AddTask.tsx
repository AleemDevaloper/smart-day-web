import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BackButton, Glow, MainHeading, Pill } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { attachAlarm } from "../lib/alarms";
import { getTasks, setTasks } from "../lib/storage";
import { fromTimeInput, todayKey } from "../lib/time";
import type { Task, TaskBucket } from "../types/task";

const meta: Record<string, { heading: string; key: TaskBucket; timeline: boolean; permanent: boolean }> = {
  permanent: { heading: "Your Permanent Tasks", key: "tasks", timeline: false, permanent: true },
  secondary: { heading: "Your Secondary Tasks", key: "sectasks", timeline: true, permanent: false },
  other: { heading: "Your Other Tasks", key: "othtasks", timeline: false, permanent: false },
};

export default function AddTask() {
  const { bucket = "" } = useParams();
  const config = meta[bucket];
  const navigate = useNavigate();
  const { primeSound, refresh } = useAlarms();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  if (!config) return null;

  const save = () => {
    primeSound();
    if (!name.trim() || !description.trim()) {
      setError("Task name and description are required");
      setSaved("");
      return;
    }
    if (config.timeline && (!from || !to)) {
      setError("Choose a start and end time so the alarm can ring");
      setSaved("");
      return;
    }

    const task: Task = attachAlarm({
      id: Date.now(),
      name: name.trim(),
      description: description.trim(),
      hasTimeline: config.timeline,
      from: config.timeline ? fromTimeInput(from) : undefined,
      to: config.timeline ? fromTimeInput(to) : undefined,
      isPermanent: config.permanent,
      date: config.permanent ? todayKey() : undefined,
      completed: false,
    });

    setTasks(config.key, [...getTasks(config.key), task]);
    refresh();
    setName("");
    setDescription("");
    setFrom("");
    setTo("");
    setError("");
    setSaved(config.timeline ? `Task saved. Alarm set for ${task.from}.` : "Task saved successfully");
  };

  return (
    <>
      <MainHeading heading={config.heading} />
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Glow />
        <div className="toolbar">
          <BackButton />
          <Pill title="Add Task :" />
        </div>
        <label>
          Task Name:
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Task Name" />
        </label>
        <label>
          Task Description:
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Task Description" rows={3} />
        </label>
        {config.timeline && (
          <>
            <label>
              From:
              <input type="time" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              To:
              <input type="time" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
            <p className="note">The alarm rings every day at the start time while this task exists.</p>
          </>
        )}
        {error && <p className="error">{error}</p>}
        {saved && <p className="note">{saved}</p>}
        <button type="submit" className="solid wide">Save Task</button>
        <button type="button" className="ghost wide" onClick={() => navigate(config.key === "tasks" ? "/tasks/permanent" : `/tasks/${bucket}`)}>
          View tasks
        </button>
      </form>
    </>
  );
}
