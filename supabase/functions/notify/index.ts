// =====================================================================
//  JORNADA DE JUVENTUD SP · Función "notify" (Supabase Edge Function)
//  Avisos al móvil, correos y «He olvidado mi contraseña».
//  Crear con el nombre exacto  notify  y con «Verify JWT» DESACTIVADO.
//  Único secreto que hay que poner (Edge Functions → Secrets):
//    EMAILJS_PRIVATE_KEY   → para enviar correos
//  Las claves de los avisos al móvil se crean solas la primera vez.
//  La previsión de lluvia sale de Open-Meteo (gratis y sin clave).
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const APP_URL = Deno.env.get('APP_URL') ?? 'https://samulinkinpark11-prog.github.io/jornada-juventud-sp/';
const MAIL = {
  service: Deno.env.get('EMAILJS_SERVICE_ID') ?? 'service_defhykl',
  template: Deno.env.get('EMAILJS_TEMPLATE_ID') ?? 'template_4tu4ntf',
  pub: Deno.env.get('EMAILJS_PUBLIC_KEY') ?? 'oTYwlzDkwRMIvIzhX',
  priv: Deno.env.get('EMAILJS_PRIVATE_KEY') ?? ''
};
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* ---------- claves propias (se guardan en app_secrets, que nadie más puede leer) ---------- */
let S: Record<string, string> = {};
async function secrets() {
  if (S.vapid_public && S.cron_secret) return S;
  const read = async () => { const { data, error } = await db.from('app_secrets').select('*'); if (error) throw error; S = Object.fromEntries((data || []).map((r) => [r.key, r.value])); };
  await read();
  if (!S.vapid) {
    // una sola fila con el par, para que dos arranques a la vez no mezclen claves
    await db.from('app_secrets').upsert({ key: 'vapid', value: JSON.stringify(webpush.generateVAPIDKeys()) }, { onConflict: 'key', ignoreDuplicates: true });
    await read();
  }
  const k = JSON.parse(S.vapid); S.vapid_public = k.publicKey; S.vapid_private = k.privateKey;
  if (!S.fn_url) { const v = Deno.env.get('SUPABASE_URL') + '/functions/v1/notify'; await db.from('app_secrets').upsert({ key: 'fn_url', value: v }); S.fn_url = v; }
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? APP_URL, S.vapid_public, S.vapid_private);
  return S;
}

/* ---------- formato ---------- */
const fmtDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const eur = (c: number) => ((c || 0) / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const toMin = (x: string) => { const [h, m] = String(x).split(':').map(Number); return h * 60 + m; };
function madridNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const jornada = async () => (await db.from('jornada').select('*').eq('id', 1).single()).data;
const mapUrl = (j: any) => `https://www.google.com/maps/search/?api=1&query=${j.lat},${j.lng}`;
const cuando = (j: any) => j.date ? `${fmtDate(j.date)} a las ${j.start_time}` : 'fecha por confirmar';

/* ---------- envío ---------- */
async function approvedIds(adminsOnly = false): Promise<string[]> {
  let q = db.from('profiles').select('id').eq('status', 'approved');
  if (adminsOnly) q = q.eq('is_admin', true);
  return ((await q).data || []).map((p) => p.id);
}
async function areaIds(area: string): Promise<string[]> {
  const { data: as } = await db.from('assignments').select('member_id').eq('area', area);
  const m = [...new Set((as || []).map((a) => a.member_id))]; if (!m.length) return [];
  return ((await db.from('profiles').select('id').eq('status', 'approved').in('member_id', m)).data || []).map((p) => p.id);
}
async function push(ids: string[], msg: Record<string, unknown>) {
  if (!ids.length) return 0;
  await secrets();
  const { data: subs } = await db.from('push_subscriptions').select('*').in('user_id', ids);
  let sent = 0;
  await Promise.all((subs || []).map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ url: APP_URL, ...msg }), { TTL: 86400 }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); else console.error('push', e?.statusCode, e?.body); }
  }));
  return sent;
}
async function mail(to: string, name: string, subject: string, message: string, link = APP_URL) {
  if (!MAIL.priv) return false;
  try {
    const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service_id: MAIL.service, template_id: MAIL.template, user_id: MAIL.pub, accessToken: MAIL.priv, template_params: { to_email: to, to_name: name, subject, message, app_url: link } }) });
    if (!r.ok) console.error('emailjs', r.status, await r.text());
    return r.ok;
  } catch (e) { console.error('emailjs', e); return false; }
}
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Para no repetir un aviso: la clave solo se puede apuntar una vez
const once = async (key: string) => !(await db.from('cron_state').insert({ key, value: new Date().toISOString() })).error;

