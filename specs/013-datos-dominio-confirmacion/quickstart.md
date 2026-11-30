# Quickstart: validar US-19 de punta a punta

Cliente inventado, nunca uno real (principio XII). Comandos desde la carpeta de sitios.

1. **Preparar:** `specmate new cliente-inventado`, inventario, pasos 2 a 4, 6 y 7 confirmados (como en 012), y
   `SPECMATE_WORKERS_SUBDOMAIN=cuenta-inventada`.
2. **Faltantes:** `specmate brief cliente-inventado --check` → sale 1 y lista el paso 5 y el dominio (AC-2).
3. **Paso 5:** `specmate data cliente-inventado` muestra encontré / inferí / falta. Cargar
   `whatsapp "351 555-0100" +543515550100`, probar `email no-es-un-mail` → falla nombrando `email` y
   `relevamiento.json` no cambia (AC-4). `confirm all`.
4. **Cortar y retomar:** volver a correr `specmate data` → lo confirmado no aparece como pendiente (AC-8).
5. **Dominio:** `specmate domain cliente-inventado workers` → muestra
   `https://cliente-inventado.cuenta-inventada.workers.dev`, sin red ni deploy (AC-10).
6. **Logo alterado:** cambiar un byte de `src/assets/brand/logo-claro.*` → `specmate brief` falla nombrando el archivo
   (AC-7). Restaurarlo con `specmate logo … file …`.
7. **Brief:** `specmate brief cliente-inventado` → sale 0; `npm run build` del sitio pasa; el brief no tiene
   `references`, rubro, tono ni secciones del catálogo (AC-3); `--check` sale 0.
8. **Desconfirmar:** `specmate data … set name "Otro"` → `brief --check` vuelve a 1 (AC-9).
