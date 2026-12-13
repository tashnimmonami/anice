export const dashboardSizes = ["small", "medium", "large"] as const;
export type DashboardSize = (typeof dashboardSizes)[number];
export type DashboardWidget = { kind: string; size: DashboardSize };
export type DashboardLayout = readonly DashboardWidget[];

export const defaultDashboard: DashboardLayout = [
  { kind: "capture", size: "medium" },
  { kind: "today", size: "small" },
  { kind: "countdowns", size: "small" },
];

export const dashboardKey = "anice.dashboard";
export const dashboardSizeLabels: Record<DashboardSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
};

export function readDashboard(value: string | null): DashboardLayout {
  if (value === null) return defaultDashboard;
  const stored: unknown = JSON.parse(value);
  if (
    !stored ||
    typeof stored !== "object" ||
    !("version" in stored) ||
    stored.version !== 1
  )
    throw new Error("This dashboard layout could not be read by this version.");
  if (!("widgets" in stored) || !Array.isArray(stored.widgets))
    throw new Error("The saved dashboard layout is invalid.");
  const seen = new Set<string>();
  return (stored.widgets as unknown[]).map((entry) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !("kind" in entry) ||
      typeof entry.kind !== "string" ||
      !/^[a-z][a-z0-9-]{0,79}$/.test(entry.kind) ||
      seen.has(entry.kind) ||
      !("size" in entry) ||
      !dashboardSizes.includes(entry.size as DashboardSize)
    )
      throw new Error("The saved dashboard layout is invalid.");
    seen.add(entry.kind);
    return { kind: entry.kind, size: entry.size as DashboardSize };
  });
}

export function writeDashboard(layout: DashboardLayout) {
  return JSON.stringify({ version: 1, widgets: layout });
}

export function moveWidget(
  layout: DashboardLayout,
  kind: string,
  target: string,
) {
  const from = layout.findIndex((widget) => widget.kind === kind);
  const to = layout.findIndex((widget) => widget.kind === target);
  if (from < 0 || to < 0 || from === to) return layout;
  const moved = [...layout];
  const widget = layout[from]!;
  moved.splice(from, 1);
  moved.splice(to, 0, widget);
  return moved;
}
