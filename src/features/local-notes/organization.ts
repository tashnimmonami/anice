import { isNoteVisible, type Collection } from "../../domain/workspaceAccess";
export {
  isNoteVisible,
  isWorkspaceVisible as isWorkspaceSearchable,
  searchableCollections,
  type Collection,
} from "../../domain/workspaceAccess";
import type {
  ContainerId,
  NoteId,
  NoteRecord,
  SmartFilter,
  WorkspaceId,
  WorkspaceItem,
  WorkspacePreferences,
} from "../../domain/workspace";

export const defaultWorkspacePreferences: WorkspacePreferences = {
  view: "list",
  sort: "created",
  direction: "descending",
  pinsFirst: true,
};

export const defaultSmartFilter: SmartFilter = {
  tags: [],
  tagMode: "all",
  dateField: "modified",
  statuses: [],
};

export const builtInTemplates = {
  blank: { label: "Blank", title: "Untitled note", sections: [] },
  lecture: {
    label: "Lecture",
    title: "Lecture notes",
    sections: ["Topic and objectives", "Key concepts", "Questions", "Review"],
  },
  meeting: {
    label: "Meeting",
    title: "Meeting notes",
    sections: ["Agenda", "Discussion", "Decisions", "Action items"],
  },
  journal: {
    label: "Journal",
    title: "Journal entry",
    sections: ["What happened", "Reflection", "Next steps"],
  },
  project: {
    label: "Project",
    title: "Project notes",
    sections: ["Goal", "Scope", "Milestones", "Risks and next steps"],
  },
  engineering: {
    label: "Engineering documentation",
    title: "Engineering documentation",
    sections: [
      "Context",
      "Requirements",
      "Design",
      "Verification",
      "Open questions",
    ],
  },
} as const;

export type BuiltInTemplate = keyof typeof builtInTemplates;

export type SmartFolder = Extract<WorkspaceItem, { kind: "smart-folder" }>;
export type SavedTemplate = Extract<WorkspaceItem, { kind: "template" }>;

export interface NoteSummary {
  title: string;
  excerpt: string;
  body: string;
  hashtags: readonly string[];
  links: readonly NoteId[];
}

export interface NoteLinkTarget {
  id: NoteId;
  title: string;
  workspace: WorkspaceId;
}

export const emptySummary: NoteSummary = {
  title: "Untitled note",
  excerpt: "",
  body: "",
  hashtags: [],
  links: [],
};

export function localDay(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function parseTags(value: string) {
  return [
    ...new Set(
      value
        .split(",")
        .map((tag) =>
          tag.trim().replace(/^#+/, "").normalize("NFKC").toLowerCase(),
        )
        .filter(Boolean),
    ),
  ];
}

export function noteTags(note: NoteRecord, summary?: NoteSummary) {
  return [...new Set([...(note.tags ?? []), ...(summary?.hashtags ?? [])])];
}

export function noteWorkspace(note: NoteRecord) {
  return note.locationWorkspaceId ?? note.workspaceId;
}

export function noteHref(id: NoteId) {
  return "/notes?note=" + encodeURIComponent(id);
}

export function linkedNoteId(href: string): NoteId | undefined {
  return /^\/notes\?note=([a-z0-9-]{1,100})$/i.exec(href)?.[1] as
    NoteId | undefined;
}

export function matchesSmartFolder(
  note: NoteRecord,
  filter: SmartFilter,
  summary?: NoteSummary,
) {
  if (note.trashedAt !== undefined) return false;
  const tags = noteTags(note, summary);
  if (filter.tags.length) {
    const hasTag = (tag: string) => tags.includes(tag);
    if (
      !(filter.tagMode === "all"
        ? filter.tags.every(hasTag)
        : filter.tags.some(hasTag))
    )
      return false;
  }
  const matchesDate =
    (!filter.from && !filter.through) ||
    (() => {
      const stamp =
        filter.dateField === "created"
          ? note.createdAt
          : (note.modifiedAt ?? note.createdAt);
      const day = localDay(new Date(stamp));
      return (
        (!filter.from || day >= filter.from) &&
        (!filter.through || day <= filter.through)
      );
    })();
  return (
    matchesDate && filter.statuses.every((status) => note[status] === true)
  );
}

export function collections(items: readonly WorkspaceItem[]): Collection[] {
  return items.filter(
    (item): item is Collection =>
      item.kind === "notebook" || item.kind === "folder",
  );
}

export function collectionRows(items: readonly Collection[]) {
  const rows: { item: Collection; depth: number }[] = [];
  function add(parentId: ContainerId | undefined, depth: number) {
    const children = items.filter(
      (item) =>
        (item.kind === "folder" ? item.parentId : undefined) === parentId,
    );
    children.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
    for (const item of children) {
      rows.push({ item, depth });
      add(item.id, depth + 1);
    }
  }
  add(undefined, 0);
  return rows;
}

export function sortNotes(
  notes: readonly NoteRecord[],
  sort: WorkspacePreferences,
  summaries: ReadonlyMap<NoteId, NoteSummary>,
) {
  return [...notes].sort((a, b) => {
    if (sort.pinsFirst && Boolean(a.pinned) !== Boolean(b.pinned))
      return a.pinned ? -1 : 1;
    let order: number;
    if (sort.sort === "title") {
      order = (summaries.get(a.noteId)?.title ?? "").localeCompare(
        summaries.get(b.noteId)?.title ?? "",
        undefined,
        { numeric: true },
      );
    } else if (sort.sort === "modified") {
      order = (a.modifiedAt ?? a.createdAt) - (b.modifiedAt ?? b.createdAt);
    } else {
      order = a.createdAt - b.createdAt;
    }
    return (
      (sort.direction === "descending" ? -order : order) ||
      a.noteId.localeCompare(b.noteId)
    );
  });
}

const activeWorkspaceKey = "anice.active-local-workspace";

export function preferredWorkspace(): WorkspaceId | undefined {
  try {
    return (
      (localStorage.getItem(activeWorkspaceKey) as WorkspaceId | null) ??
      undefined
    );
  } catch {
    return undefined;
  }
}

export function rememberWorkspace(id: WorkspaceId) {
  try {
    localStorage.setItem(activeWorkspaceKey, id);
  } catch {
    // Navigation remains usable if preferences cannot be written.
  }
}

export function isNoteSearchable(
  note: NoteRecord,
  allowed: ReadonlySet<ContainerId>,
) {
  return note.trashedAt === undefined && isNoteVisible(note, allowed);
}
