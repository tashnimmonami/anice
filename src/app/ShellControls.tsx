import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Search, Settings } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import type { AppearanceSettings } from "./appearance";
import {
  defaults,
  densities,
  type usePersonalization,
} from "./personalization";
import { GenerationField, TextSizeField } from "./PreferenceFields";
import { CommandPalette } from "./CommandPalette";
import { StyleSelector } from "./StyleSelector";
import { visibleCapabilities, notes, preview } from "./capabilities";
import { Button, Dialog, Input, State } from "../ui/Primitives";
import {
  noteWorkspace,
  preferredWorkspace,
} from "../features/local-notes/organization";

export function ShellControls({
  personalization,
  appearance,
}: {
  appearance: AppearanceSettings;
  personalization: ReturnType<typeof usePersonalization>;
}) {
  const {
    values: { noteSize, generation, studentMode },
    update,
    saveFailed,
  } = personalization;
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const term = query.trim().toLowerCase();
  const matches = visibleCapabilities(studentMode).filter((item) =>
    (item.title + " " + item.navLabel).toLowerCase().includes(term),
  );
  return (
    <header className="topbar">
      <div
        className="page-search"
        role="search"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setSearchOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setQuery("");
            setSearchOpen(false);
          }
        }}
      >
        <Search size={18} aria-hidden="true" />
        <Input
          type="search"
          placeholder="Find a workspace page…"
          aria-label="Search workspace pages"
          value={query}
          onFocus={() => setSearchOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setSearchOpen(true);
          }}
        />
        {searchOpen && term && (
          <div className="search-results">
            {matches.length ? (
              <ul>
                {matches.map((item) => (
                  <li key={item.id}>
                    <Link to={item.path} onClick={() => setQuery("")}>
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <State title="No pages found" />
            )}
          </div>
        )}
      </div>
      <div className="toolbar-actions">
        <CommandPalette studentMode={studentMode} />
        <QuickCapture />
        <Dialog
          title="Settings"
          trigger={<Settings size={19} aria-hidden="true" />}
        >
          {(close) => (
            <div className="settings-content">
              <fieldset className="appearance-options">
                <legend>Appearance</legend>
                <StyleSelector appearance={appearance} />
                <label className="black-canvas-option">
                  <input
                    type="checkbox"
                    checked={appearance.preference === "device"}
                    onChange={(event) =>
                      appearance.setMatchDevice(event.target.checked)
                    }
                  />
                  Match Device
                </label>
                {appearance.family === "expressive" && (
                  <label className="black-canvas-option">
                    <input
                      type="checkbox"
                      checked={appearance.blackCanvas}
                      onChange={(event) =>
                        appearance.setBlackCanvas(event.target.checked)
                      }
                    />
                    True-black canvas in Expressive Dark
                  </label>
                )}
              </fieldset>
              <fieldset className="appearance-options">
                <legend>Interface density</legend>
                <div className="appearance-choices">
                  {densities.map(({ value, label }) => (
                    <label key={value}>
                      <input
                        type="radio"
                        name="density"
                        value={value}
                        checked={appearance.density === value}
                        onChange={() => appearance.selectDensity(value)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <TextSizeField
                value={noteSize}
                onChange={(noteSize) => update({ noteSize })}
              />
              <p className="note-paper" style={{ fontSize: noteSize }}>
                A little room to think.
              </p>
              <GenerationField
                value={generation}
                onChange={(generation) => update({ generation })}
              />
              <label className="black-canvas-option">
                <input
                  type="checkbox"
                  checked={studentMode}
                  onChange={(event) =>
                    update({ studentMode: event.target.checked })
                  }
                />
                Student Mode
              </label>
              <ResetPersonalization
                onReset={() =>
                  update({
                    ...defaults,
                    studentMode,
                    onboarding: personalization.values.onboarding,
                  })
                }
              />
              {saveFailed && (
                <p role="status">
                  Personalization could not be saved. Your choices apply for
                  this visit.
                </p>
              )}
              <Button className="primary" onClick={close}>
                Done
              </Button>
            </div>
          )}
        </Dialog>
      </div>
    </header>
  );
}

function QuickCapture() {
  const navigate = useNavigate();
  const search = useLocation().search;
  const [capture, setCapture] = useState("");
  const pending = useRef(false);
  const mounted = useRef(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const create = useCallback(
    async (close?: () => void, text = "") => {
      if (pending.current) return;
      pending.current = true;
      setWorking(true);
      setError("");
      try {
        const { getLocalNotes } =
          await import("../features/local-notes/localNotes");
        const service = getLocalNotes();
        const params = new URLSearchParams(search);
        const open = params.get("note");
        const [personal, notesList] = await Promise.all([
          service.storage.openPersonalWorkspace(),
          open ? service.storage.listAllNotes() : Promise.resolve([]),
        ]);
        const selected = notesList.find(({ noteId }) => noteId === open);
        const wanted = selected
          ? noteWorkspace(selected)
          : (params.get("workspace") ?? preferredWorkspace());
        const workspace =
          (await service.storage.listWorkspaces()).find(
            ({ id }) => id === wanted,
          ) ?? personal;
        const note = await service.capture(workspace.id, text);
        if (mounted.current) {
          setCapture("");
          close?.();
          void navigate(notes.path + "?note=" + note.noteId, {
            state: { focusTitle: true },
          });
        }
      } catch {
        if (mounted.current)
          setError(
            "The note could not be created. Open Local notes to check storage and retry.",
          );
      } finally {
        pending.current = false;
        if (mounted.current) setWorking(false);
      }
    },
    [navigate, search],
  );

  useEffect(() => {
    mounted.current = true;
    function shortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        (event.metaKey || event.ctrlKey) &&
        event.altKey &&
        !event.shiftKey &&
        event.code === "KeyN"
      ) {
        event.preventDefault();
        void create();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => {
      mounted.current = false;
      window.removeEventListener("keydown", shortcut);
    };
  }, [create]);

  return (
    <>
      {error && (
        <p className="preference-notice" role="alert">
          {error}
        </p>
      )}
      <Dialog
        title="Quick capture"
        trigger={
          <>
            <Plus size={18} aria-hidden="true" />
            <span className="capture-label">Quick capture</span>
          </>
        }
      >
        {(close) => (
          <div className="quick-capture-form">
            <label>
              Thought or link
              <textarea
                rows={3}
                value={capture}
                onChange={(event) => setCapture(event.target.value)}
              />
            </label>
            <div className="actions">
              <Button
                className="primary"
                disabled={working}
                onClick={() => void create(close, capture)}
              >
                {working ? "Creating note…" : "Create quick note"}
              </Button>
              <Link
                className="action secondary"
                to={notes.path}
                onClick={close}
              >
                Open local notes
              </Link>
              <Link
                className="action secondary"
                to={preview.path}
                onClick={close}
              >
                View sample note
              </Link>
              {error && <p role="alert">{error}</p>}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

function ResetPersonalization({ onReset }: { onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [didReset, setDidReset] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);

  function finish(reset: boolean) {
    if (reset) onReset();
    setDidReset(reset);
    setConfirming(false);
    trigger.current?.focus();
  }

  return (
    <div className="reset-personalization">
      <Button
        ref={trigger}
        className="secondary"
        aria-expanded={confirming}
        onClick={() => {
          setConfirming(!confirming);
          setDidReset(false);
        }}
      >
        Reset personalization
      </Button>
      {confirming && (
        <div className="reset-confirmation">
          <p>
            Restore the default look and clear your generation choice. Your
            notes stay on this device.
          </p>
          <div className="appearance-choices">
            <Button ref={cancel} onClick={() => finish(false)}>
              Cancel
            </Button>
            <Button className="danger" onClick={() => finish(true)}>
              Reset preferences
            </Button>
          </div>
        </div>
      )}
      {didReset && <p role="status">Default preferences restored.</p>}
    </div>
  );
}
