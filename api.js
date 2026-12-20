// =====================================================================
//  Capa de datos: toda la comunicación con Supabase pasa por aquí
// =====================================================================
(function () {
  const C = window.CONFIG;
  const configurado = !C.SUPABASE_URL.includes('TU-PROYECTO') && !C.SUPABASE_ANON_KEY.includes('TU-ANON');
  const sb = configurado
    ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
        auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
      })
    : null;

  // Convierte los errores de Supabase en mensajes claros en español
  function traducir(error) {
    const m = (error && error.message) || String(error);
    const tabla = [
      [/Invalid login credentials/i, 'El email o la contraseña no son correctos.'],
      [/Email not confirmed/i, 'Todavía no confirmaste tu email. Revisá tu correo (también la carpeta de spam).'],
      [/User already registered/i, 'Ya existe una cuenta con ese email. Ingresá o recuperá tu contraseña.'],
      [/Password should be at least/i, 'La contraseña debe tener al menos 8 caracteres.'],
      [/rate limit|security purposes/i, 'Hiciste varios intentos seguidos. Esperá un minuto y probá de nuevo.'],
      [/Failed to fetch|NetworkError/i, 'No hay conexión con el servidor. Revisá tu internet.'],
    ];
    for (const [re, txt] of tabla) if (re.test(m)) return new Error(txt);
    return new Error(m);
  }
  const ok = ({ data, error }) => { if (error) throw traducir(error); return data; };
  const volver = () => location.origin + location.pathname;

  // ---------- Copia local para usar sin conexión (IndexedDB) ----------
  // Lo que se abrió con conexión queda guardado en este dispositivo. Si después
  // no hay internet, se muestra esa copia. Al salir de la cuenta se borra.
  const idb = (() => {
    let p = null;
    const abrir = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open('academia-gafrago', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (modo, fn) => {
      const db = await abrir();
      return new Promise((res, rej) => {
        const t = db.transaction('kv', modo); const st = t.objectStore('kv'); const req = fn(st);
        t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
      });
    };
    return {
      get: (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined),
      set: (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => {}),
      borrarTodo: () => tx('readwrite', (s) => s.clear()).catch(() => {}),
    };
  })();
  const sinRed = (e) => !navigator.onLine || /Failed to fetch|NetworkError|Load failed|fetch failed|No hay conexión/i.test((e && e.message) || String(e));
  let usuarioActual = '';
  const avisosRed = [];
  const marcarRed = (offline) => {
    if (window.API.sinConexion === offline) return;
    window.API.sinConexion = offline; avisosRed.forEach((cb) => cb(offline));
  };
  // Pide al servidor; si no hay red, devuelve la copia guardada
  async function conCopia(clave, pedir, { publica = false } = {}) {
    const k = (publica ? 'pub' : usuarioActual) + ':' + clave;
    try {
      const v = await pedir();
      marcarRed(false);
      idb.set(k, v);
      return v;
    } catch (e) {
      if (!sinRed(e)) throw e;
      const guardado = await idb.get(k);
      if (guardado === undefined) throw new Error('Sin conexión, y esto todavía no está guardado en este dispositivo. Abrilo una vez con internet.');
      marcarRed(true);
      return guardado;
    }
  }

  const marcasPendientes = () => { try { return JSON.parse(localStorage.getItem('marcas-pendientes') || '[]'); } catch (_) { return []; } };
  const guardarMarca = (m) => {
    const l = marcasPendientes().filter((x) => !(x.usuario === m.usuario && x.material === m.material));
    l.push(m);
    try { localStorage.setItem('marcas-pendientes', JSON.stringify(l)); } catch (_) {}
  };

  // Notas personales escritas sin conexión: { usuario|material: texto }
  const notasPendientes = () => { try { return JSON.parse(localStorage.getItem('notas-pendientes') || '{}'); } catch (_) { return {}; } };
  const guardarNotasPendientes = (o) => { try { localStorage.setItem('notas-pendientes', JSON.stringify(o)); } catch (_) {} };
  const nombreSeguro = (n) => String(n || 'archivo').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-80);

  window.API = {
    configurado,

    // ---------- Sesión ----------
    async sesion() {
      try {
        const s = ok(await sb.auth.getSession()).session;
        usuarioActual = s?.user?.id || '';
        if (s) idb.set('sesion-min', { user: { id: s.user.id, email: s.user.email } });
        return s;
      } catch (e) {   // sin conexión: se sigue con la última sesión de este dispositivo
        if (!sinRed(e)) throw e;
        const g = await idb.get('sesion-min');
        usuarioActual = g?.user?.id || '';
        return g || null;
      }
    },
    alCambiarSesion(cb) { sb.auth.onAuthStateChange((evento, sesion) => { usuarioActual = sesion?.user?.id || ''; cb(evento, sesion); }); },
    sinConexion: false,
    alCambiarRed(cb) { avisosRed.push(cb); },

    async registrar({ email, clave, datos }) {
      return ok(await sb.auth.signUp({
        email, password: clave,
        options: { data: datos, emailRedirectTo: volver() },
      }));
    },
    async ingresar(email, clave) { return ok(await sb.auth.signInWithPassword({ email, password: clave })); },
    async salir() { await idb.borrarTodo(); try { localStorage.removeItem('marcas-pendientes'); localStorage.removeItem('notas-pendientes'); } catch (_) {} await sb.auth.signOut(); },
    async recuperar(email) { return ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: volver() })); },
    async cambiarClave(clave) { return ok(await sb.auth.updateUser({ password: clave })); },

    // ---------- Perfil ----------
    async perfil(id) { return conCopia('perfil', async () => ok(await sb.from('perfiles').select('*').eq('id', id).single())); },
    async guardarPerfil(id, datos) {
      return ok(await sb.from('perfiles').update(datos).eq('id', id).select().single());
    },

    // ---------- Catálogo ----------
    async cursos() {
      return conCopia('cursos', async () => ok(await sb.from('cursos')
        .select('*, modulos(id, orden, titulo, resumen)')
        .order('creado_en', { ascending: true })
        .order('orden', { referencedTable: 'modulos', ascending: true })), { publica: true });
    },
    async curso(slug) {
      return conCopia('curso:' + slug, async () => ok(await sb.from('cursos')
        .select('*, modulos(id, orden, titulo, resumen)')
        .eq('slug', slug)
        .order('orden', { referencedTable: 'modulos', ascending: true })
        .maybeSingle()), { publica: true });
    },
    async rutas() {
      return conCopia('rutas', async () => ok(await sb.from('rutas')
        .select('*, ruta_cursos(orden, curso_id)').order('orden')), { publica: true });
    },

    // ---------- Inscripciones ----------
    async misInscripciones() {
      return conCopia('inscripciones', async () => ok(await sb.from('inscripciones').select('*, cursos(id, slug, titulo)')));
    },
    async inscribirse(cursoId) { return ok(await sb.rpc('inscribirse', { p_curso: cursoId })); },

    // ---------- Aula ----------
    async materiales(cursoId) {
      return conCopia('materiales:' + cursoId, async () => ok(await sb.from('materiales')
        .select('*, modulos!inner(id, orden, titulo, curso_id)')
        .eq('modulos.curso_id', cursoId)));
    },
    async progreso(usuarioId) {
      const lista = await conCopia('progreso', async () => ok(await sb.from('progreso').select('material_id, completado_en').eq('usuario_id', usuarioId)));
      // se suman las marcas hechas sin conexión que todavía no se enviaron
      const pend = marcasPendientes();
      if (!pend.length) return lista;
      const m = new Map(lista.map((p) => [p.material_id, p]));
      pend.forEach((p) => { if (p.visto) m.set(p.material, { material_id: p.material, completado_en: p.en }); else m.delete(p.material); });
      return [...m.values()];
    },
    async marcar(usuarioId, materialId, visto) {
      try {
        if (visto) return ok(await sb.from('progreso').upsert(
          { usuario_id: usuarioId, material_id: materialId }, { ignoreDuplicates: true }));
        return ok(await sb.from('progreso').delete().eq('usuario_id', usuarioId).eq('material_id', materialId));
      } catch (e) {
        if (!sinRed(e)) throw e;
        guardarMarca({ usuario: usuarioId, material: materialId, visto, en: new Date().toISOString() });
        marcarRed(true);
        return null;
      }
    },
    // Envía las marcas de "visto" hechas sin conexión. Devuelve cuántas se enviaron.
    async sincronizar() {
      const pend = marcasPendientes();
      if (!navigator.onLine) return 0;
      if (!pend.length) return window.API.sincronizarNotas();
      let n = 0;
      for (const p of pend) {
        try {
          if (p.visto) ok(await sb.from('progreso').upsert({ usuario_id: p.usuario, material_id: p.material }, { ignoreDuplicates: true }));
          else ok(await sb.from('progreso').delete().eq('usuario_id', p.usuario).eq('material_id', p.material));
          n++;
        } catch (e) { if (sinRed(e)) break; n++; /* si el servidor la rechaza (curso vencido), se descarta */ }
      }
      const resto = marcasPendientes().slice(n);
      try { localStorage.setItem('marcas-pendientes', JSON.stringify(resto)); } catch (_) {}
      n += await window.API.sincronizarNotas();
      if (n) marcarRed(false);
      return n;
    },
    marcasPendientes: () => marcasPendientes().length,
    // Guarda un curso completo en el dispositivo (programa, material y avance)
    async guardarParaSinConexion(slug) {
      const c = await this.curso(slug);
      await this.materiales(c.id);
      return c;
    },
    // Link temporal (5 minutos) a un archivo privado.
    // descargar = true fuerza la descarga en lugar de abrirlo en el navegador.
    async urlArchivo(ruta, descargar = false) {
      const opciones = descargar ? { download: ruta.split('/').pop() } : undefined;
      return ok(await sb.storage.from('materiales').createSignedUrl(ruta, 300, opciones)).signedUrl;
    },

    // ---------- Examen y certificados ----------
    async estadoExamen(cursoId) { return conCopia('examen:' + cursoId, async () => ok(await sb.rpc('estado_examen', { p_curso: cursoId }))); },
    async iniciarExamen(cursoId) { return ok(await sb.rpc('iniciar_examen', { p_curso: cursoId })); },
    async entregarExamen(intentoId, respuestas) {
      return ok(await sb.rpc('entregar_examen', { p_intento: intentoId, p_respuestas: respuestas }));
    },
    async misCertificados() {
      return conCopia('certificados', async () => ok(await sb.from('certificados')
        .select('*, cursos(slug, area, requiere_proyecto, modulos(orden, titulo))')
        .neq('estado', 'anulado')
        .order('creado_en', { ascending: false })));
    },
    async misCertificadosRuta() {
      return conCopia('certificados-ruta', async () => ok(await sb.from('certificados_ruta').select('*').neq('estado', 'anulado')));
    },
    async emitirCertificadoRuta(rutaId) { return ok(await sb.rpc('emitir_certificado_ruta', { p_ruta: rutaId })); },

    // ---------- Repaso espaciado ----------
    async misRepasos() { return conCopia('repasos', async () => ok(await sb.rpc('mis_repasos'))); },
    async iniciarRepaso(id) { return ok(await sb.rpc('iniciar_repaso', { p_repaso: id })); },
    async entregarRepaso(id, respuestas) { return ok(await sb.rpc('entregar_repaso', { p_repaso: id, p_respuestas: respuestas })); },

    // ---------- Encuesta de cierre ----------
    async misEncuestas() { return conCopia('encuestas', async () => ok(await sb.from('encuestas').select('curso_id, utilidad, aplicara, comentario'))); },
    async guardarEncuesta(cursoId, utilidad, aplicara, comentario) {
      return ok(await sb.rpc('guardar_encuesta', { p_curso: cursoId, p_utilidad: utilidad, p_aplicara: aplicara, p_comentario: comentario }));
    },

    // ---------- Consultas ----------
    async consultas(cursoId) {
      return conCopia('consultas:' + cursoId, async () => ok(await sb.from('consultas')
        .select('*, materiales(id, titulo), respuestas(*)')
        .eq('curso_id', cursoId)
        .order('actualizada', { ascending: false })
        .order('creado_en', { referencedTable: 'respuestas', ascending: true })));
    },
    async misConsultas(usuarioId) {
      return conCopia('mis-consultas', async () => ok(await sb.from('consultas')
        .select('id, curso_id, actualizada, respondida, resuelta, cursos(slug, titulo)').eq('usuario_id', usuarioId)));
    },
    async crearConsulta(cursoId, texto, materialId) {
      return ok(await sb.from('consultas').insert({ curso_id: cursoId, texto, material_id: materialId || null }).select().single());
    },
    async responder(consultaId, texto) { return ok(await sb.from('respuestas').insert({ consulta_id: consultaId, texto }).select().single()); },
    async actualizarConsulta(id, cambios) { return ok(await sb.from('consultas').update(cambios).eq('id', id).select().single()); },
    async borrarConsulta(id) { return ok(await sb.from('consultas').delete().eq('id', id)); },
    async borrarRespuesta(id) { return ok(await sb.from('respuestas').delete().eq('id', id)); },
    async verificar(codigo) { return ok(await sb.rpc('verificar_certificado', { p_codigo: codigo })); },

    async registrarAcceso() { return ok(await sb.rpc('registrar_acceso')); },

    // ---------- Fase 5: entregas del proyecto ----------
    async rubrica(cursoId) { return conCopia('rubrica:' + cursoId, async () => ok(await sb.rpc('rubrica_curso', { p_curso: cursoId }))); },
    async misEntregas(cursoId) {
      return conCopia('entregas:' + cursoId, async () => ok(await sb.from('entregas').select('*')
        .eq('curso_id', cursoId).eq('usuario_id', usuarioActual).order('version')));
    },
    async misEntregasTodas() {
      return conCopia('entregas', async () => ok(await sb.from('entregas').select('curso_id, estado, version, corregida_en')
        .eq('usuario_id', usuarioActual)));
    },
    async subirEntrega(slug, archivo) {
      if (archivo.size > 10 * 1024 * 1024) throw new Error('El archivo pesa más de 10 MB. Comprimilo o compartilo con un enlace (OneDrive o Drive).');
      const ruta = `${usuarioActual}/${slug}/${Date.now()}-${nombreSeguro(archivo.name)}`;
      ok(await sb.storage.from('entregas').upload(ruta, archivo, { upsert: false, contentType: archivo.type || 'application/octet-stream' }));
      return ruta;
    },
    async entregarProyecto(cursoId, d) {
      return ok(await sb.rpc('entregar_proyecto', { p_curso: cursoId, p_archivo: d.archivo || null, p_nombre: d.nombre || '',
        p_tamano: d.tamano || null, p_enlace: d.enlace || null, p_comentario: d.comentario || '' }));
    },
    async urlEntrega(ruta) {
      const d = ok(await sb.storage.from('entregas').createSignedUrl(ruta, 300, { download: true }));
      return d.signedUrl;
    },
    async adminEntregas() {
      return ok(await sb.from('entregas').select('*, cursos(slug, titulo, rubrica), perfiles(nombre, apellido, grado, unidad, email)')
        .order('creado_en', { ascending: false }));
    },
    async corregirEntrega(id, puntajes, devolucion, aprobar) {
      return ok(await sb.rpc('corregir_entrega', { p_entrega: id, p_puntajes: puntajes, p_devolucion: devolucion, p_aprobar: aprobar }));
    },

    // ---------- Fase 5: impacto a los 60 días ----------
    async misImpactos() {
      return conCopia('impacto', async () => ok(await sb.from('impacto').select('*, cursos(slug, titulo)').eq('usuario_id', usuarioActual)));
    },
    async responderImpacto(cursoId, aplico, mejora, ejemplo) {
      return ok(await sb.rpc('responder_impacto', { p_curso: cursoId, p_aplico: aplico, p_mejora: mejora, p_ejemplo: ejemplo }));
    },
    async adminImpacto() { return ok(await sb.rpc('admin_impacto')); },

    // ---------- Fase 5: informe, copia y ajustes ----------
    async adminInforme(desde, hasta) { return ok(await sb.rpc('admin_informe', { p_desde: desde, p_hasta: hasta })); },
    async adminCopia() { return ok(await sb.rpc('admin_copia')); },
    async ajuste(clave) {
      const r = ok(await sb.from('ajustes').select('valor').eq('clave', clave).maybeSingle());
      return r ? r.valor : null;
    },
    async guardarAjuste(clave, valor) {
      return ok(await sb.from('ajustes').upsert({ clave, valor, actualizado: new Date().toISOString() }));
    },

    // ---------- Fase 5: constancia semanal ----------
    async miConstancia() { return conCopia('constancia', async () => ok(await sb.rpc('mi_constancia'))); },
    async fijarMeta(dias) { return ok(await sb.rpc('fijar_meta', { p_dias: dias })); },
    async tomarSemanaLibre() { return ok(await sb.rpc('tomar_semana_libre')); },

    // ---------- Fase 5: notas personales ----------
    async misNotas() {
      const pend = notasPendientes();
      let lista;
      try { lista = await conCopia('notas', async () => ok(await sb.from('notas').select('material_id, texto, actualizada'))); }
      catch (e) { if (!sinRed(e) && !/Sin conexión/.test(e.message)) throw e; lista = []; }
      const extra = Object.entries(pend).filter(([k]) => k.startsWith(usuarioActual + '|'));
      if (!extra.length) return lista;
      const por = Object.fromEntries(lista.map((n) => [n.material_id, n]));
      extra.forEach(([k, texto]) => { const m = k.split('|')[1]; por[m] = { material_id: m, texto, actualizada: null, pendiente: true }; });
      return Object.values(por).filter((n) => n.texto.trim());
    },
    // Devuelve 'guardada' o 'pendiente' (sin conexión: se envía al volver internet)
    async guardarNota(materialId, texto) {
      const k = usuarioActual + '|' + materialId;
      try {
        ok(await sb.rpc('guardar_nota', { p_material: materialId, p_texto: texto }));
        const p = notasPendientes(); if (k in p) { delete p[k]; guardarNotasPendientes(p); }
        marcarRed(false);
        return 'guardada';
      } catch (e) {
        if (!sinRed(e)) throw e;
        const p = notasPendientes(); p[k] = texto; guardarNotasPendientes(p);
        marcarRed(true);
        return 'pendiente';
      }
    },
    async sincronizarNotas() {
      const p = notasPendientes(); let n = 0;
      for (const [k, texto] of Object.entries(p)) {
        const [u, m] = k.split('|');
        if (u !== usuarioActual) continue;
        try { ok(await sb.rpc('guardar_nota', { p_material: m, p_texto: texto })); delete p[k]; n++; }
        catch (e) { if (sinRed(e)) break; delete p[k]; }
      }
      guardarNotasPendientes(p);
      return n;
    },

    // ---------- Fase 5: editor de preguntas ----------
    async adminUsoPreguntas(cursoId) { return ok(await sb.rpc('admin_uso_preguntas', { p_curso: cursoId })); },
    async adminGuardarPregunta(p) {
      const datos = { enunciado: p.enunciado, opciones: p.opciones, correcta: p.correcta, activa: p.activa };
      if (p.id) return ok(await sb.from('preguntas').update(datos).eq('id', p.id).select().single());
      return ok(await sb.from('preguntas').insert({ ...datos, curso_id: p.curso_id }).select().single());
    },
    async adminBorrarPregunta(id) { return ok(await sb.from('preguntas').delete().eq('id', id)); },

    // ---------- Fase 6: videos y análisis de preguntas ----------
    async adminVideos() { return ok(await sb.rpc('admin_videos')); },
    async adminCambiarVideo(materialId, url) { return ok(await sb.rpc('admin_cambiar_video', { p_material: materialId, p_url: url })); },
    async adminAnalisisPreguntas(cursoId) { return ok(await sb.rpc('admin_analisis_preguntas', { p_curso: cursoId })); },
    async adminPreguntasARevisar() { return ok(await sb.rpc('admin_preguntas_a_revisar')); },

    // ---------- Administración ----------
    async adminPendientes() { return ok(await sb.rpc('admin_pendientes')); },
    async adminConsultas() {
      return ok(await sb.from('consultas').select('*, cursos(slug, titulo), respuestas(id, es_responsable)')
        .order('actualizada', { ascending: false }));
    },
    async adminEncuestas() { return ok(await sb.rpc('admin_encuestas')); },
    async adminResolverCuenta(usuarioId, aprobar) {
      return ok(await sb.rpc('admin_resolver_cuenta', { p_usuario: usuarioId, p_aprobar: aprobar }));
    },
    async adminResolverInscripcion(inscId, aprobar) {
      return ok(await sb.rpc('admin_resolver_inscripcion', { p_inscripcion: inscId, p_aprobar: aprobar }));
    },
    async adminPerfiles() {
      return ok(await sb.from('perfiles').select('*').order('creado_en', { ascending: false }));
    },
    // Preguntas del examen de un curso, con la respuesta correcta (solo el responsable)
    async adminPreguntas(cursoId) {
      return sb.from('preguntas').select('id, enunciado, opciones, correcta, activa, creado_en').eq('curso_id', cursoId)
        .order('creado_en').order('id').then(ok);
    },
    // Todo lo de un alumno, para su ficha
    async adminAlumno(id) {
      const [perfil, insc, prog, ints, certs] = await Promise.all([
        sb.from('perfiles').select('*').eq('id', id).single().then(ok),
        sb.from('inscripciones').select('*, cursos(id, slug, titulo, examen_intentos)').eq('usuario_id', id).order('inscripto_en').then(ok),
        sb.from('progreso').select('material_id, completado_en').eq('usuario_id', id).then(ok),
        sb.from('intentos').select('id, curso_id, iniciado_en, entregado_en, nota, aprobado, estado, correctas, total')
          .eq('usuario_id', id).order('iniciado_en').then(ok),
        sb.from('certificados').select('*').eq('usuario_id', id).then(ok),
      ]);
      return { perfil, insc, prog, ints, certs };
    },
    async adminIntentos() {
      return ok(await sb.from('intentos').select('usuario_id, curso_id, nota, aprobado, estado, iniciado_en'));
    },
    async adminCertificados() {
      return ok(await sb.from('certificados')
        .select('*, cursos(slug, requiere_proyecto, modulos(orden, titulo)), perfiles(email, unidad)')
        .order('creado_en', { ascending: false }));
    },
    async adminActualizarCertificado(id, cambios) {
      return ok(await sb.from('certificados').update(cambios).eq('id', id)
        .select('*, cursos(slug, requiere_proyecto, modulos(orden, titulo)), perfiles(email, unidad)').single());
    },
    async adminInscripciones() {
      return ok(await sb.from('inscripciones')
        .select('*, perfiles(id, email, nombre, apellido, grado, unidad, legajo), cursos(id, slug, titulo)')
        .order('inscripto_en', { ascending: false }));
    },
    async adminProgreso() {
      return ok(await sb.from('progreso').select('usuario_id, completado_en, materiales(tipo, modulos(curso_id))'));
    },
    async adminTotalMateriales() {
      return ok(await sb.from('materiales').select('id, tipo, modulos(curso_id)'));
    },
    async adminActualizarInscripcion(id, cambios) {
      return ok(await sb.from('inscripciones').update(cambios).eq('id', id).select().single());
    },
  };
})();
