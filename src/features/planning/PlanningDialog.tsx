import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "../../ui/Primitives";

export function PlanningDialog({
  title,
  children,
  close,
  save,
}: {
  title: string;
  children: ReactNode;
  close(): void;
  save(data: FormData): Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="task-dialog planning-dialog"
      aria-labelledby={titleId}
      onClose={close}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <Button
          className="secondary"
          disabled={pending}
          onClick={() => ref.current?.close()}
        >
          Close
        </Button>
      </div>
      <form
        className="organization-form"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setError("");
          setPending(true);
          void save(data)
            .then(() => ref.current?.close())
            .catch((reason: unknown) => {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "This item could not be saved.",
              );
              setPending(false);
            });
        }}
      >
        {children}
        {error && <p role="alert">{error}</p>}
        <div>
          <Button className="primary" disabled={pending} type="submit">
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export function formValue(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}
