import { describe, it, expect } from "vitest";
import {
  checkLearning,
  copyDeck,
  dailyQueue,
  emptyLearning,
  front,
  measured,
  schedule,
  solution,
  type Deck,
  type Flashcard,
} from "./learning";
const at = Date.parse("2026-12-13T00:30:00Z");
const deck: Deck = {
  id: "d",
  name: "Field methods",
  subject: "s",
  topic: "t",
  exam: "",
  tags: "field",
  category: "Methods",
};
const card: Flashcard = {
  id: "a",
  deck: "d",
  format: "Cloze deletion",
  question: "The sample is {{random}}.",
  answer: "",
  explanation: "",
  alternatives: [],
  note: "n",
};
const state = () => ({
  ...structuredClone(emptyLearning),
  decks: [deck],
  cards: [card, { ...card, id: "b" }],
});
describe("local learning", () => {
  it("replays FSRS grades and preserves due instants across zone and DST changes", async () => {
    const s = state(),
      first = await schedule(s, "a", 1, at);
    s.reviews.push(first);
    expect(first.due).toBeGreaterThan(at);
    expect(dailyQueue(s, first.due - 1, "Asia/Kolkata").due).toEqual([]);
    for (const zone of ["Asia/Kolkata", "America/New_York", "UTC"])
      expect(dailyQueue(s, first.due + 1, zone).due).toEqual([card]);
    await expect(schedule(s, "a", 2, at)).rejects.toThrow("scheduled");
    const next = await schedule(s, "a", 3, first.due);
    expect((await schedule(structuredClone(s), "a", 3, first.due)).due).toEqual(
      next.due,
    );
    s.reviews.push(next);
    expect(checkLearning(s)).toBe(s);
    s.reviews.pop();
    expect(dailyQueue(s, first.due, "UTC").due).toEqual([card]);
    s.reviews.push(first);
    expect(() => checkLearning(s)).toThrow();
  });
  it("counts limits across scopes using the selected civil day", async () => {
    const s = state();
    s.newLimit = 1;
    s.reviews.push(await schedule(s, "a", 3, at));
    const later = Date.parse("2026-12-13T06:00:00Z");
    expect(dailyQueue(s, later, "UTC", [s.cards[1]!]).queue).toHaveLength(0);
    expect(
      dailyQueue(s, later, "America/New_York", [s.cards[1]!]).queue,
    ).toHaveLength(1);
  });
  it("derives the five evidence states independently from self-assessment", async () => {
    const s = state();
    s.assessments.push({ topic: "t", level: "Strong recall" });
    expect(measured(s, [card], at)).toBe("Not studied");
    s.reviews.push(await schedule(s, "a", 3, at));
    expect(measured(s, [card], at)).toBe("Currently learning");
    for (let i = 1; i <= 2; i++)
      s.sessions.push({
        id: "quiz-" + i,
        at: at + i,
        answers: [{ card: "a", correct: true }],
      });
    expect(measured(s, [card], at + 5)).toBe("Strong recall");
    expect(measured(s, [card], s.reviews[0]!.due + 1)).toBe("Needs revision");
    for (let i = 1; i <= 3; i++)
      s.sessions.push({
        id: "retry-" + i,
        at: at + 10 + i,
        answers: [{ card: "a", correct: false }],
      });
    expect(measured(s, [card], at + 15)).toBe("Repeated difficulty");
  });
  it("copies cloze content and clears workspace references on import", () => {
    const s = state();
    const id = copyDeck(s, deck, [card], true);
    expect(s.cards.at(-1)).toMatchObject({ deck: id, note: "" });
    expect(s.decks.at(-1)?.topic).toBe("");
    expect(solution(card)).toBe("random");
    expect(front(card)).toBe("The sample is [ … ].");
    expect(() =>
      checkLearning({ ...s, cards: [{ ...card, question: "missing cloze" }] }),
    ).toThrow();
  });
});
