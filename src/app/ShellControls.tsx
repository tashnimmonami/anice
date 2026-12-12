import { useState } from "react";
import { Plus, Search, Settings } from "lucide-react";
import { Link } from "react-router";
import { densities, type AppearanceSettings } from "./appearance";
import { StyleSelector } from "./StyleSelector";
import { capabilities, preview } from "./capabilities";
import { Button, Dialog, Input, State } from "../ui/Primitives";

export function ShellControls({
  noteSize,
  setNoteSize,
  appearance,
}: {
  appearance: AppearanceSettings;
  noteSize: number;
  setNoteSize: (size: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const term = query.trim().toLowerCase();
  const matches = capabilities.filter((item) =>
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
            <>
              <p>
                Saving notes is planned for the offline notes phase. You can see
                the writing layout in Design Preview.
              </p>
              <div className="actions">
                <Link className="action" to={preview.path} onClick={close}>
                  View sample note
                </Link>
              </div>
            </>
          )}
        </Dialog>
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
              <label htmlFor="note-size">Note text size</label>
              <div className="range-row">
                <input
                  id="note-size"
                  type="range"
                  min={15}
                  max={24}
                  value={noteSize}
                  onChange={(event) => setNoteSize(event.target.valueAsNumber)}
                />
                <output htmlFor="note-size">{noteSize}px</output>
              </div>
              <p className="note-paper" style={{ fontSize: noteSize }}>
                A little room to think.
              </p>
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
