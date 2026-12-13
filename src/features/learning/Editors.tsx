import { useStudySources } from "../student/studySources";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Input } from "../../ui/Primitives";
import {
  formats,
  type Deck,
  type Flashcard,
  type CardDraft,
} from "../../domain/learning";
import { academicOf } from "../../domain/student";
import type { DashboardData } from "../overview/useDashboardWorkspace";

export function LearningDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="learning-dialog"
    >
      <div className="dialog-heading">
        <h2>{title}</h2>
        <Button className="secondary" onClick={close}>
          Close
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function DeckEditor({
  data,
  initial,
  save,
}: {
  data: DashboardData;
  initial: Deck;
  save(d: Deck): void;
}) {
  const [d, set] = useState(initial),
    rows = data.items.filter((i) => i.kind === "academic");
  const field = (k: keyof Deck, v: string) =>
    set({ ...d, [k]: v, ...(k === "subject" && { topic: "" }) });
  return (
    <form
      className="recall-form"
      onSubmit={(e) => {
        e.preventDefault();
        save(d);
      }}
    >
      <label>
        Deck name
        <Input
          autoFocus
          required
          maxLength={160}
          value={d.name}
          onChange={(e) => field("name", e.target.value)}
        />
      </label>
      <label>
        Subject
        <select
          className="input"
          value={d.subject}
          onChange={(e) => field("subject", e.target.value)}
        >
          <option value="">Independent deck</option>
          {academicOf(rows, "subject").map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Syllabus topic
        <select
          className="input"
          value={d.topic}
          onChange={(e) => field("topic", e.target.value)}
        >
          <option value="">Whole subject</option>
          {academicOf(rows, "topic")
            .filter((t) => t.parentId === d.subject)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Exam countdown
        <select
          className="input"
          value={d.exam}
          onChange={(e) => field("exam", e.target.value)}
        >
          <option value="">None</option>
          {data.countdowns
            .filter((c) => c.category === "exam")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Category
        <Input
          value={d.category}
          onChange={(e) => field("category", e.target.value)}
        />
      </label>
      <label>
        Tags (comma separated)
        <Input value={d.tags} onChange={(e) => field("tags", e.target.value)} />
      </label>
      <Button type="submit" className="primary">
        Save deck
      </Button>
    </form>
  );
}
export function CardEditor({
  data,
  initial,
  decks,
  save,
}: {
  data: DashboardData;
  initial: Flashcard;
  decks: Deck[];
  save(c: Flashcard): void;
}) {
  const [c, set] = useState(initial);
  const notes = useStudySources(data, true).filter(
    (s) => s.link.type === "lecture",
  );
  const field = (k: keyof CardDraft, v: string | string[]) =>
    set({ ...c, [k]: v });
  return (
    <form
      className="recall-form"
      onSubmit={(e) => {
        e.preventDefault();
        save({
          ...c,
          alternatives: c.alternatives.map((a) => a.trim()).filter(Boolean),
        });
      }}
    >
      <label>
        Destination deck
        <select
          className="input"
          value={c.deck}
          onChange={(e) => set({ ...c, deck: e.target.value })}
        >
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Source note
        <select
          className="input"
          value={c.note}
          onChange={(e) => field("note", e.target.value)}
        >
          <option value="">No linked note</option>
          {notes.map((n) => (
            <option key={n.link.id} value={n.link.id}>
              {n.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Card type
        <select
          className="input"
          value={c.format}
          onChange={(e) => field("format", e.target.value)}
        >
          {formats.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <label>
        {c.format === "Cloze deletion"
          ? "Passage (enclose hidden words in {{braces}})"
          : "Question"}
        <textarea
          className="input"
          required
          autoFocus
          value={c.question}
          onChange={(e) => field("question", e.target.value)}
        />
      </label>
      {c.format !== "Cloze deletion" && (
        <label>
          Correct answer
          <textarea
            className="input"
            required
            value={c.answer}
            onChange={(e) => field("answer", e.target.value)}
          />
        </label>
      )}
      {["Multiple choice", "Quiz"].includes(c.format) && (
        <label>
          Incorrect choices (one per line)
          <textarea
            className="input"
            required
            value={c.alternatives.join("\n")}
            onChange={(e) => field("alternatives", e.target.value.split("\n"))}
          />
        </label>
      )}
      <label>
        Answer explanation
        <textarea
          className="input"
          value={c.explanation}
          onChange={(e) => field("explanation", e.target.value)}
        />
      </label>
      <Button type="submit" className="primary">
        Save card
      </Button>
    </form>
  );
}
