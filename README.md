# Medicontrol

PWA mobile-first para controlar medicamentos y recibir recordatorios 5 min antes de cada toma.
Next.js (App Router) + Supabase + Vercel, pensada para planes **gratuitos**. Plan completo: [PLAN_DESARROLLO.md](PLAN_DESARROLLO.md).

## Estado
Fase MVP (S0–S2): registro/login, registro manual, pantalla "Hoy", historial/adherencia, push (VAPID + Service Worker), cron de recordatorios, exportar y eliminar datos.
S3: registro por foto de la receta (cámara → IA → pantalla de confirmación).
S4: voz — dictado de medicamentos («ibuprofeno tres veces al día a las 6 am, 2 pm, 9 pm») y comandos «ya tomé el ibuprofeno» / «me salté…».
S5: información del medicamento (prospecto oficial de CIMA–AEMPS resumido por IA, con caché y aviso legal).

## Puesta en marcha
1. `npm install`
2. Crea un proyecto en [supabase.com](https://supabase.com) (Free). En **SQL Editor** ejecuta `supabase/migrations/0001_init.sql` y luego `0002_extraction_usage.sql` y `0003_drug_info_cache.sql` y `0004_treatments.sql`.
3. Authentication → URL Configuration: añade tu URL de Vercel y `http://localhost:3000` (Site URL / Redirect URLs).
4. `cp .env.example .env.local` y rellena (URL y claves en Project Settings → API). Genera VAPID con `npx web-push generate-vapid-keys` y `CRON_SECRET` con una cadena aleatoria larga.
5. `npm run dev` → http://localhost:3000. (Cámara/push requieren HTTPS; en producción Vercel lo da.)
6. Despliegue: importa el repo en Vercel, copia las mismas variables de entorno, deploy.
7. **Recordatorios cada minuto:** en Supabase habilita las extensiones `pg_cron` y `pg_net`, edita `supabase/cron.sql` (dominio y `CRON_SECRET`) y ejecútalo. Vercel Hobby solo permite crons diarios, por eso el reloj de cada minuto vive en Supabase; `vercel.json` solo mantiene la ventana de tomas (1 vez/día).
8. En el móvil: abre la web → Ajustes → "Activar recordatorios". En iPhone primero "Añadir a pantalla de inicio".

## Lectura de recetas por foto
Define en `.env.local` y en Vercel **una** clave: `GEMINI_API_KEY` (capa gratuita de Google AI Studio, ajusta `GEMINI_MODEL` si el modelo por defecto ya no existe) o `ANTHROPIC_API_KEY` (de pago). Sin clave, la cámara avisa y se usa el registro manual.
La foto se reduce en el navegador (≤1600 px), se envía al LLM y **no se guarda**. Límite: 20 lecturas por usuario al día. Nada se guarda sin que el usuario revise y confirme.

## Voz
Usa la Web Speech API del navegador (es-PE): funciona en Chrome/Edge y Android; en Safari es irregular y en Firefox no existe (siempre hay un campo de texto como alternativa). Chrome envía el audio a Google para transcribirlo. La frase se interpreta con un parser local; si no basta, se usa la IA configurada. Siempre se confirma antes de guardar.

## Información de medicamentos
Orden de búsqueda: (1) prospecto oficial en **CIMA (AEMPS, España)** con el nombre tal cual; (2) si no aparece (marcas peruanas, combinaciones), la IA identifica el/los **principio(s) activo(s)** y ese dato se **verifica** buscándolo en CIMA o en **openFDA/DailyMed (EE. UU.)**; (3) si nada coincide, el usuario puede escribir el principio activo de la caja. La IA solo resume el texto oficial recuperado. Se cachea 60 días (`drug_info_cache`). Siempre se muestra fuente, fecha, aviso médico y, cuando la identificación fue automática, un aviso para confirmarla en la caja.
Limitaciones: los prospectos son de España/EE. UU., no de Perú. Pendiente: verificación de nombre/registro en DIGEMID (no hay API pública conocida).

## Tratamientos y calendario
Cada receta o consulta (gripe, otitis…) es un **tratamiento** que agrupa sus medicamentos; se elige o crea al registrar por foto, voz o manualmente. Inicio, fin y progreso (tomas cumplidas, día X de N) se calculan a partir de los medicamentos. **Hoy** muestra cada tratamiento con su próxima toma, una tira de la semana y las tomas agrupadas por tratamiento; **Calendario** marca con puntos de color qué días quedan por tomar, cuáles se cumplieron y cuáles no.

## Enfoque Perú
DIGEMID no ofrece API ni datos abiertos oficiales (solo una web de consulta), por eso la app: limpia nombres a la peruana antes de buscar («Paracetamol 500 mg MK» → paracetamol), orienta la identificación de marcas al mercado peruano y enlaza a la consulta oficial de registro sanitario de DIGEMID. Emergencias: SAMU 106.

## Corrección de errores
Cada medicamento se puede **editar** (los cambios de horario rehacen las tomas futuras) y **borrar**. En el **Historial**, cada toma se puede corregir (tomada/omitida/pendiente) o eliminar. En **Hoy** hay "Deshacer".

## Scripts
`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test`

## Límites del plan gratuito a tener presentes
- Supabase Free pausa proyectos inactivos ~1 semana (el cron cada minuto mantiene actividad, pero verifícalo) y no incluye backups descargables.
- Vercel Hobby es para uso no comercial.
