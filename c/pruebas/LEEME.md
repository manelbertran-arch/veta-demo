# c/pruebas · arnés de la conexión de Hoy (fase 0)

Correr: `node c/pruebas/humo.js` desde la raíz del repo. Solo Node y Playwright global; sin `npm install`. Sale 0 si todo pasa.

- `servidor_falso.js [puerto] [--origen=URL]`: API v1 falso (sesión, yo, salir, hoy, detalle, borrador, estado, resultado,
  wa-link, abrir, enviado, aprender, leido, veta-hoy) y estáticos de la raíz. `?forzar=401|404|409|422|500` (o cabecera
  `X-Forzar`; `&motivo=`) fuerza un error. Cuenta: `agente@prueba.local` / `prueba-1234`. Extras: `/_prueba/reiniciar`, `/_prueba/registro`.
  Para app y API en orígenes distintos: dos instancias, la de la API con `--origen=` el de la app.
- `humo.js`: (A) la app sin `API_BASE` llega a Hoy de la maqueta y no hace peticiones a `/api/`; (B) el servidor falso
  cumple sesión → hoy → 401 → errores forzados.

Demuestra: que la app sigue igual sin API y que el servidor falso hace lo que NUESTRA lectura de `PIDE.md` §5 ter dice.
NO demuestra: nada del backend real, ni CORS en errores, ni `abrir` en un móvil. Lo no contratado va marcado `// SIN CONTRATO`.
