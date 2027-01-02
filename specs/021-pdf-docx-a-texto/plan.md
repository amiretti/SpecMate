# Plan de implementación: US-26, PDF y DOCX del cliente a texto

**Rama**: `121-pdf-docx-a-texto` | **Fecha**: 2027-01-02 | **Spec**: [spec.md](./spec.md) (aprobada 2027-01-02) | **Plan**: aprobado (2027-01-02, developer: "sí, apruebo el plan, arrancá con el primer PR")
**Artefactos**: este plan · [quickstart.md](./quickstart.md) (zona crítica y AC-9 manual). Sin `research.md`: la comparación
está en ADR-0044. Sin `data-model.md`: no cambia `relevamiento.json` ni el brief. Sin `contracts/`: el comando entra acá.

## Resumen

Un comando nuevo, `specmate texts <slug> --clients <dir>`, convierte los PDF y DOCX del inventario y deja un Markdown de cada
uno para que lo lea el agente. Cuando el agente propone una cita, el CLI **vuelve a convertir el original** y la busca ahí:
el Markdown guardado es solo para leer y nunca sirve de prueba.

## Contexto técnico

`packages/cli` (TypeScript estricto, vitest, Clean Architecture). Dependencias nuevas, en versión exacta: `unpdf` 3.1.1 y
`mammoth` 1.13.1; `jszip` 3.10.2, que ya trae `mammoth`, se declara directa (decisión 3).

Medido en un prototipo (2027-01-02, fuera del repo): una conversión colgada se corta al vencer el tope; 300 páginas, 1,0 s; un
documento corto, ~0,1 s; compilado con `esbuild` corre sin `node_modules` (2,8 MB) y `argparse` no entra en el resultado.

## Constitution Check (pasa)

- I ✅ dos dependencias, decididas en ADR-0044; el resto es código propio chico.
- IV ✅ rojo primero, un test por regla.
- V ✅ el documento es dato: corre aislado, con topes, sin variables de entorno.
- VI ✅ lo que no se convierte se informa, y una cita que no se puede verificar no pasa.
- VII ✅ sin conexiones nuevas. IX ✅ sin modelo. XII ✅ documentos inventados, generados por los tests.

**Zona crítica: sí** (qué cita se da por verificada). 100 % de ramas en el dominio nuevo, `qa` y `security` antes del merge.
**Bloqueos:** ninguno. **RFC:** no; ADR-0044 ya está aceptada. **Excepciones a la constitución:** la de licencias de ADR-0044.

## Decisiones (para el gate)

1. **La cita se verifica contra el original, siempre.** `application/source-text.ts` da el texto de una fuente: un `.txt` o
   `.md` como hoy, un PDF o DOCX convertido en el momento. Lo usan `profile propose` (con sus referencias) y `content
   propose`. Así nadie puede colar una cita editando el Markdown, y FR-007 sale solo. Cuesta ~0,1 s por documento.
2. **La conversión corre en un proceso aparte** (`infrastructure/document-worker.ts`), sin variables de entorno, con tope de
   tiempo y de memoria. El plan aprobado decía un hilo; `security` mostró que un documento puede terminar el proceso que lo
   contiene, así que tiene que ser el suyo. `no-network.test.ts` admite las tres librerías solo ahí, y lanzar el proceso
   solo al adaptador; un test corre la conversión con la red interceptada. El build pasa a tener dos salidas.
3. **Topes:** 50 MB por archivo (el del inventario), 300 páginas, 20 s, 1 MB de texto, 1 GB de memoria. Un DOCX es un ZIP: se cuenta lo
   descomprimido mientras se lee, con tope de 100 MB, antes de dárselo a `mammoth`.
4. **Dónde queda el Markdown:** `<sitio>/.specmate/texts/<sha256 del original>.md`, con un `.gitignore` propio que contiene
   `*`. Sirve también en los sitios viejos sin tocar sus archivos, no lleva el nombre del cliente y no se pisan dos archivos
   con el mismo nombre. Cada corrida borra los que ya no corresponden.
5. **Orden de un PDF** (`domain/pdf-layout.ts`): se respeta el del documento, que en la prueba leyó bien las columnas.
   Encima, dos reglas:
   - **Precios en un bloque aparte:** cada uno se une al texto más cercano a su izquierda, a la misma altura, **todos los
     de la página o ninguno** (corregido tras `qa`). Hay duda si una fila no coincide, si el interlineado es otro o si un
     texto arriba, abajo o a la derecha también podría ser el producto. Con una sola duda no se mueve ningún precio de la
     página y el aviso los nombra a todos.
   - **Palabra cortada:** se une si la línea termina en letra y guion y la siguiente empieza en minúscula, salvo que la misma
     palabra aparezca con guion en otra parte del documento.
6. **DOCX** (`domain/html-to-markdown.ts`): títulos, párrafos, listas, tablas y enlaces (con su dirección, que las referencias
   necesitan). Las negritas se descartan, porque cortarían una cita. Las imágenes no se leen.
7. **Salida del comando:** una línea por archivo, con su número, el original, la ruta del Markdown o el motivo (`scanned`,
   `encrypted`, `damaged`, `too-large`, `too-many-pages`, `timeout`, `unsupported-format`), y los avisos con su página. Sale 0
   aunque alguno falle, porque no corta el trabajo; sale 1 si no hay inventario o carpeta.
8. **Agentes:** `relevamiento` y `construccion` corren `texts` primero y le pasan al `client-reader` cada documento como
   `original → Markdown`. El agente lee el Markdown y cita el original. El tope de 20 archivos y 300 KB se mide sobre el
   Markdown. Los avisos se le muestran a Harvi.

## Archivos

| Nuevo | Qué es |
|---|---|
| `domain/documents.ts` | Qué extensiones se convierten, topes y motivos |
| `domain/pdf-layout.ts`, `domain/html-to-markdown.ts` | Decisiones 5 y 6, puras |
| `application/source-text.ts`, `application/texts-step.ts` | Decisiones 1 y 7; puertos `DocumentReader` y `SiteTexts` en `ports.ts` |
| `infrastructure/node-document-reader.ts`, `document-worker.ts`, `node-site-texts.ts` | Decisiones 2, 3 y 4 |
| `test/licenses.test.ts` | Licencias y versiones exactas del CLI, con las dos excepciones |

Cambian: `business-profile-step.ts`, `content-step.ts`, `domain/content.ts` (la lista de extensiones pasa a `documents.ts`),
`main.ts`, `index.ts`, `package.json`, `no-network.ts`, `AGENTS.md`, `client-reader.md` y las dos skills.

## Verificación

- **Documentos de prueba:** los PDF se generan con un escritor mínimo en `test/lib/` (texto en coordenadas dadas), y los DOCX,
  con `jszip`. Se suman dos binarios inventados y chicos: un PDF exportado de Word y uno cifrado.
- **Rojo primero:** AC-2 y AC-3 sobre `pdf-layout` con posiciones a mano, y después de punta a punta con el proceso real.
- **Nada se rompe:** los tests de citas de `.txt` y `.md` quedan sin cambios.
- **Entrega en dos PR:** (1) el comando y la conversión, US1; (2) citas, agentes y corrida manual, US2 y US3.

## Riesgos

- **Una diagramación que engañe a la regla de precios:** preferimos avisar de más. SC-002 se prueba con al menos 6 listas
  distintas (bloques, tabla, dos pares de columnas, apilada, con texto al lado y precios sin signo `$`).
- **Memoria:** resuelto en la decisión 2; un documento que la agota solo termina su propio proceso.

## Complexity Tracking

Sin excepciones.
