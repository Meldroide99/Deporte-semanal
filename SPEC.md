# SPEC Web de peticiones de deporte v4 (rediseño, Balú 18-12-2026)

## Objetivo
Cada jefe de compañía pide instalaciones desde el móvil, con QR o enlace.
Al cerrar el plazo, cada casilla pedida por una sola compañía se asigna.
Balú desconflicta lo demás desde la web o la Hoja.

## Cómo funciona
```
Jefe (QR) → Web en GitHub Pages → Hoja de Google de Balú → Asignación → Balú decide → Resultado en la web
```

## Entra
- Piden solo las compañías B, C, E y CSS. CAB y ART no piden; sus fijas se ven.
- Instalaciones: Gym, Cardio y Granero. Cada una se pide por separado en cada ventana.
- Ventanas: mañana 07:30–09:30, final de mañana 10:30–12:00, tarde 15:30–17:00 (L–S; sábado tarde, uso libre salvo ART fija en el Granero).
- Horario: Gym 05:00–23:00, Cardio 05:10–23:00, Granero 05:30–20:00.
- Límite: 3 casillas por día en total; la E, 4.
- Cada compañía declara su ciclo. El ciclo no decide: sale en pequeño junto a la compañía en el resultado.
- «Sin instalación»: una casilla por día, al pie del día. No cuenta para el límite.
- Rejilla de toda la semana (pedir y resultado): días en columnas, una fila por instalación en cada ventana. Cada instalación es una casilla pequeña seleccionable. Sin huecos de uso libre. Altura proporcional a la duración de la ventana. Fijas con escudo.
- Petición modificable hasta el cierre. Cuenta la última versión.

## Asignación (sin prioridades)
1. Una sola compañía pide la casilla → es suya.
2. Varias la piden → empate en amarillo; decide Balú.
3. Nadie la pide → «Uso libre». Si ese día alguna compañía marcó «Sin instalación», Balú puede dársela.

## No entra
- Usuarios, códigos o contraseñas (salvo la Clave de Balú, solo en Control!B3).
- Notion.
- Cambios de las casillas fijas.

## Reglas duras
- El repositorio es público: solo lleva la web, nunca peticiones ni claves.
- Las casillas fijas nunca cambian.
- Cada casilla tiene una sola compañía o «Uso libre».
- Se asigna al cerrar el plazo, no por orden de llegada.

## Cómo sabremos que funciona
1. `npm test`: reglas, límite 3/4, empates, «Sin instalación», servidor, histórico y reseteo.
2. `npm run test:web`: móvil simulado; 40 casillas seleccionables, límite, envío, decisión de Balú, impresión.
3. Balú revisa la web en el móvil con una semana real y la da por buena.
