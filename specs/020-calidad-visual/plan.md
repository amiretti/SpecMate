# Plan de implementación: US-27, calidad visual de la biblioteca de secciones

**Rama**: `125-calidad-visual` | **Fecha**: 2026-12-31 | **Spec**: [spec.md](./spec.md) (aprobada 2026-12-31) | **Plan**: aprobado (2026-12-31, developer: "sí")
**Artefactos**: este plan · [data-model.md](./data-model.md) (brief, composición y tabla de ritmo) ·
[quickstart.md](./quickstart.md) (AC-10 y AC-15 manuales). Sin `research.md` ni `contracts/`: no hay librería que elegir
ni comandos nuevos.

## Resumen

El diferencial y la acción confirmados pasan al brief. La portada los muestra y es la sección que domina. Un ritmo
calculado desde la composición le da a cada sección su fondo, y las variantes se rediseñan sobre eso. Primero se
acuerda la dirección visual con un bosquejo; después se construye el piloto en `taller-demo`; con su aprobación, el resto.

## Contexto técnico

`templates/site` (Astro 7, CSS por tokens, `node:test`, Playwright) y `packages/cli` (vitest). Se reusa `contactLinks` y
`directionsUrl` para el botón, `TOKEN_PAIRS` para el contraste, `buildBrief`, `compositionFile` y `verify:section`. El
contrato de tokens **no cambia**: los tamaños nuevos se derivan con `calc()` en `global.css`.

## Constitution Check (pasa)

- I ✅ una dependencia, aprobada por el developer (2026-12-31): `@fontsource/archivo-black` (OFL, 18 KB; decisión 10). · III y ADR-0030 ✅ CSS puro, sin JavaScript, nada inline.
- IV ✅ rojo primero en todo AC con test. Lo visual no tiene test posible: se cierra con AC-10 y AC-15.
- V ✅ los textos son datos escapados. · IX ✅ ritmo, dibujo y botón salen de tablas, sin modelo.
- XI ✅ diferencial y acción llevan `source` y `confirmedBy`; el dibujo es decorativo (`alt=""`).
- XII ✅ solo los tres rubros inventados.

**Zona crítica: sí** (esquema del brief): commit propio, 100 % de ramas y `security` bloqueante. **Bloqueos:** ninguno.
**RFC: no.** ADR-0032 pide variantes "solo por tokens y contenido": el fondo llega como un par de tokens ya existente,
elegido por la composición, y la variante no recibe otra propiedad.

## Decisiones (para el gate)

1. **Bosquejo antes de construir.** La primera pantalla y dos secciones de `taller-demo`, en HTML y CSS estáticos con sus
   tokens, a 360 y 1280 px, fuera de la plantilla. Harvi elige entre **dos direcciones realmente distintas**. No cuenta
   como una de las dos vueltas de SC-002: evita gastar una en el rumbo equivocado.
2. **La portada es la sección principal.** Lleva nombre, frase, diferencial, botón y foto o dibujo. Así el diferencial
   aparece una sola vez, sin sumar un tipo de sección. Si es igual a la frase, se muestra solo la frase.
3. **Ritmo calculado.** Cada variante declara estructura, escala y, si lo necesita, un fondo fijo. Una función pura recorre
   la composición y asigna `base`, `tint` o `inverse`. **Ningún par seguido repite las tres cosas, con cualquier
   composición.** `Sections.astro` lo aplica en un contenedor; la variante usa los colores que ese fondo define. Un test
   exige una fila por variante.
4. **Botón principal.** Una tabla por acción da el texto y el canal (data-model). Usa el color secundario. Sin el dato que
   necesita, prueba el siguiente canal; sin ninguno, no hay botón.
5. **Dibujo por rubro.** SVG propio y monocromo en `src/assets/drawings/`, coloreado por tokens, de 8 KB como mucho.
   `compose confirm` escribe cuál va, desde la tabla de rubros. Entran `taller-mecanico`, `restaurante` y `ferreteria`;
   sin dibujo, la portada usa el recurso tipográfico.
6. **Recursos de scroll, nunca dos seguidos** (cambiado con FR-007, 2026-12-31; antes, uno por página): se saca `rise` de
   todas las secciones. La portada gira su dibujo y le cede el lugar a la sección que sigue si esa se mueve; dos escenas
   juntas (`team/Escena`, `gallery/Cinta`) rompen el build nombrándolas (`scrolls` de `src/lib/rhythm.ts`).
7. **Crítica acotada.** Un agente que no diseñó, con las guías de `impeccable` y de `antialgorithm`, critica las capturas
   una vez antes de cada entrega. Se corrige una vez y pasa a Harvi.
8. **`impeccable` se usa solo como guía de lectura.** Su binario no se baja en esta historia.
9. **El navegador de los ejemplos no cambia:** la CSP, los headers y los 8 controles quedan como están.

10. **Archivo Black en lugar de Arial Black** (developer, 2026-12-31: "sí a Archivo Black"). Muchos celulares no traen Arial
    Black, y ADR-0030 pide fuentes autoalojadas. Tiene su mismo ancho en el boceto. Se carga solo si los tokens del sitio
    nombran Arial Black en `font.familyHeading`; los demás sitios no la descargan.

## Estructura

| Archivo | Cambio |
|---|---|
| `templates/site/src/lib/site.ts` | `brief.differentiator` y `brief.action`, opcionales (zona crítica) |
| `templates/site/src/lib/{rhythm,action,sections}.ts`, `components/Sections.astro` | Ritmo, botón, `drawing` y enlace a Servicios |
| `templates/site/src/styles/global.css`, `src/sections/**`, `src/chrome/**` | Escala, fondos y rediseño |
| `templates/site/src/assets/drawings/` | Tres dibujos |
| `packages/cli/src/domain/{brief,composition}.ts` | Publica los dos datos; dibujo por rubro |
| `.agents/skills/{scroll-motion,construccion}/`, `src/sections/README.md` | Nunca dos recursos seguidos; contrato de una variante |

## Orden test-first y entregas

| PR | Unidad | Quién | Rojo primero | Cubre |
|---|---|---|---|---|
| — | Bosquejo con dos direcciones | lead | — (gate de Harvi) | Decisión 1 |
| 1 | Datos: brief, acción, dibujo en la composición | lead | Sin confirmar no sale; un caso por acción; brief viejo sigue pasando | FR-002, FR-003, FR-011 · AC-2, AC-3, AC-13 |
| 2 | Base y piloto: ritmo, escala, header y las 9 variantes del taller | `frontend`, máximo | Primera pantalla completa; una sola principal; sin pares iguales; correo entero a 360 px | FR-001, FR-004 a FR-010 · AC-1, AC-4 a AC-10 |
| 3 | Las otras 24 variantes y dos dibujos | `frontend` | Un solo ítem por tipo; 33 variantes verificadas | US2 · AC-11, AC-12, AC-14, AC-15 |

`security` revisa el PR 1; `qa` corre una vez al final de cada entrega. **El PR 3 no empieza sin AC-10.**

**Riesgo principal:** que el piloto no guste. Lo bajan el bosquejo y la crítica previa. Si tras dos vueltas no se aprueba,
se para y se revisa la dirección, sin una tercera (ADR-0033).

**Estimación:** ~1,3M tokens y ~5 sesiones: bosquejo 100k, PR 1 200k, PR 2 500k, PR 3 500k. ~2.500 líneas.
