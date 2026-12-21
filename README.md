# Deporte semanal · Peticiones

Web para que cada jefe pida ventanas de deporte desde el móvil.
Las peticiones se guardan en una Hoja de Google de Balú, nunca en este repositorio.
Reglas y alcance: [SPEC.md](SPEC.md).

```
Jefe (QR) → Web (GitHub Pages) → Hoja de Google (Apps Script)
```

## Puesta en marcha (una sola vez)

1. En la Hoja: **Extensiones → Apps Script**.
2. Borra todos los archivos de código. Crea uno y pega entero [`apps-script/Cargador.gs`](apps-script/Cargador.gs). Guarda.
3. Elige la función **instalar** y pulsa **Ejecutar**. Acepta los permisos (Hoja, conexión externa y activadores).
4. **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar.** La dirección `/exec` no cambia.

Desde ese momento, la Hoja lee la lógica de GitHub (`apps-script/logica.js`).
Cada cambio llega solo en unos 10 minutos. Para forzarlo ya: ejecuta **actualizarYa** desde el editor.
Si GitHub no responde, la Hoja usa la última copia guardada.

## Cada semana

En la pestaña **Control**:
- **Semana**: escribe la semana (por ejemplo, `22-28 dic`). Al cambiarla, empieza una semana nueva.
- **Plazo abierto**: marca la casilla para abrir. Desmárcala para cerrar.

Al cerrar, la Hoja asigna sola y rellena dos pestañas:
- **Asignación**: una fila por casilla. Amarillo = empate. Elige la compañía en «Decisión de Balú».
- **Conteo**: qué pidió y qué obtuvo cada unidad. Ayuda a desempatar.

- **Rejilla**: la semana con el estilo del modelo base. **Archivo → Descargar → Microsoft Excel** o **PDF** (horizontal, ajustar a la página).

- **Archivo**: el resultado final de cada semana (con tus decisiones). No se borra nunca.

La web muestra la asignación a todos, con un selector para ver semanas pasadas. La asignación se calcula sola con cada petición. El botón **Final** de la web (con tu contraseña) cierra la semana, la archiva y abre la siguiente con el plazo abierto. Las semanas del histórico también se editan desde la web: el cambio se guarda en la pestaña Archivo. El menú **Deporte → Asignar ahora** sigue disponible, pero ya no hace falta.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html`, `estilo.css`, `app.js` | La web |
| `reglas.js` | Ventanas, instalaciones, fijas, límite y asignación. Fuente única |
| `config.js` | Dirección de la Hoja. Vacía = modo prueba |
| `apps-script/servidor.js` | Lógica de la Hoja |
| `apps-script/logica.js` | Lógica completa que descarga la Hoja. Se genera con `npm run generar` |
| `apps-script/Cargador.gs` | Lo único que se pega en Google, una vez |
| `cartel/Cartel_QR_deporte.pdf` | Cartel A4 con QR. Se genera con `python3 herramientas/cartel_qr.py` |
| `tests/` | Pruebas automáticas (`npm test`, `npm run test:web`) |
