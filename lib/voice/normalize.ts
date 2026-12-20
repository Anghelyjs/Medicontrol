export const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const NUMBERS: Record<string, string> = {
  un: "1", una: "1", uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6",
  siete: "7", ocho: "8", nueve: "9", diez: "10", once: "11", doce: "12",
};

/** Minúsculas, sin acentos, números en palabras → dígitos, "a. m." → "am". */
export function normalize(text: string): string {
  let t = strip(text.toLowerCase());
  t = t.replace(/\b([ap])\s*\.?\s*m\b\.?/g, "$1m"); // "a. m." / "a.m." / "a m"
  t = t.replace(/mediodia/g, "12:00 pm").replace(/medianoche/g, "12:00 am");
  t = t.replace(/\b(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, (w) => NUMBERS[w]);
  t = t.replace(/(\d{1,2})\s+y\s+media\b/g, "$1:30").replace(/(\d{1,2})\s+y\s+cuarto\b/g, "$1:15");
  return t.replace(/[¿?¡!]/g, " ").replace(/\s+/g, " ").trim();
}
