import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { htmlToText, pickCandidate, type CimaMed } from "@/lib/drug-info/cima";

const doc = [{ tipo: 2, urlHtml: "x" }];
const meds: CimaMed[] = [
  { nregistro: "1", nombre: "ANTIDOL DUAL 500/200", vtm: { nombre: "paracetamol + ibuprofeno" }, docs: doc },
  { nregistro: "2", nombre: "ATRISCAL 300", vtm: { nombre: "dexibuprofeno" }, docs: doc },
  { nregistro: "3", nombre: "IBUPROFENO CINFA 600 MG", vtm: { nombre: "ibuprofeno" }, generico: true, docs: doc, viasAdministracion: [{ nombre: "VÍA ORAL" }] },
  { nregistro: "4", nombre: "IBUPROFENO SIN PROSPECTO", vtm: { nombre: "ibuprofeno" }, docs: [] },
];

describe("CIMA", () => {
  it("prefiere el principio activo único con prospecto", () => {
    expect(pickCandidate(meds, "Ibuprofeno")?.nregistro).toBe("3");
  });
  it("no acepta coincidencias lejanas", () => {
    expect(pickCandidate(meds.slice(0, 2), "ibuprofeno")).toBeNull();
  });
  it("convierte HTML a texto", () => {
    expect(htmlToText("<div><p>Hola&nbsp;&amp; <b>mundo</b></p><p>f&#225;rmaco</p></div>")).toBe("Hola & mundo\nfármaco");
  });
});
