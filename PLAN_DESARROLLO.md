# Medicontrol — Plan de desarrollo

> Web app (PWA) mobile-first para controlar medicamentos. Next.js + Supabase + Vercel. Presupuesto objetivo: ~US$0–10/mes en el MVP.

---

## 0. Decisiones clave (lectura rápida)

| Tema | Decisión | Por qué |
|---|---|---|
| Scheduler | **Supabase `pg_cron` + `pg_net` cada minuto** → llama a una ruta/Edge Function | **Vercel Hobby solo permite crons 1 vez al día**; no sirve para "5 min antes". |
| Extracción de recetas | **LLM multimodal con salida JSON estructurada** (+ validación Zod y pantalla de confirmación) | Las recetas manuscritas/fotos torcidas rompen al OCR tradicional; un LLM entiende contexto ("c/8h", "1 tab VO TID"). |
| Voz | **Web Speech API (es-PE/es-419) → texto → LLM/parser → JSON → confirmación** | Gratis; fallback a grabar audio + transcripción server-side donde no exista. |
| Recordatorios | **Web Push (VAPID) + Service Worker**, respaldo **email** y **alertas in-app** | iOS solo soporta push si la PWA está instalada. |
| Info de medicamentos | Fuentes oficiales (CIMA-AEMPS, MedlinePlus, openFDA, DIGEMID para registro) + resumen LLM *anclado a la fuente* y cacheado | Evitar alucinaciones en datos de salud. |
| Zonas horarias | Guardar horarios como **hora local + IANA tz** y materializar eventos en **UTC** | Evita errores por cambio de horario y viajes. |

**Honestidad previa:** (1) los recordatorios en iPhone requieren instalar la PWA; (2) ningún navegador garantiza entrega puntual de push (ahorro de batería, Doze en Android); (3) Web Speech API no es universal; (4) la extracción por foto **nunca** debe guardarse sin confirmación humana.

---

## 1. Resumen de arquitectura

```mermaid
flowchart LR
  subgraph Cliente["Navegador / PWA (móvil)"]
    UI[Next.js UI<br/>App Router + Tailwind]
    CAM[getUserMedia<br/>cámara]
    MIC[Web Speech API<br/>micrófono]
    SW[Service Worker<br/>push + cache offline]
  end

  subgraph Vercel["Vercel (Hobby)"]
    API[Route Handlers /api/*<br/>Server Actions]
    EXT[/api/extract-prescription/]
    VOZ[/api/parse-voice/]
    INFO[/api/drug-info/]
    NOTIF[/api/cron/dispatch/<br/>runtime nodejs + web-push]
  end

  subgraph Supabase
    AUTH[Auth]
    DB[(PostgreSQL + RLS)]
    ST[Storage privado<br/>prescriptions/]
    CRON[pg_cron + pg_net<br/>cada minuto]
  end

  LLM[LLM multimodal<br/>Claude / Gemini]
  FUENTES[CIMA · MedlinePlus ·<br/>openFDA · DIGEMID]
  PUSH[Servicios Push<br/>FCM · Mozilla · APNs web]
  MAIL[Resend<br/>email respaldo]

  UI --> API
  CAM --> UI
  MIC --> UI
  UI <--> AUTH
  API <--> DB
  API --> ST
  EXT --> LLM
  VOZ --> LLM
  INFO --> FUENTES
  INFO --> LLM
  CRON -->|HTTP + secreto| NOTIF
  NOTIF --> DB
  NOTIF --> PUSH --> SW
  NOTIF --> MAIL
  SW --> UI
```

**Principios:** el cliente nunca habla con el LLM directamente (claves en servidor); toda tabla con RLS; el servidor de cron usa `service_role` solo en el endpoint protegido por secreto.

---

## 2. Stack tecnológico

| Capa | Elección | Justificación | Alternativas |
|---|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | Server Actions, route handlers, despliegue nativo en Vercel | Remix, SvelteKit |
| UI | **Tailwind CSS + shadcn/ui** | Rápido, accesible, mobile-first | Mantine, Chakra |
| Estado/datos | **TanStack Query** + Server Components | Caché y refetch de tomas | SWR |
| Validación | **Zod** | Mismo esquema para formularios, API y salida del LLM | Valibot |
| Auth/DB | **Supabase** (`@supabase/ssr`) | Auth + Postgres + RLS + Storage en uno | Firebase, Clerk+Neon |
| PWA | **Service Worker propio** (o Serwist) | Control total sobre eventos `push` | `next-pwa` (menos mantenido) |
| Push | **`web-push`** (Node) + VAPID | Estándar, gratis | OneSignal (más fácil, dependencia externa) |
| Extracción IA | **Claude Haiku/Sonnet (visión) con salida estructurada** o Gemini Flash | Buen balance costo/precisión en español | GPT-4o-mini, Google Document AI |
| Voz | **Web Speech API** + fallback grabación → transcripción server | Costo cero en Chrome/Android | Deepgram/Whisper API |
| Email | **Resend** (100/día gratis) | Respaldo simple | Brevo, Postmark |
| Tests | **Vitest + Testing Library + Playwright** | Estándar del ecosistema | Jest, Cypress |
| Observabilidad | **Sentry** (plan free) + logs Vercel | Detectar fallos de push/extracción | Logtail |

---

## 3. Modelo de datos

### 3.1 Tablas

