import { z } from "zod";

const field = <T extends z.ZodTypeAny>(value: T) =>
  z
    .object({ value: value.nullable(), confidence: z.coerce.number().min(0).max(1) })
    .catch({ value: null, confidence: 0 } as never);

const num = z.coerce.number().finite();
const time = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/);

export const extractedMedication = z.object({
  name: field(z.string()),
  strength: field(z.string()),
  form: field(z.string()),
  quantity: field(num),
  dose_amount: field(num),
  dose_unit: field(z.string()),
  per_day: field(num),
  interval_hours: field(num),
  times: field(z.array(time)),
  duration_days: field(num),
  instructions: field(z.string()),
});

export const extractionResult = z.object({
  is_prescription: z.boolean().catch(false),
  doctor_name: z.string().nullable().catch(null),
  diagnosis: z.string().nullable().catch(null),
  warnings: z.array(z.string()).catch([]),
  medications: z.array(extractedMedication).catch([]),
});
export type ExtractionResult = z.infer<typeof extractionResult>;

/** Borrador listo para la pantalla de confirmación. */
export type MedicationDraft = {
  name: string;
  strength: string;
  form: string;
  quantity: string;
  dose_amount: string;
  dose_unit: string;
  times: string[];
  duration_days: string;
  instructions: string;
  low: string[]; // campos con baja confianza o inferidos → deben revisarse
};
