# Decisiones de arquitectura

Formato Nygard (skill `adr`). Las decisiones ADR-001 a ADR-026 se tomaron en los
documentos de arquitectura v1 y v2. Desde el pivot (ADR-0029), las que quedan vigentes
son las del kit y el proceso; las del workspace general (019 a 026) quedan reemplazadas.

| ADR | Decisión |
|---|---|
| 002 | Runtimes delegados detrás de `AgentRuntime` (Agent SDK, Codex app-server) |
| 003 | La app nunca manipula tokens de suscripción |
| 013 | Capa de configuración neutral `.agents/` |
| 014 | Niveles de autonomía con piso |
| 016 | Spec Kit con preset propio que compone sobre el core |
| 019–026 | Workspace general: interlocutor propio, router, canal móvil, daemon y extensión de VS Code · **reemplazadas por ADR-0029** |
| [027](ADR-0027-flujo-proporcional.md) | Flujo proporcional: ODD por defecto, SDD cuando el riesgo lo pide |
| [028](ADR-0028-stack-tecnologico.md) | Stack tecnológico del MVP · en parte reemplazada por ADR-0029 |
| [029](ADR-0029-pivot-sitios-para-negocios.md) | Pivot: de la carpeta del cliente a la web publicada |
| [030](ADR-0030-stack-y-barandas-de-los-sitios.md) | Stack y barandas de los sitios generados |
| [031](ADR-0031-relevamiento-guiado.md) | Relevamiento guiado: detectar, inferir y preguntar solo lo que falta |
| [032](ADR-0032-opciones-combinables.md) | Opciones combinables: tres sitios completos armados con partes intercambiables |
| [033](ADR-0033-loops-acotados.md) | Todo loop es acotado: meta verificable, tope, estancamiento y salida al humano |
| [034](ADR-0034-clean-architecture-con-alcance-explicito.md) | Clean Architecture por defecto en el código de SpecMate, con exclusiones explícitas |
| [035](ADR-0035-ajustes-a-adr-0030-tras-la-plantilla.md) | Ajustes a ADR-0030 tras la plantilla: licencias, JSON-LD, negocios sin dirección y hosting |
| [036](ADR-0036-modern-web-guidance.md) | Guías de la plataforma web de Chrome, fijadas y envueltas en la skill `web-guidance` |
| [037](ADR-0037-set-html-solo-para-el-json-ld.md) | `set:html` permitido en un solo componente: el del JSON-LD |
| [038](ADR-0038-lighthouse-sin-lhci-y-licencias-por-excepcion.md) | Rendimiento con `lighthouse` sin LHCI, y licencias de las herramientas de verificación por excepción de paquete |
| [039](ADR-0039-excepcion-temporal-por-aviso-en-check-deps.md) | `check:deps` admite una excepción temporal por aviso alto sin parche, con motivo y vencimiento (Descartada: el aviso se retiró) |
| [040](ADR-0040-ajustes-tras-el-spike.md) | Ajustes tras el spike: Places fuera del MVP, topes de tokens por sitio, opciones por ejes y publicación |
| [041](ADR-0041-quien-infiere-el-negocio.md) | El agente de la sesión propone el negocio, el objetivo y el tono; el CLI valida, guarda y nunca llama a un modelo |
| [042](ADR-0042-skills-de-terceros-por-manifiesto.md) | Skills de diseño de terceros completas, desde un manifiesto fijado por commit; las actualizaciones se buscan solas y se instalan con OK de Andy |
| [043](ADR-0043-mapa-propio-con-datos-de-openstreetmap.md) | Mapa de Ubicación dibujado con la paleta del sitio desde calles de OpenStreetMap, bajadas una vez con `specmate map`, la única conexión del CLI |
| [044](ADR-0044-pdf-y-docx-a-texto-con-unpdf-y-mammoth.md) | Los PDF y DOCX del cliente se convierten a texto en la máquina, con `unpdf` y `mammoth` |
