import type { WorkspaceItem } from "./workspace";
import { dayAt, localZone } from "./tasks";

export const formats = [
  "Question and answer",
  "Cloze deletion",
  "Short answer",
  "Quiz",
  "Multiple choice",
] as const;
export const grades = ["Again", "Hard", "Good", "Easy"] as const;
export const levels = [
  "Not studied",
  "Currently learning",
  "Strong recall",
  "Needs revision",
  "Repeated difficulty",
] as const;
export type Level = (typeof levels)[number];
export type Grade = 1 | 2 | 3 | 4;
export interface Deck {
  id: string;
  name: string;
  subject: string;
  topic: string;
  exam: string;
  tags: string;
  category: string;
}
export interface CardDraft {
  format: (typeof formats)[number];
  question: string;
  answer: string;
  alternatives: string[];
  explanation: string;
  note: string;
}
export interface Flashcard extends CardDraft {
  id: string;
  deck: string;
}
export interface Review {
  id: string;
  card: string;
  at: number;
  due: number;
  grade: Grade;
  first: boolean;
}
export interface Session {
  id: string;
  at: number;
  answers: { card: string; correct: boolean }[];
}
export interface Learning {
  kind: "learning";
  id: "recall";
  revision: number;
  decks: Deck[];
  cards: Flashcard[];
  reviews: Review[];
  sessions: Session[];
  model: "FSRS-7";
  retention: number;
  newLimit: number;
  reviewLimit: number;
  topicRevisions?: { id: string; topic: string; at: number }[];
  assessments: { topic: string; level: Level }[];
}
export interface LearningDraftProvider {
  generate(source: string): Promise<readonly CardDraft[]>;
}
export const emptyLearning: Learning = {
  kind: "learning",
  id: "recall",
  revision: 0,
  decks: [],
  cards: [],
  reviews: [],
  sessions: [],
  model: "FSRS-7",
  retention: 0.9,
  newLimit: 20,
  reviewLimit: 100,
  assessments: [],
};
export function learningOf(items: readonly WorkspaceItem[]) {
  return items.find((i) => i.kind === "learning") ?? emptyLearning;
}
export function latestReviews(state: Learning) {
  return new Map(state.reviews.map((r) => [r.card, r]));
}
export function dailyQueue(
  state: Learning,
  now: number,
  zone = localZone(),
  cards = state.cards,
) {
  const day = dayAt(now, zone),
    latest = latestReviews(state);
  const start = day.toZonedDateTime(zone).epochMilliseconds;
  const end = day.add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds;
  const today = state.reviews.filter((r) => r.at >= start && r.at < end);
  const fresh = cards.filter((c) => !latest.has(c.id));
  const due = cards
    .filter((c) => (latest.get(c.id)?.due ?? Infinity) <= now)
    .sort((a, b) => latest.get(a.id)!.due - latest.get(b.id)!.due);
  return {
    fresh,
    due,
    overdue: due.filter((c) => latest.get(c.id)!.due < start),
    today,
    queue: [
      ...due.slice(
        0,
        Math.max(0, state.reviewLimit - today.filter((r) => !r.first).length),
      ),
      ...fresh.slice(
        0,
        Math.max(0, state.newLimit - today.filter((r) => r.first).length),
      ),
    ],
  };
}
export async function schedule(
  state: Learning,
  card: string,
  grade: Grade,
  at: number,
): Promise<Review> {
  const { DefaultScheduler } = await import("ts-fsrs");
  const scheduler = await DefaultScheduler({
    version: state.model,
    desiredRetention: state.retention,
    enableFuzz: false,
  });
  const history = state.reviews.filter((r) => r.card === card);
  if ((history.at(-1)?.due ?? 0) > at)
    throw new Error("This card is already scheduled.");
  let previous = scheduler.newCard({ now: new Date(history[0]?.at ?? at) });
  for (const r of history)
    previous = scheduler.review({
      card: previous,
      now: new Date(r.at),
      grade: r.grade,
    }).card;
  const next = scheduler.review({
    card: previous,
    grade,
    now: new Date(at),
  }).card;
  return {
    id: crypto.randomUUID(),
    card,
    grade,
    at,
    due: next.dueAt.getTime(),
    first: history.length === 0,
  };
}
export function measured(
  state: Learning,
  cards: Flashcard[],
  now: number,
): Level {
  const ids = new Set(cards.map((c) => c.id));
  const evidence = [
    ...state.reviews
      .filter((r) => ids.has(r.card))
      .map((r) => ({ at: r.at, good: r.grade >= 3 })),
    ...state.sessions.flatMap((s) =>
      s.answers
        .filter((a) => ids.has(a.card))
        .map((a) => ({ at: s.at, good: a.correct })),
    ),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);
  if (!evidence.length) return levels[0];
  const misses = evidence.filter((e) => !e.good).length;
  if (misses >= 3 && misses * 2 >= evidence.length) return levels[4];
  const latest = latestReviews(state);
  if (
    !evidence[0]!.good ||
    cards.some((c) => (latest.get(c.id)?.due ?? Infinity) < now)
  )
    return levels[3];
  if (
    evidence.length >= 3 &&
    misses === 0 &&
    cards.every((c) => latest.has(c.id))
  )
    return levels[2];
  return levels[1];
}
export function shuffle<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
export function front(c: CardDraft) {
  return c.format === "Cloze deletion"
    ? c.question.replace(/\{\{(.+?)\}\}/g, "[ … ]")
    : c.question;
}
export function solution(c: CardDraft) {
  return c.format === "Cloze deletion"
    ? [...c.question.matchAll(/\{\{(.+?)\}\}/g)].map((m) => m[1]).join(", ")
    : c.answer;
}
function requireValue(ok: unknown): asserts ok {
  if (!ok)
    throw new Error("Invalid learning data. Check the fields and file format.");
}
const str = (x: unknown) => typeof x === "string" && x.length <= 20000;
const id = (x: unknown) =>
  typeof x === "string" && /^[a-z0-9-]{1,100}$/i.test(x);
