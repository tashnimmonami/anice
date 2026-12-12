import { useId, useState, type ReactNode } from "react";

export function Tabs({
  label,
  items,
}: {
  label: string;
  items: readonly { label: string; body: ReactNode }[];
}) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label}>
        {items.map((item, index) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            id={id + "-tab-" + index}
            aria-controls={id + "-panel-" + index}
            aria-selected={index === selected}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => {
              let next: number;
              switch (event.key) {
                case "ArrowLeft":
                  next = (index + items.length - 1) % items.length;
                  break;
                case "ArrowRight":
                  next = (index + 1) % items.length;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = items.length - 1;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              setSelected(next);
              document.getElementById(id + "-tab-" + next)?.focus();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.label}
          role="tabpanel"
          id={id + "-panel-" + index}
          aria-labelledby={id + "-tab-" + index}
          hidden={index !== selected}
          tabIndex={0}
        >
          {item.body}
        </div>
      ))}
    </>
  );
}
