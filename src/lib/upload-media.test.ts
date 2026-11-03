import { describe, expect, it } from "vitest";
import { guessEpisodeNumber } from "./upload-media";

describe("guessEpisodeNumber", () => {
  it("reads E05 style names", () => expect(guessEpisodeNumber("Cs_E05.mp4")).toBe(5));
  it("reads '12-qism' names", () => expect(guessEpisodeNumber("12-qism.mp4")).toBe(12));
  it("reads plain numbers", () => expect(guessEpisodeNumber("03.mkv")).toBe(3));
  it("uses the last number", () => expect(guessEpisodeNumber("Serial 2024 - 7.mp4")).toBe(7));
  it("returns null without a number", () => expect(guessEpisodeNumber("trailer.mp4")).toBeNull());
});
