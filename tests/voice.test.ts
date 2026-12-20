import { describe, expect, it } from "vitest";
import { parseVoice } from "@/lib/voice/parser";
import { nameScore, pickEvent, rankMedications } from "@/lib/voice/match";

const reg = (t: string) => {
  const r = parseVoice(t);
  if (r.intent !== "register") throw new Error(`intent ${r.intent}`);
  return r;
};

describe("parseVoice: registro", () => {
  it("ejemplo del plan", () => {
    const r = reg("ibuprofeno tres veces al día a las 6 am, 2 pm, 9 pm");
    expect(r.draft.name).toBe("Ibuprofeno");
    expect(r.draft.per_day).toBe(3);
    expect(r.draft.times).toEqual(["06:00", "14:00", "21:00"]);
    expect(r.ambiguities).toEqual([]);
  });
  it("transcripción con '6:00 de la mañana' (Gemini)", () => {
    const r = reg("Ibuprofeno tres veces al día a las 6:00 de la mañana, 2:00 de la tarde y 9:00 de la noche.");
    expect(r.draft.times).toEqual(["06:00", "14:00", "21:00"]);
    expect(r.ambiguities).toEqual([]);
  });
  it("formato 'a. m.' de Chrome", () => {
    expect(reg("Ibuprofeno 3 veces al día a las 6 a. m., 2 p. m. y 9 p. m.").draft.times).toEqual(["06:00", "14:00", "21:00"]);
  });
  it("concentración y cada N horas con horarios sugeridos", () => {
    const r = reg("paracetamol 500 miligramos cada 8 horas");
    expect(r.draft.strength).toBe("500 mg");
    expect(r.draft.interval_hours).toBe(8);
    expect(r.draft.times).toEqual(["06:00", "14:00", "22:00"]);
    expect(r.ambiguities.join()).toMatch(/sugerimos/);
  });
  it("una vez al día de la mañana", () => {
    const r = reg("losartán una vez al día a las 7 de la mañana");
    expect(r.draft.name).toBe("Losartán");
    expect(r.draft.times).toEqual(["07:00"]);
  });
  it("horas sin am/pm quedan marcadas como ambiguas", () => {
    expect(reg("ibuprofeno a las 6, 2 y 9").ambiguities.join()).toMatch(/mañana o de la tarde/);
  });
  it("dosis y 'y media'", () => {
    const r = reg("amoxicilina 2 cápsulas dos veces al día a las 8 y media de la mañana, 8 y media de la noche");
    expect(r.draft.dose_amount).toBe(2);
    expect(r.draft.dose_unit).toBe("cápsula");
    expect(r.draft.times).toEqual(["08:30", "20:30"]);
  });
  it("avisa si faltan datos", () => {
    const r = reg("tomo enalapril dos veces al día");
    expect(r.draft.name).toBe("Enalapril");
    expect(r.draft.times).toEqual(["08:00", "20:00"]);
  });
});

describe("parseVoice: tomas", () => {
  it("ya tomé", () => {
    expect(parseVoice("ya tomé el ibuprofeno")).toEqual({ intent: "log_dose", query: "ibuprofeno" });
    expect(parseVoice("Ya me tomé la pastilla de losartán")).toEqual({ intent: "log_dose", query: "losartan" });
  });
  it("omitir", () => {
    expect(parseVoice("me salté el omeprazol")).toEqual({ intent: "skip_dose", query: "omeprazol" });
  });
  it("vacío o ininteligible", () => {
    expect(parseVoice("  ").intent).toBe("unknown");
  });
});

describe("coincidencia de medicamentos", () => {
  const meds = [{ name: "Ibuprofeno 400 mg" }, { name: "Paracetamol" }, { name: "Losartán" }];
  it("tolera errores de transcripción", () => {
    expect(rankMedications("ibuprofemo", meds)[0].med.name).toMatch(/Ibuprofeno/);
    expect(nameScore("parasetamol", "Paracetamol")).toBeGreaterThan(0.6);
  });
  it("no mezcla medicamentos distintos", () => {
    expect(rankMedications("amoxicilina", meds)).toEqual([]);
  });
  it("elige la toma más cercana dentro de la ventana", () => {
    const now = new Date("2026-12-20T15:00:00Z");
    const ev = [
      { id: "a", medication_id: "m", scheduled_at: "2026-12-20T11:00:00Z", status: "pending" }, // 4 h → fuera
      { id: "b", medication_id: "m", scheduled_at: "2026-12-20T14:00:00Z", status: "pending" },
      { id: "c", medication_id: "m", scheduled_at: "2026-12-20T15:30:00Z", status: "pending" },
      { id: "d", medication_id: "m", scheduled_at: "2026-12-20T15:10:00Z", status: "taken" },
    ];
    expect(pickEvent(ev, "m", now)?.id).toBe("c");
  });
});
