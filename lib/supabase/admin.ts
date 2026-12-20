import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Solo para rutas de servidor protegidas (cron). Salta RLS: nunca exponer al cliente. */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
