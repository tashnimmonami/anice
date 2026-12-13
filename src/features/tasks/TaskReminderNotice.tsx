import { systemClock } from "../../platform/clock";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { getLocalNotes } from "../local-notes/localNotes";
import { taskNotifications } from "../../platform/taskNotifications";

export function TaskReminderNotice({ quiet = false }: { quiet?: boolean }) {
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let running = false;
    let queued = false;
    async function check() {
      if (!active || document.visibilityState !== "visible") return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        const due = await storage.dueTaskReminders(systemClock.wallTimeMs());
        if (!active) return;
        setCount(due.length);
        if (
          taskNotifications.enabled() &&
          document.visibilityState === "visible"
        ) {
          for (const { workspace, task } of due) {
            if (
              !active ||
              document.visibilityState !== "visible" ||
              !taskNotifications.enabled()
            )
              break;
            const at = task.reminder!.at;
            if (
              await storage.claimTaskReminder(
                workspace,
                task.id,
                task.occurrence,
                at,
              )
            )
              await taskNotifications.show(
                task.id + ":" + task.occurrence + ":" + at,
              );
          }
        }
      } catch {
        if (active && taskNotifications.enabled()) setFailed(true);
      } finally {
        running = false;
        if (queued) {
          queued = false;
          void check();
        }
      }
    }
    void check();
    const timer = window.setInterval(() => void check(), 15000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("task-notification-preference", check);
    const unsubscribe = storage.subscribe((change) => {
      if (change === "tasks" || change === "organization") void check();
    });
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("task-notification-preference", check);
      unsubscribe();
    };
  }, []);
  if (quiet) return null;
  return (
    <>
      {count > 0 && (
        <p className="preference-notice" role="status">
          {count === 1
            ? "One task reminder is due."
            : count + " task reminders are due."}{" "}
          <Link to="/tasks?view=reminders">Open reminders</Link>
        </p>
      )}
      {failed && (
        <p className="preference-notice" role="status">
          A browser reminder could not be delivered. Open Tasks to check
          reminders.
        </p>
      )}
    </>
  );
}
