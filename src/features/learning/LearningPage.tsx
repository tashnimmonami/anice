import { useState, useRef } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router";
import { Layers, RotateCcw } from "lucide-react";
import { Button, Input } from "../../ui/Primitives";
import { academicOf } from "../../domain/student";
import {
  copyDeck,
  dailyQueue,
  front,
  grades,
  latestReviews,
  learningOf,
  solution,
  schedule,
  type Deck,
  type Flashcard,
  type Grade,
  type Learning,
} from "../../domain/learning";
import type { WorkspaceId } from "../../domain/workspace";
import { localZone } from "../../domain/tasks";
import { getLocalNotes } from "../local-notes/localNotes";
import { downloadPortable } from "../local-notes/notePortability";
import {
  useDashboardWorkspace,
  type DashboardData,
} from "../overview/useDashboardWorkspace";
import { usePlanningClock } from "../planning/usePlanningClock";
import { CardEditor, DeckEditor, LearningDialog } from "./Editors";
import { Practice } from "./Practice";

export function LearningPage() {
  const [params, setParams] = useSearchParams(),
    [attempt, retry] = useState(0);
  const requested = params.get("workspace") as WorkspaceId | null;
  const result = useDashboardWorkspace(requested ?? undefined, attempt);
  return (
    <div className="study-library">
      <header className="page-heading">
        <h1>Active recall</h1>
        <p>Flashcards and spaced repetition</p>
      </header>
      {result.state === "ready" &&
      (!requested || requested === result.data.workspace.id) ? (
        <>
          <label>
            Study workspace
            <select
              className="input"
              value={result.data.workspace.id}
              onChange={(e) => setParams({ workspace: e.target.value })}
            >
              {result.data.workspaces.map((w) => (
                <option value={w.id} key={w.id}>
                  {w.name || "Personal workspace"}
                </option>
              ))}
            </select>
          </label>
          <Library
            key={result.data.workspace.id + params.toString()}
            data={result.data}
            params={params}
          />
        </>
      ) : (
        <p role="status">
          {result.state === "loading"
            ? "Opening decks…"
            : "Study workspace unavailable."}{" "}
          {result.state === "error" && (
            <Button onClick={() => retry(attempt + 1)}>Retry</Button>
          )}
        </p>
      )}
    </div>
  );
}
type Action =
  | { type: "deck"; value: Deck; revision: number }
  | { type: "card"; value: Flashcard; revision: number }
  | { type: "delete"; deck?: Deck; card?: Flashcard; revision: number }
  | { type: "practice"; cards: Flashcard[] }
  | { type: "review" };
