import {
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { X } from "lucide-react";

export function Button({
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={"button " + className} />;
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={"card " + className}>{children}</section>;
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className="input" />;
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}

export function Tooltip({
  text,
  children,
}: {
  text: string;
  children: ReactNode;
}) {
  const id = useId();
  const [dismissed, setDismissed] = useState(false);
  return (
    <span
      className="tooltip-wrap"
      data-dismissed={dismissed}
      onBlur={() => setDismissed(false)}
      onPointerEnter={() => setDismissed(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDismissed(true);
      }}
    >
      <span className="tooltip-target" aria-describedby={id} tabIndex={0}>
        {children}
      </span>
      <span className="tooltip" id={id} role="tooltip">
        {text}
      </span>
    </span>
  );
}

export function Menu({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="menu"
      role="group"
      aria-label={typeof label === "string" ? label : undefined}
    >
      {children}
    </div>
  );
}

export function Dropdown({
  label,
  children,
  resetKey,
  accessibleLabel,
}: {
  label: ReactNode;
  children: ReactNode;
  resetKey?: string;
  accessibleLabel: string;
}) {
  return (
    <details
      key={resetKey}
      className="dropdown"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          event.currentTarget.open = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false;
      }}
    >
      <summary aria-label={accessibleLabel}>{label}</summary>
      <Menu label="Available views">{children}</Menu>
    </details>
  );
}

export function Dialog({
  title,
  trigger,
  triggerLabel,
  triggerClassName,
  children,
}: {
  title: string;
  trigger: ReactNode;
  triggerLabel?: string;
  triggerClassName?: string;
  children: (close: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restoreSelection = useRef<(() => void) | undefined>(undefined);
  const id = useId();
  const close = () => dialog.current?.close();

  function open() {
    const selection = window.getSelection();
    if (
      selection?.anchorNode &&
      selection.focusNode &&
      !selection.isCollapsed
    ) {
      const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
      restoreSelection.current = () => {
        if (anchorNode.isConnected && focusNode.isConnected) {
          selection.setBaseAndExtent(
            anchorNode,
            anchorOffset,
            focusNode,
            focusOffset,
          );
        }
      };
    }
    dialog.current?.showModal();
  }

  function restoreContext() {
    restoreSelection.current?.();
    restoreSelection.current = undefined;
  }
  return (
    <>
      <Button
        className={
          triggerClassName ??
          (title === "Quick capture" ? "primary" : "icon-button")
        }
        aria-haspopup="dialog"
        aria-label={triggerLabel ?? title}
        onClick={open}
      >
        {trigger}
      </Button>
      <dialog ref={dialog} aria-labelledby={id} onClose={restoreContext}>
        <div className="dialog-heading">
          <h2 id={id}>{title}</h2>
          <Button
            className="icon-button"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={20} />
          </Button>
        </div>
        {children(close)}
      </dialog>
    </>
  );
}

export function State({
  title,
  children,
  kind = "empty",
}: {
  title: string;
  children?: ReactNode;
  kind?: "empty" | "loading" | "error" | "offline";
}) {
  return (
    <div
      className={"state state-" + kind}
      role={kind === "error" ? "alert" : "status"}
    >
      {kind === "loading" && <span className="spinner" aria-hidden="true" />}
      <h2>{title}</h2>
      {children}
    </div>
  );
}
