# Modelo de datos: US-22

Todo vive en `brief` de `relevamiento.json` y lo valida `parseRelevamiento` (`templates/site/src/lib/site.ts`).
Reglas comunes a cada ítem de las listas nuevas: `strict` (clave desconocida falla), `source` obligatorio,
`confirmedBy` opcional (sin él, el ítem no se publica), forma y topes validados aunque no esté confirmado. Lista vacía o
ausente = sin el campo. Los topes se cuentan en grafemas sobre el texto recortado.

## Campos nuevos (opcionales)

```jsonc
"team": [{
  "name": "Lucía Ferreyra",            // 80
  "role": "Carpintera",                // 80
  "bio": "Diez años en muebles…",      // opcional · 400
  "photo": { "file": "src/assets/photos/lucia.jpg", "alt": "Lucía en el taller" },  // opcional · alt 160
  "source": "…", "confirmedBy": "…"
}],
"gallery": [{
  "file": "src/assets/photos/mesa.jpg",
  "alt": "Mesa de roble terminada",    // 160
  "caption": "Mesa a medida, 2025",    // opcional · 160
  "source": "…", "confirmedBy": "…"
}],
"prices": [{
  "concept": "Mesa de 6 personas",     // 80
  "price": "Desde $ 450.000",          // 40 · texto tal cual
  "detail": "Roble o paraíso",         // opcional · 200
  "source": "…", "confirmedBy": "…"
}],
"testimonials": [{
  "text": "Quedó perfecta…",           // 400
  "author": { "given": "Marta", "family": "García López" },  // given 40 · family 40 (opcional): el "autor 80" de la spec
  "context": "Cliente desde 2020",     // opcional · 80
  "source": "…", "confirmedBy": "…"    // source no puede nombrar Google, Maps ni otra plataforma de reseñas
}]
```

Lo que recibe el sitio (`Site`), solo lo confirmado:

| Campo | Forma en `Site` |
|---|---|
| `team` | `{ name, role, bio?, photo?: { file, alt } }[]` |
| `gallery` | `{ file, alt, caption? }[]` |
| `prices` | `{ concept, price, detail? }[]` |
| `testimonials` | `{ text, author, context? }[]` con `author` ya publicado: `"Marta G."` |

Fotos (`photo.file`, `gallery[].file`): ruta relativa con `/`, sin `..`, `.` ni segmentos vacíos, PNG, JPEG o WebP
directamente en `src/assets/photos/`, archivo existente, y si es symlink resuelve dentro del repo y de esa carpeta.
Mismo validador que el logo con carpeta y formatos por parámetro.

## Campos que cambian

| Campo | Antes | Después |
|---|---|---|
| `image` | `{ alt }` | `{ alt, source, confirmedBy }`, obligatorio y confirmado (D1) |
| `exampleNotice` | texto libre | texto de la plantilla, fuera de XI, tope 200 (D2) |

## Topes (`TEXT_LIMITS`)

| Ruta | Tope | | Ruta | Tope |
|---|---|---|---|---|
| `name.text` | 60 | | `sections[].title` | 80 |
| `tagline.text` | 120 | | `sections[].body` | 1000 |
| `about.text` | 1000 | | `sections[].items[]` | 120 |
| `faq[].question` | 160 | | `faq[].answer` | 600 |
| `credentials[].label` | 60 | | `credentials[].value` | 120 |
| `hours[].label` | 60 | | `areaServed[].name` | 80 |
| `address.street` | 120 | | `address.locality` / `region` | 80 |
| `address.postalCode` | 20 | | `address.country` | 60 |
| `contact.*.display` | 30 | | `logo.alt` / `image.alt` | 160 |
| `exampleNotice` | 200 | | campos nuevos | arriba |

Sin tope (no se publican o ya tienen formato cerrado): `source`, `confirmedBy`, `allowedOrigins[].reason`, `e164`,
`email.address`, URLs, `sections[].id`, horas y días.

## CLI

`buildBrief` escribe `image: { alt, source, confirmedBy }` con la procedencia del campo `imageAlt` de
`steps.business`. Los topes de `business-data.ts` para `name`, `tagline`, `about`, `imageAlt`, `areaServed` y las
credenciales quedan iguales o menores que los de `TEXT_LIMITS`; un test lo compara.
