# c/pruebas · arnés de la conexión de Hoy (fase 0)

Correr: `node c/pruebas/humo.js` desde la raíz del repo. Solo Node y Playwright global; sin `npm install`. Sale 0 si todo pasa.

- `servidor_falso.js [puerto] [--origen=URL]`: API v1 falso (sesión, yo, salir, hoy, detalle, borrador, estado, resultado,
  wa-link, abrir, enviado, aprender, leido, veta-hoy) y estáticos de la raíz. `?forzar=401|404|409|422|500` (o cabecera
  `X-Forzar`; `&motivo=`) fuerza un error; `&crudo=html|vacio|detail` con `forzar=401` da un 401 sin el cuerpo del contrato;
  `?lento=<ms>` (máx. 5000) retrasa la respuesta (carreras de token). Cuenta: `agente@prueba.local` / `prueba-1234`. Extras: `/_prueba/reiniciar`, `/_prueba/registro`.
  Para app y API en orígenes distintos: dos instancias, la de la API con `--origen=` el de la app.
- `VETA_API_BASE` (la capa `VETA.api`, `c/js/nucleo/api.js`) es un ORIGEN completo, absoluto y http(s): `https://api.ejemplo.com`,
  sin ruta. Sin él, o con cualquier otra cosa (`'/'`, `'/api'`, `'api.x.com'`, otro esquema) = modo maqueta, sin peticiones
  (lo fija la parte A de `humo.js`). El humo lo inyecta con `addInitScript`; no hay `API_BASE` a secas.
- `humo.js`: (A) la app sin `API_BASE` llega a Hoy de la maqueta y no hace peticiones a `/api/`; (B) el servidor falso
  cumple sesión → hoy → 401 → errores forzados; (C) y (D) `VETA.api` contra el servidor falso en otro origen: errores,
  401 sin contrato, carreras de token, `salir` con reintento, cuerpo cíclico y destinos de `abrirWa`.

Demuestra: que la app sigue igual sin API y que el servidor falso hace lo que NUESTRA lectura de `PIDE.md` §5 ter dice.
NO demuestra: nada del backend real, ni CORS en errores, ni `abrir` en un móvil. Lo no contratado va marcado `// SIN CONTRATO`.

Fases 2 y 3 (con servidor): `humo.js` partes (E) entrar/salir y (F) la lista de Hoy leída de GET hoy, contra el servidor falso en otro origen
(los casos de error y de forma se fuerzan con `page.route`). `?forzar=503` = base caída. `VETA.hoyRefresca` (ms, por defecto 60000) fija cada cuánto se relee Hoy.

Fase 4 (con servidor): `humo.js` parte (G) abrir una tarjeta de Hoy (`#/tarjeta/<id>`, GET hoy/{id}), cambiar su mensaje (`#/tarjeta/<id>/mensaje`, POST borrador con sello) y sus errores.
El servidor falso añade `POST /_prueba/cambia {id, texto?, estado?}` (otra persona cambia la tarjeta a espaldas de la app) y un teléfono tecleado deja el borrador no íntegro.

Fase 5 (con servidor): `humo.js` parte (H) enviar: la ventana se abre en el mismo toque (`window.open` envuelto para registrarlo), `wa-link`, formulario a `abrir` con solo `vale`, «¿Lo has enviado?» y `enviado`; todos los rechazos y que nada conste como enviado si algo falla.

Fase 6 (con servidor): `humo.js` parte (I) cerrar una tarjeta (`estado`: «Más» con las cuatro salidas, sin «para mañana» ni «deshacer»), anotar `resultado` de lo enviado, «¿Lo escribo siempre así?» (`aprender`, solo tras guardar un mensaje cambiado y solo `registrado: true` consta como «Anotado.») y «Veta ha hecho hoy» (`veta-hoy` y `leido`: una clave ausente o una cifra que no es un entero ≥ 0 no se pinta; un 0 que llega, sí). Las ausencias y los valores raros se fuerzan con `page.route`; los valores de `leido` y `veta-hoy` del servidor falso son inventados (`// SIN CONTRATO`).

