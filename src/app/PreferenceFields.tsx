import { useId } from "react";
import {
  generations,
  maxNoteSize,
  minNoteSize,
  type Personalization,
} from "./personalization";

export function GenerationField({
  value,
  onChange,
}: {
  value: Personalization["generation"];
  onChange: (value: Personalization["generation"]) => void;
}) {
  const id = useId();
  return (
    <div className="generation-field">
      <label htmlFor={id}>
        Generation <span>(optional)</span>
      </label>
      <select
        id={id}
        className="input"
        value={value}
        aria-describedby={id + "-help"}
        onChange={(event) =>
          onChange(
            generations.find(({ value }) => value === event.target.value)
              ?.value ?? "",
          )
        }
      >
        <option value="">No selection</option>
        {generations.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <p id={id + "-help"}>
        These labels are approximate. Your choice stays on this device and has
        no effect on themes or access.
      </p>
    </div>
  );
}

export function TextSizeField({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="text-size-field">
      <label htmlFor={id}>Note text size</label>
      <div className="range-row">
        <input
          id={id}
          type="range"
          min={minNoteSize}
          max={maxNoteSize}
          value={value}
          onChange={(event) => onChange(event.target.valueAsNumber)}
          aria-valuetext={value + " pixels"}
        />
        <output htmlFor={id}>{value}px</output>
      </div>
    </div>
  );
}
