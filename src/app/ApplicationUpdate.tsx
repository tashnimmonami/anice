import { useEffect, useState } from "react";

export function ApplicationUpdate() {
  const [status, setStatus] = useState<"waiting" | "failed">();
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null;
    function observe() {
      const worker = registration?.installing;
      if (!worker) return;
      installing?.removeEventListener("statechange", report);
      installing = worker;
      worker.addEventListener("statechange", report);
    }
    function report() {
      if (!active) return;
      if (registration?.waiting && navigator.serviceWorker.controller) {
        setStatus("waiting");
      } else if (installing?.state === "redundant" && !registration?.active) {
        setStatus("failed");
      }
    }
    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then(
        (workerRegistration) => {
          if (!active) return;
          registration = workerRegistration;
          observe();
          report();
          registration.addEventListener("updatefound", observe);
        },
        () => {
          if (active) setStatus("failed");
        },
      );
    return () => {
      active = false;
      registration?.removeEventListener("updatefound", observe);
      installing?.removeEventListener("statechange", report);
    };
  }, []);

  if (status === "waiting")
    return (
      <p className="preference-notice" role="status">
        Update ready. Save your work and close all app tabs to apply it.
      </p>
    );
  if (status === "failed")
    return (
      <p className="preference-notice" role="status">
        Offline app setup could not finish. Reopen the app while online to
        retry.
      </p>
    );
  return null;
}
