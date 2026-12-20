import { describe, expect, it } from "vitest";
import { generateDoseEvents } from "@/lib/schedule/generate";

const base = {
  id: "s1",
  user_id: "u1",
  medication_id: "m1",
  notify_minutes_before: 5,
};

describe("generateDoseEvents", () => {
  it("convierte hora de Lima (UTC-5) a UTC y resta 5 minutos", () => {
    const ev = generateDoseEvents(
      { ...base, times_local: ["06:00", "14:00", "21:00"], timezone: "America/Lima" },
      new Date("2026-12-20T00:00:00Z"), // 19-dic 19:00 en Lima
      24,
    );
    expect(ev.map((e) => e.scheduled_at)).toEqual([
      "2026-12-20T02:00:00.000Z", // 21:00 del 19-dic en Lima
      "2026-12-20T11:00:00.000Z",
      "2026-12-20T19:00:00.000Z",
    ]);
    expect(ev[1].notify_at).toBe("2026-12-20T10:55:00.000Z");
  });

  it("no genera tomas en el pasado", () => {
    const ev = generateDoseEvents(
      { ...base, times_local: ["06:00"], timezone: "America/Lima" },
      new Date("2026-12-20T12:00:00Z"),
      6,
    );
    expect(ev).toHaveLength(0);
  });

  it("respeta fecha fin", () => {
    const ev = generateDoseEvents(
      { ...base, times_local: ["08:00"], timezone: "America/Lima" },
      new Date("2026-12-20T00:00:00Z"),
      96,
      { endDate: "2026-12-20" },
    );
    expect(ev).toHaveLength(1);
  });

  it("mantiene la hora local en cambio de horario (DST)", () => {
    // Madrid pasa a horario de verano el 29-mar-2026
    const ev = generateDoseEvents(
      { ...base, times_local: ["08:00"], timezone: "Europe/Madrid" },
      new Date("2026-03-27T00:00:00Z"),
      96,
    );
    const utc = ev.map((e) => e.scheduled_at.slice(0, 16));
    expect(utc).toContain("2026-03-28T07:00"); // UTC+1
    expect(utc).toContain("2026-03-30T06:00"); // UTC+2
  });

  it("zona inválida no rompe", () => {
    expect(
      generateDoseEvents({ ...base, times_local: ["08:00"], timezone: "Nope/Zona" }, new Date(), 24),
    ).toEqual([]);
  });
});
