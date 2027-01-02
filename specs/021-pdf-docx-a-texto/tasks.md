# Tareas: US-26, PDF y DOCX del cliente a texto

Spec y plan aprobados el 2027-01-02. Todo inline por el lead, con el test primero; `qa` y `security` antes de cada merge.

## PR 1 · El comando y la conversión (US1)

- [x] T001 Dependencias exactas (`unpdf`, `mammoth`, `jszip`), build con dos salidas y `test/licenses.test.ts` · ADR-0044
- [x] T002 `domain/pdf-layout.ts`: orden, palabras cortadas y precios (decisión 5) · AC-2, AC-3
- [x] T003 `domain/html-to-markdown.ts` (decisión 6) · AC-1
- [x] T004 `domain/documents.ts`, `infrastructure/node-document-reader.ts` y `document-worker.ts`: hilo, topes y motivos; `no-network` (decisiones 2 y 3) · AC-1, AC-4
- [x] T005 `application/texts-step.ts`, `infrastructure/node-site-texts.ts` y `specmate texts` (decisiones 4 y 7) · AC-1, AC-4, AC-5
- [x] T006 `AGENTS.md`, ayuda, suite completa, `qa` y `security`

## PR 2 · Citas y agentes (US2, US3)

- [ ] T007 `application/source-text.ts` en `profile propose`, sus referencias y `content propose` (decisión 1) · AC-6, AC-7, AC-8
- [ ] T008 `client-reader`, `relevamiento` y `construccion` usan el Markdown y citan el original (decisión 8) · FR-010
- [ ] T009 Corrida manual del [quickstart](./quickstart.md) y conteo de tokens · AC-9, y los pendientes de #88 y #98
- [ ] T010 Suite completa, `qa` y `security`

## Registro

- **2027-01-02 · T001 a T005.** `qa` y `security` revisaron `cfb305a`. Bloqueantes, todos corregidos con su test primero:
  - **SC-002 (`qa`, B1 a B4):** la regla de precios del plan (decisión 5) miraba cada precio por separado y con otro
    interlineado asignaba mal uno sin avisar. Ahora una columna se une entera o no se une. Cuentan como precio "+ IVA", "/mes",
    "Consultar" y los números cortos de una columna. Las celdas combinadas de un DOCX se repiten.
  - **Memoria (`security`, A1):** un PDF de 4 KB pasaba de 2 GB, porque el tope del hilo no cuenta los buffers. El proceso
    principal vigila la memoria y corta a 1 GB (cambia la decisión 3).
  - **También:** estilos propios de un DOCX ignorados (M1), avisos acotados (M2), caracteres invisibles fuera (B1), test de red
    más amplio (B4), umbrales de cobertura y PDF de Word de prueba (`qa`, O5), barra en una celda (O4) y palabra cortada en un
    producto (O3).
- **Segunda ronda de `qa` (N1 a N3):** tres diagramaciones más asignaban un precio a otro producto sin avisar. En vez de un
  parche por caso, la duda pasa a ser de la página entera, y un generador de listas al azar que conoce la respuesta busca los
  errores: 3.607 de 50.000 antes de cubrir toda la página, 0 de 100.000 después. Quedan 5.000 como test.
- **Tercera ronda de `qa`: aprobado**, con 136 errores silenciosos en 100.000 listas al combinar rarezas. Corregido por el lead
  (se compara la altura de cada texto, un producto más cercano da duda, y el desfase se mide en toda la página) y medido con
  el generador de `qa`: quedan como mucho 6 en 100.000.
- **Límite conocido de SC-002:** esos 6 son listas con el precio **antes** del nombre, al lado de un producto sin precio. La
  página no dice de quién es el precio. Por eso Harvi confirma cada precio con su cita.
- **Segunda ronda de `security` (A2):** un DOCX de 2 KB con celdas combinadas terminaba el comando entero, porque Node aborta el
  proceso y no solo el hilo. La conversión pasa a un proceso propio (cambia la decisión 2) y se cuenta lo que se escribe.
  Los caracteres invisibles se sacan antes de buscar precios, no después.
- **Tercera ronda de `security`: aprobado** en `41be1c0`. Su último resto (un guion blando escondía un precio) queda corregido.
- **Licencias:** `duck` dice solo "BSD" en su `package.json`; su `LICENSE` es la de dos cláusulas, que ya está en la lista. El test lo
  comprueba. No hizo falta otra excepción.
- **`no-network.test.ts`:** ADR-0044 habla de "sin excepciones nuevas" de red, y no las hay. Lo que se admite son los módulos de la
  conversión, solo en sus dos archivos (plan, decisión 2).
- **Queda para el PR 2:** una palabra con guion que solo aparece cortada ("lava-/autos") lo pierde (`qa`, O1). La comparación de
  citas tiene que ignorar el guion en los textos convertidos.
- **No se hace:** un tope de tiempo por corrida (`security`, B3). Se corta con Ctrl+C y cada archivo ya tiene el suyo.
- **Aparte:** un archivo de más de 50 MB corta `specmate inventory` entero (`qa`, O2). Es anterior a esta historia.
