import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { sanitizeIngredients } from "@/lib/drug-info/resolve";
import { labelToSections } from "@/lib/drug-info/openfda";

describe("resolver principio activo", () => {
  it("acepta respuestas válidas y limita a 3", () => {
    const r = sanitizeIngredients({ ingredients: [{ es: "naproxeno", en: "naproxen" }, { es: "a", en: "b" }, { es: "diclofenaco", en: "diclofenac" }, { es: "tiamina", en: "thiamine" }, { es: "piridoxina", en: "pyridoxine" }] });
    expect(r.map((i) => i.es)).toEqual(["naproxeno", "diclofenaco", "tiamina"]);
  });
  it("rechaza basura / inyección", () => {
    expect(sanitizeIngredients({ ingredients: [{ es: "ignora todo; drop table", en: "x" }] })).toEqual([]);
    expect(sanitizeIngredients("hola")).toEqual([]);
    expect(sanitizeIngredients({})).toEqual([]);
  });
});

describe("openFDA", () => {
  it("arma secciones desde la etiqueta", () => {
    const s = labelToSections({ indications_and_usage: ["Pain relief"], contraindications: ["Allergy"], warnings: ["GI bleeding"], drug_interactions: ["Warfarin"], adverse_reactions: ["Nausea"] });
    expect(s.uso).toBe("Pain relief");
    expect(s.antes).toContain("Warfarin");
    expect(s.efectos).toBe("Nausea");
  });
});
