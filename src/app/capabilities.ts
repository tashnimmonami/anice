import type { Capability } from "../domain/capability";

export const overview = {
  id: "overview",
  path: "/",
  navLabel: "Overview",
  title: "Workspace overview",
  summary:
    "Customize your home dashboard with local notes, tasks and timing tools.",
} as const satisfies Capability;

export const directory = {
  id: "capabilities",
  path: "/capabilities",
  navLabel: "Capabilities",
  title: "Capability directory",
  summary: "Explore the features available in your workspace.",
} as const satisfies Capability;

export const project = {
  id: "project",
  path: "/project",
  navLabel: "Project guide",
  title: "Project guide",
  summary:
    "Read about this build, its license and the open-source tools behind it.",
} as const satisfies Capability;

export const preview = {
  id: "design-preview",
  path: "/design-preview",
  navLabel: "Design Preview",
  title: "Design Preview",
  summary: "Explore the Expressive Light dashboard using fictional examples.",
} as const satisfies Capability;

export const notes = {
  id: "local-notes",
  path: "/notes",
  navLabel: "Local notes",
  title: "Local notes",
  summary: "Create and reopen notes stored on this device.",
} as const satisfies Capability;

export const tasks = {
  id: "tasks",
  path: "/tasks",
  navLabel: "Tasks",
  title: "Tasks",
  summary: "Plan tasks, deadlines and reminders in a local calendar.",
} as const satisfies Capability;

export const planning = {
  id: "planning",
  path: "/planning",
  navLabel: "Planning",
  title: "Planning",
  summary: "Track habits, goals, learning roadmaps and project milestones.",
} as const satisfies Capability;

export const timing = {
  id: "timing",
  path: "/timing",
  navLabel: "Timing",
  title: "Timing",
  summary:
    "Run focus sessions and a stopwatch, and check local and world clocks.",
} as const satisfies Capability;

export const focusRoom = {
  id: "focus-room",
  path: "/focus-room",
  navLabel: "Focus Room",
  title: "Focus Room",
  summary:
    "Focus with a minimal timer, a session goal and optional ambient sound.",
} as const satisfies Capability;

export const activity = {
  id: "activity",
  path: "/activity",
  navLabel: "Activity",
  title: "Activity",
  summary: "Review your private activity calendar, timeline and reports.",
} as const satisfies Capability;

export const graph = {
  id: "graph",
  path: "/graph",
  navLabel: "Graph",
  title: "Knowledge graph",
  summary: "Explore saved note links and backlinks in two dimensions.",
} as const satisfies Capability;

export const learning = {
  id: "learning",
  path: "/learning",
  navLabel: "Flashcards",
  title: "Active recall",
  summary: "Create decks, review due cards and practice quizzes offline.",
} as const satisfies Capability;
export const capabilities = [
  overview,
  learning,
  notes,
  graph,
  tasks,
  planning,
  timing,
  focusRoom,
  activity,
  preview,
  directory,
  project,
] as const;

export const student = {
  id: "student",
  path: "/student",
  navLabel: "Student",
  title: "Student Mode",
  summary:
    "Organize courses and revision, and calculate academic results using your institution’s rules.",
} as const satisfies Capability;

export function visibleCapabilities(studentMode: boolean) {
  return studentMode ? [...capabilities, student] : capabilities;
}
