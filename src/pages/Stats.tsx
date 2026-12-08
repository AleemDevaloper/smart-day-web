import { MainHeading } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { getTasks } from "../lib/storage";
import { todayKey, tomorrowKey, formatWhen } from "../lib/time";

export default function Stats() {
  const { upcoming } = useAlarms();
  const today = todayKey();
  const tomorrow = tomorrowKey();
  const permanent = getTasks("tasks");
  const secondary = getTasks("sectasks");
  const other = getTasks("othtasks");
  const cards = [
    { label: "Today", value: permanent.filter((task) => task.date === today).length },
    { label: "Tomorrow", value: permanent.filter((task) => task.date === tomorrow).length },
    { label: "Secondary", value: secondary.length },
    { label: "Other", value: other.length },
    { label: "With alarms", value: secondary.filter((task) => task.alarmAt).length },
  ];

  return (
    <>
      <MainHeading heading="Stats" />
      <div className="scroll">
        <div className="stats-grid">
          {cards.map((card) => (
            <article key={card.label} className="stat">
              <strong>{card.value}</strong>
              <span>{card.label}</span>
            </article>
          ))}
        </div>
        <article className="panel">
          <h2>Next alarm</h2>
          {upcoming ? (
            <p>
              {upcoming.title}
              <br />
              <span className="muted">{formatWhen(upcoming.at)}</span>
            </p>
          ) : (
            <p className="muted">No alarm scheduled. Add a secondary task with a start time.</p>
          )}
        </article>
      </div>
    </>
  );
}
