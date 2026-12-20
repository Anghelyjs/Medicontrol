import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { extractionResult } from "@/lib/schemas/extraction";
import { toDrafts } from "@/lib/llm/extract";

const f = (value: unknown, confidence = 0.95) => ({ value, confidence });

describe("extracción", () => {
  it("marca como dudosos los campos de baja confianza y los horarios inferidos", () => {
    const r = extractionResult.parse({
      is_prescription: true,
      medications: [{
        name: f("Ibuprofeno"), strength: f("400 mg", 0.5), quantity: f(30), dose_amount: f(1), dose_unit: f("tableta"),
        per_day: f(3), interval_hours: f(8), times: f(null, 0), form: f(null, 0), duration_days: f(null, 0), instructions: f(null, 0),
      }],
    });
    const [d] = toDrafts(r);
    expect(d.times).toEqual(["06:00", "14:00", "22:00"]);
    expect(d.low).toEqual(expect.arrayContaining(["strength", "times"]));
    expect(d.low).not.toContain("name");
  });
  it("tolera campos malformados sin romper", () => {
    const r = extractionResult.parse({ is_prescription: true, medications: [{ name: "texto suelto" }] });
    expect(toDrafts(r)).toEqual([]);
  });
});
