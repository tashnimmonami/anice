import { useRef, useState } from "react";

export const families = [
  { value: "expressive", label: "Expressive" },
  { value: "professional", label: "Professional" },
] as const;
export const appearances = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "device", label: "Match Device" },
] as const;
export const densities = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
] as const;
export const generations = [
  { value: "gen-alpha", label: "Gen Alpha" },
  { value: "gen-z", label: "Gen Z" },
  { value: "millennials", label: "Millennials / Generation Y" },
  { value: "gen-x", label: "Generation X" },
  { value: "other", label: "Other" },
  { value: "prefer-not-to-say", label: "Prefer not to say" },
] as const;

export const minNoteSize = 15;
export const maxNoteSize = 24;

export interface Personalization {
  family: (typeof families)[number]["value"];
  preference: (typeof appearances)[number]["value"];
  density: (typeof densities)[number]["value"];
  noteSize: number;
  blackCanvas: boolean;
  studentMode: boolean;
  generation: (typeof generations)[number]["value"] | "";
  onboarding: "pending" | "completed" | "skipped";
}

export const defaults: Personalization = {
  family: "expressive",
  preference: "device",
  density: "comfortable",
  noteSize: 17,
  blackCanvas: false,
  studentMode: false,
  generation: "",
  onboarding: "pending",
};

const key = "anice.personalization";
const version = 1;

function readPersonalization(): {
  values: Personalization;
  writable: boolean;
} {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const stored = JSON.parse(raw) as Partial<
          Record<keyof Personalization | "version", unknown>
        > | null;
        if (stored?.version === version) {
          return { values: validate(stored), writable: true };
        }
        if (typeof stored?.version === "number" && stored.version > version) {
          return {
            values: { ...defaults, onboarding: "skipped" },
            writable: false,
          };
        }
      } catch {
        // A malformed record can be recovered using the previous keys.
      }
    }

    const family = localStorage.getItem("anice.style-family");
    const preference = localStorage.getItem("anice.appearance");
    const density = localStorage.getItem("anice.density");
    const noteSize = Number(localStorage.getItem("anice.note-text-size"));
    const blackCanvas = localStorage.getItem("anice.black-canvas");
    const validSize =
      Number.isInteger(noteSize) &&
      noteSize >= minNoteSize &&
      noteSize <= maxNoteSize;
    const returning =
      families.some(({ value }) => value === family) ||
      appearances.some(({ value }) => value === preference) ||
      densities.some(({ value }) => value === density) ||
      validSize ||
      blackCanvas === "true" ||
      blackCanvas === "false";

    return {
      values: validate({
        family,
        preference,
        density,
        noteSize,
        blackCanvas: blackCanvas === "true",
        onboarding: returning ? "skipped" : "pending",
      }),
      writable: true,
    };
  } catch {
    return { values: defaults, writable: false };
  }
}

function validate(
  stored: Partial<Record<keyof Personalization, unknown>>,
): Personalization {
  const {
    family,
    preference,
    density,
    noteSize,
    blackCanvas,
    studentMode,
    generation,
    onboarding,
  } = stored;
  return {
    family: family === "professional" ? family : defaults.family,
    preference:
      preference === "light" || preference === "dark"
        ? preference
        : defaults.preference,
    density: density === "compact" ? density : defaults.density,
    noteSize:
      typeof noteSize === "number" &&
      Number.isInteger(noteSize) &&
      noteSize >= minNoteSize &&
      noteSize <= maxNoteSize
        ? noteSize
        : defaults.noteSize,
    blackCanvas: blackCanvas === true,
    studentMode: studentMode === true,
    generation:
      generations.find(({ value }) => value === generation)?.value ?? "",
    onboarding:
      onboarding === "completed" || onboarding === "skipped"
        ? onboarding
        : defaults.onboarding,
  };
}

export function usePersonalization() {
  const [values, setValues] = useState(() => readPersonalization().values);
  const [saveFailed, setSaveFailed] = useState(false);
  const unsaved = useRef<Partial<Personalization>>({});

  function update(change: Partial<Personalization>) {
    const stored = readPersonalization();
    const pending = { ...unsaved.current, ...change };
    const next = { ...(stored.writable ? stored.values : values), ...pending };
    setValues(next);
    if (stored.writable) {
      try {
        localStorage.setItem(key, JSON.stringify({ version, ...next }));
        unsaved.current = {};
        setSaveFailed(false);
        return;
      } catch {
        // Retain pending changes for the next save attempt.
      }
    }
    unsaved.current = pending;
    setSaveFailed(true);
  }

  return { values, update, saveFailed };
}
