# Deporte semanal · Peticiones

Web para que cada jefe pida ventanas de deporte desde el móvil.
Las peticiones se guardan en una Hoja de Google de Balú, nunca en este repositorio.
Reglas y alcance: [SPEC.md](SPEC.md).

```
Jefe (QR) → Web (GitHub Pages) → Hoja de Google (Apps Script)
```

## Puesta en marcha (una sola vez)

1. Crea una Hoja de Google nueva. Nombre: «Deporte semanal».
2. Menú **Extensiones → Apps Script**.
3. Borra lo que haya. Pega entero el archivo [`apps-script/Codigo.gs`](apps-script/Codigo.gs). Guarda.
4. Arriba, elige la función **preparar** y pulsa **Ejecutar**. Acepta los permisos.
   Se crean las pestañas Control, Peticiones e Historial.
5. **Implementar → Nueva implementación → Aplicación web.**
   - Ejecutar como: **Yo**.
   - Quién tiene acceso: **Cualquier usuario**.
6. Copia la dirección que termina en `/exec` y pásasela a Claude.
   Claude la pone en `config.js`.

## Actualizar el código de la Hoja

Cuando Claude cambie `apps-script/Codigo.gs`:
1. En Apps Script, borra todo y pega el `Codigo.gs` nuevo. Guarda.
2. **Implementar → Gestionar implementaciones → lápiz (Editar) → Versión: Nueva versión → Implementar.**
   Así la dirección `/exec` no cambia.

## Resetear una semana

Menú **Deporte → Resetear semana actual…**. Pide confirmación.
Borra las peticiones, la asignación y la copia en Archivo de la semana de Control!B1.
Las otras semanas y el Historial no se tocan.

## Clave de Balú

En **Control**, celda **B3**, escribe una clave solo tuya.
En la web, al tocar una casilla amarilla (empate), sale un bocadillo con las unidades empatadas.
La primera vez pide la clave; el móvil la recuerda. Sin clave en B3, nadie puede decidir desde la web.

## Cada semana

En la pestaña **Control**:
- **Semana**: escribe la semana (por ejemplo, `22-28 dic`). Al cambiarla, empieza una semana nueva.
- **Plazo abierto**: marca la casilla para abrir. Desmárcala para cerrar.

Al cerrar, la Hoja asigna sola y rellena dos pestañas:
- **Asignación**: una fila por casilla. Amarillo = empate. Elige la compañía en «Decisión de Balú».
- **Conteo**: qué pidió y qué obtuvo cada unidad. Ayuda a desempatar.

- **Rejilla**: la semana con el estilo del modelo base. **Archivo → Descargar → Microsoft Excel** o **PDF** (horizontal, ajustar a la página).

- **Archivo**: el resultado final de cada semana (con tus decisiones). No se borra nunca.

La web muestra la asignación a todos, con un selector para ver semanas pasadas. Menú **Deporte → Asignar ahora** repite la asignación y conserva tus decisiones.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html`, `estilo.css`, `app.js` | La web |
| `reglas.js` | Ventanas, lotes y casillas fijas. Fuente única |
| `config.js` | Dirección de la Hoja. Vacía = modo prueba |
| `apps-script/servidor.js` | Lógica de la Hoja |
| `apps-script/Codigo.gs` | Archivo que se pega en Google. Se genera con `npm run generar` |
| `cartel/Cartel_QR_deporte.pdf` | Cartel A4 con QR. Se genera con `python3 herramientas/cartel_qr.py` |
| `tests/` | Pruebas automáticas (`npm test`, `npm run test:web`) |
