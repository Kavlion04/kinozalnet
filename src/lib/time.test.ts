import { describe, expect, it } from "vitest";
import { formatDuration, splitMinutes, toMinutes } from "./time";

describe("formatDuration", () => {
  it("shows 120 minutes as 2 soat", () => expect(formatDuration(120)).toBe("2 soat"));
  it("shows hours and minutes", () => expect(formatDuration(106)).toBe("1 soat 46 daq"));
  it("shows short films in minutes", () => expect(formatDuration(55)).toBe("55 daq"));
  it("is empty without a duration", () => expect(formatDuration(null)).toBe(""));
});

describe("hours + minutes input", () => {
  it("2 soat 0 daq saves as 120", () => expect(toMinutes("2", "")).toBe(120));
  it("1 soat 46 daq saves as 106", () => expect(toMinutes("1", "46")).toBe(106));
  it("empty saves nothing", () => expect(toMinutes("", "")).toBeNull());
  it("splits 106 back into 1 and 46", () =>
    expect(splitMinutes(106)).toEqual({ hours: "1", minutes: "46" }));
});