| Tabla | Campos principales | Notas |
|---|---|---|
| `profiles` | `id uuid PK → auth.users`, `full_name`, `timezone text` (IANA, ej. `America/Lima`), `locale`, `consent_at timestamptz`, `consent_version`, `created_at` | 1:1 con usuario |
| `prescriptions` | `id`, `user_id`, `image_path` (Storage), `source` (`camera`/`manual`/`voice`), `extraction_json jsonb`, `extraction_confidence numeric`, `doctor_name`, `issued_on date`, `created_at` | La imagen es opcional |
| `medications` | `id`, `user_id`, `prescription_id?`, `name`, `active_ingredient?`, `strength` (ej. "400 mg"), `form` (tableta, jarabe…), `quantity_dispensed int?`, `quantity_remaining int?`, `instructions text`, `start_date`, `end_date?`, `is_active bool`, `created_at` | |
| `schedules` | `id`, `medication_id`, `user_id`, `type` (`fixed_times`/`interval`/`as_needed`), `times_local time[]` (ej. `{06:00,14:00,21:00}`), `interval_hours int?`, `days_of_week int[]?`, `dose_amount numeric`, `dose_unit text`, `timezone text`, `notify_minutes_before int default 5` | Fuente de verdad de la pauta |
| `dose_events` | `id`, `user_id`, `medication_id`, `schedule_id`, `scheduled_at timestamptz`, `notify_at timestamptz`, `status` (`pending`/`taken`/`skipped`/`missed`), `taken_at timestamptz?`, `taken_via` (`button`/`voice`), `notified_at timestamptz?`, `notify_attempts int` | **Materializados** 48 h hacia adelante; sirven de historial de adherencia |
| `push_subscriptions` | `id`, `user_id`, `endpoint text UNIQUE`, `p256dh`, `auth`, `user_agent`, `created_at`, `last_success_at`, `disabled_at?` | Un usuario → varios dispositivos |
| `notification_prefs` | `user_id PK`, `push bool`, `email bool`, `email_fallback_after_min int default 10` | |
| `drug_info_cache` | `id`, `query_key text UNIQUE` (normalizado), `source`, `payload jsonb`, `summary_es text`, `fetched_at`, `expires_at` | Datos públicos, lectura para autenticados |
| `audit_log` (opcional) | `id`, `user_id`, `action`, `meta jsonb`, `created_at` | Trazabilidad de borrados/exportaciones |

### 3.2 SQL base (extracto)

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  timezone text not null default 'America/Lima',
  locale text not null default 'es-PE',
  consent_at timestamptz,
  consent_version text,
  created_at timestamptz default now()
);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prescription_id uuid references public.prescriptions(id) on delete set null,
  name text not null,
  active_ingredient text,
  strength text,
  form text,
  quantity_dispensed int,
  quantity_remaining int,
  instructions text,
  start_date date not null default current_date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  type text not null check (type in ('fixed_times','interval','as_needed')),
  times_local time[] ,
  interval_hours int,
  days_of_week int[],
  dose_amount numeric,
  dose_unit text,
  timezone text not null,
  notify_minutes_before int not null default 5
);

create table public.dose_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete cascade,
  scheduled_at timestamptz not null,
  notify_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','taken','skipped','missed')),
  taken_at timestamptz,
  taken_via text check (taken_via in ('button','voice')),
  notified_at timestamptz,
  notify_attempts int not null default 0,
  unique (schedule_id, scheduled_at)
);
-- Índice clave para el dispatcher (corre cada minuto)
create index dose_events_due_idx
  on public.dose_events (notify_at)
  where status = 'pending' and notified_at is null;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz default now(),
  last_success_at timestamptz,
  disabled_at timestamptz
);
```

### 3.3 Políticas RLS (patrón repetible)

```sql
-- Activar RLS en TODAS las tablas de usuario
alter table public.profiles           enable row level security;
alter table public.prescriptions      enable row level security;
alter table public.medications        enable row level security;
alter table public.schedules          enable row level security;
alter table public.dose_events        enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_prefs enable row level security;

-- profiles: la clave es "id"
create policy "profiles_own" on public.profiles
  for all using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Patrón para el resto (user_id)
create policy "medications_own" on public.medications
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- (repetir para prescriptions, schedules, dose_events, push_subscriptions, notification_prefs)

-- Integridad: que una pauta solo apunte a un medicamento propio
create policy "schedules_own" on public.schedules
  for all using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.medications m
                where m.id = medication_id and m.user_id = (select auth.uid()))
  );

-- Cache de info: lectura para autenticados, escritura solo service_role
alter table public.drug_info_cache enable row level security;
create policy "cache_read" on public.drug_info_cache
  for select to authenticated using (true);

