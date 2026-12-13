import { useLayoutEffect, useState } from "react";

import type { Personalization } from "./personalization";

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
const darkQuery = "(prefers-color-scheme: dark)";

export function useAppearance(
  { family, density, preference, blackCanvas }: Personalization,
  update: (change: Partial<Personalization>) => void,
) {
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

  return {
    preference,
    blackCanvas,
    family,
    density,
    deviceDark,
    label: current.label,
    style: current.value,
    selectStyle(value: string) {
      const next = styles.find((style) => style.value === value);
      if (next) update({ family: next.family, preference: next.appearance });
    },
    setMatchDevice(value: boolean) {
      update({ preference: value ? "device" : current.appearance });
    },
    selectDensity(value: Personalization["density"]) {
      update({ density: value });
    },
    setBlackCanvas(value: boolean) {
      update({ blackCanvas: value });
    },
  };
}

export type AppearanceSettings = ReturnType<typeof useAppearance>;
