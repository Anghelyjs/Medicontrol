import { describe, expect, it } from "vitest";
import { dayState, plannedOn, statsForDay, treatmentProgress, type PlanMed, type PlanEvent } from "@/lib/treatments/plan";

const tz = "America/Lima";
const med = (o: Partial<PlanMed> = {}): PlanMed => ({
  id: "m1", treatment_id: "t1", start_date: "2026-12-18", end_date: "2026-12-24", created_at: "2026-12-18T12:00:00Z",
  is_active: true, times: ["06:00:00", "14:00:00", "22:00:00"], tz, ...o,
});
const ev = (day: string, hhmm: string, status: string, med = "m1"): PlanEvent => ({
  medication_id: med, schedule_id: "s1", status, scheduled_at: new Date(`${day}T${hhmm}:00-05:00`).toISOString(),
});

describe("plannedOn", () => {
  it("cuenta horarios dentro del rango", () => {
    expect(plannedOn(med(), "2026-12-20")).toBe(3);
    expect(plannedOn(med(), "2026-12-25")).toBe(0); // después del fin
    expect(plannedOn(med(), "2026-12-17")).toBe(0); // antes del inicio
  });
  it("el primer día solo cuenta tomas posteriores a la creación (07:00 Lima)", () => {
    expect(plannedOn(med({ created_at: "2026-12-18T12:00:00Z" }), "2026-12-18")).toBe(2); // 14:00 y 22:00
  });
  it("medicamento pausado no programa tomas", () => {
    expect(plannedOn(med({ is_active: false }), "2026-12-20")).toBe(0);
  });
});

describe("estado de día", () => {
  const today = "2026-12-20";
  it("pasado: cumplido, parcial u omitido", () => {
    const m = [med()];
    const all = ["06:00", "14:00", "22:00"].map((h) => ev("2026-12-19", h, "taken"));
    expect(dayState(statsForDay(m, all, "2026-12-19", today, tz), "2026-12-19", today)).toBe("done");
    expect(dayState(statsForDay(m, all.slice(0, 2).concat(ev("2026-12-19", "22:00", "missed")), "2026-12-19", today, tz), "2026-12-19", today)).toBe("partial");
    expect(dayState(statsForDay(m, [ev("2026-12-19", "06:00", "missed")], "2026-12-19", today, tz), "2026-12-19", today)).toBe("missed");
  });
  it("futuro programado y días sin tomas", () => {
    expect(dayState(statsForDay([med()], [], "2026-12-22", today, tz), "2026-12-22", today)).toBe("scheduled");
    expect(dayState(statsForDay([med()], [], "2026-12-30", today, tz), "2026-12-30", today)).toBe("none");
  });
});

describe("treatmentProgress", () => {
  it("calcula día, días restantes y tomas", () => {
    const today = "2026-12-20";
    const events = [ev("2026-12-18", "14:00", "taken"), ev("2026-12-18", "22:00", "taken"), ev("2026-12-19", "06:00", "taken"), ev("2026-12-19", "14:00", "missed"), ev("2026-12-19", "22:00", "missed")];
    const p = treatmentProgress([med()], events, today, tz);
    expect(p.dayNumber).toBe(3);
    expect(p.daysTotal).toBe(7);
    expect(p.daysLeft).toBe(4);
    expect(p.taken).toBe(3);
    expect(p.total).toBe(2 + 3 * 6); // día 18 (2) + días 19..24 (3 c/u)
    expect(p.completed).toBe(false);
  });
  it("tratamiento terminado y continuo", () => {
    expect(treatmentProgress([med()], [], "2026-12-26", tz).completed).toBe(true);
    const cont = treatmentProgress([med({ end_date: null })], [], "2026-12-20", tz);
    expect(cont.end).toBeNull();
    expect(cont.daysTotal).toBeNull();
  });
});
