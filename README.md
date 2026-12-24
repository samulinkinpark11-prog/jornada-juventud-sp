# Jornada de Juventud SP

App web (instalable en el móvil) para organizar la Jornada de Juventud y Familia de la Parroquia de San Pablo.
Parte de la app del coro: mismo registro con aprobación, QR de llegada y salida, avisos, uso sin cobertura y reparto.

## Archivos
- `index.html`, `style.css`: página y diseño.
- `base.js` (datos y acceso), `pantallas.js` (lo que ve todo el equipo y la página pública), `gestion.js` (administración), `app.js` (botones y arranque).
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

## Ubicación del equipo
Usa la app gratuita Traccar Client, que manda la posición a la función `notify` (formulario con `id`, `lat`, `lon`…).
`id` es una clave secreta por persona (`loc_tokens`). Solo se guarda la última posición (`positions`); fuera de la Jornada no se guarda y fuera del colegio no se guarda el sitio.
Se enciende en Gestión → Datos y ajustes. La versión anterior a esto está en la rama `copia-v1.0-sin-ubicacion`.

## Al cambiar algo
Subir el número en `VERSION` (base.js), en los `?v=` de `index.html` y en `CACHE` (sw.js).

No subir nunca al repositorio nombres, teléfonos ni claves secretas: es público.
