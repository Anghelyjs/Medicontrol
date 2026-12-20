import { z } from "zod";

export const medicationInput = z.object({
  name: z.string().trim().min(1, "Escribe el nombre del medicamento").max(120),
  strength: z.string().trim().max(40).optional(),
  form: z.string().trim().max(40).optional(),
  quantity: z.coerce.number().int().min(0).max(10000).optional(),
  dose_amount: z.coerce.number().positive("Indica la dosis").max(1000),
  dose_unit: z.string().trim().min(1).max(30),
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1, "Agrega al menos un horario").max(12),
  duration_days: z.coerce.number().int().min(1).max(730).optional(),
  instructions: z.string().trim().max(500).optional(),
});
export type MedicationInput = z.infer<typeof medicationInput>;
