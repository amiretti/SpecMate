# Modelo de datos: US-19

Todo vive en `relevamiento.json` del repo del sitio. Los pasos nuevos siguen el patrón de `steps.profile`
(`FieldValue`: `state` `found|inferred|confirmed`, `value`, `source?`, `quote?`, `confirmedBy?`, `delegated?`; la
ausencia es **falta**). Cada paso lleva `version: 1`; un relevamiento anterior sin el paso se lee vacío (AC-8).

## `steps.business` (paso 5)

```json
{ "version": 1,
  "fields": {
    "name":        { "state": "found", "value": "Peluquería Inventada", "source": "textos/quienes-somos.md", "quote": "…" },
    "tagline":     { "state": "confirmed", "value": "…", "source": "steps.profile.tone", "confirmedBy": "Harvi, specmate data pick, 2026-12-01", "delegated": true },
    "about":       { "state": "inferred", "value": "…", "source": "textos/quienes-somos.md" },
    "phone":       { "state": "confirmed", "value": { "display": "0351 555-0100", "e164": "+543515550100" }, "source": "Harvi", "confirmedBy": "…" },
    "whatsapp":    { "state": "confirmed", "value": { "display": "…", "e164": "…" }, "source": "…", "confirmedBy": "…" },
    "email":       { "state": "found", "value": "hola@ejemplo.invalid", "source": "…" },
    "address":     { "state": "confirmed", "value": { "street": "…", "locality": "…", "region": "…", "postalCode": "…", "country": "AR" }, "source": "…", "confirmedBy": "…" },
    "areaServed":  { "state": "…", "value": "…" },
    "imageAlt":    { "state": "…", "value": "…" },
    "mapsUrl":     { "state": "…", "value": "https://maps.app.goo.gl/…" },
    "hours":       { "state": "…", "value": [ { "label": "Semana", "days": ["Monday","Tuesday"], "opens": "09:00", "closes": "18:00" } ] },
    "profiles":    { "state": "…", "value": [ "https://instagram.com/…" ] },
    "credential:license-number": { "state": "confirmed", "value": "MP 0000", "source": "…", "confirmedBy": "…" }
  } }
```

- **Validación por campo** (FR-004): la misma que el esquema del brief (`site.ts`), para fallar al cargar y no al armar:
  `e164` `^\+\d{8,15}$` con los mismos dígitos que `display`; email con la regex del esquema; URLs `https` sin
  credenciales; `days` del conjunto `DAYS` (se aceptan `lun`…`dom` y se guardan en inglés); `opens`/`closes` `HH:MM`
  juntos o ninguno; textos con `textProblem` (nombre ≤ 60, frase ≤ 120, sobre ≤ 1.000, resto ≤ 280); campo
  desconocido → error con su nombre.
- **Datos del rubro** (`credential:<id>`): los ids salen de `CATEGORIES[rubro].required` (`license-number`,
  `bar-registration`, `professional-registration`). `"value": null` con `confirmedBy` es **"no aplica"** (FR-005).
- **Cambiar** un campo confirmado lo vuelve a `inferred` sin `confirmedBy` (AC-9).

## `steps.domain` (paso 12)

```json
{ "version": 1, "kind": "own", "origin": "https://peluqueria-inventada.com.ar", "dns": "client",
  "confirmedBy": "Harvi, specmate domain own, 2026-12-01" }
{ "version": 1, "kind": "workers", "confirmedBy": "…" }
```

- `dns`: `client` | `harvi` | `third-party` (quién maneja el DNS; no se actúa sobre él).
- `own.origin`: `https`, solo origen (path `/`, sin query, hash ni credenciales), hostname de la regex del esquema.
- `workers`: la URL **no se guarda**: se deriva al armar el brief como `https://<slug>.<subdominio>.workers.dev`, con
  `<subdominio>` de `SPECMATE_WORKERS_SUBDOMAIN` (D2-A). Sin la variable, el paso queda en falta y el mensaje dice
  cómo cargarla. Validada como una etiqueta DNS (`parseSlug`).

## `brief.credentials` (D4-A, cambio de esquema, zona crítica)

```json
"credentials": [ { "label": "Matrícula profesional", "value": "MP 0000", "source": "…", "confirmedBy": "…" } ]
```

Opcional, en `BRIEF_KEYS`; cada ítem `strict` con `SOURCED`; uno sin confirmar no se publica (como el resto). La
plantilla lo muestra como texto en el pie, escapado por Astro. El `label` sale de una tabla del CLI por id
(`license-number` → "Matrícula profesional", etc.), nunca del texto del cliente.

## Brief armado (FR-008 a FR-010)

| Brief | Sale de |
|---|---|
| `site.url` | `steps.domain` (propio o Workers derivado) |
| `name`, `tagline`, `about` | `steps.business` → `{text, source, confirmedBy}` |
| `contact.{phone,whatsapp,email}` | `steps.business` (al menos uno confirmado) |
| `address`, `areaServed`, `hours`, `mapsUrl`, `profiles` | `steps.business`, solo si están confirmados |
| `credentials` | `steps.business` `credential:*` confirmados con valor |
| `image.alt` | `steps.business.imageAlt`, obligatorio y confirmado (revisión de seguridad M1); su procedencia queda en `steps` porque `brief.image` solo admite `alt` |
| `logo` | `logoForBrief(steps.logo)`, tras recalcular el sha256 de cada `copiedTo` |

No entran: `steps.profile` (rubro, acción, tono), `steps.sections`, `steps.references` (D1-B). Las claves que ningún
paso llena (`exampleNotice`, `faq`, `sections`, `geo`, `allowedOrigins`) **no se copian** del brief de ejemplo:
el brief se arma entero desde `steps`. Se escribe solo si `parseRelevamiento` de la plantilla lo acepta.
