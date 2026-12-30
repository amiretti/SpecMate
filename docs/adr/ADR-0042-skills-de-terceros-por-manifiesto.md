# ADR-0042 — Las skills de terceros se instalan completas desde un manifiesto fijado por commit, y sus actualizaciones llevan aprobación humana

- **Estado:** Aceptada (Andy, 2026-12-30)
- **Fecha:** 2026-12-30
- **Reemplaza:** —
- **Afecta a:** `.agents/`, `tools/`, `tools/project.mjs`, roles `lead`, `frontend` y `security`, biblioteca de secciones (E4), opciones (E3)

## Contexto

El primer sitio de `/construccion` pasó los 8 controles y aun así "deja mucho que desear en la parte estética" (Andy,
2026-12-30, T013 de US-25). Andy pidió sumar seis repos de skills de diseño, **completos**, como parte del framework y
con búsqueda periódica de actualizaciones. Tres hechos impiden copiarlos a `.agents/skills/`, como `frontend-design`:

- **SpecMate es un repo público**, y la licencia de los 12 sitios de `ai-studio-skill` prohíbe redistribuirlos.
- **Pesan más de 300 MB** entre todos y traen imágenes y fuentes; `tools/project.mjs` copia los archivos como texto.
- **Dos traen hooks** (`taste-skill`, `impeccable`), y nuestro `.claude/settings.json` lo genera el proyector.

Una skill es código e instrucciones que corren con los permisos del agente: una actualización sin leer es cadena de
suministro y una vía de prompt injection.

## Decisión

1. **Manifiesto versionado** `.agents/external-skills.json`: por cada fuente, repo, commit completo, carpetas que se
   instalan y con qué nombre, licencia, hash del contenido, fecha y veredicto de la revisión, **parches locales** (con el
   hash de antes y de después) y **descargas en el primer uso** (qué baja, de dónde y cómo se verifica).
2. **Fuentes iniciales**, revisadas por `security` el 2026-12-30 (ninguna bloqueada, con condiciones): `mankidev/antialgorithm`,
   `scrolltide/ai-studio-skill`, `Aaryan1524/Visualize`, `Leonxlnx/taste-skill`, `emilkowalski/skills` y
   `pbakaus/impeccable`.
3. **Un comando en `tools/`** baja ese commit exacto, verifica el hash e instala completo en `.claude/skills/<nombre>/`.
   No ejecuta nada de lo que baja. Falla y no instala si el hash (sobre los blobs de git) no coincide, si el nombre ya
   existe con otro origen, o si hay enlaces simbólicos o rutas con `..`. Instala en una carpeta temporal y cambia de una
   vez, con vuelta atrás.
4. **El contenido de terceros nunca se versiona.** Al repo van solo el manifiesto y nuestras notas.
5. **Buscar es automático:** al abrir una sesión, como mucho una vez cada 7 días, se compara el commit fijado con el
   último de cada repo. Sin red, avisa y sigue: nunca frena la sesión.
6. **Revisar es automático, instalar no.** Ante una versión nueva, `security` revisa la diferencia, y a Andy le llega qué
   cambió, si toca scripts, hooks, agentes o licencia, y el veredicto. Con su OK se cambia el commit y el hash.
   **También si solo cambia texto:** en una skill, el texto son órdenes.
7. **Un hook o un agente de terceros se activa solo si el manifiesto lo declara**, con veredicto propio de `security` y
   aprobación de Andy. Los hooks los integra `tools/project.mjs`; ningún instalador ajeno escribe `settings.json`. El
   comando busca `hooks:` también en la cabecera de cada `SKILL.md` y agente, y falla si no está declarado. Al inicio:
   - **`taste-skill`: se quita su hook `Stop`.** Puede impedir el cierre de un turno durante varias rondas, sin la salida al
     humano de ADR-0033. El mismo control (`gate.mjs`) se corre a mano.
   - **`impeccable`: sus tres hooks quedan apagados** hasta probarlos en Windows. Sus cinco agentes se instalan con
     herramientas y modelo explícitos.
8. **Las ADR mandan sobre las skills.** Siguen vigentes `script-src 'none'`, nada inline y fuentes autoalojadas
   (ADR-0030), y nada inventado sobre el cliente. Ningún dato de un cliente sale hacia un servicio de una skill.
9. **Ninguna skill se actualiza ni publica por su cuenta.** En el entorno: `IMPECCABLE_NO_UPDATE_CHECK=1`,
   `DO_NOT_TRACK=1` e `IMPECCABLE_PRO=off`. Prohibidos: `npx impeccable`, `impeccable login` e `impeccable hooks on`;
   `publish.mjs` y `setup.mjs --voice` de `Visualize`. Generar imágenes con un servicio pago y todo `npm install` llevan
   OK de Andy.
10. **Los 12 sitios de `ai-studio-skill` son referencia:** su código y sus medios no entran en `templates/site`.

## Alternativas descartadas

| Alternativa | Por qué no |
|---|---|
| Copiarlas a `.agents/skills/` | Publicaría contenido que no se puede redistribuir, y el proyector rompería los binarios |
| `npx skills add` de cada una | Instala lo último que haya, sin commit fijado ni hash |
| Instalar solas todas las actualizaciones | Un cambio ajeno correría en la máquina sin que nadie lo haya leído |
| Instalar solas las que cambian solo texto | El texto de una skill dirige al agente: es el mismo riesgo sin un script a la vista |
| Submódulos de git | Fijan el commit, pero traen el repo entero, no eligen carpetas y no resuelven hooks ni nombres |
| Instalar una selección recortada | Andy las pidió completas. Se instala todo el contenido; lo único que se quita es el hook de `taste-skill` |

## Consecuencias

**Positivas:** las mismas skills y versiones en cualquier máquina, con un comando; origen, licencia y revisión a la vista;
las actualizaciones dejan de depender de que alguien se acuerde.

**Negativas (costo asumido):**
- Más de 300 MB por máquina, y red para la primera instalación.
- Si un repo desaparece o reescribe su historia, esa versión no se puede volver a bajar.
- `impeccable` usa un binario que se baja de GitHub Releases, verificado por checksum pero no leído.
- La revisión inicial no leyó todo: quedaron afuera el binario y gran parte del código de `impeccable` y `Visualize`.
- Seis fuentes de criterio visual pueden contradecirse y gastan contexto en cada sesión, también las que no aplican a
  sitios (`write-swift`, `animate-expo`).
- Cada actualización cuesta una revisión de `security` y una respuesta de Andy.

**Cómo se impone:** tests del comando (hash distinto, nombre repetido, sin red, commit que no es completo, hook sin
declarar, enlace simbólico); un test que falla si hay contenido de una fuente externa versionado; el hash se verifica en cada instalación; los comandos prohibidos se deniegan en la configuración que
genera el proyector. `lead.md` pasa a nombrar el manifiesto en vez de `.agents/skills/` para las skills externas.

**Revisar cuando:** SpecMate deje de ser público, E10 (producto para otras agencias) obligue a distribuir las skills, o
una fuente acumule tres actualizaciones seguidas rechazadas.
