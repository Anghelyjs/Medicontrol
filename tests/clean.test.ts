import { describe, expect, it } from "vitest";
import { cleanDrugName } from "@/lib/drug-info/clean";

describe("cleanDrugName", () => {
  it("quita laboratorio, dosis y presentación", () => {
    expect(cleanDrugName("Paracetamol 500 mg MK")).toBe("paracetamol");
    expect(cleanDrugName("Ibuprofeno 400mg tabletas Genfar")).toBe("ibuprofeno");
    expect(cleanDrugName("Amoxicilina 500 mg cápsulas Medifarma")).toBe("amoxicilina");
  });
  it("no destruye nombres compuestos ni marcas", () => {
    expect(cleanDrugName("Dolo-Neurobión")).toBe("dolo-neurobion");
    expect(cleanDrugName("Panadol Forte")).toBe("panadol");
  });
  it("si queda vacío devuelve el original", () => {
    expect(cleanDrugName("MK")).toBe("mk");
  });
});
