import { describe, expect, it } from "vitest";
import { defaultTimes } from "@/lib/schedule/defaults";

describe("defaultTimes", () => {
  it("usa presets por frecuencia", () => {
    expect(defaultTimes(3)).toEqual(["06:00", "14:00", "22:00"]);
    expect(defaultTimes(null, 8)).toEqual(["06:00", "14:00", "22:00"]);
    expect(defaultTimes(null, null)).toEqual(["08:00"]);
  });
  it("reparte frecuencias altas", () => {
    expect(defaultTimes(6)).toHaveLength(6);
  });
});
