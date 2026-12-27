# Jornada de Juventud SP

App web (instalable en el móvil) para organizar la Jornada de Juventud y Familia de la Parroquia de San Pablo.
Parte de la app del coro: mismo registro con aprobación, QR de llegada y salida, avisos, uso sin cobertura y reparto.

## Archivos
- `index.html`, `style.css`: página y diseño.
- `base.js` (datos y acceso), `pantallas.js` (lo que ve todo el equipo y la página pública), `gestion.js` (administración), `app.js` (acciones de los botones), `pedidos.js` (caja y barra), `inicio.js` (arranque).
- `torneo.js` (sorteo, horarios, clasificación y cuadro) y `dinero.js` (cuentas y reparto): solo cálculos.
- `config.js`: dirección y clave pública de Supabase.
- `supabase.sql`: base de datos completa. Se puede ejecutar varias veces.
- `supabase/functions/notify`: avisos al móvil, correos y contraseña olvidada.
- `apuntate.html`: enlace corto para compartir; lleva a `#apuntarse`.

## Puesta en marcha
1. Supabase → SQL Editor → pegar `supabase.sql` → Run. Tiene que salir «Listo ✅».
2. Supabase → Authentication → Sign In / Providers → Email → desactivar **Confirm email**.
3. Poner en `config.js` la Project URL y la clave *publishable*.
4. GitHub → Settings → Pages → rama `main`, carpeta raíz.
5. Entrar en la app y registrarse **el primero**: ese usuario es administrador.
6. Supabase → Edge Functions → crear `notify`, pegar `index.ts`, desactivar **Verify JWT** y desplegar.
7. Edge Functions → Secrets → `EMAILJS_PRIVATE_KEY` (para los correos).
8. En la app, Mi perfil → Activar avisos. Esa primera llamada deja listas las claves y los avisos automáticos.

## Pedidos con QR
- La caja cobra y enseña el QR del ticket (`t.html#CLAVE`). `t.html` y `t.js` son la página del cliente, sin usuario.
- El pedido va siempre entero: el cliente escanea el QR impreso de la barra (`t.html#b=CÓDIGO`), o la barra escanea el suyo si no tiene cobertura.
- Cada recogida es una fila de `comandas`. La función `crear_comanda` bloquea el ticket y no deja pedir más de lo pagado.
- Estados: recibido → en preparación → (avisado, opcional) → entregado, que se marca con «Listo» cuando se lo llevan.
- Pantallas para el público: `#pantalla=barra` y `#pantalla=caja-1`. En el mismo PC se hablan por BroadcastChannel; en otro aparato, por `caja_pantalla` y `comandas`.
- Pantalla en tablet o móvil: `#pantalla=caja-1&k=CLAVE`, sin usuario. Lee `pantalla_ver` y la caja la avisa por Realtime broadcast.
- «Agotado»: cualquiera de la barra lo marca (`marcar_agotado`) y deja de venderse en la caja y de salir en el menú. Lo ya pagado se puede seguir recogiendo.
- La caja puede cambiar un ticket ya cobrado (`editar_ticket`): lo entregado no se toca, lo pendiente se corrige también en la barra y cada cambio queda en `tickets.cambios`.
- Los pedidos se numeran #A-01 … #A-100, #B-01 … (función `nP`; en la base de datos siguen siendo 1, 2, 3…). Vuelven al #A-01 en Gestión → Datos y ajustes → Borrar datos de prueba → Tickets y pedidos.
- La versión anterior está en la rama `copia-v1.2-antes-pedidos`.

## Al cambiar algo
Subir el número en `VERSION` (base.js), en los `?v=` de `index.html` y `t.html`, y en `CACHE` (sw.js).

No subir nunca al repositorio nombres, teléfonos ni claves secretas: es público.
