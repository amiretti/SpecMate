# Quickstart: US-20 (validación, zona crítica)

Desde `templates/site`, con el build de la plantilla instalado.

1. `npm test`: todo verde, incluidos `sections-*.test.mjs`, `tokens.test.mjs` y `controls-isolation`.
2. `node scripts/verify-section.mjs services/Good --from test/fixtures/sections`: sale con 0, con la lista de controles que
   pasaron (a11y, behavior, html, weight).
3. Lo mismo con `services/LowContrast`: sale con un número distinto de 0 y nombra `services/LowContrast` y `color-contrast`.
4. Una composición con `services/NoExiste` en `SITE_COMPOSITION`: `npm run build` falla con
   `section variant "services/NoExiste" does not exist in src/sections/`.
5. `npm run build` sin `SITE_COMPOSITION`: el `dist/index.html` queda igual byte a byte al de `main` (D1).
6. Desde la raíz, `npm test -w packages/cli`: verde. Un `tokens.json` sin `color.light.on-tint` hace que `specmate tokens`
   lo nombre como faltante.
