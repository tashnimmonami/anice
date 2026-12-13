import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { academicOf } from "../../domain/student";
import {
  front,
  grades,
  learningOf,
  levels,
  measured,
  type Level,
} from "../../domain/learning";
import type { NoteId, WorkspaceId } from "../../domain/workspace";
import type { WorkspaceGraph } from "../graph/graphModel";
import { getLocalNotes } from "../local-notes/localNotes";
import type { DashboardData } from "../overview/useDashboardWorkspace";

import { Button } from "../../ui/Primitives";

export function LearningGraph({
  workspace,
  graph,
  data,
  now,
}: {
  workspace: WorkspaceId;
  graph: WorkspaceGraph;
  data: DashboardData;
  now: number;
}) {
  const [params] = useSearchParams();
  const [selected, select] = useState(params.get("topic") ?? ""),
    [error, setError] = useState("");
  const state = learningOf(data.items),
    academics = data.items.filter((i) => i.kind === "academic"),
    subjects = academicOf(academics, "subject"),
    topics = academicOf(academics, "topic");
  function cardsFor(id: string) {
    const decks = new Set(
      state.decks.filter((d) => d.topic === id).map((d) => d.id),
    );
    return state.cards.filter((c) => decks.has(c.deck));
  }
  const topic = topics.find((t) => t.id === selected),
    cards = cardsFor(selected),
    ids = new Set(cards.map((c) => c.id)),
    decks = state.decks.filter((d) => d.topic === selected);
  const revisions = (state.topicRevisions ?? []).filter(
    (r) => r.topic === selected,
  );
  const notes = new Set(cards.map((c) => c.note).filter(Boolean));
  const reviews = state.reviews.filter((r) => ids.has(r.card));
  const sessions = state.sessions.flatMap((s) => {
    const answers = s.answers.filter((a) => ids.has(a.card));
    return answers.length
      ? [
          {
            at: s.at,
            id: s.id,
            score: answers.filter((a) => a.correct).length,
            total: answers.length,
          },
        ]
      : [];
  });
  const href =
    "/learning?" + new URLSearchParams({ workspace, topic: selected });
  return (
    <section
      className="card recall-panel"
      aria-label="Knowledge progress graph"
    >
      <h2>Knowledge progress graph</h2>
      <p>
        Colors summarize recent recall evidence for each syllabus topic.
        Self-assessments are recorded separately.
      </p>
      {!topics.length && (
        <p>
          Add syllabus topics in{" "}
          <Link to={"/student?workspace=" + workspace}>Student Mode</Link> to
          map learning progress.
        </p>
      )}
      {subjects.map((s) => {
        const children = topics.filter((t) => t.parentId === s.id);
        return (
          children.length > 0 && (
            <div key={s.id} className="topic-branch">
              <strong>{s.name}</strong>
              <div className="actions">
                {children.map((t) => {
                  const evidence = measured(state, cardsFor(t.id), now);
                  const level =
                    evidence === "Not studied" &&
                    state.topicRevisions?.some((r) => r.topic === t.id)
                      ? "Currently learning"
                      : evidence;
                  return (
                    <Button
                      key={t.id}
                      className="secondary"
                      aria-pressed={selected === t.id}
                      onClick={() => select(t.id)}
                    >
                      <i
                        className={"recall-dot level-" + levels.indexOf(level)}
                      />
                      {t.name} · {level}
                    </Button>
                  );
                })}
              </div>
            </div>
          )
        );
      })}
      {topic && (
        <article className="recall-row">
          <h3>{topic.name}</h3>
          <p>
            Measured performance ·{" "}
            {reviews.length || sessions.length
              ? measured(state, cards, now)
              : "No recall attempts"}
          </p>
          <label>
            Self-assessed understanding
            <select
              className="input"
              value={
                state.assessments.find((a) => a.topic === selected)?.level ?? ""
              }
              onChange={async (e) => {
                const level = e.target.value as Level;
                try {
                  await getLocalNotes().storage.saveLearning(workspace, {
                    ...state,
                    assessments: [
                      ...state.assessments.filter((a) => a.topic !== selected),
                      ...(level ? [{ topic: selected, level }] : []),
                    ],
                  });
                  setError("");
                } catch (err) {
                  setError(String(err));
                }
              }}
            >
              <option value="">Unassessed</option>
              {levels.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <h4>Associated notes</h4>
          {[...notes].map((id) => {
            const n = graph.nodes.get(id as NoteId);
            return (
              n && (
                <p key={id}>
                  <Link to={"/notes?note=" + id}>{n.title}</Link>
                </p>
              )
            );
          })}
          {![...notes].some((id) => graph.nodes.has(id as NoteId)) && (
            <p>No linked notes available.</p>
          )}
          <h4>Flashcards and quizzes</h4>
          <p>
            <Link to={href}>
              Open {cards.length} cards in {decks.length} decks
            </Link>{" "}
            · <Link to={href + "&practice=1"}>Practice this topic</Link>
          </p>
          <h4>Revision history</h4>
          <Button
            className="secondary"
            onClick={async () => {
              try {
                await getLocalNotes().storage.saveLearning(workspace, {
                  ...state,
                  topicRevisions: [
                    ...(state.topicRevisions ?? []),
                    {
                      id: crypto.randomUUID(),
                      at: Date.now(),
                      topic: selected,
                    },
                  ],
                });
                setError("");
              } catch (err) {
                setError(String(err));
              }
            }}
          >
            Log topic revision
          </Button>
          {!reviews.length && !sessions.length && !revisions.length && (
            <p>No recorded attempts.</p>
          )}
          {revisions
            .slice()
            .reverse()
            .map((r) => (
              <p key={r.id}>
                {new Date(r.at).toLocaleString()} · Self-logged topic revision
              </p>
            ))}
          {reviews
            .slice()
            .reverse()
            .map((r) => (
              <p key={r.id}>
                {new Date(r.at).toLocaleString()} ·{" "}
                {front(cards.find((c) => c.id === r.card)!)} ·{" "}
                {grades[r.grade - 1]}
              </p>
            ))}
          {sessions.map((s) => (
            <p key={s.id}>
              {new Date(s.at).toLocaleString()} · Quiz {s.score}/{s.total}
            </p>
          ))}
        </article>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
