# Guion de validación: US-26

Todo con un cliente inventado, en la carpeta temporal del sistema (constitución XII).

## Automático

1. `npm run build` y `npm test`.
2. `npm audit --omit=dev`: 0 avisos altos.

## Manual (AC-9; cubre también las corridas pendientes de #88 y #98)

1. `specmate new demo-pdf`. En la carpeta del cliente: un PDF de textos, un DOCX de servicios, un folleto en columnas con
   precios, un PDF escaneado y dos fotos. Ningún `.txt` ni `.md`.
2. `specmate inventory demo-pdf` y `specmate texts demo-pdf`. **Se ve:** tres convertidos y el escaneado con su motivo.
3. `/relevamiento demo-pdf` completo, hasta `specmate brief demo-pdf --check`. **Se ve:** los datos salen como encontrados, con
   el PDF o el DOCX como fuente.
4. El contenido de `/construccion demo-pdf`. **Se ve:** cada precio con su producto.
5. Editar el folleto, correr `specmate inventory` y proponer una cita del texto viejo. **Se ve:** el rechazo.
6. `git status` en el sitio. **Se ve:** ningún archivo de `.specmate/`.
7. **Tokens:** lanzar el `client-reader` con el mismo pedido dos veces, una con los PDF originales y otra con el Markdown, y
   anotar los dos totales en `tasks.md`.
