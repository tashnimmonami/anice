import { Link } from "react-router";
import { dailyQueue, learningOf, measured } from "../../domain/learning";
import type { DashboardData } from "../overview/useDashboardWorkspace";
import { usePlanningClock } from "../planning/usePlanningClock";
export function LearningWidget({
  data,
  metric,
}: {
  data: DashboardData;
  metric: string;
}) {
  const now = usePlanningClock(),
    s = learningOf(data.items),
    q = dailyQueue(s, now);
  let value = "";
  if (metric === "daily-reviews")
    value =
      q.today.length +
      (q.today.length === 1 ? " rating today · " : " ratings today · ") +
      q.queue.length +
      " available";
  if (metric === "cards-due")
    value = q.due.length + " scheduled cards due · " + q.fresh.length + " new";
  if (metric === "learning-progress")
    value =
      s.decks.filter(
        (d) =>
          measured(
            s,
            s.cards.filter((c) => c.deck === d.id),
            now,
          ) === "Strong recall",
      ).length +
      " of " +
      s.decks.length +
      (s.decks.length === 1
        ? " deck showing strong recall"
        : " decks showing strong recall");
  if (metric === "revision-stats") {
    const answers = s.sessions.flatMap((session) => session.answers);
    value =
      s.reviews.length +
      (s.reviews.length === 1 ? " rating · " : " ratings · ") +
      s.sessions.length +
      (s.sessions.length === 1 ? " completed quiz" : " completed quizzes") +
      (answers.length
        ? " · " +
          Math.round(
            (100 * answers.filter((a) => a.correct).length) / answers.length,
          ) +
          "% quiz accuracy"
        : "");
  }
  return (
    <>
      <p>{value}</p>
      <Link to={"/learning?workspace=" + data.workspace.id}>
        Open active recall
      </Link>
    </>
  );
}
