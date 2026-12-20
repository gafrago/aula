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

  window.API = {
    configurado,

    // ---------- Sesión ----------
    async sesion() { return ok(await sb.auth.getSession()).session; },
    alCambiarSesion(cb) { sb.auth.onAuthStateChange((evento, sesion) => cb(evento, sesion)); },

    async registrar({ email, clave, datos }) {
      return ok(await sb.auth.signUp({
        email, password: clave,
        options: { data: datos, emailRedirectTo: volver() },
      }));
    },
    async ingresar(email, clave) { return ok(await sb.auth.signInWithPassword({ email, password: clave })); },
    async salir() { await sb.auth.signOut(); },
    async recuperar(email) { return ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: volver() })); },
    async cambiarClave(clave) { return ok(await sb.auth.updateUser({ password: clave })); },

    // ---------- Perfil ----------
    async perfil(id) { return ok(await sb.from('perfiles').select('*').eq('id', id).single()); },
    async guardarPerfil(id, datos) {
      return ok(await sb.from('perfiles').update(datos).eq('id', id).select().single());
    },

    // ---------- Catálogo ----------
    async cursos() {
      return ok(await sb.from('cursos')
        .select('*, modulos(id, orden, titulo, resumen)')
        .order('creado_en', { ascending: true })
        .order('orden', { referencedTable: 'modulos', ascending: true }));
    },
    async curso(slug) {
      return ok(await sb.from('cursos')
        .select('*, modulos(id, orden, titulo, resumen)')
        .eq('slug', slug)
        .order('orden', { referencedTable: 'modulos', ascending: true })
        .maybeSingle());
    },

    // ---------- Inscripciones ----------
    async misInscripciones() {
      return ok(await sb.from('inscripciones').select('*, cursos(id, slug, titulo)'));
    },
    async inscribirse(cursoId) { return ok(await sb.rpc('inscribirse', { p_curso: cursoId })); },

    // ---------- Aula ----------
    async materiales(cursoId) {
      return ok(await sb.from('materiales')
        .select('*, modulos!inner(id, orden, titulo, curso_id)')
        .eq('modulos.curso_id', cursoId));
    },
    async progreso(usuarioId) {
      return ok(await sb.from('progreso').select('material_id, completado_en').eq('usuario_id', usuarioId));
    },
    async marcar(usuarioId, materialId, visto) {
      if (visto) return ok(await sb.from('progreso').upsert(
        { usuario_id: usuarioId, material_id: materialId }, { ignoreDuplicates: true }));
      return ok(await sb.from('progreso').delete().eq('usuario_id', usuarioId).eq('material_id', materialId));
    },
    // Link temporal (5 minutos) a un archivo privado.
    // descargar = true fuerza la descarga en lugar de abrirlo en el navegador.
    async urlArchivo(ruta, descargar = false) {
      const opciones = descargar ? { download: ruta.split('/').pop() } : undefined;
      return ok(await sb.storage.from('materiales').createSignedUrl(ruta, 300, opciones)).signedUrl;
    },

    // ---------- Examen y certificados ----------
    async estadoExamen(cursoId) { return ok(await sb.rpc('estado_examen', { p_curso: cursoId })); },
    async iniciarExamen(cursoId) { return ok(await sb.rpc('iniciar_examen', { p_curso: cursoId })); },
    async entregarExamen(intentoId, respuestas) {
      return ok(await sb.rpc('entregar_examen', { p_intento: intentoId, p_respuestas: respuestas }));
    },
    async misCertificados() {
      return ok(await sb.from('certificados')
        .select('*, cursos(slug, requiere_proyecto, modulos(orden, titulo))')
        .neq('estado', 'anulado')
        .order('creado_en', { ascending: false }));
    },
    async verificar(codigo) { return ok(await sb.rpc('verificar_certificado', { p_codigo: codigo })); },

    async registrarAcceso() { return ok(await sb.rpc('registrar_acceso')); },

    // ---------- Administración ----------
    async adminPendientes() { return ok(await sb.rpc('admin_pendientes')); },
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
      return sb.from('preguntas').select('id, enunciado, opciones, correcta').eq('curso_id', cursoId).order('id').then(ok);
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