Ronda final: el servidor falso repite `estado`/`resultado` con el mismo `actualizado`, pone microsegundos en `actualizado`/`enviado_en` (`POST /_prueba/fraccion {on:false}` los quita), `GET leido?caso=sin_hoy` da `{canales: []}` y `POST /_prueba/cambia {id, sin_telefono:true}` hace que `wa-link` dé `409 sin_telefono`. Los 409 de los POST traen `motivo`; el de `GET hoy/{id}` no (contrato).

Fase 7 (cierre de la regla «con servidor, nada que el servidor todavía no sirva»): `humo.js` parte (J) —`HUMO_SOLO=J` para probar mutantes—. En modo maqueta se ven «Cerrar el día» (`?momento=fin`) y «Montse te pregunta» (`VETA.dir.pregunta`, estado local de la maqueta; no coinciden en la misma pantalla porque la pregunta cuenta como algo que te toca); en modo conectado, con la maqueta puesta en esos estados, no hay rastro de ninguno en el DOM; escribir a mano las rutas de la maqueta (`toca/<id>` con su «Deshacer lo aprendido», `mensaje/<id>`, chat, ficha…) lleva a Inicio; ninguna hoja que no sea `cn-mas` o `cn-res` se abre; ni enlace ni burbujas de la conversación; y las salidas de «Más» y los resultados ofrecidos son vocablos de `hoy_estado.md` (ni uno más).

Hilo, fase 1 («Arnés», `conexion/hilo/PLAN.md` §2.1; todavía sin capa de red ni pantalla): el servidor falso sirve `GET /api/v1/chats/{chat}` y `GET /api/v1/chats/{chat}/mensajes?limite&antes|despues|alrededor` con la forma de `chats.md` y `chats_mensajes.md`, comparada con el servidor real (`clientes.py`: donde difieren manda el real). `humo.js` parte (L) —`HUMO_SOLO=L` para mutantes, sin navegador, segundos—. Chats de prueba en `api.chats`: `a` y `b` (los `cita.chat` de las tarjetas de Hoy; `a` trae todos los tipos de mensaje y `cita.mensaje`, `b` un contacto sin nombre), `grande` (130 mensajes, para los cursores), `vacio`, `ajeno` y `excluido` (los dos dan el mismo 404 que un chat que no existe). Orden de comprobación como el real: método (405) → sesión (401) → `limite` y selectores (422) → chat (404) → cursor (422) → `alrededor` (404). Cursores opacos de 85 `a-z2-7` ligados al chat. `Bearer pre_2fa_prueba` = pre-token de segundo paso (401 `segundo_paso`; SIN CONTRATO el formato del token). `?forzar=500|503` vale en las dos rutas.

Blindaje contra cuelgues: `humo.js` tiene un límite global (600 s; `HUMO_TOPE_S=<s>` lo cambia): agotado, imprime solo las FALLA que hubiera y `HUMO: INCOMPLETO: N comprobaciones hechas, límite global agotado (T s)` y sale 2; jamás «todas bien» (esa frase solo sale si el guion llegó al final de todas sus partes sin FALLA; `HUMO_SOLO`, una excepción o una autoprueba imprimen `INCOMPLETO`/`autoprueba … bien` y nunca «todas bien»). No se da «N de 295»: el código no tiene una fuente fiable del total. El informe se imprime antes de cerrar los servidores; `cierra()` del servidor falso corta las conexiones vivas y no espera más de 5 s; los `fetch` del guion a `/_prueba/*` abortan a los 5 s.
Autoprueba: `HUMO_AUTOPRUEBA=cuelgue timeout 60 node c/pruebas/humo.js; echo $?` deja una petición POST a medias abierta contra el servidor falso y debe terminar con rc 0 en ~0 s (con el cierre anterior, `srv.close(r)` a secas, no terminaba: rc 124). `HUMO_AUTOPRUEBA=tope timeout 90 node c/pruebas/humo.js; echo $?` relanza el humo con `HUMO_TOPE_S=3` y exige rc 2, «INCOMPLETO» y ausencia de «todas bien» en su salida (rc 0 si lo cumple; con el código anterior daba FALLA, rc 1). Ninguna autoprueba es parte del humo ni suma comprobaciones al 295.
