import { useState } from "react";
import {
  front,
  solution,
  shuffle,
  type Flashcard,
  type Session,
} from "../../domain/learning";
import { Button, Input } from "../../ui/Primitives";
export function Practice({
  cards,
  save,
}: {
  cards: Flashcard[];
  save(s: Session): Promise<boolean>;
}) {
  const [questions, setQuestions] = useState(() =>
    shuffle(cards).map((c) => ({
      c,
      options: shuffle([solution(c), ...c.alternatives]),
    })),
  );
  const [answers, setAnswers] = useState<Session["answers"]>([]),
    [value, setValue] = useState(""),
    [feedback, setFeedback] = useState<boolean>(),
    [finished, setFinished] = useState(false);
  const [sessionId, setId] = useState(() => crypto.randomUUID());
  const current = questions[answers.length];
  const correct = answers.filter((a) => a.correct).length;
  if (finished)
    return (
      <section>
        <h3>Session complete</h3>
        <p>
          {correct} correct · {answers.length - correct} incorrect ·{" "}
          {Math.round((correct * 100) / answers.length)}% accuracy
        </p>
        {correct < answers.length && (
          <Button
            onClick={() => {
              const missed = new Set(
                answers.filter((a) => !a.correct).map((a) => a.card),
              );
              setQuestions(
                shuffle(questions.filter((q) => missed.has(q.c.id))).map(
                  (q) => ({ ...q, options: shuffle(q.options) }),
                ),
              );
              setAnswers([]);
              setId(crypto.randomUUID());
              setFinished(false);
            }}
          >
            Practice missed questions
          </Button>
        )}
      </section>
    );
  if (!current) return <p>No questions in this selection.</p>;
  const { c, options } = current;
  const check = (v: string) => {
    setValue(v);
    setFeedback(v.trim().toLowerCase() === solution(c).trim().toLowerCase());
  };
  async function next() {
    if (feedback === undefined) return;
    const updated = [...answers, { card: c.id, correct: feedback }];
    if (updated.length === questions.length) {
      if (!(await save({ id: sessionId, at: Date.now(), answers: updated })))
        return;
      setFinished(true);
    }
    setAnswers(updated);
    setFeedback(undefined);
    setValue("");
  }
  return (
    <section className="recall-practice">
      <small>
        Untimed practice · Question {answers.length + 1} of {questions.length}
      </small>
      <h3>{front(c)}</h3>
      {feedback === undefined ? (
        ["Quiz", "Multiple choice"].includes(c.format) ? (
          <div className="recall-form">
            {options.map((o) => (
              <Button className="secondary" key={o} onClick={() => check(o)}>
                {o}
              </Button>
            ))}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              check(value);
            }}
          >
            <label>
              Your answer
              <Input
                autoFocus
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <Button type="submit">Check answer</Button>
          </form>
        )
      ) : (
        <>
          <div role="status">
            <strong>{feedback ? "Correct" : "Incorrect"}</strong>
            <p>{solution(c)}</p>
            <p>{c.explanation}</p>
          </div>
          <Button className="primary" onClick={() => void next()}>
            {answers.length + 1 === questions.length
              ? "Finish session"
              : "Next question"}
          </Button>
        </>
      )}
    </section>
  );
}
