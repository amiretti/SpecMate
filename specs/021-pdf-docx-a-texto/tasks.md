# Tareas: US-26, PDF y DOCX del cliente a texto

Spec y plan aprobados el 2027-01-02. Todo inline por el lead, con el test primero; `qa` y `security` antes de cada merge.

## PR 1 · El comando y la conversión (US1)

- [x] T001 Dependencias exactas (`unpdf`, `mammoth`, `jszip`), build con dos salidas y `test/licenses.test.ts` · ADR-0044
- [x] T002 `domain/pdf-layout.ts`: orden, palabras cortadas y precios (decisión 5) · AC-2, AC-3
- [x] T003 `domain/html-to-markdown.ts` (decisión 6) · AC-1
- [x] T004 `domain/documents.ts`, `infrastructure/node-document-reader.ts` y `document-worker.ts`: hilo, topes y motivos; `no-network` (decisiones 2 y 3) · AC-1, AC-4
- [x] T005 `application/texts-step.ts`, `infrastructure/node-site-texts.ts` y `specmate texts` (decisiones 4 y 7) · AC-1, AC-4, AC-5
- [ ] T006 `AGENTS.md`, ayuda, suite completa, `qa` y `security`

## PR 2 · Citas y agentes (US2, US3)

- [ ] T007 `application/source-text.ts` en `profile propose`, sus referencias y `content propose` (decisión 1) · AC-6, AC-7, AC-8
- [ ] T008 `client-reader`, `relevamiento` y `construccion` usan el Markdown y citan el original (decisión 8) · FR-010
- [ ] T009 Corrida manual del [quickstart](./quickstart.md) y conteo de tokens · AC-9, y los pendientes de #88 y #98
- [ ] T010 Suite completa, `qa` y `security`

## Registro
