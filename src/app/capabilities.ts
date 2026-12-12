import type { Capability } from "../domain/capability";

export const overview = {
  id: "overview",
  path: "/",
  navLabel: "Overview",
  title: "Workspace overview",
  summary:
    "Open the workspace guide and find your way to each part of this build.",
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

export const capabilities = [overview, preview, directory, project] as const;