const newDeck = (): Deck => ({
  id: crypto.randomUUID(),
  name: "",
  category: "",
  subject: "",
  topic: "",
  exam: "",
  tags: "",
});
const newCard = (deck: string): Flashcard => ({
  id: crypto.randomUUID(),
  deck,
  format: "Question and answer",
  question: "",
  answer: "",
  explanation: "",
  alternatives: [],
  note: "",
});
function Library({
  data,
  params,
}: {
  data: DashboardData;
  params: URLSearchParams;
}) {
  const state = learningOf(data.items),
    now = usePlanningClock(),
    rows = data.items.filter((i) => i.kind === "academic");
  const subjects = academicOf(rows, "subject"),
    topics = academicOf(rows, "topic");
  const [subject, setSubject] = useState(params.get("subject") ?? ""),
    [topic, setTopic] = useState(params.getAll("topic")),
    [filter, setFilter] = useState(""),
    [selection, select] = useState(params.get("deck") ?? "");
  const exam = params.get("exam");
  const decks = state.decks.filter(
    (d) =>
      (!subject || d.subject === subject) &&
      (!topic.length || topic.includes(d.topic)) &&
      (!exam || d.exam === exam) &&
      [d.name, d.category, d.tags]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const deck = decks.find((d) => d.id === selection);
  const eligible = new Set((deck ? [deck] : decks).map((d) => d.id)),
    cards = state.cards.filter((c) => eligible.has(c.deck));
  const { queue, due, fresh, today, overdue } = dailyQueue(
      state,
      now,
      localZone(),
      cards,
    ),
    latest = latestReviews(state);
  const [action, setAction] = useState<Action | undefined>(() =>
      params.has("practice") && cards.length
        ? { type: "practice", cards }
        : undefined,
    ),
    [flipped, setFlip] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const location = useLocation(),
    navigate = useNavigate();
  const [seed, setSeed] = useState(() => {
    const s = location.state as { text?: string; note?: string } | undefined;
    return s?.text && s.note ? { text: s.text, note: s.note } : undefined;
  });
  const current = queue[0],
    last = state.reviews.at(-1);
  const [undoId, setUndoId] = useState(last?.id);
  async function commit(
    change: (draft: Learning) => void | Promise<void>,
    revision = state.revision,
  ) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (revision !== state.revision)
        throw new Error(
          "This form changed in another view. Close and reopen it.",
        );
      const draft = structuredClone(state);
      await change(draft);
      await getLocalNotes().storage.saveLearning(data.workspace.id, draft);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save learning data.",
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function open(a: Action) {
    setError("");
    setFlip("");
    setAction(a);
  }
  const addCard = () => {
    const c = newCard(deck?.id ?? decks[0]?.id ?? "");
    if (seed) {
      c.answer = seed.text;
      c.note = seed.note;
    }
    open({ type: "card", value: c, revision: state.revision });
  };
  function undo() {
    if (last && last.id === undoId)
      void commit((d) => {
        d.reviews.pop();
      }).then((ok) => {
        if (ok) {
          setUndoId(undefined);
          setFlip("");
        }
      });
  }
  async function rate(grade: Grade) {
    if (!current) return;
    let reviewId = "";
    if (
      await commit(async (d) => {
        const r = await schedule(d, current.id, grade, Date.now());
        d.reviews.push(r);
        reviewId = r.id;
      })
    ) {
      setUndoId(reviewId);
      setFlip("");
    }
  }
  async function importDeck(file: File) {
    await commit(async (d) => {
      if (file.size > 8 * 1024 * 1024)
        throw new Error("Deck files must be under 8 MiB.");
      const obj = JSON.parse(await file.text());
      if (
        obj.format !== "anice-deck" ||
        obj.version !== 1 ||
        !Array.isArray(obj.cards) ||
        obj.cards.length > 50000
      )
        throw new Error("Choose a version 1 deck JSON file.");
      copyDeck(d, obj.deck, obj.cards, true);
    });
  }
  const undoButton = last?.id === undoId && last && (
    <Button className="secondary" onClick={undo} disabled={busy}>
      <RotateCcw size={16} />
      Undo last rating
    </Button>
  );
  const practice = () => open({ type: "practice", cards });
  const scopedIds = new Set(cards.map((c) => c.id));
  const stats = state.sessions.flatMap((s) =>
    s.answers.filter((a) => scopedIds.has(a.card)),
  );
  const latestAnswer = new Map(stats.map((a) => [a.card, a.correct]));
  const missed = cards.filter((c) => latestAnswer.get(c.id) === false);
  return (
    <>
      <section className="card recall-summary">
        <div>
          <small>Daily review</small>
          <h2>
            {queue.length} {queue.length === 1 ? "card" : "cards"} ready
          </h2>
          <p>
            {due.length} due ({overdue.length} overdue) · {fresh.length} new ·{" "}
            {today.length} reviewed today across this workspace
          </p>
        </div>
        <div className="actions">
          <Button
            className="primary"
            disabled={!queue.length}
            onClick={() => open({ type: "review" })}
          >
            Start review
          </Button>
          <Button
            className="secondary"
            disabled={!cards.length}
            onClick={practice}
          >
            Practice quiz
          </Button>
          {missed.length > 0 && (
            <Button
              className="secondary"
              onClick={() => open({ type: "practice", cards: missed })}
            >
              Practice missed questions ({missed.length})
            </Button>
          )}
          {undoButton}
        </div>
      </section>
      <div className="recall-columns">
        <section className="card recall-panel">
          <div className="dialog-heading">
            <h2>Decks</h2>
            <Button
              className="primary"
              onClick={() =>
                open({
                  type: "deck",
                  value: {
                    ...newDeck(),
                    subject,
                    topic: topic[0] ?? "",
                    exam: exam ?? "",
                  },
                  revision: state.revision,
                })
              }
            >
              New deck
            </Button>
          </div>
          <label>
            Find decks
            <Input
              type="search"
              placeholder="Name, tag or category"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          <label>
            Study subject
            <select
              className="input"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setTopic([]);
                select("");
              }}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {topics.length > 0 && (
            <details>
              <summary>Filter by syllabus topics</summary>
              {topics
                .filter((t) => !subject || t.parentId === subject)
                .map((t) => (
                  <label key={t.id}>
                    <input
                      type="checkbox"
                      checked={topic.includes(t.id)}
                      onChange={(e) => {
                        select("");
                        setTopic(
                          e.target.checked
                            ? [...topic, t.id]
                            : topic.filter((id) => id !== t.id),
                        );
                      }}
                    />
                    {t.name}
                  </label>
                ))}
            </details>
          )}
          <Button
            className="secondary"
            aria-pressed={!deck}
            onClick={() => select("")}
          >
            All matching decks
          </Button>
          {decks.map((d) => (
            <Button
              key={d.id}
              className="secondary recall-deck"
              aria-pressed={d.id === deck?.id}
              onClick={() => select(d.id)}
            >
              <Layers size={18} />
              <span>
                {d.name}
                <small>
                  {[d.category, d.tags].filter(Boolean).join(" · ")}
                </small>
              </span>
            </Button>
          ))}
          <label>
            Import deck JSON
            <Input
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importDeck(file);
              }}
            />
          </label>
        </section>
        <section className="card recall-panel">
          <div className="dialog-heading">
            <h2>{deck?.name ?? "Card library"}</h2>
            <Button disabled={!decks.length} onClick={addCard}>
              {seed ? "Create from selection" : "New card"}
            </Button>
          </div>
          {seed && (
            <p>
              Selected note text is ready.{" "}
              {decks.length
                ? "Create a card to edit it."
                : "Create a deck first."}
            </p>
          )}
          {deck && (
            <div className="actions">
              <Button
                className="secondary"
                onClick={() =>
                  open({ type: "deck", value: deck, revision: state.revision })
                }
              >
                Edit deck
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  void commit((d) => {
                    copyDeck(d, deck, cards);
                  })
                }
              >
                Duplicate deck
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  downloadPortable(
                    new Blob(
                      [
                        JSON.stringify({
                          format: "anice-deck",
                          version: 1,
                          deck,
                          cards,
                        }),
                      ],
                      { type: "application/json" },
                    ),
                    deck.name + ".json",
                  )
                }
              >
                Export deck
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  open({ type: "delete", deck, revision: state.revision })
                }
              >
                Delete deck
              </Button>
            </div>
          )}
          {!cards.length && (
            <p>
              {decks.length
                ? "This selection has no cards."
                : "Create or import a deck to begin."}
            </p>
          )}
          {cards.map((c) => (
            <article className="recall-row" key={c.id}>
              <small>
                {c.format} ·{" "}
                {latest.has(c.id)
                  ? "Due " + new Date(latest.get(c.id)!.due).toLocaleString()
                  : "New"}
              </small>
              <h3>{front(c)}</h3>
              <div className="actions">
                {c.note && data.notes.some((n) => n.noteId === c.note) && (
                  <Link to={"/notes?note=" + encodeURIComponent(c.note)}>
                    Source note
                  </Link>
                )}
                <Button
                  className="secondary"
                  onClick={() =>
                    open({ type: "card", value: c, revision: state.revision })
                  }
                >
                  Edit card
                </Button>
                <Button
                  className="secondary"
                  onClick={() =>
                    open({ type: "delete", card: c, revision: state.revision })
                  }
                >
                  Delete card
                </Button>
              </div>
            </article>
          ))}
        </section>
      </div>
      <details className="card recall-panel">
        <summary>Study limits and revision history</summary>
        <form
          key={state.newLimit + "-" + state.reviewLimit}
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void commit((d) => {
              d.newLimit = Number(f.get("new"));
              d.reviewLimit = Number(f.get("review"));
            });
          }}
        >
          <label>
            Daily new cards
            <Input
              required
              name="new"
              type="number"
              min={0}
              max={9999}
              defaultValue={state.newLimit}
            />
          </label>
          <label>
            Daily repeat reviews
            <Input
              required
              name="review"
              type="number"
              min={0}
              max={9999}
              defaultValue={state.reviewLimit}
            />
          </label>
          <Button type="submit">Save limits</Button>
        </form>
        <p>
          {
            state.sessions.filter((s) =>
              s.answers.some((a) => scopedIds.has(a.card)),
            ).length
          }{" "}
          completed practice sessions · {stats.filter((a) => a.correct).length}{" "}
          correct · {stats.filter((a) => !a.correct).length} incorrect
        </p>
        {state.reviews
          .filter((r) => scopedIds.has(r.card))
          .slice()
          .reverse()
          .map((r) => (
            <p key={r.id}>
              {new Date(r.at).toLocaleString()} ·{" "}
              {front(cards.find((c) => c.id === r.card)!)} ·{" "}
              {grades[r.grade - 1]} · Next {new Date(r.due).toLocaleString()}
            </p>
          ))}
      </details>
      {!action && error && <p role="alert">{error}</p>}
      {action && (
        <LearningDialog
          title={
            {
              deck: "Deck details",
              card: "Flashcard",
              delete: "Confirm deletion",
              practice: "Practice quiz",
              review: "Spaced review",
            }[action.type]
          }
          close={() => {
            if (!busy) setAction(undefined);
          }}
        >
          {action.type === "deck" && (
            <DeckEditor
              data={data}
              initial={action.value}
              save={async (value) => {
                if (
                  await commit((d) => {
                    d.decks = [
                      ...d.decks.filter((x) => x.id !== value.id),
                      value,
                    ];
                  }, action.revision)
                ) {
                  select(value.id);
                  setAction(undefined);
                }
              }}
            />
          )}
          {action.type === "card" && (
            <CardEditor
              data={data}
              decks={state.decks}
              initial={action.value}
              save={async (value) => {
                if (
                  await commit((d) => {
                    d.cards = [
                      ...d.cards.filter((x) => x.id !== value.id),
                      value,
                    ];
                  }, action.revision)
                ) {
                  if (seed)
                    void navigate(location.pathname + location.search, {
                      replace: true,
                      state: null,
                    });
                  setSeed(undefined);
                  setAction(undefined);
                }
              }}
            />
          )}
          {action.type === "delete" && (
            <>
              <p>
                Delete {action.deck?.name ?? action.card?.question} and its
                scheduled review history?
              </p>
              <Button
                disabled={busy}
                onClick={async () => {
                  if (
                    await commit((d) => {
                      d.decks = d.decks.filter((x) => x.id !== action.deck?.id);
                      d.cards = d.cards.filter(
                        (c) =>
                          c.deck !== action.deck?.id &&
                          c.id !== action.card?.id,
                      );
                      const kept = new Set(d.cards.map((c) => c.id));
                      d.reviews = d.reviews.filter((r) => kept.has(r.card));
                    }, action.revision)
                  )
                    setAction(undefined);
                }}
              >
                Confirm delete
              </Button>
            </>
          )}
          {action.type === "practice" && (
            <Practice
              cards={action.cards}
              save={(s) =>
                commit((d) => {
                  if (!d.sessions.some((p) => p.id === s.id))
                    d.sessions.push(s);
                })
              }
            />
          )}
          {action.type === "review" && (
            <>
              {current ? (
                <>
                  <small>
                    {queue.length} ready · {current.format}
                  </small>
                  <button
                    key={current.id}
                    className="flip-card"
                    aria-label={
                      flipped === current.id ? "Show question" : "Reveal answer"
                    }
                    onClick={() =>
                      setFlip(flipped === current.id ? "" : current.id)
                    }
                  >
                    <span key={flipped === current.id ? "back" : "front"}>
                      <small>
                        {flipped === current.id ? "Answer" : "Question"}
                      </small>
                      <strong>
                        {flipped === current.id
                          ? solution(current)
                          : front(current)}
                      </strong>
                      {flipped === current.id ? (
                        <em>{current.explanation}</em>
                      ) : (
                        <small>Reveal answer ↻</small>
                      )}
                    </span>
                  </button>
                  {flipped === current.id && (
                    <div className="actions">
                      {grades.map((g, i) => (
                        <Button
                          key={g}
                          disabled={busy}
                          className="secondary"
                          onClick={() => void rate((i + 1) as Grade)}
                        >
                          {g}
                        </Button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <h3>Daily queue complete</h3>
              )}
              {undoButton}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </LearningDialog>
      )}
    </>
  );
}