/* ---------- avisos automáticos ---------- */
async function lluvia(j: any) {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${j.lat}&longitude=${j.lng}&timezone=Europe%2FMadrid&forecast_days=3&hourly=precipitation_probability,precipitation,wind_gusts_10m`);
  if (!r.ok) throw new Error('open-meteo ' + r.status);
  const h = (await r.json()).hourly, a = Math.floor(toMin(j.start_time) / 60);
  const win = h.time.map((t: string, i: number) => ({ t, p: h.precipitation_probability[i] ?? 0, mm: h.precipitation[i] ?? 0, g: h.wind_gusts_10m[i] ?? 0 })).filter((x: any) => x.t.startsWith(j.date) && Number(x.t.slice(11, 13)) >= a && Number(x.t.slice(11, 13)) <= 20);
  if (!win.length) return null;
  return { wet: win.filter((x: any) => x.p >= 60), gust: Math.max(...win.map((x: any) => x.g)) };
}
async function reminders() {
  const j = await jornada(), now = madridNow(); if (!j || !j.date) return 0;
  const days = Math.round((Date.parse(j.date + 'T12:00:00Z') - Date.parse(now.day + 'T12:00:00Z')) / 86400000);
  let sent = 0; const id = j.date;
  if (days === 1 && now.min >= 19 * 60 && now.min < 21 * 60 && await once('vispera-' + id))
    sent += await push(await approvedIds(), { title: '⛹️ ¡Mañana es la Jornada!', body: `A las ${j.start_time} en ${j.place}. Mira en «Mi panel» lo que te toca.`, tag: 'panel' });
  if (days === 0) {
    const falta = toMin(j.start_time) - now.min;
    if (falta > 0 && falta <= 62 && await once('hora-' + id)) sent += await push(await approvedIds(), { title: '⏰ En 1 hora empieza la Jornada', body: `Hoy a las ${j.start_time} en ${j.place}.`, tag: 'panel' });
    if (j.rosario_time) {
      const r = toMin(j.rosario_time) - now.min;
      if (r > 0 && r <= 14 && await once('rosario-' + id + j.rosario_time)) {
        const { data: ap } = await db.from('signups').select('companions').eq('status', 'ok').contains('activities', ['capilla']);
        const n = (ap || []).reduce((t, x) => t + 1 + (x.companions || 0), 0);
        sent += await push(await areaIds('capilla'), { title: `🙏 El rosario es a las ${j.rosario_time}`, body: `Id ya a buscar a los asistentes${n ? ` (${n} apuntados)` : ''}${j.rosario_point ? ' y reunidlos en: ' + j.rosario_point : ''}.`, tag: 'capilla' });
      }
    }
  }
  if (((days === 1 && now.min >= 1200) || (days === 0 && now.min >= 450 && now.min < 600)) && await once(`tiempo-${id}-${days}`)) {
    try { const w = await lluvia(j); if (w) {
      const dia = days ? 'mañana' : 'hoy';
      sent += await push(await approvedIds(true), w.wet.length
        ? { title: `🌧️ SÍ se espera lluvia ${dia}`, body: `De ${w.wet[0].t.slice(11, 16)} a ${String(Number(w.wet[w.wet.length - 1].t.slice(11, 13)) + 1)}:00. Pensad qué se pasa al pabellón.`, tag: 'tiempo' }
        : { title: `☀️ NO se espera lluvia ${dia}`, body: w.gust >= 50 ? `Eso sí, rachas de viento de ${Math.round(w.gust)} km/h.` : 'Previsión de Open-Meteo para las horas de la Jornada.', tag: 'tiempo' });
    } } catch (e) { console.error(e); }
  }
  return sent;
}

/* ---------- entrada ---------- */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    // Posición que manda la app Traccar Client (formulario con id, lat, lon, accuracy, batt, timestamp)
    if ((req.headers.get('content-type') || '').includes('form-urlencoded')) {
      const f = new URLSearchParams(await req.text()), n = (k: string) => { const v = parseFloat(f.get(k) ?? ''); return isNaN(v) ? null : v; }, t = n('timestamp');
      const { data, error } = await db.rpc('guardar_posicion', { p_token: f.get('id') ?? '', p_lat: n('lat'), p_lng: n('lon'), p_acc: n('accuracy'), p_batt: n('batt'), p_at: t ? new Date(t * 1000).toISOString() : null });
      if (error) { console.error('posicion', error); return json({ error: 'no guardada' }, 500); }
      return json({ ok: true, r: data });
    }
    const body = await req.json().catch(() => ({})), type = body.type, sec = await secrets();

    if (type === 'vapid') return json({ key: sec.vapid_public, mail: !!MAIL.priv });
    if (type === 'reminders') return req.headers.get('x-cron-secret') === sec.cron_secret ? json({ ok: true, sent: await reminders() }) : json({ error: 'no autorizado' }, 401);

    // Alguien se ha apuntado desde el enlace público → aviso a los admin (una vez por apunte)
    if (type === 'signup_new') {
      const { data: s } = await db.from('signups').update({ admin_notified: true }).eq('id', String(body.id || '')).eq('admin_notified', false).select().maybeSingle();
      return json({ ok: true, sent: s ? await push(await approvedIds(true), { title: '📝 Nuevo apunte a la Jornada', body: `${s.name} ${s.surname}${s.companions ? ` y ${s.companions} más` : ''}. Falta validarlo.`, tag: 'apuntados' }) : 0 });
    }

    // «He olvidado mi contraseña»: siempre contesta lo mismo, exista o no el usuario
    if (type === 'reset') {
      const who = String(body.who || '').trim().toLowerCase().slice(0, 120);
      if (who && MAIL.priv) {
        const { data: ps } = await db.from('profiles').select('id, username, full_name, email').eq(who.includes('@') ? 'email' : 'username', who).neq('status', 'rejected').not('email', 'is', null).limit(3);
        for (const p of ps || []) {
          if (!await once(`reset-${p.id}-${Math.floor(Date.now() / 300000)}`)) continue;       // uno cada 5 minutos
          const { data: u } = await db.auth.admin.getUserById(p.id); if (!u?.user?.email) continue;
          const { data: l, error } = await db.auth.admin.generateLink({ type: 'recovery', email: u.user.email }); if (error) { console.error(error); continue; }
          const link = `${APP_URL}#recuperar=${l.properties.hashed_token}`;
          await mail(p.email, p.full_name, 'Cambiar tu contraseña de la Jornada', `Hola, ${p.full_name}.\n\nTu usuario es: ${p.username}\n\nPara poner una contraseña nueva entra en este enlace (caduca en una hora):\n${link}\n\nSi no lo has pedido tú, no hagas nada.`, link);
        }
      }
      return json({ ok: true, mail: !!MAIL.priv });
    }

    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return json({ error: 'no autorizado' }, 401);
    const { data: me } = await db.from('profiles').select('*').eq('id', u.user.id).single();
    if (!me) return json({ error: 'sin perfil' }, 403);

    if (type === 'new_user') return json({ ok: true, sent: me.status === 'pending' && await once('nuevo-' + me.id) ? await push(await approvedIds(true), { title: '🔔 Nueva solicitud de acceso', body: `${me.full_name} (@${me.username}) espera que le aceptes.`, tag: 'usuarios' }) : 0 });
    if (me.status !== 'approved') return json({ error: 'no autorizado' }, 403);
    if (type === 'test') return json({ ok: true, sent: await push([me.id], { title: '✅ Avisos funcionando', body: 'Así te llegarán los avisos de la Jornada.', tag: 'prueba' }) });
    if (!me.is_admin) return json({ error: 'solo administradores' }, 403);

    if (type === 'approved') return json({ ok: true, sent: await push([String(body.id)], { title: '🎉 Ya tienes acceso', body: 'Entra y mira en «Mi panel» lo que te toca.', tag: 'panel' }) });
    if (type === 'announcement') {
      const { data: a } = await db.from('announcements').select('*').eq('id', body.id).single(); if (!a) return json({ error: 'aviso no encontrado' }, 404);
      return json({ ok: true, sent: await push(await approvedIds(a.audience === 'admins'), { title: '📣 ' + (a.title || 'Aviso de la Jornada'), body: a.body, tag: 'aviso-' + a.id }) });
    }
    if (type === 'event_changed') { const j = await jornada(); return json({ ok: true, sent: await push(await approvedIds(), { title: '📅 Datos de la Jornada', body: `${cuando(j)} · ${j.place}`, tag: 'panel' }) }); }
    if (type === 'signup_ok') {
      if (!MAIL.priv) return json({ ok: true, mail: false, mailed: [] });
      const j = await jornada(), { data: ss } = await db.from('signups').select('*').in('id', (body.ids || []).slice(0, 40)).eq('status', 'ok').is('mailed_at', null);
      const { data: ar } = await db.from('areas').select('key, name'); const an = Object.fromEntries((ar || []).map((a) => [a.key, a.name])); const mailed: string[] = [];
      for (const s of ss || []) {
        const ok = await mail(s.email, s.name, `✅ Apuntado a la ${j.title}`, `Hola, ${s.name}.\n\nTu asistencia a la ${j.title} queda confirmada${s.companions ? ` (tú y ${s.companions} más)` : ''}.\n\nFecha: ${j.date ? fmtDate(j.date) : 'por confirmar'}\nHora de comienzo: ${j.start_time}\nSitio: ${j.place}\n${j.address}\nCómo llegar: ${mapUrl(j)}\n\nTe has apuntado a: ${s.activities.map((a: string) => an[a] || a).join(', ')}.${j.info ? '\n\n' + j.info : ''}\n\n¡Te esperamos!`, APP_URL + '#apuntarse');
        if (ok) { mailed.push(s.id); await db.from('signups').update({ mailed_at: new Date().toISOString() }).eq('id', s.id); }
        await pausa(1100);                                                                       // EmailJS admite uno por segundo
      }
      return json({ ok: true, mail: true, mailed, pending: (ss || []).length - mailed.length });
    }
    if (type === 'payout') {
      const { data: at } = await db.from('attendance').select('*'), { data: ps } = await db.from('profiles').select('id, member_id').eq('status', 'approved').not('member_id', 'is', null); let sent = 0;
      for (const a of at || []) {
        const ids = (ps || []).filter((p) => p.member_id === a.member_id).map((p) => p.id), now = a.amount_cents || 0, prev = a.notified_cents; if (prev === now) continue;
        if (ids.length && (now > 0 || prev)) sent += await push(ids, prev == null ? { title: '💰 Ya tienes tu parte', body: `En la Jornada has ganado ${eur(now)}. ¡Camino a Seúl!`, tag: 'panel' } : { title: '🔁 Reajuste del reparto', body: `Tu parte cambia de ${eur(prev)} a ${eur(now)}.`, tag: 'panel' });
        await db.from('attendance').update({ notified_cents: now }).eq('member_id', a.member_id);
      }
      return json({ ok: true, sent });
    }
    return json({ error: 'tipo desconocido' }, 400);
  } catch (e: any) { console.error(e); return json({ error: String(e?.message || e) }, 500); }
});
