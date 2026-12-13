import type { NotificationPort } from "./ports";

const setting = "anice.task-notifications";
async function permission(): ReturnType<NotificationPort["permission"]> {
  if (!("Notification" in window) || !window.isSecureContext)
    return "unsupported";
  return Notification.permission === "default"
    ? "prompt"
    : Notification.permission;
}

export const taskNotifications: Pick<
  NotificationPort,
  "permission" | "requestPermission"
> & {
  enabled(): boolean;
  disable(): void;
  show(tag: string): Promise<void>;
} = {
  permission,
  async requestPermission() {
    if ((await permission()) === "unsupported") return;
    const granted =
      Notification.permission === "granted" ||
      (await Notification.requestPermission()) === "granted";
    if (granted) localStorage.setItem(setting, "on");
  },
  enabled() {
    try {
      return (
        "Notification" in window &&
        Notification.permission === "granted" &&
        localStorage.getItem(setting) === "on"
      );
    } catch {
      return false;
    }
  },
  disable() {
    localStorage.removeItem(setting);
  },
  async show(tag) {
    if (!taskNotifications.enabled()) return;
    const worker = await navigator.serviceWorker?.getRegistration();
    const options = { body: "Open Tasks to see your reminders.", tag };
    if (worker?.active) await worker.showNotification("Task reminder", options);
    else new Notification("Task reminder", options);
  },
};