const list = (x: unknown) => Array.isArray(x) && x.length <= 50000;
const unique = (rows: { id: string }[]) =>
  new Set(rows.map((r) => r.id)).size === rows.length;
export function checkDeck(d: Deck) {
  requireValue(
    d &&
      id(d.id) &&
      [d.name, d.subject, d.topic, d.exam, d.tags, d.category].every(str) &&
      d.name.trim(),
  );
}
export function checkCard(c: Flashcard) {
  requireValue(
    c &&
      id(c.id) &&
      id(c.deck) &&
      formats.includes(c.format) &&
      [c.question, c.answer, c.note, c.explanation].every(str) &&
      c.question.trim() &&
      list(c.alternatives) &&
      c.alternatives.every((a) => str(a) && a.trim()),
  );
  requireValue(solution(c).trim());
  if (c.format === "Multiple choice" || c.format === "Quiz")
    requireValue(
      c.alternatives.length &&
        new Set(
          [c.answer, ...c.alternatives].map((a) => a.trim().toLowerCase()),
        ).size ===
          c.alternatives.length + 1,
    );
}
export function checkLearning(raw: unknown): Learning {
  const s = raw as Learning;
  requireValue(
    s &&
      s.kind === "learning" &&
      s.id === "recall" &&
      Number.isSafeInteger(s.revision) &&
      s.revision >= 0 &&
      s.model === "FSRS-7" &&
      s.retention === 0.9 &&
      [s.newLimit, s.reviewLimit].every(
        (n) => Number.isInteger(n) && n >= 0 && n <= 9999,
      ),
  );
  requireValue(
    [s.decks, s.cards, s.reviews, s.sessions, s.assessments].every(list) &&
      [s.decks, s.cards, s.reviews, s.sessions].every(unique),
  );
  s.decks.forEach(checkDeck);
  const decks = new Set(s.decks.map((d) => d.id));
  s.cards.forEach((c) => {
    checkCard(c);
    requireValue(decks.has(c.deck));
  });
  const cards = new Set(s.cards.map((c) => c.id)),
    latest = new Map<string, Review>();
  for (const r of s.reviews) {
    const prior = latest.get(r.card);
    requireValue(
      id(r.id) &&
        cards.has(r.card) &&
        [1, 2, 3, 4].includes(r.grade) &&
        Number.isSafeInteger(r.at) &&
        r.at >= 0 &&
        Number.isSafeInteger(r.due) &&
        r.due > r.at &&
        r.due < 8.64e15 &&
        r.at >= (prior?.due ?? 0) &&
        r.first === !prior,
    );
    latest.set(r.card, r);
  }
  for (const session of s.sessions)
    requireValue(
      id(session.id) &&
        Number.isSafeInteger(session.at) &&
        session.at >= 0 &&
        session.at < 8.64e15 &&
        list(session.answers) &&
        session.answers.length &&
        session.answers.every(
          (a) => id(a.card) && typeof a.correct === "boolean",
        ),
    );
  const revisions = s.topicRevisions ?? [];
  requireValue(
    list(revisions) &&
      unique(revisions) &&
      revisions.every(
        (r) =>
          id(r.id) &&
          id(r.topic) &&
          Number.isSafeInteger(r.at) &&
          r.at >= 0 &&
          r.at < 8.64e15,
      ),
  );
  requireValue(
    s.assessments.every((a) => id(a.topic) && levels.includes(a.level)),
  );
  return s;
}
export function copyDeck(
  state: Learning,
  deck: Deck,
  cards: Flashcard[],
  imported = false,
) {
  checkDeck(deck);
  cards.forEach(checkCard);
  const destination = {
    ...deck,
    id: crypto.randomUUID(),
    name: imported ? deck.name : deck.name + " (copy)",
  };
  if (imported) {
    destination.subject = "";
    destination.topic = "";
    destination.exam = "";
  }
  state.decks.push(destination);
  state.cards.push(
    ...cards.map((c) => ({
      ...c,
      deck: destination.id,
      id: crypto.randomUUID(),
      note: imported ? "" : c.note,
    })),
  );
  return destination.id;
}
