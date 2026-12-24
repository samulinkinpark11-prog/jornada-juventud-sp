// Configuración de la Jornada de Juventud SP. Estas claves son públicas por diseño:
// la seguridad la ponen los permisos de la base de datos (supabase.sql).
window.JORNADA_CONFIG = {
  SUPABASE_URL: 'https://iorjhxjidwuycisykyvg.supabase.co',      // Supabase → Project Settings → API → Project URL
  SUPABASE_KEY: 'sb_publishable_wIH6lITPPnZFTeWMBPYcsg_GRV7mWKQ',      // clave «publishable» (o «anon public»). NUNCA la «secret» / «service_role»
  EMAIL_DOMAIN: 'jornadasanpablo.app'   // interno: convierte el usuario en un «correo» de acceso. No se envía nada aquí
};
