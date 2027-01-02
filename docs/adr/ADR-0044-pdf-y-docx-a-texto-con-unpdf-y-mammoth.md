# ADR-0044 — Los PDF y DOCX del cliente se convierten a texto en la máquina, con `unpdf` y `mammoth`

- **Estado:** Aceptada (2027-01-02, Andy: "sí, apruebo la ADR-0044 y la spec")
- **Fecha:** 2027-01-02
- **Reemplaza:** — (suma una excepción de licencia a la constitución, punto 6)
- **Afecta a:** `packages/cli` (US-26, #121), verificación de citas (ADR-0041), roles y skills que leen material del cliente

## Contexto

El inventario reconoce los PDF y DOCX, pero nada los convierte: una cita solo se verifica contra un `.txt` o `.md`. Un cliente
que manda todo en PDF obliga a pasar los textos a mano. Se probaron dos opciones sobre ocho documentos inventados (Word, PDF
exportados de Word, folleto en columnas, escaneado y dañado), el 2027-01-02. El CLI no tiene hoy dependencias de ejecución.

## Decisión

1. **PDF con `unpdf`** (MIT, trae PDF.js) y **DOCX con `mammoth`** (BSD-2-Clause), en versión exacta y dentro del CLI.
2. **La conversión es local y sin modelo:** no abre conexiones, no ejecuta código del documento ni sigue sus enlaces.
3. **El documento es dato no confiable:** tope de tamaño, de páginas y de tiempo. La conversión corre aparte del proceso
   principal, para poder cortarla.
4. **El HTML de `mammoth` se pasa a Markdown con código propio** y lista cerrada de etiquetas: no se suma otra librería.
5. **El texto convertido es derivado:** vale solo para el sha256 del original, nunca se versiona y se puede borrar.
6. **Excepción de licencia, por paquete:** `pako` (MIT y Zlib) y `argparse` (PSF-2.0), que llegan con `mammoth`. Las dos son
   permisivas. `jszip` se usa bajo MIT, una de las dos que ofrece.

## Alternativas descartadas

| Alternativa | Por qué no |
|---|---|
| MarkItDown (Python, MIT, 0.1.x) | En el folleto separó los precios de sus productos y partió la tabla del PDF de Word. Pesa 225 MB contra 9 MB, suma Python a cada máquina y para DOCX usa `mammoth` por dentro |
| `officeparser` | Trae OCR y el paquete completo de PDF.js (38 MB) para lo mismo |
| Que el agente lea el PDF | La cita no se puede verificar con código, y gasta más tokens |
| Pedirle al cliente otro formato | Es el trabajo a mano que la historia quiere sacar |

## Consecuencias

**Positivas:** una sola instalación, un solo lockfile y una sola auditoría; la cita de un PDF se verifica igual que la de un `.txt`.

**Negativas (costo asumido):**
- El CLI pasa de 0 a 24 paquetes de ejecución, que hay que auditar y actualizar.
- PDF.js y `mammoth` tuvieron avisos de seguridad altos. Las versiones elegidas ya los corrigen; van a salir otros.
- El orden del texto depende de cómo se armó el PDF: un diseño raro puede salir desordenado.
- Un escaneado no da texto: el OCR queda afuera.

**Cómo se impone:** test de licencias y de versiones exactas del CLI; `no-network.test.ts` sin excepciones nuevas; `npm audit`;
tests con documentos dañados, cifrados y que pasan los topes.

**Revisar cuando:** un cliente real mande escaneados, o salga un aviso alto sin parche en `unpdf` o `mammoth`.
