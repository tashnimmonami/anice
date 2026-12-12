import { styles, type AppearanceSettings } from "./appearance";

export function StyleSelector({
  appearance,
}: {
  appearance: AppearanceSettings;
}) {
  return (
    <label className="style-selector">
      <span>Workspace style</span>
      <select
        className="input"
        value={appearance.style}
        onChange={(event) => appearance.selectStyle(event.target.value)}
      >
        {styles.map((style) => (
          <option key={style.value} value={style.value}>
            {style.label}
          </option>
        ))}
      </select>
    </label>
  );
}
