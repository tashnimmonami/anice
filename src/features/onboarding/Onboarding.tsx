import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, Laptop, Moon, Sun } from "lucide-react";
import {
  appearances,
  densities,
  families,
  type Personalization,
} from "../../app/personalization";
import { GenerationField, TextSizeField } from "../../app/PreferenceFields";
import { Button } from "../../ui/Primitives";

const familyDescriptions = {
  expressive: "Creative, colorful and contemporary.",
  professional: "Minimal, structured and elegant.",
};
const appearanceIcons = { light: Sun, dark: Moon, device: Laptop };

export function Onboarding({
  initial,
  deviceDark,
  onFinish,
}: {
  initial: Personalization;
  deviceDark: boolean;
  onFinish: (change: Partial<Personalization>) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const dark =
    draft.preference === "dark" ||
    (draft.preference === "device" && deviceDark);

  function update(change: Partial<Personalization>) {
    setDraft((current) => ({ ...current, ...change }));
  }

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    heading.current?.focus();
    return () => element?.close();
  }, []);

  function skip() {
    dialog.current?.close();
    onFinish({ onboarding: "skipped" });
  }

  return (
    <dialog
      className="onboarding"
      data-family={draft.family}
      data-appearance={dark ? "dark" : "light"}
      ref={dialog}
      aria-labelledby="onboarding-title"
      aria-describedby="onboarding-intro"
      onCancel={(event) => {
        event.preventDefault();
        skip();
      }}
    >
      <form
        className="onboarding-form"
        onSubmit={(event) => {
          event.preventDefault();
          dialog.current?.close();
          onFinish({ ...draft, onboarding: "completed" });
        }}
      >
        <div className="onboarding-body">
          <header className="onboarding-heading">
            <h1 id="onboarding-title" ref={heading} tabIndex={-1}>
              What should your workspace feel like?
            </h1>
            <p id="onboarding-intro">
              Compare two live previews. You can change your choices in
              Settings.
            </p>
          </header>
          <fieldset className="onboarding-fieldset">
            <legend className="sr-only">Style family</legend>
            <div className="onboarding-families">
              {families.map(({ value, label }) => (
                <label className="family-choice" key={value}>
                  <input
                    className="sr-only"
                    name="onboarding-family"
                    type="radio"
                    value={value}
                    aria-label={label}
                    aria-describedby={"description-" + value}
                    checked={draft.family === value}
                    onChange={() => update({ family: value })}
                  />
                  <span
                    className="style-preview"
                    data-family={value}
                    data-appearance={dark ? "dark" : "light"}
                    data-density={draft.density}
                    aria-hidden="true"
                  >
                    <span className="preview-toolbar">
                      <BookOpen size={15} /> <span>Workspace</span>
                      <span className="preview-toolbar-mark" />
                    </span>
                    <span className="preview-sheet">
                      <strong>Field notes</strong>
                      <span style={{ fontSize: draft.noteSize }}>
                        Ideas worth keeping.
                      </span>
                      <span className="preview-tag">Ideas</span>
                    </span>
                  </span>
                  <span className="family-caption">
                    <span className="family-copy">
                      <strong>{label}</strong>
                      <span id={"description-" + value}>
                        {familyDescriptions[value]}
                      </span>
                    </span>
                    <span className="family-indicator" aria-hidden="true">
                      <Check size={15} />
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="onboarding-options">
            <fieldset className="onboarding-fieldset">
              <legend>Appearance</legend>
              <div className="onboarding-choices">
                {appearances.map(({ value, label }) => {
                  const Icon = appearanceIcons[value];
                  return (
                    <label key={value}>
                      <input
                        className="sr-only"
                        type="radio"
                        name="onboarding-appearance"
                        value={value}
                        checked={draft.preference === value}
                        onChange={() => update({ preference: value })}
                      />
                      <span>
                        <Icon size={16} aria-hidden="true" /> {label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <fieldset className="onboarding-fieldset">
              <legend>Interface density</legend>
              <div className="onboarding-choices">
                {densities.map(({ value, label }) => (
                  <label key={value}>
                    <input
                      className="sr-only"
                      type="radio"
                      name="onboarding-density"
                      value={value}
                      checked={draft.density === value}
                      onChange={() => update({ density: value })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <TextSizeField
              value={draft.noteSize}
              onChange={(noteSize) => update({ noteSize })}
            />
            <GenerationField
              value={draft.generation}
              onChange={(generation) => update({ generation })}
            />
          </div>
        </div>
        <footer className="onboarding-actions">
          <Button className="primary" type="submit">
            Continue Locally Without an Account{" "}
            <ArrowRight size={18} aria-hidden="true" />
          </Button>
          <Button className="secondary" onClick={skip}>
            Skip onboarding
          </Button>
        </footer>
      </form>
    </dialog>
  );
}
