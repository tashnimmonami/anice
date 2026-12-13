import { LearningWidget } from "../learning/LearningWidgets";
import { HabitsWidget, MilestonesWidget } from "../planning/PlanningWidgets";
import type { ComponentType } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Flag,
  CalendarClock,
  Clock,
  Hourglass,
  ListTodo,
  NotebookPen,
  Pin,
  Timer,
  TimerReset,
  type LucideIcon,
} from "lucide-react";
import {
  Countdowns,
  PinnedNotes,
  QuickNote,
  StudySummaries,
  TimingWidget,
  TodayTasks,
  UpcomingEvents,
} from "./DashboardWidgets";
import type { DashboardSize } from "./dashboardLayout";
import type { DashboardData } from "./useDashboardWorkspace";

type WidgetDefinition = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  defaultSize: DashboardSize;
} & (
  | {
      source: "workspace";
      View: ComponentType<{ data: DashboardData; size: DashboardSize }>;
    }
  | { source: "device"; View: ComponentType }
);

// Feature-owned views can register here as their data sources become available.
// Native implementations use the domain TimerPort and CountdownWidgetPort.
export const widgetRegistry: readonly WidgetDefinition[] = [
  ...[
    [
      "daily-reviews",
      "Daily reviews",
      "See today’s ratings and available reviews.",
    ],
    ["cards-due", "Cards due", "Check due and new flashcards."],
    [
      "learning-progress",
      "Learning progress",
      "See recall evidence across decks.",
    ],
    [
      "revision-stats",
      "Revision statistics",
      "See review totals and quiz accuracy.",
    ],
  ].map(([id, title, description]) => ({
    id: id!,
    title: title!,
    description: description!,
    icon: BookOpenCheck,
    defaultSize: "small" as const,
    source: "workspace" as const,
    View: ({ data }: { data: DashboardData }) => (
      <LearningWidget data={data} metric={id!} />
    ),
  })),
  {
    id: "capture",
    title: "Quick note capture",
    description: "Save text or a link to your Inbox.",
    icon: NotebookPen,
    defaultSize: "medium",
    source: "workspace",
    View: QuickNote,
  },
  {
    id: "pinned",
    title: "Pinned notes",
    description: "Open the notes you’ve pinned.",
    icon: Pin,
    defaultSize: "small",
    source: "workspace",
    View: PinnedNotes,
  },
  {
    id: "today",
    title: "Today’s tasks",
    description: "See and complete tasks due today.",
    icon: ListTodo,
    defaultSize: "small",
    source: "workspace",
    View: TodayTasks,
  },
  {
    id: "events",
    title: "Upcoming events",
    description: "See your next timed calendar entries.",
    icon: CalendarClock,
    defaultSize: "medium",
    source: "workspace",
    View: UpcomingEvents,
  },
  {
    id: "countdowns",
    title: "Countdowns",
    description: "Check how long remains for active countdowns.",
    icon: Hourglass,
    defaultSize: "small",
    source: "workspace",
    View: Countdowns,
  },
  {
    id: "pomodoro",
    title: "Pomodoro",
    description: "Start, pause or resume a focus session.",
    icon: Timer,
    defaultSize: "medium",
    source: "device",
    View: () => <TimingWidget tool="pomodoro" />,
  },
  {
    id: "stopwatch",
    title: "Stopwatch",
    description: "Track elapsed time with the shared stopwatch.",
    icon: TimerReset,
    defaultSize: "small",
    source: "device",
    View: () => <TimingWidget tool="stopwatch" />,
  },
  {
    id: "clocks",
    title: "Digital and world clocks",
    description: "Check local time and your saved time zones.",
    icon: Clock,
    defaultSize: "medium",
    source: "device",
    View: () => <TimingWidget tool="clocks" />,
  },
  {
    id: "habits",
    title: "Habits",
    description: "Check scheduled habits and due reminders.",
    icon: CheckCircle2,
    defaultSize: "small",
    source: "workspace",
    View: HabitsWidget,
  },
  {
    id: "milestones",
    title: "Milestones",
    description: "See milestones from your active plans.",
    icon: Flag,
    defaultSize: "small",
    source: "workspace",
    View: MilestonesWidget,
  },
  {
    id: "study",
    title: "Study summaries",
    description: "See examinations, subjects and linked revision plans.",
    icon: BookOpenCheck,
    defaultSize: "medium",
    source: "workspace",
    View: StudySummaries,
  },
];

export function getWidget(kind: string) {
  return widgetRegistry.find(({ id }) => id === kind);
}
