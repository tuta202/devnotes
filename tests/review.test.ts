import { describe, expect, it } from "vitest";
import { REVIEW_INTERVALS, addDays, daysBetween, describeDays, isReviewGrade, nextReview, nextStep, todayLocal } from "@/lib/review";

describe("nextStep", () => {
  it("moves on when remembered, stays when vague, goes back two when forgotten", () => {
    expect(nextStep(2, "good")).toBe(3);
    expect(nextStep(2, "partial")).toBe(2);
    expect(nextStep(4, "forgot")).toBe(2);
  });
  it("never goes below the start or above the last step", () => {
    expect(nextStep(0, "forgot")).toBe(0);
    expect(nextStep(1, "forgot")).toBe(0);
    expect(nextStep(REVIEW_INTERVALS.length - 1, "good")).toBe(REVIEW_INTERVALS.length - 1);
  });
  it("copes with out-of-range steps", () => {
    expect(nextStep(99, "partial")).toBe(REVIEW_INTERVALS.length - 1);
    expect(nextStep(-3, "good")).toBe(1);
  });
});

describe("dates", () => {
  it("adds days across month, year and leap-day boundaries", () => {
    expect(addDays("2026-12-01", 1)).toBe("2026-12-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-31", 120)).toBe("2026-07-29");
  });
  it("counts days between dates", () => {
    expect(daysBetween("2026-12-01", "2026-12-04")).toBe(3);
    expect(daysBetween("2026-12-04", "2026-12-01")).toBe(-3);
  });
  it("uses the Vietnamese calendar day", () => {
    expect(todayLocal(new Date("2026-12-01T17:30:00Z"))).toBe("2026-12-02"); // 00:30 on 2 December in Ho Chi Minh City
    expect(todayLocal(new Date("2026-12-01T16:30:00Z"))).toBe("2026-12-01");
  });
});

describe("nextReview", () => {
  it("schedules from today with the interval of the new step", () => {
    expect(nextReview(0, "good", "2026-12-01")).toEqual({ step: 1, dueOn: "2026-12-04" });
    expect(nextReview(0, "partial", "2026-12-01")).toEqual({ step: 0, dueOn: "2026-12-02" });
    expect(nextReview(5, "forgot", "2026-12-01")).toEqual({ step: 3, dueOn: "2026-12-15" });
    expect(nextReview(6, "good", "2026-12-01")).toEqual({ step: 6, dueOn: "2027-03-31" });
  });
});

describe("helpers", () => {
  it("recognises grades", () => {
    expect(isReviewGrade("good")).toBe(true);
    expect(isReviewGrade("easy")).toBe(false);
    expect(isReviewGrade(undefined)).toBe(false);
  });
  it("describes gaps", () => {
    expect(describeDays(1)).toBe("1 day");
    expect(describeDays(14)).toBe("14 days");
    expect(describeDays(30)).toBe("1 month");
    expect(describeDays(120)).toBe("4 months");
  });
});
