import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import InstallButton from "../components/InstallButton";
import { Glow, MainHeading } from "../components/ui";
import { useAlarms } from "../context/AlarmContext";
import { disableDailyReminder, enableDailyReminder } from "../lib/alarms";
import { getLocalAccount, logoutLocalAccount } from "../lib/account";
import { getSettings } from "../lib/storage";
import { formatWhen } from "../lib/time";

export default function Profile() {
  const navigate = useNavigate();
  const { permission, enableAlerts, testAlarm, upcoming, notices, iosNeedsInstall, primeSound } = useAlarms();
  const [settings, setLocal] = useState(getSettings);
  const [message, setMessage] = useState("");
  const account = getLocalAccount();

  const turnOn = async () => {
    primeSound();
    try {
      const result = await enableAlerts();
      if (result === "granted") {
        enableDailyReminder(settings.dailyReminderTime);
        setLocal(getSettings());
        setMessage("Notifications are enabled. Alarms can be delivered while the app is open; delivery when it is closed depends on browser and device support.");
      } else if (result === "denied") {
        setMessage("Notifications are blocked. Allow them in your browser settings, then try again.");
      } else {
        setMessage("This browser does not support notifications. In-app alarms still work while Smart Day is open.");
      }
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "The browser could not enable notifications.");
    }
  };

  return (
    <>
      <MainHeading heading="Profile" />
      <div className="scroll">
        <Glow />
        <article className="panel account-panel">
          <h2>Local profile</h2>
          {account ? (
            <>
              <p><strong>{account.name}</strong><br /><span className="muted">{account.email}</span></p>
              <p className="muted">This profile exists only in this browser. It does not sync or provide server-backed account security.</p>
              <button
                type="button"
                className="ghost wide"
                onClick={() => {
                  logoutLocalAccount();
                  navigate("/login", { replace: true });
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <p className="muted">No local profile is set up. <Link to="/signup">Create one on this device</Link>.</p>
          )}
        </article>

        <article className="panel install-panel">
          <h2>Install Smart Day</h2>
          <p className="muted">Add the app to your home screen for a full-screen experience and offline access after the first visit.</p>
          <InstallButton />
          {iosNeedsInstall && (
            <p className="note">On iPhone or iPad, open this page in Safari, tap Share, then choose Add to Home Screen.</p>
          )}
        </article>

        <article className="panel">
          <h2>Alarms & notifications</h2>
          <p className="muted">
            Secondary tasks are scheduled at their start time every day. In-app alarms work while Smart Day is open.
            Browser notifications after closing the app are not guaranteed and vary by platform.
          </p>
          <p className="status">
            Permission: <strong>{permission}</strong>
          </p>
          <button type="button" className="solid wide" onClick={() => void turnOn()}>
            <Icon name="bell" size={20} /> Enable notifications
          </button>
          <button type="button" className="ghost wide" onClick={testAlarm}>
            Test alarm in 5 seconds
          </button>
          {message && <p className="note">{message}</p>}
        </article>

        <article className="panel">
          <h2>Daily reminder</h2>
          <label className="row">
            <span>Remind me about today&apos;s tasks</span>
            <input
              type="checkbox"
              checked={settings.dailyReminder}
              onChange={(event) => {
                if (event.target.checked) enableDailyReminder(settings.dailyReminderTime);
                else disableDailyReminder();
                setLocal(getSettings());
              }}
            />
          </label>
          <label className="field">
            Time
            <input
              type="time"
              value={settings.dailyReminderTime}
              onChange={(event) => {
                const dailyReminderTime = event.target.value || "08:00";
                if (settings.dailyReminder) enableDailyReminder(dailyReminderTime);
                else setLocal({ ...settings, dailyReminderTime });
                setLocal(getSettings());
              }}
            />
          </label>
          {upcoming && <p className="muted">Next: {upcoming.title} · {formatWhen(upcoming.at)}</p>}
        </article>

        <article className="panel">
          <h2>Recent alerts</h2>
          {notices.length === 0 && <p className="muted">No alerts yet.</p>}
          {notices.map((notice) => (
            <div key={notice.id} className="notice">
              <strong>{notice.title}</strong>
              <span>{notice.body}</span>
            </div>
          ))}
        </article>
        <p className="contact-link"><Link to="/contact">Contact Smart Day support</Link></p>
      </div>
    </>
  );
}
