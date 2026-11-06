import { describe, it, expect } from "vitest";
import { findBannedWord, STRIKE_LIMIT, isCommentBlocked } from "./profanity";

describe("profanity", () => {
  it("blocks after 3 strikes", () => expect(STRIKE_LIMIT).toBe(3));
  it("finds banned word case-insensitively", () =>
    expect(findBannedWord("Sen AHMOQ ekansan", ["ahmoq"])).toBe("ahmoq"));
  it("finds word split by dots", () => expect(findBannedWord("a.h.m.o.q", ["ahmoq"])).toBe("ahmoq"));
  it("passes clean text", () => expect(findBannedWord("Zo'r kino ekan", ["ahmoq"])).toBeNull());
  it("still allows comments after the second violation", () => expect(isCommentBlocked(2)).toBe(false));
  it("disables comments at the third violation", () => expect(isCommentBlocked(3)).toBe(true));
  it("keeps comments blocked after the third violation", () => expect(isCommentBlocked(4)).toBe(true));
  it("rejects spaced-out insults", () => expect(findBannedWord("sen a h m o q", ["ahmoq"])).toBe("ahmoq"));
  it("does not flag innocent words containing a short prohibited word", () => expect(findBannedWord("kotib kino haqida yozdi", ["kot"])).toBeNull());
  it("rejects prohibited phrases", () => expect(findBannedWord("sen yaramas odam", ["yaramas odam"])).toBe("yaramas odam"));
});
