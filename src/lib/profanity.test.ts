import { describe, it, expect } from "vitest";
import { findBannedWord, STRIKE_LIMIT } from "./profanity";

describe("profanity", () => {
  it("blocks after 3 strikes", () => expect(STRIKE_LIMIT).toBe(3));
  it("finds banned word case-insensitively", () =>
    expect(findBannedWord("Sen AHMOQ ekansan", ["ahmoq"])).toBe("ahmoq"));
  it("finds word split by dots", () => expect(findBannedWord("a.h.m.o.q", ["ahmoq"])).toBe("ahmoq"));
  it("passes clean text", () => expect(findBannedWord("Zo'r kino ekan", ["ahmoq"])).toBeNull());
});