-- Storage privado: carpeta por usuario  prescriptions/{user_id}/{archivo}
create policy "rx_own_select" on storage.objects for select
  using (bucket_id = 'prescriptions'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "rx_own_insert" on storage.objects for insert
  with check (bucket_id = 'prescriptions'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "rx_own_delete" on storage.objects for delete
  using (bucket_id = 'prescriptions'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
```

Notas: usar `(select auth.uid())` mejora rendimiento; el bucket se crea con `public = false` y las imágenes se muestran con **signed URLs de corta vida** (60 s).

### 3.4 Generación de `dose_events`

Función `generate_dose_events(user, horizon_hours := 48)` (RPC o job) que, por cada pauta activa, convierte `times_local` + `timezone` a `timestamptz` (`(fecha + hora) AT TIME ZONE tz`) e inserta con `ON CONFLICT (schedule_id, scheduled_at) DO NOTHING`. Se ejecuta (a) al crear/editar una pauta, y (b) cada hora desde `pg_cron` para mantener la ventana. Pautas `as_needed` no generan eventos. Un job marca `missed` los eventos `pending` con más de 2 h de retraso (configurable).

---

## 4. Extracción de datos desde la foto

### 4.1 Comparativa

| Criterio | LLM multimodal | OCR tradicional + parseo |
|---|---|---|
| Letra manuscrita / médica | Aceptable, no perfecta | Mala |
| Abreviaturas ("1 tab c/8h VO") | Las interpreta con contexto | Requiere diccionario/regex frágil |
| Foto torcida, sombras | Tolerante | Necesita preprocesado |
| Salida estructurada | Directa (JSON con esquema) | Dos etapas (OCR + parser) |
| Costo | Centavos por receta (Haiku/Flash) | Casi gratis (Tesseract) o ~$1.5/1000 pág. (Vision/Textract) |
| Privacidad | Imagen sale a un tercero | Tesseract.js puede correr en el dispositivo |
| Riesgo | **Alucina** datos plausibles | Omite, pero no inventa |

**Recomendación:** LLM multimodal con salida estructurada **+ validación determinista + confirmación obligatoria**. Opcional (fase posterior): OCR de respaldo para contrastar números (cantidad, mg).

### 4.2 Flujo

1. `getUserMedia({ video: { facingMode: 'environment' } })` con `<video>` y captura a `<canvas>`. Fallback: `<input type="file" accept="image/*" capture="environment">` (más fiable en iOS/Android).
2. Cliente: redimensionar a ≤1600 px de lado largo, JPEG calidad 0.8 (reduce costo y latencia). Mostrar guía de encuadre y detector de desenfoque básico (varianza Laplaciana).
3. Subir a Storage privado (`prescriptions/{uid}/{uuid}.jpg`); llamar a `/api/extract-prescription` con la ruta (el servidor descarga con service role tras verificar que pertenece al usuario).
4. LLM con *system prompt*: "Extrae solo lo que se ve escrito; si no es legible devuelve `null` y baja la confianza; no inventes". Salida validada con Zod.
5. Pantalla de confirmación editable, con campos de baja confianza resaltados y la imagen visible al lado (zoom).
6. Al confirmar → crea `prescription`, `medications`, `schedules` y genera `dose_events`.

### 4.3 JSON de salida

```json
{
  "schema_version": 1,
  "is_prescription": true,
  "doctor_name": "Dra. Rosa Quispe",
  "issued_on": "2026-12-18",
  "medications": [
    {
      "name": { "value": "Ibuprofeno", "confidence": 0.97 },
      "strength": { "value": "400 mg", "confidence": 0.9 },
      "form": { "value": "tableta", "confidence": 0.8 },
      "quantity_dispensed": { "value": 30, "unit": "tabletas", "confidence": 0.85 },
      "dose": { "value": 1, "unit": "tableta", "confidence": 0.88 },
      "frequency": {
        "per_day": 3,
        "interval_hours": 8,
        "raw_text": "1 tab cada 8 horas",
        "confidence": 0.9
      },
      "times_local": { "value": ["06:00", "14:00", "22:00"], "inferred": true, "confidence": 0.5 },
      "duration_days": { "value": 10, "confidence": 0.6 },
      "instructions": { "value": "Tomar con alimentos", "confidence": 0.7 }
    }
  ],
  "overall_confidence": 0.82,
  "warnings": ["Segunda línea ilegible"]
}
```

Regla: si el receta **no indica horas**, `times_local.inferred = true` y la UI pide al usuario confirmarlas (propuesta por defecto según frecuencia: 1/día 08:00; 2/día 08:00–20:00; 3/día 06:00–14:00–22:00; "cada 8 h" desde la hora de la primera toma).

### 4.4 Baja confianza y errores

| Situación | Acción |
|---|---|
| `is_prescription = false` o `overall_confidence < 0.5` | "No pudimos leer la receta" → reintentar foto o ir a registro manual (con la foto como referencia). |
| Campo con `confidence < 0.75` | Resaltado en ámbar, obliga a tocarlo/confirmarlo para habilitar "Guardar". |
| Nombre no encontrado en catálogo (CIMA/DIGEMID) | Aviso "verifica el nombre" + sugerencias por similitud (trigram). |
| Dosis fuera de rango plausible (ej. 4000 mg) | Bloqueo con advertencia explícita. |
| JSON inválido | Reintento 1 vez con el error de Zod; si falla, registro manual. |
| Timeout / límite de uso | Mensaje claro; rate limit por usuario (ej. 20 extracciones/día). |
| Guardado | Se almacena `extraction_json` original + valores corregidos (permite medir precisión). |

---

## 5. Registro por voz

### 5.1 Reconocimiento en navegador

```ts
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
if (!SR) { /* mostrar fallback: texto + dictado del teclado */ }
const rec = new SR();
rec.lang = 'es-PE';          // fallback 'es-419' o 'es-ES'
rec.interimResults = true;
rec.continuous = false;
rec.start();                 // requiere gesto del usuario (botón)
```

- **Chrome/Edge (desktop y Android):** funciona; el audio se envía a servidores del proveedor (informarlo en el consentimiento).
- **Safari iOS/macOS:** soporte parcial con prefijo `webkit`, comportamiento irregular; puede depender del dictado de iOS.
- **Firefox:** no soportado.
- **Fallback universal:** `MediaRecorder` → subir audio corto → transcripción server-side (Whisper/Deepgram, centavos) y, siempre, campo de texto editable (el teclado móvil tiene dictado nativo).

### 5.2 De frase a datos estructurados

Dos capas:
1. **Parser determinista** (rápido, gratis) para patrones comunes: horas ("6 am", "2 de la tarde", "21:00"), "tres veces al día", "cada 8 horas", números en palabras ("tres", "dos").
2. **LLM como respaldo** (salida JSON con el mismo Zod) cuando el parser no cubre la frase o devuelve baja confianza.

Ejemplo: *"ibuprofeno tres veces al día a las 6 am, 2 pm, 9 pm"*

```json
{
  "intent": "register_medication",
  "medication": { "name": "ibuprofeno" },
  "frequency": { "per_day": 3 },
  "times_local": ["06:00", "14:00", "21:00"],
  "ambiguities": [],
  "confidence": 0.93
}
```

### 5.3 Ambigüedades

| Caso | Tratamiento |
|---|---|
| Faltan horas ("tres veces al día") | Proponer horarios por defecto editables |
| Nº de horas ≠ frecuencia dicha | Mostrar conflicto y pedir elegir |
| "a las 6" sin am/pm | Preguntar (chips AM / PM) |
| Nombre mal transcrito ("ibuprofeno" → "hubo profeno") | Coincidencia aproximada contra catálogo + lista de sugerencias |
| Dosis ausente | Campo vacío obligatorio antes de guardar |

Siempre: **pantalla de confirmación** con lectura en voz alta opcional (`speechSynthesis`).

### 5.4 Comando "ya tomé el ibuprofeno"

- `intent: "log_dose"`, `medication_query: "ibuprofeno"`.
- Resolver contra medicamentos activos del usuario (normalizar tildes, mayúsculas, similitud).
- Buscar el `dose_event` `pending` **más cercano a ahora** (ventana −2 h / +1 h). Si hay uno → marcarlo `taken` con `taken_at = now()`, `taken_via='voice'`. Si no hay → crear toma extra (`schedule_id null`) previa confirmación.
- Si hay varios medicamentos coincidentes → lista para elegir. Toast con **"Deshacer"** (10 s).
- Frases soportadas: "ya tomé…", "me tomé…", "tomé la pastilla de las dos", "salté…" (→ `skipped`).

---

## 6. Sistema de recordatorios (5 min antes)

### 6.1 Componentes
- **VAPID:** `npx web-push generate-vapid-keys`; clave pública en `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, privada en variable de servidor.
- **Suscripción (cliente):** tras un gesto del usuario → `Notification.requestPermission()` → `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` → POST a `/api/push/subscribe` (guarda en `push_subscriptions`).
- **Service Worker** (`public/sw.js`):

```js
self.addEventListener('push', (e) => {
  const d = e.data.json();
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body, tag: d.eventId, renotify: true,
    data: { eventId: d.eventId, url: '/hoy' },
    actions: [{ action: 'taken', title: 'Ya la tomé' }, { action: 'snooze', title: 'En 10 min' }],
    requireInteraction: true, icon: '/icons/192.png', badge: '/icons/badge.png'
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data.url + '?event=' + e.notification.data.eventId + '&a=' + e.action));
});
```
> Las *actions* de botones no están soportadas en iOS; por eso el tap abre la app en la pantalla "Hoy" con botón grande de confirmar.

### 6.2 Scheduler (por qué no Vercel Cron en Hobby)

| Opción | Frecuencia mínima (plan gratis) | Veredicto |
|---|---|---|
| Vercel Cron (Hobby) | **1 vez/día** | ❌ No sirve |
| Vercel Cron (Pro) | 1 min | ✅ pero US$20/mes |
| **Supabase `pg_cron` + `pg_net`** | 1 min (incluso segundos) | ✅ **Recomendado** |
| GitHub Actions `schedule` | ~5 min, imprecisa | ❌ |
| cron-job.org (externo) | 1 min | ✅ plan B |

Job (cada minuto):

```sql
select cron.schedule('dispatch-reminders', '* * * * *', $$
  select net.http_post(
    url := 'https://medicontrol.vercel.app/api/cron/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='cron_secret'))
  );
$$);
```

### 6.3 Lógica del dispatcher (`/api/cron/dispatch`, runtime `nodejs`)

1. Validar `Authorization: Bearer CRON_SECRET`.
2. Seleccionar con bloqueo para evitar duplicados:
   ```sql
   update dose_events set notified_at = now(), notify_attempts = notify_attempts + 1
   where id in (
     select id from dose_events
     where status='pending' and notified_at is null
       and notify_at <= now() and scheduled_at > now() - interval '30 minutes'
     order by notify_at limit 200 for update skip locked)
   returning *;
   ```
3. Por evento: cargar suscripciones activas → `webSendNotification` (con `TTL` 300 s y `urgency: 'high'`).
4. Respuesta 404/410 del push service → marcar suscripción `disabled_at`.
5. **Respaldo:** un segundo job revisa eventos `pending` pasados 10 min sin interacción → email (si el usuario lo activó).
6. Registrar éxito en `last_success_at`.

### 6.4 Zonas horarias
- `profiles.timezone` se detecta con `Intl.DateTimeFormat().resolvedOptions().timeZone` y es editable.
- Horarios se guardan en hora local; los `dose_events` en UTC calculados con la tz **de la pauta** (no se mueven si el usuario viaja, salvo que active "seguir mi zona actual" → se regeneran los eventos futuros).
- Cambios de horario de verano (DST): al convertir con `AT TIME ZONE` la hora local se mantiene; probar casos borde con pruebas unitarias.

---

## 7. Limitaciones por plataforma (con honestidad)

| Capacidad | Android / Chrome | iPhone / Safari (iOS ≥16.4) | Escritorio (Chrome/Edge/Firefox/Safari) |
|---|---|---|---|
| **Web Push** | ✅ Funciona sin instalar; mejor con PWA instalada. Sujeto a ahorro de batería (Doze) → puede retrasarse | ⚠️ **Solo si la PWA está "Añadida a pantalla de inicio"** y el permiso se pide tras un gesto. No funciona en pestaña de Safari. Sin botones de acción; entrega a veces demorada | ✅ Chrome/Edge/Firefox. Safari ≥16 en macOS ✅. Requiere navegador abierto/proceso activo en segundo plano |
| **Cámara** (`getUserMedia`) | ✅ Requiere HTTPS | ✅ Requiere HTTPS; en PWA standalone antiguo hubo bugs → usar `<input capture>` como alternativa | ✅ (webcam) |
| **Micrófono** | ✅ | ✅ (permiso se vuelve a pedir con frecuencia) | ✅ |
| **Web Speech (reconocimiento)** | ✅ Chrome (online) | ⚠️ Parcial/irregular | ✅ Chrome/Edge; ❌ Firefox |
| **Segundo plano / alarmas exactas** | ❌ No garantizado (no es una alarma del sistema) | ❌ Menos fiable | ❌ |
| **Vibración / sonido personalizado** | Vibración ✅ | ❌ Vibración API no soportada | — |

### Soluciones / alternativas
1. **PWA instalable** (`manifest.webmanifest`, `display: standalone`, iconos) con guía visual "Instalar en iPhone: Compartir → Añadir a pantalla de inicio", detectando iOS y mostrando el asistente antes de pedir permisos.
2. **Capas de respaldo:** push → alerta dentro de la app (banner + sonido al abrirla) → **email** si no hubo confirmación en 10 min → (futuro) SMS/WhatsApp vía Twilio, de pago.
3. **Exportar a calendario (.ics)** con alarmas nativas: las alarmas del calendario del teléfono son más fiables que el push. Ofrecerlo como "recordatorio extra".
4. **Mensaje de transparencia** en la app: "Los recordatorios web pueden retrasarse. No dependas únicamente de esta app para medicación crítica".
5. **Detección de salud del push:** si `last_success_at` es antiguo o la suscripción expira, mostrar aviso "Tus notificaciones podrían no estar activas".
6. Opción futura de **app nativa/TWA/Capacitor** si la fiabilidad en iOS se vuelve crítica (notificaciones locales programadas).

---

## 8. Módulo de información de medicamentos

### 8.1 Fuentes

| Fuente | Qué aporta | Acceso | Notas |
|---|---|---|---|
| **CIMA – AEMPS (España)** | Prospecto y ficha técnica **en español**, principios activos, interacciones | API REST pública (`cima.aemps.es/cima/rest`) | Mejor fuente en español; marcas pueden diferir de Perú |
| **MedlinePlus Connect / Servicios web (NLM)** | Información al paciente en español | API pública | Muy apta para lenguaje claro |
| **openFDA** (`/drug/label`) | Etiquetas FDA: usos, contraindicaciones, reacciones adversas, interacciones | API gratuita (clave opcional) | En inglés → traducir/resumir |
| **DailyMed** | Etiquetas SPL | Descarga/API | Alternativa a openFDA |
| **DIGEMID (Perú)** | Registro sanitario, nombre comercial, titular, vigencia | Consulta web del Catálogo; **no hay API pública estable conocida** → verificar; opciones: carga periódica de datos abiertos (datosabiertos.gob.pe) o consulta manual | Úsalo para validar nombre/registro, no como fuente clínica |
| **RxNorm / RxNav** | Normalización de nombres e identificadores (RxCUI) | API gratuita | **La API de interacciones de RxNav fue discontinuada (2024)**: no depender de ella para interacciones |
| **OMS Lista de Medicamentos Esenciales / DrugBank** | Referencia | DrugBank requiere licencia | Opcional |

### 8.2 Flujo
1. Normalizar nombre (minúsculas, sin tildes) → buscar principio activo (CIMA/RxNorm).
2. Consultar fuentes en paralelo → extraer secciones (indicaciones, contraindicaciones, efectos adversos, interacciones).
3. **LLM resume en español simple, anclado al texto recuperado** (prompt: "usa solo este contenido; si no aparece, di 'no disponible'") y se guardan los **enlaces a la fuente**.
4. Guardar en `drug_info_cache` (`expires_at` = 30–90 días). Clave por principio activo, no por marca.
5. Revisión periódica manual de una muestra de resúmenes.

### 8.3 Avisos de responsabilidad (visibles siempre)
> "Esta información es de carácter general y educativo. **No reemplaza la consulta con tu médico o farmacéutico.** No cambies ni suspendas tu tratamiento sin consultar. En una emergencia llama al 106 (SAMU) o acude a un centro de salud."

Mostrar fuente + fecha de consulta, y un botón "Reportar error". No ofrecer recomendaciones de dosis ni diagnóstico.

---

## 9. Seguridad y privacidad

| Área | Práctica |
|---|---|
| Cifrado | HTTPS siempre; Supabase cifra en reposo (AES-256). Para campos muy sensibles (notas médicas) considerar cifrado a nivel de columna con `pgsodium`/Vault |
| Acceso | **RLS en todas las tablas**, pruebas automáticas que intenten leer datos de otro usuario; `service_role` solo en servidor (nunca `NEXT_PUBLIC_`) |
| Storage | Bucket privado, URLs firmadas efímeras, carpeta por usuario, límite de tamaño y tipo MIME |
| Auth | Verificación de correo, contraseñas ≥10 caracteres, rate limiting en login, opcional MFA |
| LLM/terceros | Revisar términos de **no entrenamiento** con datos; enviar solo la imagen/texto necesario, sin nombre ni correo del usuario; documentar proveedores como encargados de tratamiento |
| Cabeceras | CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (cámara/mic solo propio origen) |
| Secretos | Variables de entorno de Vercel/Supabase; rotar VAPID y `CRON_SECRET` si se filtran |
| Retención | Fotos de receta: por defecto **se eliminan a los 90 días** o inmediatamente tras confirmar (opción del usuario); historial de tomas: hasta que el usuario lo borre |
| Derechos del usuario | Pantalla "Mi privacidad": **exportar datos (JSON/CSV)**, **eliminar cuenta** (borra Auth + cascada + objetos de Storage + suscripciones push) |
| Consentimiento | Casilla explícita y registrada (`consent_at`, `consent_version`) para tratamiento de datos de salud; aviso de que el reconocimiento de voz de Chrome envía audio a Google; consentimiento separado para email/push |
| Logs | No registrar contenido médico en logs ni Sentry (scrubbing) |
| Backups | Plan Free no incluye backups diarios descargables: exportar periódicamente con `pg_dump` programado |

### Normativa (Perú)
- **Ley 29733 – Protección de Datos Personales** y su Reglamento (D.S. 003-2013-JUS): los **datos de salud son "datos sensibles"** → consentimiento **expreso y por escrito/electrónico**, finalidad informada, medidas de seguridad, derechos ARCO (acceso, rectificación, cancelación, oposición).
- Inscripción del **banco de datos personales** ante la Autoridad Nacional de Protección de Datos Personales (ANPDP, MINJUSDH) y **política de privacidad** clara.
- **Transferencia transfronteriza** (Supabase/Vercel/LLM en EE. UU./UE): informarla y exigir nivel adecuado de protección.
- Si se ofrece fuera de Perú: GDPR (UE), LGPD (Brasil), HIPAA solo si se integra con proveedores de salud en EE. UU.
- **Consulta legal** antes de lanzar públicamente. Este plan no es asesoría legal.
- Considerar si la app podría clasificarse como **producto sanitario/software médico**: mantener alcance en "recordatorio e información general", sin diagnosticar ni recomendar dosis.

---

## 10. Estructura de carpetas y convenciones

```
medicontrol/
├─ app/
│  ├─ (auth)/login/ · registro/
│  ├─ (app)/
│  │  ├─ hoy/                 # tomas de hoy + botón "Tomé"
│  │  ├─ medicamentos/[id]/
│  │  ├─ nuevo/{manual,camara,voz}/
│  │  ├─ historial/
│  │  ├─ ajustes/{notificaciones,privacidad}/
│  ├─ api/
│  │  ├─ extract-prescription/route.ts
│  │  ├─ parse-voice/route.ts
│  │  ├─ drug-info/route.ts
│  │  ├─ push/subscribe/route.ts
│  │  └─ cron/{dispatch,generate,email-fallback}/route.ts
│  ├─ layout.tsx · manifest.ts
├─ components/ (ui/, forms/, camera/, voice/)
├─ lib/
│  ├─ supabase/{client,server,admin}.ts
│  ├─ llm/{extract.ts, prompts.ts}
│  ├─ schedule/{generate.ts, tz.ts}
│  ├─ voice/{parser.ts, intents.ts}
│  ├─ push/{send.ts, subscribe.ts}
│  ├─ drug-info/{cima.ts, medlineplus.ts, openfda.ts}
│  └─ schemas/ (zod)
├─ public/{sw.js, icons/}
├─ supabase/{migrations/, seed.sql, tests/}   # pgTAP para RLS
├─ tests/{unit, e2e}
├─ .github/workflows/ci.yml
└─ .env.example
```

**Convenciones:** TypeScript `strict`; ESLint + Prettier; Conventional Commits; ramas `main` (prod) / `develop` / `feat/*`; esquemas Zod como única fuente de tipos (`z.infer`); migraciones SQL versionadas con Supabase CLI (nunca cambios manuales en producción); textos de UI en archivos de i18n desde el inicio (`next-intl`) aunque solo haya español; componentes con áreas táctiles ≥44 px y contraste AA.

---

## 11. Plan por fases / sprints

Supuesto: **1 desarrollador full-stack, ~20 h/semana, sprints de 2 semanas**. Las estimaciones en horas son orientativas.

| Fase | Entregables | Esfuerzo | Criterios de aceptación |
|---|---|---|---|
| **S0 – Cimientos** (1 sem) | Repo, Next.js+Tailwind, Supabase (dev/prod), CI, auth email/contraseña, layout mobile, PWA básica (manifest) | ~25 h | Registro/login/logout funciona; RLS activo; despliegue automático en Vercel |
| **S1 – MVP núcleo** (2 sem) | CRUD de medicamentos y pautas **manual**, generación de `dose_events`, pantalla "Hoy", botón "Tomé / Omitir", historial simple | ~45 h | Crear medicamento con 3 horarios → aparecen 3 tomas hoy; tests de RLS pasan; funciona en 360 px de ancho |
| **S2 – Recordatorios** (2 sem) | VAPID, Service Worker, suscripción, `pg_cron` + dispatcher, desactivación de suscripciones inválidas, email de respaldo, guía de instalación iOS | ~50 h | En Android el push llega entre 4–6 min antes (≥95 % en pruebas de 3 días); en iPhone con PWA instalada llega; sin duplicados; zona horaria correcta |
| **🚩 MVP lanzable** (cerrado privado/beta) | Auth + manual + recordatorios + términos y política de privacidad + consentimiento | | Checklist de seguridad y legal mínimo cumplido |
| **S3 – Cámara** (2 sem) | Captura, subida a Storage, `/api/extract-prescription`, pantalla de confirmación, manejo de baja confianza | ~50 h | En un set de 30 recetas de prueba: nombre correcto ≥90 %, frecuencia ≥85 %; nada se guarda sin confirmar |
| **S4 – Voz** (2 sem) | Dictado es-PE, parser + LLM, confirmación, comando "ya tomé…" | ~40 h | 90 % de 40 frases de prueba se interpretan bien; fallback de texto cuando no hay Web Speech |
| **S5 – Info de medicamentos** (1.5 sem) | Integración CIMA/MedlinePlus/openFDA, resumen anclado, caché, avisos | ~30 h | Muestra 4 secciones con fuente y descargo; cache hit evita llamadas repetidas |
| **S6 – Pulido y salida** (1.5 sem) | Exportar/eliminar datos, retención de fotos, accesibilidad, Sentry, pruebas en dispositivos reales, Google login, `.ics` | ~35 h | Eliminación de cuenta borra todo (verificado); Lighthouse PWA/Accesibilidad ≥90 |

**Total aproximado:** ~11–13 semanas (≈275 h). El MVP (S0–S2) toma ~5 semanas.

---

## 12. Estrategia de pruebas

| Nivel | Qué | Herramientas |
|---|---|---|
| **Unitarias** | Conversión hora local→UTC (incl. DST), generador de `dose_events`, parser de voz (tabla de 100+ frases), validadores Zod, normalización de nombres | Vitest |
| **Base de datos / RLS** | Usuario A no puede leer/escribir datos ni archivos de B; `with check` bloquea `user_id` ajeno | pgTAP / script con 2 usuarios de prueba |
| **Integración** | Route handlers con Supabase local (`supabase start`), LLM **mockeado** + set de evaluación aparte con recetas reales anonimizadas | Vitest + MSW |
| **E2E** | Registro → crear medicamento → marcar toma; flujo de confirmación de receta | Playwright (viewport móvil) |
| **Evaluación de extracción** | Dataset etiquetado de 30–50 recetas (impresas, manuscritas, mala luz); métricas por campo; ejecutar en cada cambio de prompt/modelo | Script propio |
| **Manual en dispositivos reales** | Ver matriz abajo | BrowserStack (opcional) + dispositivos propios |

**Matriz manual mínima:**

| Dispositivo | Pruebas obligatorias |
|---|---|
| Android 12+ / Chrome (gama media) | Push con pantalla apagada y ahorro de batería, cámara trasera, voz es-PE, instalación PWA |
| iPhone iOS 16.4+ / Safari + PWA instalada | Permiso de notificaciones tras instalar, push en bloqueo, cámara con `<input capture>`, micrófono, qué pasa si no se instala |
| iPhone sin instalar | Mensaje de guía correcto, fallback a email/in-app |
| Escritorio Chrome / Firefox / Safari | Push, ausencia de Web Speech en Firefox, layout |
| Casos borde | Cambio de zona horaria, DST, modo avión → reconexión, 2 dispositivos, permiso denegado, suscripción expirada |

Prueba de fiabilidad: programar 50 recordatorios en 3 días y medir latencia y pérdidas por plataforma.

---

## 13. Despliegue

### Entornos

| Entorno | Frontend | Supabase | Notas |
|---|---|---|---|
| Local | `next dev` (HTTPS con `--experimental-https` para probar cámara/push) | `supabase start` (Docker) | `localhost` cuenta como contexto seguro |
| Preview | Vercel preview por PR | Proyecto Supabase *staging* | |
| Producción | Vercel `main` | Proyecto Supabase *prod* | Dominio propio + HTTPS |

### Variables de entorno

| Variable | Dónde | Pública |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel | Sí |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (solo servidor) | **No** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:`) | Vercel | pública solo la primera |
| `CRON_SECRET` | Vercel + Supabase Vault | No |
| `ANTHROPIC_API_KEY` (o `GEMINI_API_KEY`) | Vercel | No |
| `RESEND_API_KEY` | Vercel | No |
| `SENTRY_DSN` | Vercel | Sí (DSN) |

### CI/CD (GitHub Actions)

```yaml
name: ci
on: [pull_request, push]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint && npm run typecheck && npm test
      - uses: supabase/setup-cli@v1
      - run: supabase start && supabase db reset && npm run test:db
      - run: npx playwright install --with-deps chromium && npm run test:e2e
```

- Vercel despliega automáticamente (previews por PR, producción en `main`).
- Migraciones a producción: `supabase db push` en un job manual/aprobado, nunca desde el navegador.
- El `pg_cron` apunta a la URL de producción; en staging usar otro secreto.
- **Supabase Free pausa proyectos tras ~1 semana sin actividad**: el cron cada minuto hace actividad, pero verifica en tu proyecto; para producción real considera Pro (US$25/mes).

---

## 14. Riesgos, mitigaciones y costos

### Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Push no llega / se retrasa (sobre todo iOS) | Alta | **Alto** (salud) | Respaldos email/.ics/in-app, avisos de transparencia, monitoreo de entregas |
| Extracción errónea de dosis | Media | **Alto** | Confirmación obligatoria, resaltado de baja confianza, validaciones de rango, mostrar imagen al lado |
| Alucinación en información de fármacos | Media | Alto | Resumen anclado a fuente, enlaces, descargo, revisión de muestras |
| Incumplimiento Ley 29733 | Media | Alto | Consentimiento, política, inscripción de banco de datos, asesoría legal |
| Supabase Free pausado / límites | Media | Medio | Monitoreo, plan Pro al salir de beta |
| Costos del LLM descontrolados | Baja | Medio | Rate limit por usuario, reducir imagen, modelo económico, tope en el proveedor |
| Web Speech inconsistente | Alta | Bajo | Fallback texto/transcripción server |
| Fuga de datos por RLS mal configurada | Baja | **Crítico** | Pruebas pgTAP en CI, revisión de políticas, no exponer `service_role` |
| Cron duplica o pierde notificaciones | Media | Medio | `FOR UPDATE SKIP LOCKED`, idempotencia, `notified_at` |
| Percepción de "dispositivo médico" | Baja | Medio | Alcance acotado y avisos |

### Costos mensuales aproximados (USD)

| Concepto | Beta (≤100 usuarios) | Crecimiento (~2 000 usuarios) |
|---|---|---|
| Vercel | 0 (Hobby; **uso no comercial**, para comercial pasa a Pro: 20) | 20 |
| Supabase | 0 (Free: 500 MB DB, 1 GB storage) | 25 (Pro) |
| LLM (extracción + voz + resúmenes) | 1–5 (≈ 0.01 por receta) | 20–60 |
| Email (Resend) | 0 | 0–20 |
| Dominio | ~1 (≈ 12/año) | ~1 |
| Sentry | 0 | 0–26 |
| **Total** | **≈ 2–6** | **≈ 70–150** |

Los precios cambian: verifícalos en las páginas oficiales antes de decidir.

---

## 15. Mejoras futuras

1. **Familiares / cuidadores:** perfiles de dependientes, compartir con permisos, alertas al cuidador si hay toma omitida.
2. **Control de stock:** descontar `quantity_remaining` por toma, aviso "te quedan 3 días", recordatorio de recompra.
3. **Reportes para el médico:** PDF de adherencia por rango de fechas.
4. **Detección de interacciones** entre los medicamentos del propio usuario (con fuente fiable, p. ej. DrugBank licenciado).
5. **Multilenguaje** (en, pt, quechua) con `next-intl`.
6. **App nativa/Capacitor** para notificaciones locales confiables y alarmas exactas.
7. **Escaneo de código de barras / caja del medicamento.**
8. **Integración con farmacias** o historia clínica electrónica.
9. **Recordatorios por WhatsApp/SMS.**
10. **Modo offline** completo y sincronización.
11. **Asistente de voz continuo** ("Hey Medicontrol") en la app abierta.

---

## ✅ Checklist: primeros 10 pasos para empezar hoy

1. `npx create-next-app@latest medicontrol --ts --tailwind --app --eslint` y subir a GitHub.
2. Crear **dos proyectos Supabase** (dev y prod); instalar Supabase CLI y ejecutar `supabase init` + `supabase link`.
3. Escribir la **primera migración** (`profiles`, `medications`, `schedules`, `dose_events`) **con RLS activado desde el inicio**.
4. Integrar `@supabase/ssr` y construir **registro/login** (correo + contraseña) con rutas protegidas por middleware.
5. Conectar el repo a **Vercel** y configurar variables de entorno (Preview y Production).
6. Crear `manifest.ts`, iconos y un `sw.js` mínimo para que la app sea **instalable** y poder probar en tu celular desde el día 1.
7. Construir el **formulario manual** de medicamento + pauta (Zod + React Hook Form) y la función que genera `dose_events`.
8. Construir la pantalla **"Hoy"** con botón grande "Ya la tomé" y registro en la BD.
9. Generar claves **VAPID**, implementar suscripción push y un endpoint de prueba que te envíe una notificación a tu propio teléfono (Android y iPhone con PWA).
10. Configurar **`pg_cron` + `pg_net`** para llamar a `/api/cron/dispatch` cada minuto y validar la llegada 5 minutos antes con una toma creada para dentro de 10 minutos.

---

*Documento de planificación técnica. Verifica precios, límites de planes y disponibilidad de APIs (especialmente DIGEMID y los límites de Vercel/Supabase) al momento de implementar; cambian con frecuencia. Los aspectos legales requieren validación profesional.*
