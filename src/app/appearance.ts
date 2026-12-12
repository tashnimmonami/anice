import { useLayoutEffect, useState } from "react";

export const densities = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
] as const;

type Family = (typeof styles)[number]["family"];
type Density = (typeof densities)[number]["value"];
type Appearance = "light" | "dark" | "device";
export const styles = [
  {
    value: "expressive-light",
    family: "expressive",
    appearance: "light",
    label: "Expressive Light",
  },
  {
    value: "expressive-dark",
    family: "expressive",
    appearance: "dark",
    label: "Expressive Dark",
  },
  {
    value: "professional-light",
    family: "professional",
    appearance: "light",
    label: "Professional Light",
  },
  {
    value: "professional-dark",
    family: "professional",
    appearance: "dark",
    label: "Professional Dark",
  },
] as const;
const familyKey = "anice.style-family";
const densityKey = "anice.density";
const appearanceKey = "anice.appearance";
const blackCanvasKey = "anice.black-canvas";
const darkQuery = "(prefers-color-scheme: dark)";

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Keep the in-memory preference when browser storage is unavailable.
  }
}

export function useAppearance() {
  const [family, setFamily] = useState<Family>(() =>
    read(familyKey) === "professional" ? "professional" : "expressive",
  );
  const [density, setDensity] = useState<Density>(() =>
    read(densityKey) === "compact" ? "compact" : "comfortable",
  );
  const [preference, setPreference] = useState<Appearance>(() => {
    const value = read(appearanceKey);
    return value === "light" || value === "dark" ? value : "device";
  });
  const [blackCanvas, setBlackCanvas] = useState(
    () => read(blackCanvasKey) === "true",
  );
  const [deviceDark, setDeviceDark] = useState(
    () => matchMedia(darkQuery).matches,
  );
  const dark = preference === "dark" || (preference === "device" && deviceDark);
  const current =
    styles.find(
      (style) =>
        style.family === family &&
        style.appearance === (dark ? "dark" : "light"),
    ) ?? styles[0];

  useLayoutEffect(() => {
    const media = matchMedia(darkQuery);
    const sync = () => setDeviceDark(media.matches);
    media.addEventListener("change", sync);
    sync();
    return () => media.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.family = family;
    root.dataset.density = density;
    root.dataset.appearance = dark ? "dark" : "light";
    root.toggleAttribute(
      "data-black-canvas",
      dark && family === "expressive" && blackCanvas,
    );
  }, [family, density, dark, blackCanvas]);

  function updatePreference(value: Appearance) {
    setPreference(value);
    save(appearanceKey, value);
  }

  return {
    preference,
    blackCanvas,
    family,
    density,
    label: current.label,
    style: current.value,
    selectStyle(value: string) {
      const next = styles.find((style) => style.value === value);
      if (!next) return;
      setFamily(next.family);
      save(familyKey, next.family);
      updatePreference(next.appearance);
    },
    setMatchDevice(value: boolean) {
      updatePreference(value ? "device" : current.appearance);
    },
    selectDensity(value: Density) {
      setDensity(value);
      save(densityKey, value);
    },
    setBlackCanvas(value: boolean) {
      setBlackCanvas(value);
      save(blackCanvasKey, String(value));
    },
  };
}

export type AppearanceSettings = ReturnType<typeof useAppearance>;
