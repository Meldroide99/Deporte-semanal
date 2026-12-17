# SPEC Web de peticiones de deporte v1 (aprobado 17-12-2026)

## Objetivo
Cada jefe pide ventanas de deporte desde el móvil, con QR o enlace.
Al cerrar el plazo, el sistema asigna con las reglas de deporte semanal.
Balú solo abre y cierra el plazo y resuelve empates.

## Cómo funciona
```
Jefe (QR) → Web en GitHub Pages → Hoja de Google de Balú → Asignación con reglas → Resultado en la web
```

## Entra
- Web estática en GitHub Pages. Una sola página, en español, para móvil.
- Entrada sin contraseña: el jefe elige su unidad en una lista. GT (compañías A, B, C, D, E, CSS), CAB, ART.
- Cada jefe de GT declara su ciclo de la semana al entrar. Balú confía en ellos. El Conteo muestra el ciclo declarado.
- La unidad puede modificar o borrar su petición mientras el plazo esté abierto. Cuenta la última versión.
- Pedir: las 6 mañanas de GT y los 11 lotes. Las casillas fijas se ven, pero no se piden.
- Hoja de Google con pestañas: Control, Peticiones, Asignación, Conteo.
- Control: Balú marca la semana, «Plazo abierto» sí/no.
- Al cerrar el plazo, Apps Script aplica el orden: 1.ª GT por ciclo > 2.ª GT por ciclo > CAB > ART > 2.ª CAB > 2.ª ART > «Uso libre».
- Empates: quedan marcados en amarillo. Balú elige en la Hoja.
- La web muestra la asignación final a todos.

## No entra
- Usuarios, códigos o contraseñas.
- Notion.
- Cambios de las casillas fijas.
- Peticiones de domingo y sábado tarde (uso libre siempre).

## Reglas duras
- El repositorio es público: solo lleva la web, nunca peticiones.
- Las casillas fijas nunca cambian.
- Un lote nunca se parte.
- Cada casilla tiene una sola unidad o «Uso libre».
- Se asigna al cerrar el plazo, no por orden de llegada.

## Versiones
- v1: web de petición + Hoja con Peticiones + abrir y cerrar plazo.
- v2: asignación automática + Conteo + resultado en la web. Orden: 1.ª GT (ciclo) > 2.ª GT (ciclo) > CAB > ART > 2.ª CAB > 2.ª ART > «Uso libre».
- v3: Excel y PDF con el estilo aprobado + cartel con QR.

## Cómo sabremos que funciona
1. Test automático del algoritmo con 3 semanas de prueba: fijas intactas, lotes enteros, un ocupante por casilla, orden correcto.
2. Prueba real con una Hoja de pruebas: 8 peticiones desde el móvil, cierre de plazo, resultado correcto.
3. Balú revisa la web en el móvil y la da por buena.
