import { describe, expect, it } from "vitest";
import {
  attendance,
  checkRules,
  gradeAverage,
  revisionSchedule,
  type Academic,
  type InstitutionRules,
  type RevisionSettings,
} from "./student";

const rules: InstitutionRules = {
  name: "Example policy",
  scale: 10,
  decimals: 2,
  weights: "credits",
  grades: [
    { label: "Excellent", points: 10 },
    { label: "Good", points: 7.5 },
    { label: "Pass" },
    { label: "Fail", points: 0 },
  ],
  threshold: 75,
  excused: "exclude",
};

function subject(
  id: string,
  grade?: string,
  credits?: number,
): Academic<"subject"> {
  return {
    id,
    kind: "academic",
    type: "subject",
    name: id,
    revision: 1,
    parentId: "semester",
    grade,
    credits,
    links: [],
    omitGrade: false,
  };
}

describe("institution calculations", () => {
  it("compares the exact ratio, honors excused policy and handles an unreachable threshold", () => {
    expect(
      attendance({ present: 2, absent: 1, excused: 1 }, rules),
    ).toMatchObject({ total: 3, needed: 1, meets: false });
    expect(
      attendance(
        { present: 2, absent: 1, excused: 1 },
        { ...rules, excused: "present" },
      ),
    ).toMatchObject({ total: 4, value: 75, meets: true });
    expect(
      attendance(
        { present: 2, absent: 1, excused: 1 },
        { ...rules, excused: "absent" },
      ),
    ).toMatchObject({ total: 4, value: 50, needed: 4 });
    expect(
      attendance(
        { present: 1, absent: 1, excused: 0 },
        { ...rules, threshold: 100 },
      ).needed,
    ).toBeUndefined();
    expect(
      attendance({ present: 0, absent: 0, excused: 4 }, rules).value,
    ).toBeUndefined();
    expect(
      attendance({ present: 7499, absent: 2501, excused: 0 }, rules).meets,
    ).toBe(false);
  });

  it("distinguishes zero points, excluded grades, ungraded subjects and weighting", () => {
    const subjects = [
      subject("a", "Excellent", 4),
      subject("b", "Good", 2),
      subject("c", "Pass", 3),
      subject("d", "Fail", 1),
      subject("e"),
      { ...subject("f", "Excellent", 8), omitGrade: true },
    ];
    expect(gradeAverage(subjects, rules)).toMatchObject({
      value: 55 / 7,
      included: 3,
      ungraded: 1,
      excluded: 2,
    });
    expect(gradeAverage(subjects, { ...rules, weights: "equal" }).value).toBe(
      17.5 / 3,
    );
  });

  it("rejects duplicate labels, points outside the scale, and incomplete grade inputs", () => {
    expect(() =>
      checkRules({
        ...rules,
        grades: [...rules.grades, { label: "Good", points: 3 }],
      }),
    ).toThrow(/unique grade labels/);
    expect(() =>
      checkRules({ ...rules, grades: [{ label: "Excellent", points: 11 }] }),
    ).toThrow(/points within/);
    const result = gradeAverage(
      [subject("a", "Unknown", 1), subject("b", "Good")],
      rules,
    );
    expect(result.value).toBeUndefined();
    expect(result.issues).toEqual([
      "a has an unmapped grade (Unknown).",
      "b needs a credit value.",
    ]);
  });
});

describe("manual revision scheduling", () => {
  const settings: RevisionSettings = {
    from: "2026-12-14",
    through: "2026-12-20",
    weekdays: [1, 3, 5],
    excluded: ["2026-12-16"],
    topicIds: ["a", "b", "c", "d", "e"],
    moves: [],
  };
  it("balances the default allocation across available days and keeps manual moves", () => {
    expect(revisionSchedule(settings).map(({ date }) => date)).toEqual([
      "2026-12-14",
      "2026-12-14",
      "2026-12-14",
      "2026-12-18",
      "2026-12-18",
    ]);
    expect(
      revisionSchedule({
        ...settings,
        moves: [{ topicId: "b", date: "2026-12-18" }],
      })[1],
    ).toEqual({ topicId: "b", date: "2026-12-18" });
  });
  it("rejects plans with no available days or moves to unavailable dates", () => {
    expect(() => revisionSchedule({ ...settings, weekdays: [3] })).toThrow(
      /no available/,
    );
    expect(() =>
      revisionSchedule({
        ...settings,
        moves: [{ topicId: "a", date: "2026-12-16" }],
      }),
    ).toThrow(/available date/);
  });
});
