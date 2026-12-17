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

## Cada semana

En la pestaña **Control**:
- **Semana**: escribe la semana (por ejemplo, `22-28 dic`). Al cambiarla, empieza una semana nueva.
- **Plazo abierto**: marca la casilla para abrir. Desmárcala para cerrar.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html`, `estilo.css`, `app.js` | La web |
| `reglas.js` | Ventanas, lotes y casillas fijas. Fuente única |
| `config.js` | Dirección de la Hoja. Vacía = modo prueba |
| `apps-script/servidor.js` | Lógica de la Hoja |
| `apps-script/Codigo.gs` | Archivo que se pega en Google. Se genera con `npm run generar` |
| `tests/` | Pruebas automáticas (`npm test`, `npm run test:web`) |
