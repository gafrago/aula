// =====================================================================
//  Aplicación: rutas, pantallas y acciones
// =====================================================================
(function () {
  const C = window.CONFIG;
  // Áreas del catálogo: las de marca.js y, al final, las nuevas que todavía no figuren ahí
  const AREAS_NUEVAS = ['Telecomunicaciones', 'Linux y software libre'];
  const listaAreas = () => { const b = C.AREAS || []; return [...b, ...AREAS_NUEVAS.filter((a) => !b.includes(a))]; };
  const M = C.MARCA;
  const $main = document.getElementById('contenido');
  const estado = { sesion: null, perfil: null };

  // ---------- utilidades ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = (d) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  const diasRestantes = (d) => Math.ceil((new Date(d) - Date.now()) / 864e5);
  const estadoInsc = (i) => (i && i.estado) || 'aprobada';
  const vigente = (i) => i && estadoInsc(i) === 'aprobada' && !i.revocada && new Date(i.vence_en) > new Date();
  const cuentaPendiente = () => estado.perfil && !estado.perfil.es_admin && (estado.perfil.estado || 'aprobada') !== 'aprobada';

  // Aviso arriba de la página cuando la cuenta todavía no está aprobada
  function avisoCuenta() {
    if (!cuentaPendiente()) return '';
    return estado.perfil.estado === 'rechazada'
      ? `<div class="envoltura"><p class="aviso-bloque aviso-cuenta">Tu cuenta no fue habilitada para los cursos. Si creés que es un error, escribí a
         <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>.</p></div>`
      : `<div class="envoltura"><p class="aviso-bloque aviso-cuenta"><strong>Tu cuenta está pendiente de aprobación.</strong>
         El responsable revisa cada registro antes de habilitarlo. Cuando la apruebe vas a poder pedir la inscripción a los cursos.</p></div>`;
  }
  const ir = (ruta) => { location.hash = ruta; };
  // Los enlaces externos de las lecturas (fuentes, ayuda oficial) se abren en otra pestaña
  DOMPurify.addHook('afterSanitizeAttributes', (n) => {
    if (n.tagName === 'A' && /^https?:/i.test(n.getAttribute('href') || '')) {
      n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer');
    }
  });
  const md = (texto) => DOMPurify.sanitize(marked.parse(texto || ''));
  const nombreCompleto = (p) => [p.grado, p.nombre, p.apellido].filter(Boolean).join(' ');

  function avisar(texto, tipo = 'ok') {
    const el = document.getElementById('aviso');
    el.textContent = texto;
    el.className = 'aviso-flotante visible ' + tipo;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(() => { el.className = 'aviso-flotante'; }, 4200);
  }

  function pintar(html) {
    $main.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function cargando() { pintar('<div class="envoltura"><p class="cargando">Cargando…</p></div>'); }

  function error(e) {
    pintar(`<div class="envoltura angosta"><div class="panel">
      <h1 class="titulo-seccion">Algo no funcionó</h1>
      <p>${esc(e.message || e)}</p>
      <p><a class="boton" href="#/">Volver al inicio</a></p></div></div>`);
  }

  // Envía un formulario mostrando el estado en el botón y los errores debajo
  async function enviar(form, accion) {
    const boton = form.querySelector('button[type=submit]');
    const msg = form.querySelector('.form-error');
    const texto = boton.textContent;
    boton.disabled = true; boton.textContent = 'Un momento…';
    if (msg) msg.textContent = '';
    try { await accion(new FormData(form)); }
    catch (e) { if (msg) msg.textContent = e.message; else avisar(e.message, 'error'); }
    finally { boton.disabled = false; boton.textContent = texto; }
  }

  // Ruta de waypoints: el programa del curso como un plan de vuelo
  function ruta(modulos, { compacta = false, actual = null, completos = new Set() } = {}) {
    return `<ol class="ruta ${compacta ? 'ruta-compacta' : ''}">
      ${modulos.map((m) => `
        <li class="wp ${completos.has(m.id) ? 'wp-hecho' : ''} ${actual === m.id ? 'wp-actual' : ''}">
          <span class="wp-marca" aria-hidden="true"></span>
          <span class="wp-num">Módulo ${m.orden}</span>
          <span class="wp-titulo">${esc(m.titulo)}</span>
          ${!compacta && m.resumen ? `<span class="wp-resumen">${esc(m.resumen)}</span>` : ''}
        </li>`).join('')}
    </ol>`;
  }

  // ---------- marca y navegación ----------
  function pintarMarca() {
    document.title = M.nombre;
    document.getElementById('marca-nombre').textContent = M.nombre;
    document.getElementById('pie-responsable').textContent = M.responsable;
    document.getElementById('pie-titulo').textContent = `${M.titulo} · ${M.contacto}`;
    document.getElementById('pie-aviso').textContent = M.aviso;
  }

  function pintarNav() {
    const nav = document.getElementById('nav');
    if (!API.configurado) { nav.innerHTML = ''; return; }
    if (!estado.sesion) {
      nav.innerHTML = `<a href="#/rutas">Rutas</a><a href="#/ingresar">Ingresar</a><a class="nav-cta" href="#/registro">Crear cuenta</a>`;
      return;
    }
    nav.innerHTML = `
      <a href="#/mis-cursos">Mis cursos</a>
      <a href="#/rutas">Rutas</a>
      <a href="#/certificados">Logros</a>
      ${estado.perfil?.es_admin ? '<a href="#/admin" class="nav-panel">Panel <span class="nav-contador" id="nav-pend" hidden></span></a>' : ''}
      <a href="#/perfil">Mi perfil</a>
      <button class="nav-salir" type="button" id="btn-salir">Salir</button>`;
    document.getElementById('btn-salir').onclick = async () => { await API.salir(); ir('#/'); };
    if (estado.perfil?.es_admin) actualizarContador();
  }

  async function actualizarContador() {
    try {
      const p = await API.adminPendientes();
      const n = p ? p.cuentas + p.inscripciones + (p.consultas || 0) : 0;
      const el = document.getElementById('nav-pend');
      if (!el) return;
      el.textContent = n; el.hidden = !n;
      el.setAttribute('aria-label', `${n} pendientes (solicitudes y consultas)`);
    } catch (_) { /* sin contador */ }
  }

  function requiereSesion() {
    if (estado.sesion) return true;
    sessionStorage.setItem('volverA', location.hash);
    ir('#/ingresar');
    return false;
  }

  // =================================================================
  //  PANTALLAS
  // =================================================================

  function vistaSinConfigurar() {
    pintar(`<div class="envoltura angosta"><div class="panel">
      <h1 class="titulo-seccion">Falta conectar la base de datos</h1>
      <p>Abrí el archivo <code>config.js</code> y completá <code>SUPABASE_URL</code> y
      <code>SUPABASE_ANON_KEY</code> con los datos de tu proyecto de Supabase
      (Project Settings → API). La guía de instalación explica cada paso.</p>
    </div></div>`);
  }

  // ---------- Inicio ----------
  async function vistaInicio() {
    cargando();
    const uid = estado.sesion?.user?.id;
    const esAdmin = !!estado.perfil?.es_admin;
    const [cursos, insc, prog, pend, rutas] = await Promise.all([
      API.cursos(),
      uid ? API.misInscripciones() : Promise.resolve([]),
      uid && !esAdmin ? API.progreso(uid).catch(() => []) : Promise.resolve([]),
      esAdmin ? API.adminPendientes().catch(() => null) : Promise.resolve(null),
      API.rutas().catch(() => []),
    ]);
    const [recs, constancia] = await Promise.all([
      recordatorios(cursos, insc).catch(() => []),
      uid && !esAdmin && insc.length ? API.miConstancia().catch(() => null) : Promise.resolve(null),
    ]);
    if (esAdmin && pend) {
      const dl = pend.ultimo_latido ? haceDias(pend.ultimo_latido) : null;
      if (dl == null || dl > 4) recs.push({ tipo: 'alerta', texto: dl == null ? 'La señal automática que mantiene activa la base todavía no llegó' : `La señal automática no llega hace ${dl} días`, href: '#/admin/copia', boton: 'Revisar' });
      if (!pend.ultima_copia || haceDias(pend.ultima_copia) > 30) recs.push({ tipo: 'alerta', texto: pend.ultima_copia ? 'Hace más de un mes que no descargás la copia de seguridad' : 'Todavía no descargaste ninguna copia de seguridad', href: '#/admin/copia', boton: 'Descargar copia' });
      if (pend.videos_problema) recs.push({ tipo: 'alerta', texto: `${pend.videos_problema} video${pend.videos_problema === 1 ? ' dejó' : 's dejaron'} de funcionar en los cursos`, href: '#/admin/copia', boton: 'Ver cuáles' });
      const dv = pend.ultimo_control_videos ? haceDias(pend.ultimo_control_videos) : null;
      if (dv == null || dv > 40) recs.push({ tipo: 'alerta', texto: dv == null ? 'El control mensual de videos todavía no corrió' : `El control de videos no corre hace ${dv} días`, href: '#/admin/copia', boton: 'Revisar' });
      const rev = await API.adminPreguntasARevisar().catch(() => []);
      const nrev = rev.reduce((t, x) => t + x.revisar, 0);
      if (nrev) recs.push({ tipo: 'proyecto', texto: `${nrev} pregunta${nrev === 1 ? '' : 's'} de examen para revisar en ${rev.filter((x) => x.revisar).length} curso${rev.filter((x) => x.revisar).length === 1 ? '' : 's'}`, href: '#/admin/copia', boton: 'Ver' });
      if (pend.entregas) recs.push({ tipo: 'proyecto', texto: `${pend.entregas} proyecto${pend.entregas === 1 ? '' : 's'} para corregir`, href: '#/admin/entregas', boton: 'Corregir' });
    }
    const porCurso = Object.fromEntries(insc.map((i) => [i.curso_id, i]));
    const AREAS = listaAreas();
    const posArea = (a) => (AREAS.indexOf(a) + 1) || 999;
    cursos.sort((a, b) => posArea(a.area) - posArea(b.area) || (a.orden_catalogo ?? 999) - (b.orden_catalogo ?? 999));
    const grupos = [];
    cursos.forEach((c) => {
      const a = c.area || 'Otros cursos';
      let g = grupos.find((x) => x.area === a);
      if (!g) grupos.push(g = { area: a, cursos: [] });
      g.cursos.push(c);
    });
    const filaCurso = (c) => `
          <article class="curso-fila" data-buscar="${esc(normalizar([c.titulo, c.subtitulo, c.area, c.nivel, textoPlano(c.descripcion), ...(c.modulos || []).map((m) => m.titulo + ' ' + (m.resumen || ''))].join(' ')))}">
            <div>
              <h3><a href="#/curso/${esc(c.slug)}">${esc(c.titulo)}</a></h3>
              <p>${esc(c.subtitulo)}</p>
              <p class="curso-meta">${esc(c.nivel || '')}${c.nivel ? ' · ' : ''}${c.modulos.length} módulos, ${c.carga_horaria} h, acceso por ${c.duracion_dias} días</p>
            </div>
            ${estadoChip(porCurso[c.id])}
          </article>`;

    // ¿El alumno tiene cursos en marcha? Se calcula su avance en cada uno.
    const vistos = new Map(prog.map((p) => [p.material_id, p.completado_en]));
    const enMarcha = [];
    if (uid && !esAdmin) {
      const activos = cursos.filter((c) => vigente(porCurso[c.id]));
      const mats = await Promise.all(activos.map((c) => API.materiales(c.id).catch(() => [])));
      activos.forEach((c, k) => {
        const lista = mats[k].filter((m) => m.tipo !== 'video').sort((x, y) => x.modulos.orden - y.modulos.orden || x.orden - y.orden);
        const hechos = lista.filter((m) => vistos.has(m.id));
        const ultimo = hechos.reduce((t, m) => (vistos.get(m.id) > t ? vistos.get(m.id) : t), '');
        const completos = new Set(c.modulos.filter((mo) => {
          const delMod = lista.filter((m) => m.modulos.id === mo.id);
          return delMod.length && delMod.every((m) => vistos.has(m.id));
        }).map((mo) => mo.id));
        enMarcha.push({ c, i: porCurso[c.id], total: lista.length, hechos: hechos.length,
          siguiente: lista.find((m) => !vistos.has(m.id)), ultimo, completos });
      });
      // primero el que tocó más recientemente; si no empezó ninguno, el que vence antes
      enMarcha.sort((x, y) => (y.ultimo || '').localeCompare(x.ultimo || '') || new Date(x.i.vence_en) - new Date(y.i.vence_en));
    }

    const pct = (e) => (e.total ? Math.round((e.hechos / e.total) * 100) : 0);
    let portada;
    if (enMarcha.length) {
      const e = enMarcha[0];
      const listo = e.total && !e.siguiente;
      const destino = listo ? `#/examen/${esc(e.c.slug)}` : `#/aula/${esc(e.c.slug)}${e.siguiente ? '/' + e.siguiente.id : ''}`;
      portada = `
      <section class="portada">
        <div class="portada-interior">
          <div class="portada-texto">
            <p class="portada-lema">${e.hechos ? 'Continuá donde quedaste' : 'Tu curso te espera'}</p>
            <h1 class="portada-titulo portada-titulo-curso">${esc(e.c.titulo)}</h1>
            <div class="avance" role="img" aria-label="Avance ${pct(e)} %">
              <div class="avance-barra"><span style="width:${pct(e)}%"></span></div>
              <span class="avance-texto">${pct(e)} % · ${e.hechos} de ${e.total} materiales</span>
            </div>
            <dl class="datos-curso">
              <div><dt>${listo ? 'Material' : 'Sigue'}</dt><dd>${listo ? 'Completo' : esc(e.siguiente ? e.siguiente.titulo : 'Primer material')}</dd></div>
              <div><dt>Acceso</dt><dd>${diasRestantes(e.i.vence_en)} días</dd></div>
            </dl>
            <div class="acciones">
              <a class="boton boton-senal" href="${destino}">${listo ? 'Ir al examen final' : e.hechos ? 'Continuar' : 'Empezar el curso'}</a>
              <a class="boton boton-claro" href="#/mis-cursos">Mis cursos</a>
            </div>
            ${enMarcha.length > 1 ? `<div class="otros-en-marcha"><p>También estás cursando:</p>
              ${enMarcha.slice(1, 4).map((o) => `<a href="#/aula/${esc(o.c.slug)}">${esc(o.c.titulo)} <span>${pct(o)} %</span></a>`).join('')}</div>` : ''}
          </div>
          <div class="portada-ruta" aria-label="Programa del curso">
            ${ruta(e.c.modulos, { compacta: true, completos: e.completos, actual: e.siguiente?.modulos.id }).replace('class="ruta ', 'class="ruta con-avance ')}
          </div>
        </div>
      </section>`;
    } else {
      const horas = cursos.reduce((t, c) => t + (+c.carga_horaria || 0), 0);
      const sugeridos = (C.EMPEZAR || []).map((x) => ({ ...x, c: cursos.find((c) => c.slug === x.curso) })).filter((x) => x.c);
      portada = `
      <section class="portada">
        <div class="portada-interior">
          <div class="portada-texto">
            <p class="portada-lema">${esc(M.lema)}</p>
            <h1 class="portada-titulo">${esc(M.nombre)}</h1>
            <p class="portada-sub">${cursos.length} cursos prácticos y gratuitos para trabajar mejor en la unidad.</p>
            <dl class="datos-curso">
              <div><dt>Cursos</dt><dd>${cursos.length}</dd></div>
              <div><dt>Áreas</dt><dd>${grupos.length}</dd></div>
              <div><dt>Horas de formación</dt><dd>${horas}</dd></div>
              <div><dt>Costo</dt><dd>Sin costo</dd></div>
            </dl>
            <div class="acciones">
              <button type="button" class="boton boton-senal" id="ir-catalogo">Ver los cursos</button>
              ${!estado.sesion ? '<a class="boton boton-claro" href="#/registro">Crear mi cuenta</a>' : ''}
            </div>
          </div>
          ${sugeridos.length ? `<div class="portada-ruta empezar" aria-label="Por dónde empezar">
            <h2 class="empezar-titulo">¿Por dónde empezar?</h2>
            <ol class="empezar-lista">${sugeridos.map((x) => `
              <li><span class="empezar-si">${esc(x.si)}</span>
                <a href="#/curso/${esc(x.c.slug)}">${esc(x.c.titulo)}</a></li>`).join('')}
            </ol>
          </div>` : ''}
        </div>
      </section>`;
    }

    const nPend = pend ? (pend.cuentas || 0) + (pend.inscripciones || 0) : 0;
    const nCons = pend ? pend.consultas || 0 : 0;
    const avisoAdmin = esAdmin ? `
      <div class="envoltura"><div class="aviso-admin ${nPend || nCons ? 'hay' : ''}">
        ${nPend ? `<strong>${nPend} solicitud${nPend === 1 ? '' : 'es'} pendiente${nPend === 1 ? '' : 's'}</strong>
          (${pend.cuentas || 0} de cuenta y ${pend.inscripciones || 0} de inscripción).`
        : 'No hay solicitudes pendientes.'}
        ${nCons ? ` <strong>${nCons} consulta${nCons === 1 ? '' : 's'} sin responder.</strong>` : ''}
        <a class="boton boton-chico" href="${nPend || !nCons ? '#/admin' : '#/admin/consultas'}">Ir al Panel</a>
      </div></div>` : '';
    const dest = C.DESTACADO && cursos.find((c) => c.slug === C.DESTACADO);
    const franja = dest ? `
      <div class="envoltura"><div class="destacado-franja">
        <span class="destacado-etiqueta">Curso destacado</span>
        <div><a href="#/curso/${esc(dest.slug)}">${esc(dest.titulo)}</a><p>${esc(dest.subtitulo || '')}</p></div>
        ${botonCurso(dest, porCurso[dest.id])}
      </div></div>` : '';

    pintar(`${avisoCuenta()}${portada}${bloqueRecordatorios(recs)}${bloqueConstancia(constancia)}${avisoAdmin}${franja}

      <section class="envoltura bloque" id="catalogo">
        <h2 class="titulo-seccion">Cursos disponibles</h2>
        ${cursos.length ? `
        <div class="catalogo-filtros">
          <div class="catalogo-areas" role="group" aria-label="Filtrar por área">
            <button type="button" class="filtro-area activo" data-area="">Todos <span>${cursos.length}</span></button>
            ${grupos.length > 1 ? grupos.map((g) => `<button type="button" class="filtro-area" data-area="${esc(g.area)}">${esc(g.area)} <span>${g.cursos.length}</span></button>`).join('') : ''}
          </div>
          <input type="search" class="catalogo-buscar" placeholder="Buscar por tema: tabla dinámica, phishing, oratoria…" aria-label="Buscar un curso por tema">
        </div>
        ${grupos.map((g) => `
        <div class="catalogo-grupo" data-area="${esc(g.area)}">
          ${grupos.length > 1 ? `<h3 class="area-titulo">${esc(g.area)}</h3>` : ''}
          <div class="lista-cursos">${g.cursos.map(filaCurso).join('')}</div>
        </div>`).join('')}
        <p class="catalogo-vacio" hidden>No hay cursos que coincidan con la búsqueda.</p>`
        : '<p>Todavía no hay cursos publicados.</p>'}
      </section>

      ${bloqueRutasInicio(rutas, cursos)}

      <section class="envoltura bloque responsable">
        <div class="responsable-sello"><svg class="logo-g" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><path d="M98 36 L76 14 H44 L18 40 V80 L44 106 H76 L100 82 V64 H68" fill="none" stroke="currentColor" stroke-width="13" stroke-linejoin="miter" stroke-linecap="square"/><polygon points="56,45 71,60 56,75 41,60" fill="#F5C400"/></svg></div>
        <div>
          <h2 class="titulo-seccion">Quién dicta los cursos</h2>
          <p class="responsable-nombre">${esc(M.responsable)}</p>
          <p class="responsable-titulo">${esc(M.titulo)}</p>
          <p>${esc(M.presentacion)}</p>
        </div>
      </section>`);
    activarCatalogo();
    activarConstancia();
    document.getElementById('ir-catalogo')?.addEventListener('click', () =>
      document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' }));
  }

  function activarCatalogo() {
    const botones = [...document.querySelectorAll('.filtro-area')];
    const buscador = document.querySelector('.catalogo-buscar');
    if (!buscador) return;
    let area = '';
    const filtrar = () => {
      const q = normalizar(buscador.value.trim());
      let visibles = 0;
      document.querySelectorAll('.catalogo-grupo').forEach((g) => {
        let enGrupo = 0;
        g.querySelectorAll('.curso-fila').forEach((f) => {
          const ok = (!area || g.dataset.area === area) && (!q || f.dataset.buscar.includes(q));
          f.hidden = !ok;
          if (ok) enGrupo++;
        });
        g.hidden = enGrupo === 0;
        visibles += enGrupo;
      });
      document.querySelector('.catalogo-vacio').hidden = visibles > 0;
    };
    botones.forEach((b) => b.addEventListener('click', () => {
      area = b.dataset.area;
      botones.forEach((x) => x.classList.toggle('activo', x === b));
      filtrar();
    }));
    buscador.addEventListener('input', filtrar);
  }

  function estadoChip(i) {
    if (!i) return '';
    if (estadoInsc(i) === 'pendiente') return '<span class="chip chip-pendiente">Solicitud pendiente</span>';
    if (estadoInsc(i) === 'rechazada') return '<span class="chip chip-vencido">Solicitud no aprobada</span>';
    if (vigente(i)) return `<span class="chip chip-ok">Inscripto, ${diasRestantes(i.vence_en)} días de acceso</span>`;
    return '<span class="chip chip-vencido">Acceso vencido</span>';
  }

  function botonCurso(c, i) {
    if (estado.perfil?.es_admin) return `<a class="boton" href="#/aula/${esc(c.slug)}">Revisar el curso</a>`;
    if (vigente(i)) return `<a class="boton boton-senal" href="#/aula/${esc(c.slug)}">Continuar el curso</a>`;
    if (i) return `<a class="boton" href="#/curso/${esc(c.slug)}">Ver estado de mi solicitud</a>`;
    return `<a class="boton boton-senal" href="#/curso/${esc(c.slug)}?inscribir">Solicitar inscripción</a>`;
  }

  // ---------- Detalle del curso ----------
  async function vistaCurso(slug, autoInscribir) {
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const enRutas = (await API.rutas().catch(() => [])).filter((r) => (r.ruta_cursos || []).some((rc) => rc.curso_id === c.id));
    let insc = null;
    if (estado.sesion) insc = (await API.misInscripciones()).find((i) => i.curso_id === c.id) || null;

    let accion;
    if (estado.perfil?.es_admin) {
      accion = `<a class="boton boton-senal" href="#/aula/${esc(c.slug)}">Revisar el aula</a>
        ${c.examen_preguntas ? `<a class="boton" href="#/admin/preguntas/${esc(c.slug)}">Ver las preguntas del examen</a>` : ''}
        <p class="nota">Como responsable podés recorrer todo el material sin inscribirte. Lo que marques como visto
        queda a tu nombre y no se cuenta en el seguimiento de alumnos.</p>`;
    } else if (vigente(insc)) {
      accion = `<a class="boton boton-senal" href="#/aula/${esc(c.slug)}">Entrar al aula</a>
        <p class="nota">Tu acceso vence el <strong>${fecha(insc.vence_en)}</strong>.</p>`;
    } else if (insc && estadoInsc(insc) === 'pendiente') {
      accion = `<p class="chip chip-pendiente">Solicitud pendiente</p>
        <p class="nota">Pediste la inscripción el ${fecha(insc.inscripto_en)}. El responsable la revisa y, cuando la apruebe,
        vas a tener <strong>${c.duracion_dias} días</strong> de acceso desde ese momento. Volvé a entrar en unos días.</p>`;
    } else if (insc && estadoInsc(insc) === 'rechazada') {
      accion = `<p class="nota nota-alerta">Tu solicitud de inscripción no fue aprobada.</p>
        <button class="boton" type="button" id="btn-inscribir">Volver a solicitarla</button>
        <p class="nota">Si tenés dudas escribí a <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>.</p>`;
    } else if (cuentaPendiente()) {
      accion = `<p class="nota">${estado.perfil.estado === 'rechazada' ? 'Tu cuenta no fue habilitada para los cursos.'
        : 'Vas a poder pedir la inscripción cuando el responsable apruebe tu cuenta.'}</p>`;
    } else if (insc) {
      accion = `<p class="nota nota-alerta">Tu acceso ${insc.revocada ? 'fue suspendido' : `venció el ${fecha(insc.vence_en)}`}.
        Para solicitar una extensión escribí a <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>.</p>`;
    } else {
      accion = `<button class="boton boton-senal" type="button" id="btn-inscribir">Solicitar inscripción</button>
        <p class="nota">El responsable aprueba cada inscripción. Desde que la aprueba tenés <strong>${c.duracion_dias} días</strong> de acceso al material.</p>`;
    }

    pintar(`${avisoCuenta()}
      <div class="envoltura bloque detalle">
        <div class="detalle-principal">
          <p class="volver"><a href="#/">Cursos</a></p>
          <h1 class="titulo-grande">${esc(c.titulo)}</h1>
          <p class="bajada">${esc(c.subtitulo)}</p>
          <div class="texto">${md(c.descripcion)}</div>
          <h2 class="titulo-seccion">Programa</h2>
          ${ruta(c.modulos)}
          ${bloqueExamenInfo(c)}
        </div>
        <aside class="detalle-lateral">
          <div class="panel panel-pegado">
            <dl class="datos-curso datos-lateral">
              <div><dt>Nivel</dt><dd>${esc(c.nivel)}</dd></div>
              <div><dt>Carga horaria</dt><dd>${c.carga_horaria} h</dd></div>
              <div><dt>Módulos</dt><dd>${c.modulos.length}</dd></div>
              <div><dt>Acceso</dt><dd>${c.duracion_dias} días</dd></div>
            </dl>
            <div class="lateral-accion">${accion}</div>
            ${enRutas.length ? `<p class="lateral-rutas">Forma parte de la ruta ${enRutas.map((r) => `<a href="#/rutas">${esc(r.titulo)}</a>`).join(' y de ')}.</p>` : ''}
            <p class="lateral-firma">Responsable: ${esc(M.responsable)}</p>
          </div>
        </aside>
      </div>`);

    const btn = document.getElementById('btn-inscribir');
    if (btn) {
      const inscribir = async () => {
        if (!requiereSesion()) return;
        const texto = btn.textContent;
        btn.disabled = true; btn.textContent = 'Enviando…';
        try {
          const r = await API.inscribirse(c.id);
          if (estadoInsc(r) === 'aprobada') { avisar('Listo, ya estás inscripto.'); return ir('#/aula/' + c.slug); }
          avisar('Solicitud enviada. Te habilitamos cuando el responsable la apruebe.');
          vistaCurso(slug, false);
        } catch (e) { avisar(e.message, 'error'); btn.disabled = false; btn.textContent = texto; }
      };
      btn.onclick = inscribir;
      if (autoInscribir && estado.sesion && !cuentaPendiente()) inscribir();
    }
  }

  function bloqueExamenInfo(c) {
    if (!c.examen_preguntas) return '';
    return `<section class="examen-info">
      <h2 class="titulo-seccion">Examen final y certificado</h2>
      <p>Al terminar el material rendís un examen online. Si lo aprobás, obtenés un
      <strong>certificado de aprobación</strong> en PDF con código de verificación.</p>
      <ul class="lista-datos">
        <li><strong>${c.examen_preguntas} preguntas</strong> elegidas al azar, de opción múltiple</li>
        <li><strong>${c.examen_minutos} minutos</strong> para responder</li>
        <li>Se aprueba con <strong>${c.examen_nota_minima} %</strong> o más</li>
        <li><strong>${c.examen_intentos} intentos</strong> como máximo</li>
        ${c.examen_requiere_material ? '<li>Para rendir, tenés que haber marcado como visto todo el material</li>' : ''}
        ${c.requiere_proyecto ? '<li>Además, el certificado se emite cuando el responsable revisa tu <strong>proyecto final</strong></li>' : ''}
      </ul>
    </section>`;
  }

  // Estado del examen en una frase corta (para el índice del aula)
  function resumenExamen(ex) {
    if (!ex) return { clase: '', texto: 'Disponible al completar el material' };
    if (ex.certificado) return ex.certificado.estado === 'pendiente'
      ? { clase: 'wp-hecho', texto: 'Aprobado. Certificado en revisión' }
      : { clase: 'wp-hecho', texto: 'Aprobado. Certificado disponible' };
    if (ex.intento_en_curso) return { clase: 'wp-actual', texto: 'Examen en curso' };
    if (ex.habilitado) return { clase: 'wp-actual', texto: 'Disponible para rendir' };
    return { clase: '', texto: `Material visto: ${ex.material_vistos} de ${ex.material_total}` };
  }

  // ---------- Aula ----------
  async function vistaAula(slug, materialId) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const [insc, mats, prog, ex, notas] = await Promise.all([
      API.misInscripciones().then((l) => l.find((i) => i.curso_id === c.id)),
      API.materiales(c.id),
      API.progreso(estado.sesion.user.id),
      API.estadoExamen(c.id).catch(() => null),
      API.misNotas().catch(() => []),
    ]);
    const conNota = new Set(notas.map((n) => n.material_id));
    if (!estado.perfil?.es_admin && !vigente(insc)) return ir('#/curso/' + slug);

    // ordenar material por módulo y orden
    mats.sort((a, b) => a.modulos.orden - b.modulos.orden || a.orden - b.orden);
    const vistos = new Set(prog.map((p) => p.material_id));
    const actual = mats.find((m) => m.id === materialId) || mats.find((m) => m.tipo !== 'video' && !vistos.has(m.id)) || mats[0];
    if (!actual) {
      return pintar(`<div class="envoltura angosta"><div class="panel"><h1 class="titulo-seccion">${esc(c.titulo)}</h1>
        <p>El material de este curso se está preparando. Volvé pronto.</p></div></div>`);
    }
    const idx = mats.indexOf(actual);
    const ant = mats[idx - 1], sig = mats[idx + 1];
    const oblig = mats.filter((m) => m.tipo !== 'video'); // los videos son complementarios
    const pct = Math.round((oblig.filter((m) => vistos.has(m.id)).length / (oblig.length || 1)) * 100);
    const modsCompletos = new Set(c.modulos
      .filter((mo) => { const de = oblig.filter((m) => m.modulo_id === mo.id); return de.length && de.every((m) => vistos.has(m.id)); })
      .map((mo) => mo.id));

    const modoResp = !!estado.perfil?.es_admin && !vigente(insc);
    pintar(`
      ${modoResp ? `<div class="aviso-responsable">Modo responsable: estás revisando el curso sin inscripción.
        <a href="#/admin/preguntas/${esc(slug)}">Ver las preguntas del examen</a></div>` : ''}
      <div class="aula">
        <aside class="aula-indice" aria-label="Contenido del curso">
          <p class="volver"><a href="#/curso/${esc(slug)}">${esc(c.titulo)}</a></p>
          <div class="progreso" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance del curso">
            <div class="progreso-barra" style="width:${pct}%"></div>
          </div>
          <p class="progreso-texto">${pct}% completado${insc ? `, acceso hasta el ${fecha(insc.vence_en)}` : ''}</p>
          <div class="aula-busqueda">
            <input type="search" id="aula-buscar" placeholder="Buscar en este curso…" aria-label="Buscar en el material de este curso" autocomplete="off">
            <ul class="aula-resultados" id="aula-resultados" hidden></ul>
          </div>
          <p class="aula-extras"><a href="#/consultas/${esc(slug)}">Consultas del curso</a>
            ${c.requiere_proyecto && !modoResp ? `<a href="#/proyecto/${esc(slug)}">Proyecto final</a>` : ''}
            ${conNota.size && !modoResp ? `<a href="#/notas/${esc(slug)}">Mis notas (${conNota.size})</a>` : ''}
            <button type="button" class="enlace-boton" id="btn-offline">Guardar para usar sin conexión</button></p>
          <ol class="ruta ruta-aula">
            ${c.modulos.map((mo) => `
              <li class="wp ${modsCompletos.has(mo.id) ? 'wp-hecho' : ''} ${actual.modulo_id === mo.id ? 'wp-actual' : ''}">
                <span class="wp-marca" aria-hidden="true"></span>
                <span class="wp-num">Módulo ${mo.orden}</span>
                <span class="wp-titulo">${esc(mo.titulo)}</span>
                <ul class="aula-materiales">
                  ${mats.filter((m) => m.modulo_id === mo.id).map((m) => `
                    <li><a href="#/aula/${esc(slug)}/${m.id}" class="${m.id === actual.id ? 'activo' : ''}" ${m.id === actual.id ? 'aria-current="page"' : ''}>
                      <span class="tilde ${vistos.has(m.id) ? 'tilde-si' : ''}" aria-label="${vistos.has(m.id) ? 'Visto' : 'Pendiente'}"></span>
                      ${esc(m.titulo)}${conNota.has(m.id) ? ' <span class="marca-nota" title="Tiene nota">✎</span>' : ''}</a></li>`).join('')}
                </ul>
              </li>`).join('')}
            ${c.examen_preguntas ? (() => { const r = resumenExamen(ex); return `
              <li class="wp wp-examen ${r.clase}">
                <span class="wp-marca" aria-hidden="true"></span>
                <span class="wp-num">Final</span>
                <a class="wp-titulo" href="${modoResp ? '#/admin/preguntas/' : '#/examen/'}${esc(slug)}">${modoResp ? 'Preguntas del examen' : 'Examen y certificado'}</a>
                <span class="wp-resumen">${esc(r.texto)}</span>
              </li>`; })() : ''}
          </ol>
        </aside>

        <article class="aula-contenido">
          <p class="aula-ubicacion">Módulo ${actual.modulos.orden}: ${esc(actual.modulos.titulo)}</p>
          <h1 class="titulo-grande">${esc(actual.titulo)}</h1>
          <p class="aula-minutos">${actual.tipo === 'video' && !actual.minutos ? 'Video complementario: se mira en YouTube' : `${actual.minutos} minutos aprox.`}</p>
          ${actual.tipo === 'lectura' || (actual.contenido && actual.tipo !== 'enlace') ? `<div class="lector" role="group" aria-label="Escuchar el material">
            <button type="button" class="boton-chico" id="btn-escuchar" aria-pressed="false">Escuchar</button>
            <button type="button" class="boton-chico" id="btn-detener" hidden>Detener</button>
            <label>Velocidad <select id="sel-velocidad"><option value="0.8">Lenta</option><option value="1">Normal</option><option value="1.2">Rápida</option><option value="1.5">Muy rápida</option></select></label>
          </div>` : ''}
          <div id="material">${renderMaterial(actual)}</div>
          ${modoResp ? '' : bloqueNota(notas.find((n) => n.material_id === actual.id))}
          <div class="aula-pie">
            <label class="check-visto">
              <input type="checkbox" id="chk-visto" ${vistos.has(actual.id) ? 'checked' : ''}>
              Marcar como visto
            </label>
            <a class="aula-consultar" href="#/consultas/${esc(slug)}?material=${actual.id}">¿Una duda sobre este material? Consultá</a>
            <div class="aula-nav">
              ${ant ? `<a class="boton boton-claro" href="#/aula/${esc(slug)}/${ant.id}">Anterior</a>` : ''}
              ${sig ? `<a class="boton boton-senal" href="#/aula/${esc(slug)}/${sig.id}" id="btn-sig">Siguiente</a>`
                : c.examen_preguntas ? `<a class="boton boton-senal" href="${modoResp ? '#/admin/preguntas/' : '#/examen/'}${esc(slug)}" id="btn-sig">${modoResp ? 'Ver las preguntas del examen' : 'Ir al examen final'}</a>` : ''}
            </div>
          </div>
        </article>
      </div>`);

    document.getElementById('chk-visto').onchange = async (ev) => {
      try {
        await API.marcar(estado.sesion.user.id, actual.id, ev.target.checked);
        vistaAula(slug, actual.id);
      } catch (e) { avisar(e.message, 'error'); ev.target.checked = !ev.target.checked; }
    };
    // al pasar al siguiente, el material actual queda marcado como visto
    const btnSig = document.getElementById('btn-sig');
    if (btnSig && !vistos.has(actual.id)) {
      btnSig.addEventListener('click', async (ev) => {
        ev.preventDefault();
        await API.marcar(estado.sesion.user.id, actual.id, true).catch(() => {});
        ir(btnSig.getAttribute('href'));
      });
    }
    const btnArchivo = document.getElementById('btn-archivo');
    if (btnArchivo) btnArchivo.onclick = () => abrirArchivo(actual.ruta_archivo);
    activarBuscadorAula(slug, mats);
    activarLector();
    if (!modoResp) activarNota(actual.id);
    document.getElementById('btn-offline').onclick = async (ev) => {
      try { await API.guardarParaSinConexion(slug); avisar('Listo: este curso quedó guardado en este dispositivo. Los videos y archivos necesitan internet.'); ev.target.textContent = 'Guardado en este dispositivo'; }
      catch (e) { avisar(e.message, 'error'); }
    };
  }

  function renderMaterial(m) {
    if (m.tipo === 'lectura') return `<div class="texto lectura">${md(m.contenido)}</div>`;
    if (m.tipo === 'enlace') {
      return `<div class="recurso"><p>Este material está en un sitio externo.</p>
        <a class="boton" href="${esc(m.url)}" target="_blank" rel="noopener">Abrir el sitio en otra pestaña</a></div>`;
    }
    if (m.tipo === 'video') {
      const yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/.exec(m.url || '');
      const guia = m.contenido ? `<div class="texto lectura video-guia">${md(m.contenido)}</div>` : '';
      const abrir = `<p class="video-abrir">¿No se ve el video? <a href="${esc(m.url)}" target="_blank" rel="noopener">Abrilo directamente en YouTube</a>.</p>`;
      if (yt) {
        return `${guia}<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="${esc(m.titulo)}"
          allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"
          referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${abrir}`;
      }
      return `${guia}<div class="recurso"><a class="boton" href="${esc(m.url)}" target="_blank" rel="noopener">Ver el video</a></div>`;
    }
    if (m.tipo === 'archivo') {
      const t = tipoArchivo(m.ruta_archivo);
      return `<div class="recurso">
        ${m.contenido ? `<div class="texto">${md(m.contenido)}</div>` : ''}
        <p class="recurso-archivo"><span class="recurso-ext">${esc(t.ext)}</span> <strong>${esc((m.ruta_archivo || '').split('/').pop())}</strong></p>
        <button class="boton boton-senal" type="button" id="btn-archivo">${t.accion}</button>
        <p class="nota">${t.descarga ? 'Guardalo en tu carpeta del curso. ' : ''}El enlace es personal y vence a los 5 minutos.</p>
      </div>`;
    }
    return '';
  }

  // PDF se abre en otra pestaña; planillas y demás archivos se descargan
  function tipoArchivo(ruta) {
    const ext = ((ruta || '').split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') return { ext: 'PDF', accion: 'Abrir el PDF', descarga: false };
    if (['xlsx', 'xls', 'csv'].includes(ext)) return { ext: ext.toUpperCase(), accion: 'Descargar la planilla', descarga: true };
    if (ext === 'pbix') return { ext: 'PBIX', accion: 'Descargar el archivo de Power BI', descarga: true };
    return { ext: ext.toUpperCase() || 'ARCHIVO', accion: 'Descargar el archivo', descarga: true };
  }

  async function abrirArchivo(ruta) {
    if (tipoArchivo(ruta).descarga) {
      try { location.href = await API.urlArchivo(ruta, true); }
      catch (e) { avisar(e.message, 'error'); }
      return;
    }
    const ventana = window.open('', '_blank');   // se abre antes para que el navegador no la bloquee
    try {
      const url = await API.urlArchivo(ruta);
      if (ventana) ventana.location = url; else location.href = url;
    } catch (e) { if (ventana) ventana.close(); avisar(e.message, 'error'); }
  }

  // =================================================================
  //  EXAMEN FINAL
  // =================================================================
  let reloj = null;                       // temporizador del examen en curso
  const detenerReloj = () => { clearInterval(reloj); reloj = null; };
  const claveRespuestas = (id) => 'examen:' + id;
  const leerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } };
  const borrarLocal = (k) => { try { localStorage.removeItem(k); } catch (_) { /* sin almacenamiento */ } };

  async function vistaExamen(slug) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const ex = await API.estadoExamen(c.id);
    const volverAula = `<p class="volver"><a href="#/aula/${esc(slug)}">${esc(c.titulo)}</a></p>`;

    // Ya aprobado
    if (ex.certificado) {
      return pintar(`<div class="envoltura angosta bloque">${volverAula}
        <div class="panel resultado resultado-ok">
          <h1 class="titulo-grande">Examen aprobado</h1>
          <p>Tu mejor nota: <strong>${formatoNota(ex.mejor_nota)} %</strong>.</p>
          ${ex.certificado.estado === 'pendiente' ? textoPendiente(c) :
            `<p>Tu certificado está listo.</p>
             <div class="acciones"><a class="boton boton-senal" href="#/certificados">Ver mis certificados</a></div>`}
        </div>
        ${await (async () => { const e = (await API.misEncuestas().catch(() => [])).find((x) => x.curso_id === c.id); return e ? '' : formEncuesta(c, null); })()}
        </div>`);
      activarEncuesta(c);
      return;
    }

    const filas = [
      [`Material visto: ${ex.material_vistos} de ${ex.material_total}`, ex.material_vistos >= ex.material_total || !c.examen_requiere_material],
      [`Intentos usados: ${ex.intentos_usados} de ${ex.intentos_max}`, ex.intentos_usados < ex.intentos_max || !!ex.intento_en_curso],
    ];
    const enCurso = !!ex.intento_en_curso;
    pintar(`<div class="envoltura angosta bloque">${volverAula}
      <div class="panel">
        <h1 class="titulo-grande">Examen final</h1>
        <p class="bajada">${esc(c.titulo)}</p>
        <ul class="lista-datos">
          <li><strong>${ex.preguntas} preguntas</strong> de opción múltiple, elegidas al azar</li>
          <li><strong>${ex.minutos} minutos</strong>. El tiempo corre aunque cierres la página</li>
          <li>Se aprueba con <strong>${ex.nota_minima} %</strong> o más</li>
          <li>Cuando se termina el tiempo, el examen se entrega solo con lo que hayas respondido</li>
        </ul>
        <ul class="requisitos">${filas.map(([t, okk]) => `<li class="${okk ? 'req-ok' : 'req-no'}">${esc(t)}</li>`).join('')}</ul>
        ${ex.mejor_nota != null ? `<p class="nota">Tu mejor nota hasta ahora: ${formatoNota(ex.mejor_nota)} %.</p>` : ''}
        ${ex.habilitado || enCurso
          ? `<div class="acciones"><button class="boton boton-senal" type="button" id="btn-empezar">${enCurso ? 'Continuar el examen' : 'Comenzar el examen'}</button></div>
             ${enCurso ? '' : '<p class="nota">Al tocar el botón empieza a correr el tiempo.</p>'}`
          : `<p class="aviso-bloque">${esc(ex.motivo)}</p>
             ${/material/.test(ex.motivo || '') ? `<div class="acciones"><a class="boton" href="#/aula/${esc(slug)}">Volver al material</a></div>` : ''}
             ${/perfil/i.test(ex.motivo || '') ? `<div class="acciones"><a class="boton" href="#/perfil">Completar mi perfil</a></div>` : ''}`}
      </div></div>`);

    const btn = document.getElementById('btn-empezar');
    if (btn) btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Preparando…';
      try { rendirExamen(c, await API.iniciarExamen(c.id)); }
      catch (e) { avisar(e.message, 'error'); btn.disabled = false; btn.textContent = 'Comenzar el examen'; }
    };
  }

  function textoPendiente(c) {
    return `<p>Aprobaste el examen. Para recibir el certificado falta tu <strong>proyecto final</strong>:
      el certificado se emite cuando el responsable lo aprueba.</p>
      <div class="acciones"><a class="boton boton-senal" href="#/proyecto/${esc(c.slug)}">Entregar o ver mi proyecto</a></div>`;
  }

  const formatoNota = (n) => String(Number(n)).replace('.', ',');

  function rendirExamen(c, intento) {
    const clave = claveRespuestas(intento.id);
    const resp = leerLocal(clave) || {};
    const desfase = new Date(intento.ahora).getTime() - Date.now();   // corrige la hora de la PC
    const vence = new Date(intento.vence_en).getTime();
    const total = intento.preguntas.length;

    pintar(`<div class="examen">
      <div class="examen-barra" role="region" aria-label="Estado del examen">
        <div class="examen-barra-interior">
          <span class="examen-curso">${esc(c.titulo)}</span>
          <span class="examen-respondidas" id="ex-respondidas"></span>
          <span class="examen-reloj" id="ex-reloj" aria-live="off"></span>
        </div>
      </div>
      <div class="envoltura angosta bloque">
        <form id="f-examen" class="examen-form">
          ${intento.preguntas.map((p, k) => `
            <fieldset class="pregunta" id="p-${p.id}">
              <legend><span class="pregunta-num">Pregunta ${k + 1} de ${total}</span>${esc(p.enunciado)}</legend>
              ${p.opciones.map((o) => `
                <label class="opcion">
                  <input type="radio" name="${p.id}" value="${o.i}" ${resp[p.id] === o.i ? 'checked' : ''}>
                  <span>${esc(o.texto)}</span>
                </label>`).join('')}
            </fieldset>`).join('')}
          <div class="examen-entrega">
            <p class="form-error" role="alert" id="ex-aviso"></p>
            <button class="boton boton-senal" type="submit" id="btn-entregar">Entregar examen</button>
          </div>
        </form>
      </div>
    </div>`);

    const form = document.getElementById('f-examen');
    const $resp = document.getElementById('ex-respondidas');
    const $reloj = document.getElementById('ex-reloj');
    const $aviso = document.getElementById('ex-aviso');
    const $btn = document.getElementById('btn-entregar');
    let confirmar = false, enviando = false;

    const contar = () => {
      const n = Object.keys(resp).length;
      $resp.textContent = `${n} de ${total} respondidas`;
      return n;
    };
    contar();
    form.addEventListener('change', (ev) => {
      if (ev.target.type !== 'radio') return;
      resp[ev.target.name] = Number(ev.target.value);
      guardarLocal(clave, resp);
      contar();
      confirmar = false; $aviso.textContent = ''; $btn.textContent = 'Entregar examen';
    });

    async function entregar(automatico) {
      if (enviando) return;
      enviando = true; detenerReloj();
      $btn.disabled = true; $btn.textContent = 'Corrigiendo…';
      try {
        const r = await API.entregarExamen(intento.id, resp);
        borrarLocal(clave);
        mostrarResultado(c, r, automatico);
      } catch (e) {
        enviando = false; $btn.disabled = false; $btn.textContent = 'Entregar examen';
        $aviso.textContent = e.message + ' Probá de nuevo.';
      }
    }

    form.onsubmit = (ev) => {
      ev.preventDefault();
      const faltan = total - contar();
      if (faltan > 0 && !confirmar) {
        confirmar = true;
        $aviso.textContent = `Te ${faltan === 1 ? 'falta 1 pregunta' : `faltan ${faltan} preguntas`} por responder. Tocá de nuevo para entregar igual.`;
        $btn.textContent = 'Entregar igual';
        return;
      }
      entregar(false);
    };

    const tic = () => {
      const quedan = Math.max(0, vence - (Date.now() + desfase));
      const m = Math.floor(quedan / 60000), s = Math.floor((quedan % 60000) / 1000);
      $reloj.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      $reloj.classList.toggle('reloj-alerta', quedan < 120000);
      if (quedan === 0) entregar(true);
    };
    detenerReloj();
    tic();
    reloj = setInterval(tic, 1000);
  }

  function mostrarResultado(c, r, automatico) {
    const cert = r.certificado;
    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/aula/${esc(c.slug)}">${esc(c.titulo)}</a></p>
      <div class="panel resultado ${r.aprobado ? 'resultado-ok' : 'resultado-no'}">
        ${automatico ? '<p class="nota">Se terminó el tiempo y el examen se entregó automáticamente.</p>' : ''}
        <p class="resultado-nota"><span>${formatoNota(r.nota)} %</span></p>
        <h1 class="titulo-grande">${r.aprobado ? '¡Aprobaste!' : r.fuera_de_tiempo ? 'Examen fuera de tiempo' : 'No alcanzaste la nota mínima'}</h1>
        <p>Respondiste bien <strong>${r.correctas} de ${r.total}</strong> preguntas. La nota mínima es ${r.nota_minima} %.</p>
        ${r.aprobado
          ? (cert && cert.estado === 'pendiente' ? textoPendiente(c)
            : `<p>Tu certificado ya está disponible. Código <strong>${esc(cert ? cert.codigo : '')}</strong>.</p>
               <div class="acciones"><button class="boton boton-senal" type="button" id="btn-cert">Descargar el certificado (PDF)</button>
               <a class="boton boton-claro" href="#/certificados">Mis certificados</a></div>`)
          : `<p>Repasá el material, en especial las autoevaluaciones de cada módulo, y volvé a intentarlo.</p>
             <div class="acciones"><a class="boton" href="#/examen/${esc(c.slug)}">Ver intentos disponibles</a>
             <a class="boton boton-claro" href="#/aula/${esc(c.slug)}">Volver al material</a></div>`}
      </div>
      ${r.aprobado ? formEncuesta(c, null) : ''}</div>`);
    if (r.aprobado) activarEncuesta(c);
    const b = document.getElementById('btn-cert');
    if (b) b.onclick = async () => {
      const lista = await API.misCertificados();
      const x = lista.find((k) => k.codigo === cert.codigo);
      if (x) descargarCertificado(x, b);
    };
  }

  // =================================================================
  //  CERTIFICADOS
  // =================================================================
  async function descargarCertificado(k, boton) {
    const txt = boton.textContent;
    boton.disabled = true; boton.textContent = 'Generando PDF…';
    try {
      await Certificado.descargar({
        codigo: k.codigo, nombre: k.nombre, curso: k.curso_titulo, carga_horaria: k.carga_horaria,
        nota: k.nota, emitido_en: k.emitido_en, con_proyecto: !!(k.cursos && k.cursos.requiere_proyecto),
        modulos: ((k.cursos && k.cursos.modulos) || []).slice().sort((a, b) => a.orden - b.orden),
      });
    } catch (e) { avisar('No se pudo generar el PDF: ' + e.message, 'error'); }
    finally { boton.disabled = false; boton.textContent = txt; }
  }

  const urlVerificacion = (codigo) => `${location.origin}${location.pathname.replace(/index\.html$/, '')}#/verificar/${codigo}`;

  async function vistaCertificados() {
    if (!requiereSesion()) return;
    cargando();
    const [lista, certsRuta, reps, encs, rutas, cursos, imps] = await Promise.all([
      API.misCertificados(), API.misCertificadosRuta().catch(() => []), API.misRepasos().catch(() => []),
      API.misEncuestas().catch(() => []), API.rutas().catch(() => []), API.cursos().catch(() => []),
      API.misImpactos().catch(() => []),
    ]);
    const impListo = new Set(imps.filter(impactoListo).map((i) => i.curso_id));
    const emitidos = lista.filter((k) => k.estado === 'emitido');
    const rutasEnCurso = armarRutas(rutas, cursos, lista, certsRuta).filter((x) => x.aprobados > 0 && !x.certificado);
    const opinadas = new Set(encs.map((e) => e.curso_id));
    const tarjetaInsignia = (svg, titulo, codigo, sub) => `<figure class="insignia-tarjeta">
        ${svg}<figcaption><strong>${esc(titulo)}</strong><small>${esc(sub)}</small>
        <span class="insignia-acciones"><button type="button" class="enlace-boton" data-copiar="${esc(codigo)}">Copiar enlace</button>
        <button type="button" class="enlace-boton" data-png="${esc(codigo)}">Descargar imagen</button></span></figcaption></figure>`;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Mis logros</h1>
      ${emitidos.length || certsRuta.length ? `
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Insignias</h2>
        <p class="nota">Cada insignia tiene su enlace de verificación: podés compartirla o descargarla como imagen.</p>
        <div class="insignias">
          ${certsRuta.map((k) => tarjetaInsignia(insignia(k.ruta_titulo, { ruta: true }), 'Ruta: ' + k.ruta_titulo, k.codigo, fecha(k.emitido_en))).join('')}
          ${emitidos.map((k) => tarjetaInsignia(insignia(k.curso_titulo, { area: k.cursos?.area }), k.curso_titulo, k.codigo, fecha(k.emitido_en))).join('')}
        </div>
      </section>` : ''}
      ${rutasEnCurso.length ? `<section class="seccion-panel"><h2 class="titulo-seccion">Rutas en marcha</h2>
        <ul class="lista-simple">${rutasEnCurso.map((x) => `<li><a href="#/rutas">${esc(x.r.titulo)}</a>: ${x.aprobados} de ${x.total} cursos aprobados</li>`).join('')}</ul></section>` : ''}
      ${reps.length ? `<section class="seccion-panel"><h2 class="titulo-seccion">Repasos</h2>
        <p class="nota">A la semana y al mes de aprobar, 5 preguntas para no olvidar lo aprendido. No cambian tu nota.</p>
        <div class="tabla-envoltura"><table class="tabla tabla-compacta"><thead><tr><th>Curso</th><th>Repaso</th><th>Estado</th></tr></thead><tbody>
        ${reps.map((r) => `<tr><td>${esc(r.curso)}</td><td>${r.numero === 1 ? 'De la semana' : 'Del mes'}</td>
          <td>${r.hecho_en ? `Hecho: ${r.correctas} de ${r.total}` : repasoListo(r) ? `<a class="boton-chico boton-chico-ok" href="#/repaso/${r.id}">Hacer ahora</a>` : `Desde el ${fecha(r.disponible_en)}`}</td></tr>`).join('')}
        </tbody></table></div></section>` : ''}
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Certificados</h2>
        ${lista.length || certsRuta.length ? `<div class="lista-cursos">
          ${certsRuta.map((k) => `<article class="curso-fila cert-fila">
            <div><h3>Ruta: ${esc(k.ruta_titulo)}</h3>
              <p class="curso-meta">Emitido el ${fecha(k.emitido_en)} · Código <strong>${esc(k.codigo)}</strong> · ${k.carga_horaria} h</p></div>
            <div class="cert-acciones"><button class="boton boton-senal" type="button" data-pdf-ruta="${k.id}">Descargar PDF</button>
              <button class="boton boton-claro" type="button" data-copiar="${esc(k.codigo)}">Copiar enlace de verificación</button>
              ${botonLinkedIn('Ruta de formación: ' + k.ruta_titulo, k.codigo, k.emitido_en)}</div>
          </article>`).join('')}
          ${lista.map((k) => `<article class="curso-fila cert-fila">
            <div>
              <h3>${esc(k.curso_titulo)}</h3>
              <p class="curso-meta">${k.estado === 'pendiente'
                ? 'Examen aprobado. Certificado en revisión del proyecto final'
                : `Emitido el ${fecha(k.emitido_en)} · Código <strong>${esc(k.codigo)}</strong> · ${k.carga_horaria} h`}
                ${!opinadas.has(k.curso_id) && k.cursos?.slug ? ` · <a href="#/opinar/${esc(k.cursos.slug)}">Dar mi opinión</a>` : ''}
                ${impListo.has(k.curso_id) && k.cursos?.slug ? ` · <a href="#/impacto/${esc(k.cursos.slug)}">¿Lo aplicaste?</a>` : ''}</p>
            </div>
            ${k.estado === 'pendiente' ? `<div class="cert-acciones"><span class="chip chip-pendiente">En revisión</span>
              ${k.cursos?.slug ? `<a class="boton boton-claro" href="#/proyecto/${esc(k.cursos.slug)}">Mi proyecto</a>` : ''}</div>` : `
            <div class="cert-acciones">
              <button class="boton boton-senal" type="button" data-pdf="${k.id}">Descargar PDF</button>
              <button class="boton boton-claro" type="button" data-copiar="${esc(k.codigo)}">Copiar enlace de verificación</button>
              ${botonLinkedIn(k.curso_titulo, k.codigo, k.emitido_en)}
            </div>`}
          </article>`).join('')}</div>`
        : `<div class="panel"><p>Todavía no tenés certificados. Se obtienen aprobando el examen final de cada curso.</p>
           <a class="boton boton-senal" href="#/mis-cursos">Ir a mis cursos</a></div>`}
      </section>
    </div>`);
    $main.querySelectorAll('[data-pdf]').forEach((b) => b.onclick = () => descargarCertificado(lista.find((k) => k.id === b.dataset.pdf), b));
    $main.querySelectorAll('[data-pdf-ruta]').forEach((b) => b.onclick = () => descargarCertificadoRuta(certsRuta.find((k) => k.id === b.dataset.pdfRuta), b));
    $main.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = async () => {
      try { await navigator.clipboard.writeText(urlVerificacion(b.dataset.copiar)); avisar('Enlace copiado.'); }
      catch (_) { avisar(urlVerificacion(b.dataset.copiar)); }
    });
    $main.querySelectorAll('[data-png]').forEach((b) => b.onclick = () => {
      const fig = b.closest('.insignia-tarjeta');
      descargarInsignia(fig.querySelector('svg').outerHTML, fig.querySelector('strong').textContent);
    });
    if (lista.some((k) => k.estado === 'emitido') || certsRuta.length) Certificado.preparar().catch(() => {});
  }

  async function vistaVerificar(codigo) {
    const cod = (codigo || '').toUpperCase();
    pintar(`<div class="envoltura angosta bloque">
      <h1 class="titulo-grande">Verificar un certificado</h1>
      <p class="bajada">Ingresá el código que figura en el certificado, por ejemplo <code>AG-2026-7F3A-91BC</code>, o escaneá su código QR.</p>
      <form class="panel formulario verificar-form" id="f">
        <label class="campo"><span>Código del certificado</span>
          <input name="codigo" required autocomplete="off" spellcheck="false" value="${esc(cod)}" placeholder="AG-2026-0000-0000"></label>
        <p class="form-error" role="alert"></p>
        <button class="boton boton-senal" type="submit">Verificar</button>
      </form>
      <div id="resultado-verificacion" aria-live="polite"></div>
    </div>`);
    const f = document.getElementById('f');
    const consultar = async (valor) => {
      const $r = document.getElementById('resultado-verificacion');
      $r.innerHTML = '<p class="cargando">Consultando…</p>';
      const v = await API.verificar(valor.trim());
      if (!v) {
        $r.innerHTML = `<div class="panel verif verif-no"><h2 class="titulo-seccion">No encontramos ese certificado</h2>
          <p>Revisá que el código esté bien escrito. Si el problema sigue, escribí a
          <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>.</p></div>`;
        return;
      }
      const valido = v.estado === 'emitido';
      const esRuta = v.tipo === 'ruta';
      $r.innerHTML = `<div class="panel verif ${valido ? 'verif-ok' : 'verif-no'}">
        ${valido ? `<div class="verif-insignia">${insignia(v.curso, { ruta: esRuta, area: v.area, tam: 96 })}</div>` : ''}
        <p class="verif-estado">${valido ? (esRuta ? 'Certificado de ruta válido' : 'Certificado válido') : 'Certificado anulado'}</p>
        <dl class="verif-datos">
          <div><dt>Otorgado a</dt><dd>${esc(v.nombre)}</dd></div>
          <div><dt>${esRuta ? 'Ruta de formación' : 'Curso'}</dt><dd>${esc(v.curso.replace(/^Ruta: /, ''))}</dd></div>
          ${esRuta && v.cursos ? `<div><dt>Cursos aprobados</dt><dd>${v.cursos.map((x) => esc(x.titulo)).join(' · ')}</dd></div>` : ''}
          <div><dt>Carga horaria</dt><dd>${v.carga_horaria} horas</dd></div>
          <div><dt>Fecha de emisión</dt><dd>${v.emitido_en ? fecha(v.emitido_en) : '—'}</dd></div>
          <div><dt>Código</dt><dd>${esc(v.codigo)}</dd></div>
        </dl>
        <p class="nota">Emitido por ${esc(M.nombre)}. ${esc((C.CERTIFICADO || {}).leyenda || '')}</p>
        ${valido ? '' : '<p class="nota nota-alerta">Este certificado fue anulado por el responsable y no tiene validez.</p>'}
      </div>`;
    };
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      const valor = d.get('codigo').trim().toUpperCase();
      history.replaceState(null, '', '#/verificar/' + encodeURIComponent(valor));
      await consultar(valor);
    }); };
    if (cod) consultar(cod).catch((e) => avisar(e.message, 'error'));
  }

  // ---------- Mis cursos ----------
  async function vistaMisCursos() {
    if (!requiereSesion()) return;
    cargando();
    const insc = await API.misInscripciones();
    const detalle = (i) => estadoInsc(i) === 'pendiente' ? 'Esperando la aprobación del responsable'
      : estadoInsc(i) === 'rechazada' ? 'La solicitud no fue aprobada'
      : vigente(i) ? `Acceso hasta el ${fecha(i.vence_en)}` : 'Acceso vencido';
    const vigentes = insc.filter(vigente);
    pintar(`${avisoCuenta()}<div class="envoltura bloque angosta">
      <h1 class="titulo-grande">Mis cursos</h1>
      ${vigentes.length ? `<div class="panel offline-panel"><p><strong>¿Vas a estar sin internet?</strong> Guardá tus cursos en este dispositivo
        para leer el material sin conexión. Lo que marques como visto se envía solo cuando vuelve la señal.
        Los videos, los archivos y el examen necesitan internet.</p>
        <button class="boton boton-claro" type="button" id="btn-guardar-todo">Guardar mis ${vigentes.length} curso${vigentes.length === 1 ? '' : 's'} en este dispositivo</button></div>` : ''}
      ${insc.length ? `<div class="lista-cursos">${insc.map((i) => `
        <article class="curso-fila">
          <div>
            <h3><a href="#/${vigente(i) ? 'aula' : 'curso'}/${esc(i.cursos.slug)}">${esc(i.cursos.titulo)}</a></h3>
            <p class="curso-meta">Solicitud: ${fecha(i.inscripto_en)}. ${detalle(i)}.</p>
          </div>
          ${vigente(i) ? `<a class="boton boton-senal" href="#/aula/${esc(i.cursos.slug)}">Continuar</a>` : estadoChip(i)}
        </article>`).join('')}</div>`
      : `<div class="panel"><p>Todavía no te inscribiste en ningún curso.</p>
          <a class="boton boton-senal" href="#/">Ver cursos disponibles</a></div>`}
    </div>`);
    const bg = document.getElementById('btn-guardar-todo');
    if (bg) bg.onclick = async () => {
      bg.disabled = true; let n = 0;
      for (const i of vigentes) { bg.textContent = `Guardando ${n + 1} de ${vigentes.length}…`; try { await API.guardarParaSinConexion(i.cursos.slug); n++; } catch (_) { /* sigue con los demás */ } }
      await API.progreso(estado.sesion.user.id).catch(() => {});
      bg.textContent = `Listo: ${n} curso${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'}`;
      avisar('Tus cursos quedaron guardados en este dispositivo.');
    };
  }

  // ---------- Formularios de cuenta ----------
  const campo = (name, label, attrs = '', ayuda = '') => `
    <label class="campo"><span>${label}</span><input name="${name}" ${attrs}>
    ${ayuda ? `<small>${ayuda}</small>` : ''}</label>`;

  function vistaIngresar() {
    if (estado.sesion) return ir('#/mis-cursos');
    pintar(`<div class="envoltura angosta bloque"><form class="panel formulario" id="f">
      <h1 class="titulo-seccion">Ingresar</h1>
      ${campo('email', 'Email', 'type="email" required autocomplete="email"')}
      ${campo('clave', 'Contraseña', 'type="password" required autocomplete="current-password"')}
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">Ingresar</button>
      <p class="form-links"><a href="#/recuperar">Olvidé mi contraseña</a> <a href="#/registro">Crear una cuenta</a></p>
    </form></div>`);
    const f = document.getElementById('f');
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      await API.ingresar(d.get('email').trim(), d.get('clave'));
      const volverA = sessionStorage.getItem('volverA');
      sessionStorage.removeItem('volverA');
      ir(volverA || '#/mis-cursos');
    }); };
  }

  function vistaRegistro() {
    if (estado.sesion) return ir('#/mis-cursos');
    pintar(`<div class="envoltura angosta bloque"><form class="panel formulario" id="f">
      <h1 class="titulo-seccion">Crear una cuenta</h1>
      <p class="nota">Tus datos se usan para registrar tu inscripción y, más adelante, para emitir tu certificado.</p>
      <div class="dos-col">
        ${campo('nombre', 'Nombre', 'required autocomplete="given-name"')}
        ${campo('apellido', 'Apellido', 'required autocomplete="family-name"')}
      </div>
      <div class="dos-col">
        ${campo('grado', 'Grado', 'list="grados" required')}
        ${campo('legajo', 'Legajo (opcional)', 'inputmode="numeric"')}
      </div>
      <datalist id="grados">${C.GRADOS.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      ${campo('unidad', 'Unidad o destino', 'required')}
      ${campo('email', 'Email', 'type="email" required autocomplete="email"')}
      ${campo('clave', 'Contraseña', 'type="password" required minlength="8" autocomplete="new-password"', 'Mínimo 8 caracteres.')}
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">Crear cuenta</button>
      <p class="form-links">¿Ya tenés cuenta? <a href="#/ingresar">Ingresar</a></p>
    </form></div>`);
    const f = document.getElementById('f');
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      const datos = Object.fromEntries(['nombre', 'apellido', 'grado', 'legajo', 'unidad'].map((k) => [k, d.get(k).trim()]));
      const r = await API.registrar({ email: d.get('email').trim(), clave: d.get('clave'), datos });
      if (r.session) { avisar('Cuenta creada. Queda pendiente de aprobación.'); ir(sessionStorage.getItem('volverA') || '#/'); return; }
      pintar(`<div class="envoltura angosta bloque"><div class="panel">
        <h1 class="titulo-seccion">Revisá tu correo</h1>
        <p>Te enviamos un enlace a <strong>${esc(d.get('email'))}</strong> para confirmar tu cuenta.
        Abrilo desde este mismo navegador. Si no llega en unos minutos, revisá la carpeta de spam.</p>
        <p>Después, el responsable de los cursos revisa y aprueba tu cuenta. Cuando esté aprobada vas a poder pedir la inscripción.</p>
      </div></div>`);
    }); };
  }

  function vistaRecuperar() {
    pintar(`<div class="envoltura angosta bloque"><form class="panel formulario" id="f">
      <h1 class="titulo-seccion">Recuperar contraseña</h1>
      <p class="nota">Te enviamos un enlace para elegir una contraseña nueva.</p>
      ${campo('email', 'Email', 'type="email" required autocomplete="email"')}
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">Enviar enlace</button>
    </form></div>`);
    const f = document.getElementById('f');
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      await API.recuperar(d.get('email').trim());
      f.innerHTML = '<h1 class="titulo-seccion">Enlace enviado</h1><p>Si el email está registrado, en unos minutos te llega el correo.</p>';
    }); };
  }

  function vistaNuevaClave() {
    pintar(`<div class="envoltura angosta bloque"><form class="panel formulario" id="f">
      <h1 class="titulo-seccion">Elegí una contraseña nueva</h1>
      ${campo('clave', 'Contraseña nueva', 'type="password" required minlength="8" autocomplete="new-password"', 'Mínimo 8 caracteres.')}
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">Guardar contraseña</button>
    </form></div>`);
    const f = document.getElementById('f');
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      await API.cambiarClave(d.get('clave'));
      avisar('Contraseña guardada.');
      ir('#/mis-cursos');
    }); };
  }

  function vistaPerfil() {
    if (!requiereSesion()) return;
    const p = estado.perfil || {};
    pintar(`<div class="envoltura angosta bloque"><form class="panel formulario" id="f">
      <h1 class="titulo-seccion">Mi perfil</h1>
      <p class="nota">Estos datos van a figurar en tus certificados. Revisá que estén bien escritos.</p>
      <div class="dos-col">
        ${campo('nombre', 'Nombre', `required value="${esc(p.nombre)}"`)}
        ${campo('apellido', 'Apellido', `required value="${esc(p.apellido)}"`)}
      </div>
      <div class="dos-col">
        ${campo('grado', 'Grado', `list="grados" required value="${esc(p.grado)}"`)}
        ${campo('legajo', 'Legajo (opcional)', `value="${esc(p.legajo)}"`)}
      </div>
      <datalist id="grados">${C.GRADOS.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      ${campo('unidad', 'Unidad o destino', `required value="${esc(p.unidad)}"`)}
      <label class="campo"><span>Email</span><input value="${esc(p.email)}" disabled></label>
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">Guardar cambios</button>
    </form></div>`);
    const f = document.getElementById('f');
    f.onsubmit = (e) => { e.preventDefault(); enviar(f, async (d) => {
      const datos = Object.fromEntries(['nombre', 'apellido', 'grado', 'legajo', 'unidad'].map((k) => [k, d.get(k).trim()]));
      estado.perfil = await API.guardarPerfil(estado.sesion.user.id, datos);
      avisar('Cambios guardados.');
    }); };
  }

  // =================================================================
  //  INSIGNIAS
  // =================================================================
  const COLORES_AREA = ['#2E6F95', '#1F7A5A', '#0F2B40', '#6B4FA0', '#A3562B', '#3C6E2F', '#7A2E3A', '#4A5A68', '#8A6D1E', '#0E7C86', '#9C2F6B'];
  const colorArea = (area) => { const k = listaAreas().indexOf(area); return k < 0 ? '#4A5A68' : COLORES_AREA[k % COLORES_AREA.length]; };
  // Texto corto para el centro de la insignia: "Excel 2", "Correo", "IA 1"…
  const corto = (titulo) => {
    const t = String(titulo || '').replace(/^Ruta:\s*/, '');
    const pre = t.split('·')[0].trim();
    if (pre !== t.trim() && pre.length <= 16) return pre;
    const w = t.split(/\s+/)[0].replace(/[:,]$/, '');
    return w.length > 13 ? w.slice(0, 12) + '.' : w;
  };
  function insignia(titulo, { area = '', ruta = false, tam = 120 } = {}) {
    const fondo = ruta ? '#F5C400' : colorArea(area);
    const tinta = ruta ? '#0F2B40' : '#FFFFFF';
    const txt = corto(titulo);
    const fs = txt.length > 10 ? 15 : txt.length > 7 ? 18 : 22;
    const hex = (r) => [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${60 + r * Math.cos(a)},${60 + r * Math.sin(a)}`; }).join(' ');
    return `<svg class="insignia" viewBox="0 0 120 120" width="${tam}" height="${tam}" role="img" aria-label="Insignia: ${esc(titulo)}" xmlns="http://www.w3.org/2000/svg">
      <polygon points="${hex(58)}" fill="${fondo}"/>
      <polygon points="${hex(50)}" fill="none" stroke="${tinta}" stroke-opacity=".55" stroke-width="1.5"/>
      <text x="60" y="38" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-size="8" font-weight="700" letter-spacing="1" fill="${tinta}">${ruta ? 'RUTA COMPLETA' : 'ACADEMIA GAFRAGO'}</text>
      <text x="60" y="${64 + fs / 3}" text-anchor="middle" font-family="'Barlow Condensed', Arial Narrow, sans-serif" font-size="${fs}" font-weight="700" fill="${tinta}">${esc(txt)}</text>
      <polygon points="60,80 68,88 60,96 52,88" fill="${ruta ? '#0F2B40' : '#F5C400'}"/>
    </svg>`;
  }
  // Descarga la insignia como imagen PNG para compartir (WhatsApp, LinkedIn…)
  function descargarInsignia(svg, nombre) {
    const img = new Image();
    const limpio = svg.replace(/class="insignia"/, '').replace(/width="\d+" height="\d+"/, 'width="600" height="600"');
    img.onload = () => {
      const cv = Object.assign(document.createElement('canvas'), { width: 600, height: 600 });
      const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, 600, 600);
      cv.toBlob((b) => {
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `Insignia_${nombre.replace(/[^\w-]+/g, '_')}.png` });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(limpio);
  }

  // =================================================================
  //  RUTAS DE FORMACIÓN
  // =================================================================
  // Estado de cada ruta para el alumno: qué cursos aprobó y si ya tiene el certificado
  function armarRutas(rutas, cursos, certs = [], certsRuta = [], insc = []) {
    const porId = Object.fromEntries(cursos.map((c) => [c.id, c]));
    const cert = Object.fromEntries(certs.map((k) => [k.curso_id, k]));
    const ins = Object.fromEntries(insc.map((i) => [i.curso_id, i]));
    return rutas.filter((r) => r.activa !== false).map((r) => {
      const lista = (r.ruta_cursos || []).slice().sort((a, b) => a.orden - b.orden)
        .map((rc) => ({ c: porId[rc.curso_id], k: cert[rc.curso_id], i: ins[rc.curso_id] })).filter((x) => x.c);
      const aprobados = lista.filter((x) => x.k && x.k.estado === 'emitido').length;
      return { r, lista, aprobados, total: lista.length, horas: lista.reduce((t, x) => t + (+x.c.carga_horaria || 0), 0),
        completa: lista.length > 0 && aprobados === lista.length, certificado: certsRuta.find((k) => k.ruta_id === r.id) || null };
    });
  }

  function estadoEnRuta(x) {
    if (x.k) return x.k.estado === 'emitido' ? '<span class="chip chip-ok">Aprobado</span>' : '<span class="chip chip-pendiente">Certificado en revisión</span>';
    if (x.i) return estadoInsc(x.i) === 'pendiente' ? '<span class="chip chip-pendiente">Solicitada</span>'
      : vigente(x.i) ? '<span class="chip chip-curso">En curso</span>' : '<span class="chip chip-vencido">Sin terminar</span>';
    return '<span class="chip chip-gris">Sin empezar</span>';
  }

  async function vistaRutas() {
    cargando();
    const uid = estado.sesion?.user?.id;
    const [rutas, cursos, certs, certsRuta, insc] = await Promise.all([
      API.rutas(), API.cursos(),
      uid ? API.misCertificados().catch(() => []) : [], uid ? API.misCertificadosRuta().catch(() => []) : [],
      uid ? API.misInscripciones().catch(() => []) : [],
    ]);
    const lista = armarRutas(rutas, cursos, certs, certsRuta, insc);
    pintar(`${avisoCuenta()}<div class="envoltura bloque">
      <h1 class="titulo-grande">Rutas de formación</h1>
      <p class="bajada">Recorridos de varios cursos en orden, pensados para una función. Al aprobar todos los cursos de una ruta
        obtenés un <strong>certificado de ruta</strong> y una insignia especial.</p>
      <div class="rutas">${lista.map((x) => `
        <article class="panel ruta-tarjeta" id="ruta-${esc(x.r.slug)}">
          <div class="ruta-cab">
            ${insignia(x.r.titulo, { ruta: true, tam: 64 })}
            <div>
              <h2 class="titulo-seccion">${esc(x.r.titulo)}</h2>
              <p class="curso-meta">${x.total} cursos · ${x.horas} h${x.r.para_quien ? ` · ${esc(x.r.para_quien)}` : ''}</p>
            </div>
          </div>
          <p>${esc(x.r.descripcion)}</p>
          ${uid ? `<div class="ruta-avance">${barra(x.total ? Math.round((100 * x.aprobados) / x.total) : 0)}
            <span>${x.aprobados} de ${x.total} cursos aprobados</span></div>` : ''}
          <ol class="ruta-cursos">${x.lista.map((y, k) => `
            <li><span class="ruta-num">${k + 1}</span><a href="#/curso/${esc(y.c.slug)}">${esc(y.c.titulo)}</a>
              <span class="ruta-estado">${uid ? estadoEnRuta(y) : `<small>${y.c.carga_horaria} h</small>`}</span></li>`).join('')}
          </ol>
          ${x.certificado ? `<div class="acciones"><button class="boton boton-senal" type="button" data-pdf-ruta="${x.r.id}">Descargar certificado de ruta</button>
              <a class="boton boton-claro" href="#/certificados">Ver mis insignias</a></div>`
            : x.completa ? `<div class="acciones"><button class="boton boton-senal" type="button" data-emitir-ruta="${x.r.id}">Obtener el certificado de ruta</button></div>`
            : ''}
        </article>`).join('')}
      </div>
    </div>`);
    $main.querySelectorAll('[data-emitir-ruta]').forEach((b) => b.onclick = async () => {
      b.disabled = true; b.textContent = 'Emitiendo…';
      try { await API.emitirCertificadoRuta(b.dataset.emitirRuta); avisar('¡Ruta completa! Ya podés descargar tu certificado.'); vistaRutas(); }
      catch (e) { avisar(e.message, 'error'); b.disabled = false; b.textContent = 'Obtener el certificado de ruta'; }
    });
    $main.querySelectorAll('[data-pdf-ruta]').forEach((b) => b.onclick = () =>
      descargarCertificadoRuta(lista.find((x) => x.r.id === b.dataset.pdfRuta).certificado, b));
  }

  async function descargarCertificadoRuta(k, boton) {
    const txt = boton.textContent;
    boton.disabled = true; boton.textContent = 'Generando PDF…';
    try {
      await Certificado.descargar({ codigo: k.codigo, nombre: k.nombre, curso: k.ruta_titulo, carga_horaria: k.carga_horaria,
        nota: null, emitido_en: k.emitido_en, ruta: true, modulos: (k.cursos || []).slice().sort((a, b) => a.orden - b.orden) });
    } catch (e) { avisar('No se pudo generar el PDF: ' + e.message, 'error'); }
    finally { boton.disabled = false; boton.textContent = txt; }
  }

  // =================================================================
  //  REPASO ESPACIADO
  // =================================================================
  const repasoListo = (r) => !r.hecho_en && new Date(r.disponible_en) <= new Date();

  async function vistaRepaso(id) {
    if (!requiereSesion()) return;
    cargando();
    const lista = await API.misRepasos();
    const r = lista.find((x) => x.id === id);
    if (!r) return error(new Error('No encontramos ese repaso.'));
    const volver = '<p class="volver"><a href="#/certificados">Mis certificados</a></p>';
    if (r.hecho_en) {
      return pintar(`<div class="envoltura angosta bloque">${volver}<div class="panel">
        <h1 class="titulo-grande">Repaso ${r.numero === 1 ? 'de la semana' : 'del mes'} hecho</h1>
        <p>${esc(r.curso)}: respondiste bien <strong>${r.correctas} de ${r.total}</strong> el ${fecha(r.hecho_en)}.</p></div></div>`);
    }
    if (!repasoListo(r)) {
      return pintar(`<div class="envoltura angosta bloque">${volver}<div class="panel">
        <h1 class="titulo-grande">Repaso de ${esc(r.curso)}</h1>
        <p>Se habilita el <strong>${fecha(r.disponible_en)}</strong>. Te va a aparecer como recordatorio en la página de inicio.</p></div></div>`);
    }
    const it = await API.iniciarRepaso(id);
    const resp = {};
    pintar(`<div class="envoltura angosta bloque">${volver}
      <div class="panel">
        <h1 class="titulo-grande">Repaso: ${esc(it.curso)}</h1>
        <p class="bajada">${it.numero === 1 ? 'Pasó una semana' : 'Pasó un mes'} desde que aprobaste. Cinco preguntas, sin tiempo y sin nota:
          recordar sin mirar es la mejor forma de no olvidar. No cambia tu certificado.</p>
      </div>
      <form id="f-repaso" class="examen-form">
        ${it.preguntas.map((p, k) => `
          <fieldset class="pregunta">
            <legend><span class="pregunta-num">Pregunta ${k + 1} de ${it.preguntas.length}</span>${esc(p.enunciado)}</legend>
            ${p.opciones.map((o) => `<label class="opcion"><input type="radio" name="${p.id}" value="${o.i}"><span>${esc(o.texto)}</span></label>`).join('')}
          </fieldset>`).join('')}
        <div class="examen-entrega"><p class="form-error" role="alert"></p>
          <button class="boton boton-senal" type="submit">Ver cómo me fue</button></div>
      </form>
    </div>`);
    const f = document.getElementById('f-repaso');
    f.addEventListener('change', (ev) => { if (ev.target.type === 'radio') resp[ev.target.name] = Number(ev.target.value); });
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async () => {
      const x = await API.entregarRepaso(id, resp);
      const mal = x.detalle.filter((d) => !d.ok);
      pintar(`<div class="envoltura angosta bloque">${volver}
        <div class="panel resultado ${x.correctas >= 4 ? 'resultado-ok' : ''}">
          <p class="resultado-nota"><span>${x.correctas} de ${x.total}</span></p>
          <h1 class="titulo-grande">${x.correctas === x.total ? '¡Lo recordás todo!' : x.correctas >= 3 ? 'Bien, quedó bastante' : 'Conviene repasar'}</h1>
          ${mal.length ? `<p>Volvé a leer sobre estos temas:</p><ul class="lista-repasar">${mal.map((d) => `<li>${esc(d.enunciado)}</li>`).join('')}</ul>
            <p class="nota">No mostramos la respuesta correcta para no adelantar las preguntas del examen a otros compañeros:
            buscala en el material del curso${r.numero === 1 ? ' o esperá el repaso del mes' : ''}.</p>` : ''}
          <div class="acciones"><a class="boton" href="#/aula/${esc(r.slug)}">Abrir el curso</a>
            <a class="boton boton-claro" href="#/">Inicio</a></div>
        </div></div>`);
    }); };
  }

  // =================================================================
  //  ENCUESTA DE CIERRE
  // =================================================================
  function formEncuesta(c, previa) {
    const escala = (nombre, valor) => `<div class="escala" role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `
      <label><input type="radio" name="${nombre}" value="${n}" ${Number(valor) === n ? 'checked' : ''} required><span>${n}</span></label>`).join('')}</div>`;
    return `<form class="panel formulario encuesta" id="f-encuesta">
      <h2 class="titulo-seccion">${previa ? 'Tu opinión sobre el curso' : '¿Qué te pareció el curso?'}</h2>
      <p class="nota">Un minuto. Sirve para mejorar los cursos y para mostrar a la jefatura para qué sirven. Es anónima para los demás alumnos.</p>
      <fieldset class="campo"><legend>¿Te sirvió para tu trabajo? <small>(1 nada · 5 mucho)</small></legend>${escala('utilidad', previa?.utilidad)}</fieldset>
      <fieldset class="campo"><legend>¿Vas a aplicar algo de lo que aprendiste? <small>(1 nada · 5 mucho)</small></legend>${escala('aplicara', previa?.aplicara)}</fieldset>
      <label class="campo"><span>¿Qué le falta o qué cambiarías? (opcional)</span>
        <textarea name="comentario" maxlength="1000" rows="3">${esc(previa?.comentario || '')}</textarea></label>
      <p class="form-error" role="alert"></p>
      <button class="boton boton-senal" type="submit">${previa ? 'Actualizar mi opinión' : 'Enviar'}</button>
    </form>`;
  }
  function activarEncuesta(c, alGuardar) {
    const f = document.getElementById('f-encuesta');
    if (!f) return;
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
      await API.guardarEncuesta(c.id, Number(d.get('utilidad')), Number(d.get('aplicara')), d.get('comentario') || '');
      avisar('¡Gracias por tu opinión!');
      if (alGuardar) alGuardar(); else f.outerHTML = '<p class="panel nota">¡Gracias! Tu opinión quedó registrada.</p>';
    }); };
  }

  async function vistaOpinar(slug) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const previa = (await API.misEncuestas()).find((e) => e.curso_id === c.id);
    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/curso/${esc(slug)}">${esc(c.titulo)}</a></p>
      ${formEncuesta(c, previa)}</div>`);
    activarEncuesta(c, () => ir('#/'));
  }

  // =================================================================
  //  CONSULTAS
  // =================================================================
  const leerVistas = () => leerLocal('consultas-vistas') || {};
  const marcarVistas = (ids) => { const v = leerVistas(); const t = new Date().toISOString(); ids.forEach((id) => { v[id] = t; }); guardarLocal('consultas-vistas', v); };
  const textoLibre = (t) => esc(t).replace(/\n/g, '<br>');

  async function vistaConsultas(slug, query) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const esAdmin = !!estado.perfil?.es_admin;
    const [insc, lista, mats] = await Promise.all([
      API.misInscripciones().then((l) => l.find((i) => i.curso_id === c.id)),
      API.consultas(c.id), API.materiales(c.id).catch(() => []),
    ]);
    if (!esAdmin && !vigente(insc)) return ir('#/curso/' + slug);
    mats.sort((a, b) => a.modulos.orden - b.modulos.orden || a.orden - b.orden);
    const materialPedido = new URLSearchParams(query || '').get('material');
    const yo = estado.sesion.user.id;
    const filtro = vistaConsultas.filtro || 'todas';
    const visibles = lista.filter((q) => filtro === 'todas' || (filtro === 'mias' && q.usuario_id === yo) || (filtro === 'sin' && !q.respondida && !q.resuelta));

    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/aula/${esc(slug)}">${esc(c.titulo)}</a></p>
      <h1 class="titulo-grande">Consultas del curso</h1>
      <p class="bajada">Preguntá tus dudas sobre el material. Responde el responsable y también pueden ayudar los compañeros del curso.</p>
      <p class="aviso-bloque"><strong>No publiques</strong> datos personales, nombres de terceros ni información reservada o clasificada:
        lo que escribas lo leen todos los inscriptos del curso.</p>
      <form class="panel formulario" id="f-consulta">
        <label class="campo"><span>Tu consulta</span><textarea name="texto" rows="3" required minlength="5" maxlength="2000"
          placeholder="Contá qué intentaste y qué no te sale."></textarea></label>
        <label class="campo"><span>Sobre qué material (opcional)</span><select name="material"><option value="">El curso en general</option>
          ${mats.map((m) => `<option value="${m.id}" ${m.id === materialPedido ? 'selected' : ''}>Módulo ${m.modulos.orden} · ${esc(m.titulo)}</option>`).join('')}</select></label>
        <p class="form-error" role="alert"></p>
        <button class="boton boton-senal" type="submit">Publicar consulta</button>
      </form>
      <div class="filtros-consultas" role="group" aria-label="Filtrar consultas">
        ${[['todas', `Todas (${lista.length})`], ['mias', 'Mis consultas'], ['sin', 'Sin responder']].map(([k, t]) =>
          `<button type="button" class="filtro-area ${filtro === k ? 'activo' : ''}" data-filtro="${k}">${t}</button>`).join('')}
      </div>
      ${visibles.length ? visibles.map((q) => {
        const mia = q.usuario_id === yo;
        return `<article class="panel consulta ${q.oculta ? 'consulta-oculta' : ''}" id="c-${q.id}">
          <p class="consulta-meta"><strong>${esc(q.autor || 'Alumno')}</strong> · ${fecha(q.creado_en)}
            ${q.materiales ? ` · sobre <a href="#/aula/${esc(slug)}/${q.materiales.id}">${esc(q.materiales.titulo)}</a>` : ''}
            ${q.respondida ? '<span class="chip chip-ok">Respondió el responsable</span>' : ''}
            ${q.resuelta ? '<span class="chip chip-ok">Resuelta</span>' : ''}
            ${q.oculta ? '<span class="chip chip-vencido">Oculta</span>' : ''}</p>
          <p class="consulta-texto">${textoLibre(q.texto)}</p>
          ${(q.respuestas || []).map((r) => `<div class="respuesta ${r.es_responsable ? 'respuesta-resp' : ''}">
            <p class="consulta-meta"><strong>${esc(r.autor || 'Alumno')}</strong> · ${fecha(r.creado_en)}
              ${(esAdmin || r.usuario_id === yo) ? `<button class="enlace-boton" type="button" data-borrar-resp="${r.id}">Borrar</button>` : ''}</p>
            <p>${textoLibre(r.texto)}</p></div>`).join('')}
          ${q.oculta ? '' : `<details class="responder"><summary>Responder</summary>
            <form class="formulario" data-responder="${q.id}">
              <label class="campo"><span class="sr">Respuesta</span><textarea name="texto" rows="2" required minlength="2" maxlength="2000"></textarea></label>
              <p class="form-error" role="alert"></p><button class="boton boton-chico" type="submit">Enviar respuesta</button>
            </form></details>`}
          <div class="acciones-fila consulta-acciones">
            ${(mia || esAdmin) && !q.resuelta ? `<button class="boton-chico" data-resuelta="${q.id}">Marcar como resuelta</button>` : ''}
            ${esAdmin ? `<button class="boton-chico" data-ocultar="${q.id}">${q.oculta ? 'Mostrar' : 'Ocultar'}</button>` : ''}
            ${mia || esAdmin ? `<button class="boton-chico" data-borrar="${q.id}">Borrar</button>` : ''}
          </div>
        </article>`; }).join('')
      : '<p class="vacio-bloque">Todavía no hay consultas. ¡Animate a hacer la primera!</p>'}
    </div>`);
    marcarVistas(lista.map((q) => q.id));
    const recargar = () => vistaConsultas(slug, '');
    const f = document.getElementById('f-consulta');
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
      await API.crearConsulta(c.id, d.get('texto').trim(), d.get('material'));
      avisar('Consulta publicada.'); recargar();
    }); };
    $main.querySelectorAll('[data-filtro]').forEach((b) => b.onclick = () => { vistaConsultas.filtro = b.dataset.filtro; vistaConsultas(slug, query); });
    $main.querySelectorAll('[data-responder]').forEach((fr) => fr.onsubmit = (ev) => { ev.preventDefault(); enviar(fr, async (d) => {
      await API.responder(fr.dataset.responder, d.get('texto').trim()); avisar('Respuesta enviada.'); recargar();
    }); });
    const accion = (sel, fn) => $main.querySelectorAll(sel).forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { await fn(b); recargar(); if (esAdmin) actualizarContador(); } catch (e) { avisar(e.message, 'error'); b.disabled = false; }
    });
    accion('[data-resuelta]', (b) => API.actualizarConsulta(b.dataset.resuelta, { resuelta: true }));
    accion('[data-ocultar]', (b) => { const q = lista.find((x) => x.id === b.dataset.ocultar); return API.actualizarConsulta(q.id, { oculta: !q.oculta }); });
    $main.querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => {
      if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Confirmar: borrar'; b.classList.add('boton-chico-peligro'); return; }
      b.disabled = true;
      try { await API.borrarConsulta(b.dataset.borrar); avisar('Consulta borrada.'); recargar(); if (esAdmin) actualizarContador(); } catch (e) { avisar(e.message, 'error'); b.disabled = false; }
    });
    accion('[data-borrar-resp]', (b) => API.borrarRespuesta(b.dataset.borrarResp));
    if (materialPedido) f.querySelector('textarea').focus();
  }

  // =================================================================
  //  RECORDATORIOS (página de inicio del alumno)
  // =================================================================
  async function recordatorios(cursos, insc) {
    const uid = estado.sesion?.user?.id;
    if (!uid || estado.perfil?.es_admin) return [];
    const [reps, certs, encs, mias, rutas, certsRuta, ents, imps] = await Promise.all([
      API.misRepasos().catch(() => []), API.misCertificados().catch(() => []), API.misEncuestas().catch(() => []),
      API.misConsultas(uid).catch(() => []), API.rutas().catch(() => []), API.misCertificadosRuta().catch(() => []),
      API.misEntregasTodas().catch(() => []), API.misImpactos().catch(() => []),
    ]);
    const porId = Object.fromEntries(cursos.map((c) => [c.id, c]));
    const items = [];
    const ultimaEnt = {};
    ents.forEach((e) => { if (!ultimaEnt[e.curso_id] || e.version > ultimaEnt[e.curso_id].version) ultimaEnt[e.curso_id] = e; });
    Object.values(ultimaEnt).filter((e) => e.estado === 'a_corregir').forEach((e) => { const c = porId[e.curso_id]; if (c) items.push({ tipo: 'proyecto',
      texto: `Tu proyecto de <strong>${esc(c.titulo)}</strong> tiene una devolución con correcciones`, href: `#/proyecto/${esc(c.slug)}`, boton: 'Ver la devolución' }); });
    certs.filter((k) => k.estado === 'pendiente' && !ultimaEnt[k.curso_id]).forEach((k) => { const c = porId[k.curso_id]; if (c) items.push({ tipo: 'proyecto',
      texto: `Aprobaste el examen de <strong>${esc(c.titulo)}</strong>: falta entregar el proyecto final`, href: `#/proyecto/${esc(c.slug)}`, boton: 'Entregar' }); });
    imps.filter(impactoListo).slice(0, 2).forEach((i) => { if (i.cursos) items.push({ tipo: 'impacto',
      texto: `¿Pudiste aplicar en tu trabajo lo de <strong>${esc(i.cursos.titulo)}</strong>? (1 minuto)`, href: `#/impacto/${esc(i.cursos.slug)}`, boton: 'Responder' }); });
    reps.filter(repasoListo).forEach((r) => items.push({ tipo: 'repaso', texto: `Repaso de <strong>${esc(r.curso)}</strong>: 5 preguntas, unos 3 minutos`, href: `#/repaso/${r.id}`, boton: 'Hacer el repaso' }));
    const vistas = leerVistas();
    mias.filter((q) => (vistas[q.id] ? new Date(q.actualizada) > new Date(vistas[q.id]) : q.respondida))
      .forEach((q) => items.push({ tipo: 'consulta', texto: `Tu consulta en <strong>${esc(q.cursos?.titulo || '')}</strong> tiene respuestas nuevas`, href: `#/consultas/${esc(q.cursos?.slug || '')}`, boton: 'Leer' }));
    armarRutas(rutas, cursos, certs, certsRuta, insc).filter((x) => x.completa && !x.certificado)
      .forEach((x) => items.push({ tipo: 'ruta', texto: `¡Completaste la ruta <strong>${esc(x.r.titulo)}</strong>!`, href: '#/rutas', boton: 'Obtener el certificado' }));
    insc.filter((i) => vigente(i) && !certs.some((k) => k.curso_id === i.curso_id) && diasRestantes(i.vence_en) <= 7).forEach((i) => {
      const d = diasRestantes(i.vence_en);
      items.push({ tipo: 'vence', texto: `Tu acceso a <strong>${esc(porId[i.curso_id]?.titulo || i.cursos?.titulo || '')}</strong> vence ${d <= 1 ? 'mañana' : `en ${d} días`}`, href: `#/aula/${esc(i.cursos?.slug || porId[i.curso_id]?.slug)}`, boton: 'Continuar' });
    });
    const opinadas = new Set(encs.map((e) => e.curso_id));
    certs.filter((k) => !opinadas.has(k.curso_id)).slice(0, 2).forEach((k) => items.push({ tipo: 'opinion', texto: `Contanos qué te pareció <strong>${esc(k.curso_titulo)}</strong> (1 minuto)`, href: `#/opinar/${esc(k.cursos?.slug || '')}`, boton: 'Opinar' }));
    return items.slice(0, 6);
  }

  function bloqueRecordatorios(items) {
    if (!items.length) return '';
    return `<section class="envoltura recordatorios" aria-label="Recordatorios">
      <h2 class="titulo-seccion">Para hacer</h2>
      <ul>${items.map((x) => `<li class="rec rec-${x.tipo}"><span>${x.texto}</span><a class="boton boton-chico" href="${x.href}">${x.boton}</a></li>`).join('')}</ul>
    </section>`;
  }

  function bloqueRutasInicio(rutas, cursos) {
    const lista = armarRutas(rutas, cursos);
    if (!lista.length) return '';
    return `<section class="envoltura bloque" id="rutas-inicio">
      <div class="seccion-cabecera"><h2 class="titulo-seccion">Rutas de formación</h2><a class="boton boton-claro" href="#/rutas">Ver todas las rutas</a></div>
      <p class="nota">Varios cursos en orden para una función, con certificado de ruta al completarlos.</p>
      <div class="rutas-mini">${lista.map((x) => `
        <a class="ruta-mini" href="#/rutas">${insignia(x.r.titulo, { ruta: true, tam: 44 })}
          <span><strong>${esc(x.r.titulo)}</strong><small>${x.total} cursos · ${x.horas} h</small></span></a>`).join('')}</div>
    </section>`;
  }

  // =================================================================
  //  BÚSQUEDA
  // =================================================================
  const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const textoPlano = (md) => String(md || '').replace(/<[^>]+>/g, ' ').replace(/[#*_`>|\[\]()!-]+/g, ' ').replace(/\s+/g, ' ');
  function activarBuscadorAula(slug, mats) {
    const input = document.getElementById('aula-buscar');
    const $res = document.getElementById('aula-resultados');
    if (!input) return;
    const indice = mats.map((m) => { const plano = textoPlano(m.titulo + '. ' + (m.contenido || '')); return { m, plano, n: normalizar(plano) }; });
    input.oninput = () => {
      const q = normalizar(input.value.trim());
      if (q.length < 3) { $res.innerHTML = ''; $res.hidden = true; return; }
      const hallados = indice.filter((x) => x.n.includes(q)).slice(0, 8);
      $res.hidden = false;
      $res.innerHTML = hallados.length ? hallados.map((x) => {
        const i = x.n.indexOf(q); const a = Math.max(0, i - 40);
        const trozo = x.plano.slice(a, i + q.length + 60);
        const j = i - a;
        return `<li><a href="#/aula/${esc(slug)}/${x.m.id}"><strong>${esc(x.m.titulo)}</strong>
          <small>${a ? '…' : ''}${esc(trozo.slice(0, j))}<mark>${esc(trozo.slice(j, j + q.length))}</mark>${esc(trozo.slice(j + q.length))}…</small></a></li>`;
      }).join('') : '<li class="vacio">No aparece en este curso.</li>';
    };
  }

  // =================================================================
  //  PANEL: CONSULTAS Y OPINIONES
  // =================================================================
  function pintarConsultasAdmin(lista) {
    const sin = lista.filter((q) => !q.respondida && !q.resuelta && !q.oculta);
    const resto = lista.filter((q) => !sin.includes(q));
    const fila = (q) => `<tr>
      <td class="nw">${fecha(q.creado_en)}</td><td>${esc(q.cursos?.titulo || '')}</td><td>${esc(q.autor)}</td>
      <td>${esc(q.texto.length > 140 ? q.texto.slice(0, 140) + '…' : q.texto)}</td>
      <td class="nw">${(q.respuestas || []).length}</td>
      <td><a class="boton-chico" href="#/consultas/${esc(q.cursos?.slug || '')}">Ver y responder</a></td></tr>`;
    const tabla = (l) => `<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Curso</th><th>Autor</th><th>Consulta</th><th>Resp.</th><th><span class="sr">Acciones</span></th></tr></thead>
      <tbody>${l.map(fila).join('')}</tbody></table></div>`;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('cons')}
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Sin responder (${sin.length})</h2>
        <p class="nota">Consultas que todavía no respondiste ni se marcaron como resueltas. Podés ocultar las que tengan datos que no corresponde publicar.</p>
        ${sin.length ? tabla(sin) : '<p class="vacio-bloque">No hay consultas esperando respuesta.</p>'}
      </section>
      ${resto.length ? `<details class="plegable"><summary>Respondidas, resueltas u ocultas (${resto.length})</summary>${tabla(resto)}</details>` : ''}
    </div>`);
  }

  function pintarOpiniones(lista, impacto) {
    const est = (n) => n == null ? '—' : `${String(n).replace('.', ',')} / 5`;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('opi')}
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Opinión de los alumnos</h2>
        <p class="nota">Encuesta de cierre: se ofrece al aprobar cada curso. Útil para mejorar los cursos y para informar a la jefatura.</p>
        ${lista && lista.length ? `<div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Curso</th><th>Respuestas</th><th>¿Le sirvió?</th><th>¿Lo va a aplicar?</th><th>Comentarios</th></tr></thead>
          <tbody>${lista.map((x) => `<tr><td><strong>${esc(x.curso)}</strong></td><td>${x.respuestas}</td>
            <td class="nw">${barra(Number(x.utilidad) * 20)} ${est(x.utilidad)}</td>
            <td class="nw">${barra(Number(x.aplicara) * 20)} ${est(x.aplicara)}</td>
            <td>${x.comentarios.length ? `<details><summary>${x.comentarios.length} comentario${x.comentarios.length === 1 ? '' : 's'}</summary>
              <ul class="comentarios">${x.comentarios.map((k) => `<li>«${esc(k.texto)}» <small>${fecha(k.fecha)}</small></li>`).join('')}</ul></details>` : '—'}</td></tr>`).join('')}
          </tbody></table></div>`
        : '<p class="vacio-bloque">Todavía no hay opiniones. Se piden al aprobar cada curso.</p>'}
      </section>
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Aplicación en el trabajo (a los 60 días)</h2>
        <p class="nota">A los dos meses de cada certificado se pregunta si lo aplicaron. Es el dato que más pesa ante la jefatura.</p>
        ${tablaImpacto(impacto)}
      </section>
    </div>`);
  }

  // =================================================================
  //  FASE 5 · PROYECTO FINAL
  // =================================================================
  const RUBRICA_GENERAL = [
    { criterio: 'Cumple la consigna', detalle: 'Resuelve todo lo que pide el enunciado.' },
    { criterio: 'Correcto técnicamente', detalle: 'Usa bien las herramientas y no tiene errores.' },
    { criterio: 'Claro y presentable', detalle: 'Ordenado, con títulos y fácil de entender.' },
    { criterio: 'Útil para la unidad', detalle: 'Se podría usar en el trabajo real.' },
  ];
  const NIVELES = ['', 'Insuficiente', 'Regular', 'Bien', 'Muy bien'];
  const ESTADO_ENTREGA = { enviada: ['En corrección', 'chip-pendiente'], aprobada: ['Aprobado', 'chip-ok'], a_corregir: ['Para corregir', 'chip-vencido'] };
  const chipEntrega = (e) => { const [t, k] = ESTADO_ENTREGA[e.estado] || [e.estado, '']; return `<span class="chip ${k}">${t}</span>`; };
  const tamanoTxt = (b) => !b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;
  const rubricaDe = (r) => (Array.isArray(r) && r.length ? r : RUBRICA_GENERAL);

  function detallePuntajes(rub, e) {
    if (!Array.isArray(e.puntajes)) return '';
    const total = e.puntajes.reduce((t, n) => t + (+n || 0), 0);
    return `<ul class="puntajes">${rub.map((r, i) => `<li><span>${esc(r.criterio)}</span><strong>${e.puntajes[i] || '—'} · ${NIVELES[e.puntajes[i]] || ''}</strong></li>`).join('')}</ul>
      <p class="nota">Total: ${total} de ${rub.length * 4}</p>`;
  }
  const queEntrego = (e) => e.archivo
    ? `Archivo: ${esc(e.nombre_archivo || e.archivo.split('/').pop())}${tamanoTxt(e.tamano) ? ` (${tamanoTxt(e.tamano)})` : ''}`
    : `Enlace: <a href="${esc(e.enlace)}" target="_blank" rel="noopener noreferrer">${esc(e.enlace)}</a>`;

  async function vistaProyecto(slug) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    if (!c.requiere_proyecto) return error(new Error('Este curso no tiene proyecto final.'));
    const [entregas, rubApi, certs] = await Promise.all([
      API.misEntregas(c.id), API.rubrica(c.id).catch(() => null), API.misCertificados().catch(() => [])]);
    const rub = rubricaDe(rubApi);
    const ultima = entregas[entregas.length - 1];
    const cert = certs.find((k) => k.curso_id === c.id && k.estado !== 'anulado');
    const puede = !ultima || ultima.estado === 'a_corregir';
    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/aula/${esc(slug)}">${esc(c.titulo)}</a></p>
      <h1 class="titulo-grande">Proyecto final</h1>
      <p class="bajada">${esc(c.titulo)}</p>
      ${ultima?.estado === 'aprobada' ? `<div class="panel resultado resultado-ok"><h2 class="titulo-seccion">Proyecto aprobado</h2>
          <p>${cert?.estado === 'emitido' ? 'Tu certificado ya está emitido.' : 'Cuando apruebes el examen final, el certificado se emite en el momento.'}</p>
          <div class="acciones">${cert?.estado === 'emitido' ? '<a class="boton boton-senal" href="#/certificados">Ver mis logros</a>'
            : `<a class="boton boton-senal" href="#/examen/${esc(slug)}">Ir al examen final</a>`}</div></div>` : ''}
      <section class="seccion-panel">
        <h2 class="titulo-seccion">Cómo se evalúa</h2>
        <p class="nota">La consigna está en el último módulo del curso. Cada criterio se califica de 1 (insuficiente) a 4 (muy bien).</p>
        <ul class="rubrica">${rub.map((r) => `<li><strong>${esc(r.criterio)}</strong><span>${esc(r.detalle || '')}</span></li>`).join('')}</ul>
      </section>
      ${entregas.length ? `<section class="seccion-panel"><h2 class="titulo-seccion">Mis entregas</h2>
        <ol class="entregas">${entregas.slice().reverse().map((e) => `<li class="entrega">
          <div class="entrega-cab"><strong>Entrega ${e.version}</strong> ${chipEntrega(e)} <small>${fecha(e.creado_en)}</small></div>
          <p class="entrega-que">${queEntrego(e)}</p>
          ${e.comentario ? `<p class="entrega-coment">${textoLibre(e.comentario)}</p>` : ''}
          ${e.corregida_en ? `<div class="entrega-devolucion"><p class="nota">Devolución del ${fecha(e.corregida_en)}</p>
            ${detallePuntajes(rub, e)}${e.devolucion ? `<p>${textoLibre(e.devolucion)}</p>` : ''}</div>` : ''}
        </li>`).join('')}</ol></section>` : ''}
      ${puede ? `<section class="seccion-panel">
        <h2 class="titulo-seccion">${ultima ? 'Enviar la versión corregida' : 'Enviar mi proyecto'}</h2>
        <p class="aviso-bloque">Usá solo <strong>datos ficticios</strong>, como en los ejercicios. No subas información reservada, personal ni real de la unidad.</p>
        <form id="f-proyecto" class="formulario">
          <fieldset class="campo opciones-entrega"><legend>¿Cómo lo vas a entregar?</legend>
            <label><input type="radio" name="modo" value="archivo" checked> Subir un archivo (hasta 10 MB)</label>
            <label><input type="radio" name="modo" value="enlace"> Pegar un enlace (OneDrive, Drive…)</label>
          </fieldset>
          <label class="campo" id="campo-archivo"><span>Archivo</span>
            <input type="file" name="archivo" accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.pbix,.zip,.png,.jpg,.jpeg,.txt,.csv,.py,.ipynb"></label>
          <label class="campo" id="campo-enlace" hidden><span>Enlace (con permiso para ver)</span>
            <input type="url" name="enlace" placeholder="https://…" inputmode="url"></label>
          <label class="campo"><span>Comentario para el responsable (opcional)</span>
            <textarea name="comentario" rows="3" maxlength="2000" placeholder="Qué hiciste, qué te costó, qué corregiste…"></textarea></label>
          <p class="form-error" role="alert"></p>
          <div class="acciones"><button class="boton boton-senal" type="submit">Enviar el proyecto</button></div>
        </form></section>`
        : ultima?.estado === 'enviada' ? '<p class="aviso-bloque">Tu entrega está en corrección. La devolución va a aparecer acá y en «Para hacer», en la página de inicio.</p>' : ''}
    </div>`);
    const f = document.getElementById('f-proyecto');
    if (!f) return;
    f.querySelectorAll('[name=modo]').forEach((r) => { r.onchange = () => {
      const enl = f.querySelector('[name=modo]:checked').value === 'enlace';
      document.getElementById('campo-archivo').hidden = enl;
      document.getElementById('campo-enlace').hidden = !enl;
    }; });
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
      const modo = d.get('modo');
      const datos = { comentario: (d.get('comentario') || '').trim() };
      if (modo === 'enlace') {
        datos.enlace = (d.get('enlace') || '').trim();
        if (!/^https:\/\//.test(datos.enlace)) throw new Error('Pegá un enlace que empiece con https://');
      } else {
        const a = f.archivo.files[0];
        if (!a) throw new Error('Elegí el archivo de tu proyecto.');
        datos.archivo = await API.subirEntrega(slug, a);
        datos.nombre = a.name; datos.tamano = a.size;
      }
      await API.entregarProyecto(c.id, datos);
      avisar('¡Proyecto enviado! Te va a llegar la devolución en la plataforma.');
      vistaProyecto(slug);
    }); };
  }

  // ---------- Panel: entregas para corregir ----------
  function pintarEntregasAdmin(lista) {
    const filtro = admin.filtroEntregas || 'enviada';
    const ver = lista.filter((e) => filtro === 'todas' || e.estado === filtro);
    const n = (est) => lista.filter((e) => e.estado === est).length;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('ent')}
      <div class="filtro-chips" role="group" aria-label="Filtrar entregas">
        ${[['enviada', `Por corregir (${n('enviada')})`], ['a_corregir', `Devueltas (${n('a_corregir')})`], ['aprobada', `Aprobadas (${n('aprobada')})`], ['todas', `Todas (${lista.length})`]]
          .map(([k, t]) => `<button type="button" class="filtro-area ${filtro === k ? 'activo' : ''}" data-fe="${k}">${t}</button>`).join('')}
      </div>
      <p class="nota">Sugerencia: aprobar con 10 de 16 puntos o más y ningún criterio en 1. Al aprobar, si el alumno ya aprobó el examen, el certificado se emite solo.</p>
      ${ver.length ? ver.map((e) => {
        const rub = rubricaDe(e.cursos?.rubrica);
        const p = e.perfiles || {};
        return `<article class="panel entrega-admin" data-id="${e.id}">
          <div class="entrega-cab"><strong>${esc(nombreLista(p))}</strong>${p.unidad ? ` <small>${esc(p.unidad)}</small>` : ''} ${chipEntrega(e)}</div>
          <p class="curso-meta">${esc(e.cursos?.titulo || '')} · entrega ${e.version} · ${fecha(e.creado_en)}</p>
          <p class="entrega-que">${queEntrego(e)}
            ${e.archivo ? ` <button type="button" class="boton-chico" data-bajar="${esc(e.archivo)}">Descargar</button>` : ''}</p>
          ${e.comentario ? `<p class="entrega-coment">${textoLibre(e.comentario)}</p>` : ''}
          ${e.estado === 'enviada' ? `<form class="formulario corregir">
            <div class="rubrica-tabla">${rub.map((r, i) => `<fieldset class="criterio"><legend>${esc(r.criterio)} <small>${esc(r.detalle || '')}</small></legend>
              <div class="escala">${[1, 2, 3, 4].map((v) => `<label title="${NIVELES[v]}"><input type="radio" name="c${i}" value="${v}" required><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}</div>
            <p class="total-rubrica nota">Total: <strong data-total>0</strong> de ${rub.length * 4}</p>
            <label class="campo"><span>Devolución para el alumno</span><textarea name="devolucion" rows="3" maxlength="4000" placeholder="Qué está bien y qué tiene que corregir"></textarea></label>
            <p class="form-error" role="alert"></p>
            <div class="acciones"><button class="boton boton-senal" type="submit" data-accion="aprobar">Aprobar</button>
              <button class="boton boton-claro" type="submit" data-accion="corregir">Pedir corrección</button></div>
          </form>` : `<div class="entrega-devolucion">${detallePuntajes(rub, e)}${e.devolucion ? `<p>${textoLibre(e.devolucion)}</p>` : ''}</div>`}
        </article>`; }).join('')
      : '<p class="vacio-bloque">No hay entregas en esta lista.</p>'}
    </div>`);
    $main.querySelectorAll('[data-fe]').forEach((b) => { b.onclick = () => { admin.filtroEntregas = b.dataset.fe; pintarEntregasAdmin(lista); }; });
    $main.querySelectorAll('[data-bajar]').forEach((b) => { b.onclick = async () => {
      try { window.open(await API.urlEntrega(b.dataset.bajar), '_blank', 'noopener'); } catch (e) { avisar(e.message, 'error'); }
    }; });
    $main.querySelectorAll('form.corregir').forEach((f) => {
      const art = f.closest('[data-id]');
      const total = () => { f.querySelector('[data-total]').textContent = [...f.querySelectorAll('input[type=radio]:checked')].reduce((t, r) => t + +r.value, 0); };
      f.onchange = total;
      let accion = 'aprobar';
      f.querySelectorAll('[data-accion]').forEach((b) => { b.onclick = () => { accion = b.dataset.accion; }; });
      f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
        const e = lista.find((x) => x.id === art.dataset.id);
        const n = rubricaDe(e.cursos?.rubrica).length;
        const punt = Array.from({ length: n }, (_, i) => Number(d.get('c' + i)));
        if (accion === 'corregir' && !(d.get('devolucion') || '').trim()) throw new Error('Escribí qué tiene que corregir.');
        const r = await API.corregirEntrega(e.id, punt, (d.get('devolucion') || '').trim(), accion === 'aprobar');
        avisar(accion === 'aprobar' ? (r.certificado_emitido ? 'Proyecto aprobado y certificado emitido.' : 'Proyecto aprobado. El certificado sale cuando apruebe el examen.') : 'Devolución enviada.');
        vistaAdmin('entregas');
      }); };
    });
  }

  // =================================================================
  //  FASE 5 · IMPACTO EN EL TRABAJO (60 días)
  // =================================================================
  const OP_APLICO = ['', 'Sí, seguido', 'Algunas veces', 'Todavía no', 'No tuve ocasión'];
  const OP_MEJORA = ['', 'Nada', 'Poco', 'Bastante', 'Mucho'];
  const impactoListo = (i) => !i.respondido_en && new Date(i.disponible_en) <= new Date();

  async function vistaImpacto(slug) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const i = (await API.misImpactos()).find((x) => x.curso_id === c.id);
    if (!i) return error(new Error('No hay encuesta de aplicación para este curso.'));
    if (!i.respondido_en && new Date(i.disponible_en) > new Date()) return error(new Error(`Esta encuesta se habilita el ${fecha(i.disponible_en)}.`));
    const radios = (nombre, ops, valor) => `<div class="opciones-col">${ops.slice(1).map((t, k) => `
      <label><input type="radio" name="${nombre}" value="${k + 1}" ${Number(valor) === k + 1 ? 'checked' : ''} ${nombre === 'aplico' ? 'required' : ''}> ${t}</label>`).join('')}</div>`;
    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/certificados">Mis logros</a></p>
      <form class="panel formulario encuesta" id="f-impacto">
        <h1 class="titulo-seccion">¿Pudiste aplicar lo que aprendiste?</h1>
        <p class="bajada">${esc(c.titulo)} · hace unos dos meses que lo aprobaste</p>
        <p class="nota">Dos preguntas. Sirven para mostrar a la jefatura para qué sirve la capacitación.</p>
        <fieldset class="campo"><legend>¿Usaste en tu trabajo algo de este curso?</legend>${radios('aplico', OP_APLICO, i.aplico)}</fieldset>
        <fieldset class="campo"><legend>¿Cuánto te ahorró tiempo o mejoró tu trabajo? <small>(opcional)</small></legend>${radios('mejora', OP_MEJORA, i.mejora)}</fieldset>
        <label class="campo"><span>Contá un ejemplo (opcional). Sin datos reservados ni nombres.</span>
          <textarea name="ejemplo" rows="3" maxlength="1000" placeholder="Ej.: armé el parte semanal con una tabla dinámica y tardo la mitad">${esc(i.ejemplo || '')}</textarea></label>
        <p class="form-error" role="alert"></p>
        <button class="boton boton-senal" type="submit">${i.respondido_en ? 'Actualizar' : 'Enviar'}</button>
      </form></div>`);
    const f = document.getElementById('f-impacto');
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
      await API.responderImpacto(c.id, Number(d.get('aplico')), d.get('mejora') ? Number(d.get('mejora')) : null, (d.get('ejemplo') || '').trim());
      avisar('¡Gracias! Tu respuesta quedó registrada.');
      ir('#/');
    }); };
  }

  function tablaImpacto(lista) {
    if (!lista || !lista.length) return '<p class="vacio-bloque">Todavía no hay respuestas. Se piden a los 60 días de cada certificado.</p>';
    return `<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Curso</th><th>Respondieron</th><th>Lo aplicaron</th><th>¿Cuánto mejoró?</th><th>Ejemplos</th></tr></thead>
      <tbody>${lista.map((x) => { const pct = x.respuestas ? Math.round((x.aplicaron / x.respuestas) * 100) : 0; return `<tr>
        <td><strong>${esc(x.curso)}</strong></td><td>${x.respuestas} de ${x.programadas}</td>
        <td class="nw">${x.respuestas ? `${barra(pct)} ${pct} %` : '—'}</td>
        <td class="nw">${x.mejora == null ? '—' : `${String(x.mejora).replace('.', ',')} / 4`}</td>
        <td>${x.ejemplos.length ? `<details><summary>${x.ejemplos.length} ejemplo${x.ejemplos.length === 1 ? '' : 's'}</summary>
          <ul class="comentarios">${x.ejemplos.map((k) => `<li>«${esc(k.texto)}» <small>${fecha(k.fecha)}</small></li>`).join('')}</ul></details>` : '—'}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  }

  // =================================================================
  //  FASE 5 · LINKEDIN
  // =================================================================
  function enlaceLinkedIn(titulo, codigo, emitido) {
    const d = new Date(emitido || Date.now());
    const q = new URLSearchParams({
      startTask: 'CERTIFICATION_NAME', name: titulo, organizationName: M.nombre,
      issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1),
      certUrl: urlVerificacion(codigo), certId: codigo,
    });
    return `https://www.linkedin.com/profile/add?${q.toString()}`;
  }
  const botonLinkedIn = (titulo, codigo, emitido) => `<a class="boton boton-claro boton-linkedin" href="${esc(enlaceLinkedIn(titulo, codigo, emitido))}"
    target="_blank" rel="noopener noreferrer" title="Es opcional: vos decidís qué mostrar en tu perfil">Agregar a LinkedIn</a>`;

  // =================================================================
  //  FASE 5 · INFORME PARA LA JEFATURA
  // =================================================================
  const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fechaLargaDia = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  function periodoRapido(tipo) {
    const h = new Date();
    if (tipo === 'mes-anterior') return [isoDia(new Date(h.getFullYear(), h.getMonth() - 1, 1)), isoDia(new Date(h.getFullYear(), h.getMonth(), 0))];
    if (tipo === 'anio') return [isoDia(new Date(h.getFullYear(), 0, 1)), isoDia(h)];
    return [isoDia(new Date(h.getFullYear(), h.getMonth(), 1)), isoDia(h)];
  }

  async function pintarInforme() {
    const g = admin.informe || (admin.informe = { periodo: periodoRapido('mes-anterior'), datos: null });
    if (g.lema === undefined) g.lema = (await API.ajuste('lema').catch(() => '')) || '';
    if (g.lugar === undefined) g.lugar = (await API.ajuste('lugar').catch(() => '')) || '';
    const r = g.datos;
    const num = (n) => Number(n || 0).toLocaleString('es-AR');
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('inf')}
      <form class="panel formulario" id="f-informe">
        <h2 class="titulo-seccion">Informe de actividad para la jefatura</h2>
        <div class="filtro-chips">${[['mes-anterior', 'Mes anterior'], ['mes', 'Este mes'], ['anio', 'Este año']]
          .map(([k, t]) => `<button type="button" class="filtro-area" data-per="${k}">${t}</button>`).join('')}</div>
        <div class="filtros filtros-2">
          <label class="campo"><span>Desde</span><input type="date" name="desde" value="${g.periodo[0]}" required></label>
          <label class="campo"><span>Hasta</span><input type="date" name="hasta" value="${g.periodo[1]}" required></label>
        </div>
        <div class="filtros filtros-2">
          <label class="campo"><span>Lema del año (membrete)</span><input name="lema" value="${esc(g.lema)}" maxlength="160" placeholder="Se guarda para los próximos informes"></label>
          <label class="campo"><span>Lugar</span><input name="lugar" value="${esc(g.lugar)}" maxlength="80" placeholder="Ej.: Resistencia"></label>
        </div>
        <label class="campo"><span>Observaciones (opcional, van como último punto)</span>
          <textarea name="obs" rows="3" maxlength="1500">${esc(g.obs || '')}</textarea></label>
        <p class="form-error" role="alert"></p>
        <div class="acciones"><button class="boton" type="submit">Ver resumen</button>
          ${r ? '<button class="boton boton-senal" type="button" id="btn-pdf-informe">Descargar PDF</button>' : ''}</div>
        <p class="nota">PDF en A4 con formato de nota: Times New Roman 12, márgenes 4 / 1,5 / 2,5 cm, párrafos numerados y tablas como anexos. Solo cifras: no incluye nombres ni datos personales.</p>
      </form>
      ${r ? `<section class="seccion-panel">
        <h2 class="titulo-seccion">Del ${fechaLargaDia(r.desde)} al ${fechaLargaDia(r.hasta)}</h2>
        <dl class="resumen-admin">
          <div><dt>Inscripciones</dt><dd>${num(r.inscripciones)}</dd></div>
          <div><dt>Alumnos con actividad</dt><dd>${num(r.activos)}</dd></div>
          <div><dt>Certificados emitidos</dt><dd>${num(r.certificados)}</dd></div>
          <div><dt>Horas certificadas</dt><dd>${num(r.horas)}</dd></div>
        </dl>
        <ul class="lista-simple">
          <li>Cuentas habilitadas en total: ${num(r.cuentas_total)} (${num(r.cuentas_nuevas)} nuevas en el período)</li>
          <li>Exámenes rendidos: ${num(r.examenes)}, aprobados: ${num(r.aprobados)}</li>
          <li>Certificados de ruta: ${num(r.rutas)}</li>
          <li>Consultas: ${num(r.consultas)} (${num(r.consultas_respondidas)} respondidas)</li>
          <li>Opinión: ${r.opinion.n ? `${r.opinion.n} respuestas, utilidad ${String(r.opinion.utilidad).replace('.', ',')} / 5` : 'sin respuestas en el período'}</li>
          <li>Aplicación en el trabajo: ${r.impacto.n ? `${Math.round((r.impacto.aplicaron / r.impacto.n) * 100)} % de ${r.impacto.n} lo aplicó` : 'sin respuestas en el período'}</li>
        </ul>
        <h3 class="area-titulo">Por unidad</h3>
        ${r.por_unidad.length ? `<div class="tabla-envoltura"><table class="tabla tabla-compacta"><thead><tr><th>Unidad</th><th>Alumnos</th><th>Certificados</th><th>Horas</th></tr></thead>
          <tbody>${r.por_unidad.map((u) => `<tr><td>${esc(u.unidad)}</td><td>${u.alumnos}</td><td>${u.certificados}</td><td>${u.horas}</td></tr>`).join('')}</tbody></table></div>` : '<p class="nota">Sin actividad.</p>'}
        <h3 class="area-titulo">Por curso</h3>
        ${r.por_curso.length ? `<div class="tabla-envoltura"><table class="tabla tabla-compacta"><thead><tr><th>Curso</th><th>Inscripciones</th><th>Certificados</th></tr></thead>
          <tbody>${r.por_curso.map((x) => `<tr><td>${esc(x.curso)}</td><td>${x.inscripciones}</td><td>${x.certificados}</td></tr>`).join('')}</tbody></table></div>` : '<p class="nota">Sin actividad.</p>'}
      </section>` : ''}
    </div>`);
    const f = document.getElementById('f-informe');
    f.querySelectorAll('[data-per]').forEach((b) => { b.onclick = () => {
      const [d, h] = periodoRapido(b.dataset.per); f.desde.value = d; f.hasta.value = h;
    }; });
    const leer = () => { g.periodo = [f.desde.value, f.hasta.value]; g.obs = f.obs.value.trim(); };
    f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async () => {
      leer();
      if (g.periodo[0] > g.periodo[1]) throw new Error('La fecha «desde» es posterior a «hasta».');
      const lema = f.lema.value.trim(), lugar = f.lugar.value.trim();
      if (lema !== g.lema) { await API.guardarAjuste('lema', lema).catch(() => {}); g.lema = lema; }
      if (lugar !== g.lugar) { await API.guardarAjuste('lugar', lugar).catch(() => {}); g.lugar = lugar; }
      g.datos = await API.adminInforme(g.periodo[0], g.periodo[1]);
      pintarInforme();
    }); };
    const b = document.getElementById('btn-pdf-informe');
    if (b) b.onclick = async () => {
      leer();
      const t = b.textContent; b.disabled = true; b.textContent = 'Generando PDF…';
      try { await Certificado.preparar(); pdfInforme(g); }
      catch (e) { avisar('No se pudo generar el PDF: ' + e.message, 'error'); }
      finally { b.disabled = false; b.textContent = t; }
    };
  }

  // Nota en A4: Times 12, márgenes izq. 4 cm, der. 1,5 cm, sup. e inf. 2,5 cm
  function pdfInforme(g) {
    const r = g.datos;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const IZQ = 40, DER = 210 - 15, SUP = 25, INF = 297 - 25, ANCHO = DER - IZQ, LH = 6;
    let y = SUP;
    const num = (n) => Number(n || 0).toLocaleString('es-AR');
    const fuente = (estilo = 'normal', tam = 12) => { doc.setFont('times', estilo); doc.setFontSize(tam); };
    const salto = (alto) => { if (y + alto > INF - 8) { doc.addPage(); y = SUP; membrete(); } };
    const membrete = () => {
      if (!g.lema) return;
      fuente('italic', 10); doc.setTextColor(60);
      doc.text(`"${g.lema}"`, IZQ + ANCHO / 2, 15, { align: 'center', maxWidth: ANCHO });
      doc.setTextColor(0);
    };
    const parrafo = (texto, { sangria = 0, estilo = 'normal' } = {}) => {
      fuente(estilo);
      const lineas = doc.splitTextToSize(texto, ANCHO - sangria);
      lineas.forEach((ln, i) => {
        salto(LH);
        const ultima = i === lineas.length - 1;
        doc.text(ln, IZQ + sangria, y, ultima ? {} : { align: 'justify', maxWidth: ANCHO - sangria });
        y += LH;
      });
    };
    const punto = (n, titulo, texto) => {
      salto(LH * 2);
      fuente('bold'); const et = `${n}. ${titulo}`; doc.text(et, IZQ, y);
      const w = doc.getTextWidth(et) + 2.2;
      fuente('normal');
      const primera = doc.splitTextToSize(texto, ANCHO - w)[0] || '';
      const resto = texto.slice(primera.length).trim();
      doc.text(primera, IZQ + w, y, resto ? { align: 'justify', maxWidth: ANCHO - w } : {}); y += LH;
      if (resto) parrafo(resto);
      y += 2;
    };
    const tabla = (cab, filas, anchos) => {
      const x0 = IZQ; const alto = 7;
      const fila = (celdas, negrita) => {
        salto(alto);
        fuente(negrita ? 'bold' : 'normal', 11);
        let x = x0;
        celdas.forEach((t, i) => {
          doc.rect(x, y - 5, anchos[i], alto);
          const txt = doc.splitTextToSize(String(t), anchos[i] - 3)[0];
          doc.text(txt, i ? x + anchos[i] - 2 : x + 2, y, i ? { align: 'right' } : {});
          x += anchos[i];
        });
        y += alto;
      };
      fila(cab, true); filas.forEach((f) => fila(f, false));
      y += 3;
    };

    membrete();
    fuente('normal');
    const hoy = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.text(`${g.lugar ? g.lugar + ', ' : ''}${hoy}`, DER, y, { align: 'right' }); y += LH * 2;
    fuente('bold');
    const tit = `INFORME DE ACTIVIDAD – ${M.nombre.toUpperCase()}`;
    doc.text(tit, IZQ + ANCHO / 2, y, { align: 'center' });
    const tw = doc.getTextWidth(tit); doc.setLineWidth(0.3); doc.line(IZQ + (ANCHO - tw) / 2, y + 1, IZQ + (ANCHO + tw) / 2, y + 1);
    y += LH * 2;

    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    let n = 1;
    punto(n++, 'OBJETO:', `Informar la actividad de ${M.nombre}, iniciativa personal de capacitación gratuita para el personal, durante el período comprendido entre el ${fechaLargaDia(r.desde)} y el ${fechaLargaDia(r.hasta)}.`);
    punto(n++, 'PARTICIPACIÓN:', `Al cierre del período hay ${num(r.cuentas_total)} cuentas habilitadas, ${num(r.cuentas_nuevas)} de ellas creadas en el período. Se registraron ${num(r.inscripciones)} inscripciones a cursos y ${num(r.activos)} alumnos estudiaron material en la plataforma.`);
    punto(n++, 'RESULTADOS:', `Se rindieron ${num(r.examenes)} exámenes finales, de los cuales ${num(r.aprobados)} fueron aprobados. Se emitieron ${num(r.certificados)} certificados de curso, equivalentes a ${num(r.horas)} horas de capacitación${r.rutas ? `, y ${num(r.rutas)} certificados de ruta de formación` : ''}. Los alumnos realizaron ${num(r.consultas)} consultas, de las cuales ${num(r.consultas_respondidas)} fueron respondidas.`);
    punto(n++, 'OPINIÓN Y APLICACIÓN:', (r.opinion.n
      ? `En la encuesta de cierre (${num(r.opinion.n)} respuestas) los alumnos calificaron la utilidad de los cursos con ${String(r.opinion.utilidad).replace('.', ',')} sobre 5 y su intención de aplicarlos con ${String(r.opinion.aplicara).replace('.', ',')} sobre 5. `
      : 'No se registraron respuestas a la encuesta de cierre en el período. ') + (r.impacto.n
      ? `En la consulta realizada a los 60 días de aprobar, el ${pct(r.impacto.aplicaron, r.impacto.n)} % de quienes respondieron (${num(r.impacto.n)}) manifestó haber aplicado lo aprendido en su trabajo.`
      : 'No se registraron respuestas a la consulta de aplicación a los 60 días en el período.'));
    punto(n++, 'DETALLE:', 'La distribución por unidad se presenta en el Anexo 1 y la distribución por curso en el Anexo 2.');
    if (g.obs) punto(n++, 'OBSERVACIONES:', g.obs);

    salto(LH * 5); y += LH * 3;
    fuente('normal');
    const xf = IZQ + ANCHO * 0.62;
    doc.text(M.responsable, xf, y, { align: 'center' }); y += LH;
    doc.text(`Responsable de ${M.nombre}`, xf, y, { align: 'center' });

    const anexo = (numero, titulo, cab, filas, anchos) => {
      doc.addPage(); y = SUP; membrete();
      fuente('bold'); doc.text(`ANEXO ${numero}`, IZQ + ANCHO / 2, y, { align: 'center' }); y += LH;
      doc.text(titulo, IZQ + ANCHO / 2, y, { align: 'center' }); y += LH * 2;
      if (filas.length) tabla(cab, filas, anchos); else { parrafo('Sin actividad en el período.'); }
    };
    anexo(1, 'ACTIVIDAD POR UNIDAD', ['Unidad', 'Alumnos', 'Certificados', 'Horas'],
      r.por_unidad.map((u) => [u.unidad, u.alumnos, u.certificados, u.horas]), [ANCHO - 81, 27, 30, 24]);
    anexo(2, 'ACTIVIDAD POR CURSO', ['Curso', 'Inscripciones', 'Certificados'],
      r.por_curso.map((x) => [x.curso, x.inscripciones, x.certificados]), [ANCHO - 60, 30, 30]);

    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i); fuente('normal', 8); doc.setTextColor(90);
      doc.text(M.aviso, IZQ, 297 - 12, { maxWidth: ANCHO - 20 });
      doc.text(`${i} / ${total}`, DER, 297 - 12, { align: 'right' });
      doc.setTextColor(0);
    }
    doc.save(`Informe_${M.nombre.replace(/\s+/g, '_')}_${r.desde}_a_${r.hasta}.pdf`);
  }

  // =================================================================
  //  FASE 5 · COPIA DE SEGURIDAD
  // =================================================================
  function cargarLib(src) {
    return new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = Object.assign(document.createElement('script'), { src, onload: res, onerror: () => rej(new Error('No se pudo cargar la librería')) });
      document.head.appendChild(s);
    });
  }
  function bajarArchivo(blob, nombre) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: nombre });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const HOJAS_COPIA = ['perfiles', 'inscripciones', 'progreso', 'intentos', 'certificados', 'certificados_ruta', 'repasos',
    'encuestas', 'impacto', 'consultas', 'respuestas', 'entregas', 'preguntas'];

  function pintarCopia() {
    const p = admin.pend || {};
    const dl = p.ultimo_latido ? haceDias(p.ultimo_latido) : null;
    const dc = p.ultima_copia ? haceDias(p.ultima_copia) : null;
    const estadoLatido = dl == null ? ['mal', 'Todavía no llegó ninguna señal automática. Activá la tarea de GitHub (ver el instructivo).']
      : dl > 4 ? ['mal', `La última señal fue hace ${dl} días. Revisá en GitHub, pestaña Actions, que la tarea siga activa.`]
      : ['bien', `Funcionando. Última señal: ${dl === 0 ? 'hoy' : dl === 1 ? 'ayer' : `hace ${dl} días`}.`];
    const estadoCopia = dc == null ? ['mal', 'Nunca descargaste una copia.']
      : dc > 30 ? ['mal', `La última copia es de hace ${dc} días. Conviene una por mes.`]
      : ['bien', `Última copia: ${dc === 0 ? 'hoy' : `hace ${dc} días`} (${fecha(p.ultima_copia)}).`];
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('copia')}
      <div class="estado-servicio">
        <article class="panel estado-${estadoLatido[0]}"><h2 class="titulo-seccion">Base de datos activa</h2>
          <p>${estadoLatido[1]}</p>
          <p class="nota">El plan gratuito de Supabase pausa el proyecto si pasa una semana sin uso. Una tarea de GitHub le da una señal cada 3 días.</p></article>
        <article class="panel estado-${estadoCopia[0]}"><h2 class="titulo-seccion">Copia de seguridad</h2>
          <p>${estadoCopia[1]}</p>
          <p class="nota">El plan gratuito no guarda copias automáticas. La copia incluye cuentas, inscripciones, avance, exámenes (sin respuestas), certificados, encuestas, consultas, entregas y el banco de preguntas.
            No incluye las notas personales de los alumnos ni los archivos subidos.</p>
          <div class="acciones"><button class="boton boton-senal" type="button" id="btn-copia-xlsx">Descargar copia (Excel)</button>
            <button class="boton boton-claro" type="button" id="btn-copia-json">Copia completa (JSON)</button></div>
        </article>
      </div>
      <p class="aviso-bloque">La copia tiene <strong>datos personales</strong> (Ley 25.326). Guardala en un pendrive o carpeta personal protegida.
        No la subas a sitios públicos ni la compartas.</p>
      ${seccionVideos(admin.mant ? admin.mant[0] : null)}
      ${seccionCalidadExamenes(admin.mant ? admin.mant[1] : [])}
    </div>`);
    activarVideos();
    const bajar = async (boton, formato) => {
      const t = boton.textContent; boton.disabled = true; boton.textContent = 'Preparando…';
      try {
        const d = await API.adminCopia();
        const sello = isoDia(new Date());
        if (formato === 'json') {
          bajarArchivo(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), `copia-academia-${sello}.json`);
        } else {
          await cargarLib('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
          const X = window.XLSX; const wb = X.utils.book_new();
          const plano = (v) => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v;
          X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([
            [`Copia de ${M.nombre}`], [`Generada: ${new Date(d.generada).toLocaleString('es-AR')}`],
            ['Contiene datos personales (Ley 25.326): guardala en un lugar protegido.'], [],
            ['Hoja', 'Registros'], ...HOJAS_COPIA.map((h) => [h, (d[h] || []).length])]), 'Leeme');
          HOJAS_COPIA.forEach((h) => {
            const filas = (d[h] || []).map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, plano(v)])));
            X.utils.book_append_sheet(wb, filas.length ? X.utils.json_to_sheet(filas) : X.utils.aoa_to_sheet([['(sin registros)']]), h.slice(0, 31));
          });
          X.writeFile(wb, `copia-academia-${sello}.xlsx`);
        }
        admin.pend = { ...admin.pend, ultima_copia: new Date().toISOString() };
        avisar('Copia descargada. Guardala en un lugar seguro.');
        pintarCopia();
      } catch (e) { avisar(e.message, 'error'); boton.disabled = false; boton.textContent = t; }
    };
    document.getElementById('btn-copia-xlsx').onclick = (ev) => bajar(ev.target, 'xlsx');
    document.getElementById('btn-copia-json').onclick = (ev) => bajar(ev.target, 'json');
  }

  // =================================================================
  //  FASE 5 · CONSTANCIA SEMANAL
  // =================================================================
  function calcularConstancia(k) {
    const base = new Date((k.hoy || isoDia(new Date())) + 'T12:00:00');
    const lunes = (d) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
    const mas = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const dias = new Set((k.dias || []).map(String));
    const libres = new Set((k.libres || []).map(String));
    const cuenta = (l) => [0, 1, 2, 3, 4, 5, 6].filter((i) => dias.has(isoDia(mas(l, i)))).length;
    const meta = k.meta || 3;
    const cumple = (l) => cuenta(l) >= meta || libres.has(isoDia(l));
    const l0 = lunes(base);
    let racha = 0; let w = mas(l0, -7);
    while (racha < 12 && cumple(w)) { racha++; w = mas(w, -7); }
    if (cumple(l0)) racha++;
    const semana = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = mas(l0, i); return { iso: isoDia(d), hecho: dias.has(isoDia(d)), futuro: d > base, hoy: isoDia(d) === isoDia(base) }; });
    const libreMes = [...libres].some((s) => s.slice(0, 7) === isoDia(l0).slice(0, 7));
    return { meta, esta: cuenta(l0), semana, racha, libreHoy: libres.has(isoDia(l0)), libreMes };
  }

  function bloqueConstancia(k) {
    if (!k) return '';
    const s = calcularConstancia(k);
    const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    const logrado = s.esta >= s.meta;
    return `<section class="envoltura constancia" aria-label="Mi semana de estudio">
      <div class="constancia-caja">
        <div>
          <h2 class="titulo-seccion">Mi semana</h2>
          <p class="constancia-txt">${s.libreHoy ? 'Semana libre: no corta tu constancia.' : logrado ? `¡Meta cumplida! ${s.esta} de ${s.meta} días.` : `${s.esta} de ${s.meta} días esta semana.`}
            ${s.racha > 1 ? ` <strong>${s.racha} semanas seguidas</strong> cumpliendo tu meta.` : ''}</p>
        </div>
        <ol class="constancia-dias">${s.semana.map((d, i) => `<li class="${d.hecho ? 'si' : ''} ${d.hoy ? 'hoy' : ''} ${d.futuro ? 'futuro' : ''}" title="${fechaLargaDia(d.iso)}${d.hecho ? ': estudiaste' : ''}"><span>${LETRAS[i]}</span></li>`).join('')}</ol>
        <div class="constancia-ajustes">
          <label>Meta: <select id="sel-meta" aria-label="Días por semana">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${n === s.meta ? 'selected' : ''}>${n} día${n === 1 ? '' : 's'} por semana</option>`).join('')}</select></label>
          ${s.libreHoy ? '' : s.libreMes ? '<small>Ya usaste la semana libre de este mes.</small>'
            : '<button type="button" class="enlace-boton" id="btn-libre" title="Para guardias, comisiones o licencias: una por mes">Tomar semana libre</button>'}
        </div>
      </div>
    </section>`;
  }
  function activarConstancia() {
    const sel = document.getElementById('sel-meta');
    if (sel) sel.onchange = async () => { try { await API.fijarMeta(Number(sel.value)); avisar('Meta actualizada.'); vistaInicio(); } catch (e) { avisar(e.message, 'error'); } };
    const b = document.getElementById('btn-libre');
    if (b) b.onclick = async () => { try { await API.tomarSemanaLibre(); avisar('Listo: esta semana no corta tu constancia.'); vistaInicio(); } catch (e) { avisar(e.message, 'error'); } };
  }

  // =================================================================
  //  FASE 5 · ESCUCHAR EL MATERIAL
  // =================================================================
  const lector = { partes: [], i: 0, activo: false, velocidad: Number(leerLocal('lector-velocidad')) || 1 };
  const hayVoz = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  function vozEspanol() {
    const v = speechSynthesis.getVoices();
    return v.find((x) => /^es[-_]AR/i.test(x.lang)) || v.find((x) => /^es[-_](419|UY|CL|MX|US)/i.test(x.lang)) || v.find((x) => /^es/i.test(x.lang)) || null;
  }
  function detenerLectura() {
    lector.activo = false; lector.partes = []; lector.i = 0;
    if (hayVoz()) speechSynthesis.cancel();
    const b = document.getElementById('btn-escuchar'); if (b) { b.textContent = 'Escuchar'; b.setAttribute('aria-pressed', 'false'); }
    const d = document.getElementById('btn-detener'); if (d) d.hidden = true;
  }
  function partirTexto(t) {
    const frases = t.replace(/\s*\n+\s*/g, '. ').replace(/\.\s*\./g, '.').split(/(?<=[.!?:;])\s+/);
    const out = []; let acc = '';
    frases.forEach((f) => { if ((acc + ' ' + f).length > 220) { if (acc) out.push(acc); acc = f; } else acc = acc ? acc + ' ' + f : f; });
    if (acc) out.push(acc);
    return out.filter((x) => /\w/.test(x));
  }
  function leerSiguiente() {
    if (!lector.activo || lector.i >= lector.partes.length) return detenerLectura();
    const u = new SpeechSynthesisUtterance(lector.partes[lector.i]);
    u.lang = 'es-AR'; const v = vozEspanol(); if (v) u.voice = v;
    u.rate = lector.velocidad;
    u.onend = () => { lector.i++; leerSiguiente(); };
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') { lector.i++; leerSiguiente(); } };
    speechSynthesis.speak(u);
  }
  function activarLector() {
    const b = document.getElementById('btn-escuchar');
    if (!b) return;
    if (!hayVoz()) { b.closest('.lector').hidden = true; return; }
    const d = document.getElementById('btn-detener');
    const sel = document.getElementById('sel-velocidad');
    sel.value = String(lector.velocidad);
    sel.onchange = () => {
      lector.velocidad = Number(sel.value); guardarLocal('lector-velocidad', lector.velocidad);
      if (lector.activo && !speechSynthesis.paused) { speechSynthesis.cancel(); setTimeout(leerSiguiente, 60); }
    };
    b.onclick = () => {
      if (lector.activo && !speechSynthesis.paused) { speechSynthesis.pause(); b.textContent = 'Continuar'; return; }
      if (lector.activo && speechSynthesis.paused) { speechSynthesis.resume(); b.textContent = 'Pausar'; return; }
      const el = document.getElementById('material');
      lector.partes = partirTexto(el ? el.innerText : '');
      if (!lector.partes.length) return avisar('Este material no tiene texto para leer.', 'error');
      lector.i = 0; lector.activo = true; speechSynthesis.cancel();
      b.textContent = 'Pausar'; b.setAttribute('aria-pressed', 'true'); d.hidden = false;
      leerSiguiente();
    };
    d.onclick = detenerLectura;
  }

  // =================================================================
  //  FASE 5 · NOTAS PERSONALES
  // =================================================================
  function bloqueNota(nota) {
    return `<details class="mis-notas" ${nota ? 'open' : ''}>
      <summary>Mis notas de este material${nota ? ' <span class="chip chip-gris">Con nota</span>' : ''}</summary>
      <textarea id="txt-nota" rows="5" maxlength="5000" placeholder="Anotá lo que quieras recordar. Solo vos lo ves.">${esc(nota?.texto || '')}</textarea>
      <p class="nota"><span id="nota-estado">${nota?.pendiente ? 'Se guardará cuando vuelva internet.' : nota ? 'Guardada.' : 'Se guarda sola mientras escribís.'}</span>
        No anotes datos reservados ni personales.</p>
    </details>`;
  }
  function activarNota(materialId) {
    const t = document.getElementById('txt-nota'); if (!t) return;
    const e = document.getElementById('nota-estado');
    let previo = t.value, reloj = null;
    const guardar = async () => {
      clearTimeout(reloj);
      if (t.value === previo) return;
      const v = t.value; e.textContent = 'Guardando…';
      try {
        const r = await API.guardarNota(materialId, v);
        previo = v; e.textContent = r === 'pendiente' ? 'Sin conexión: se guardará cuando vuelva internet.' : 'Guardada.';
      } catch (er) { e.textContent = 'No se pudo guardar: ' + er.message; }
    };
    t.oninput = () => { clearTimeout(reloj); e.textContent = 'Escribiendo…'; reloj = setTimeout(guardar, 1200); };
    t.onblur = guardar;
    window.addEventListener('hashchange', guardar, { once: true });
  }

  async function vistaNotas(slug) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const [mats, notas] = await Promise.all([API.materiales(c.id), API.misNotas()]);
    const por = Object.fromEntries(notas.map((n) => [n.material_id, n]));
    mats.sort((a, b) => a.modulos.orden - b.modulos.orden || a.orden - b.orden);
    const con = mats.filter((m) => por[m.id]);
    pintar(`<div class="envoltura angosta bloque">
      <p class="volver"><a href="#/aula/${esc(slug)}">${esc(c.titulo)}</a></p>
      <h1 class="titulo-grande">Mis notas</h1>
      <p class="bajada">${esc(c.titulo)}</p>
      ${con.length ? `<div class="acciones"><button class="boton" type="button" id="btn-notas-txt">Descargar (.txt)</button>
        <button class="boton boton-claro" type="button" onclick="window.print()">Imprimir</button></div>
        ${c.modulos.map((mo) => { const ms = con.filter((m) => m.modulo_id === mo.id); return ms.length ? `<section class="seccion-panel">
          <h2 class="area-titulo">Módulo ${mo.orden}: ${esc(mo.titulo)}</h2>
          ${ms.map((m) => `<article class="nota-tarjeta"><h3><a href="#/aula/${esc(slug)}/${m.id}">${esc(m.titulo)}</a></h3>
            <p>${textoLibre(por[m.id].texto)}</p>${por[m.id].actualizada ? `<small>${fecha(por[m.id].actualizada)}</small>` : '<small>Pendiente de guardar</small>'}</article>`).join('')}
        </section>` : ''; }).join('')}`
      : '<div class="panel"><p>Todavía no tenés notas en este curso. Abrí «Mis notas de este material» debajo de cada lectura.</p></div>'}
    </div>`);
    const b = document.getElementById('btn-notas-txt');
    if (b) b.onclick = () => {
      const txt = [`${M.nombre} · Mis notas · ${c.titulo}`, ''].concat(...c.modulos.map((mo) => {
        const ms = con.filter((m) => m.modulo_id === mo.id);
        return ms.length ? [`== Módulo ${mo.orden}: ${mo.titulo}`, ...ms.flatMap((m) => [`-- ${m.titulo}`, por[m.id].texto, ''])] : [];
      })).join('\r\n');
      bajarArchivo(new Blob(['\ufeff' + txt], { type: 'text/plain;charset=utf-8' }), `Notas_${slug}.txt`);
    };
  }

  // =================================================================
  //  FASE 5 · EDITOR DEL BANCO DE PREGUNTAS
  // =================================================================
  // ---------- Fase 6: análisis de preguntas ----------
  const ALERTAS = {
    clave: ['Revisar la respuesta marcada', 'Una opción incorrecta se elige más que la correcta. Puede que la respuesta marcada esté mal, o que la pregunta sea ambigua.'],
    confunde: ['Confunde a los que saben', 'La aciertan menos los que aprobaron que los que no. Suele pasar con preguntas ambiguas o con «trampa».'],
    dificil: ['Muy difícil', 'La acierta el 30 % o menos. Revisá si el tema está bien explicado en el material.'],
    facil: ['Muy fácil', 'La acierta el 95 % o más. No ayuda a distinguir quién aprendió: podés hacerla más exigente.'],
    bien: ['Funciona bien', ''],
    pocos: ['Pocas respuestas', 'Necesita al menos 5 respuestas para analizarse.'],
  };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  function bloqueAnalisis(p, a) {
    const ops = p.opciones.map((o, k) => {
      const n = a ? Number(a.elegidas[String(k)] || 0) : 0;
      const pc = a ? pct(n, a.veces) : 0;
      return `<li class="${k === p.correcta ? 'correcta' : ''}"><span class="op-texto">${esc(o)}${k === p.correcta ? ' <span class="chip chip-ok">Correcta</span>' : ''}</span>
        ${a && a.veces ? `<span class="op-barra" title="${n} de ${a.veces}"><span style="width:${pc}%"></span></span><span class="op-pct">${pc} %</span>` : ''}</li>`;
    }).join('');
    if (!a) return `<ul class="opciones-analisis">${ops}</ul>`;
    const [titulo, ayuda] = ALERTAS[a.alerta] || ['', ''];
    return `<p class="analisis-linea"><span class="chip al-${a.alerta}">${titulo}</span>
        Acierto <strong>${pct(a.aciertos, a.veces)} %</strong> en ${a.veces} respuesta${a.veces === 1 ? '' : 's'}${a.en_blanco ? ` · ${a.en_blanco} en blanco` : ''}
        ${a.veces_aprob && a.veces_reprob ? ` · aprobados ${pct(a.aciertos_aprob, a.veces_aprob)} %, no aprobados ${pct(a.aciertos_reprob, a.veces_reprob)} %` : ''}</p>
      ${ayuda && a.alerta !== 'bien' ? `<p class="nota analisis-ayuda">${ayuda}</p>` : ''}
      <ul class="opciones-analisis">${ops}</ul>`;
  }

  // ---------- Fase 6: videos de YouTube ----------
  function seccionVideos(v) {
    if (!v) return '';
    const dv = v.ultimo_control ? haceDias(v.ultimo_control) : null;
    const est = dv == null ? 'mal' : v.problemas.length || dv > 40 ? 'mal' : 'bien';
    const txt = dv == null ? 'El control mensual todavía no corrió. Activá la tarea «Controlar videos» en GitHub (ver el instructivo).'
      : v.problemas.length ? `${v.problemas.length} video${v.problemas.length === 1 ? '' : 's'} con problemas (control ${dv === 0 ? 'de hoy' : `de hace ${dv} días`}).`
      : `Los ${v.ok} videos funcionan (control ${dv === 0 ? 'de hoy' : `de hace ${dv} días`}).`;
    return `<section class="panel estado-${est} seccion-videos">
      <h2 class="titulo-seccion">Videos de YouTube</h2>
      <p><strong>${txt}</strong></p>
      <p class="nota">Una tarea de GitHub revisa los ${v.total} videos el día 1 de cada mes. Para revisarlos ahora: GitHub, pestaña Actions,
        «Controlar videos», Run workflow.${v.sin_revisar ? ` Hay ${v.sin_revisar} sin revisar todavía.` : ''}</p>
      ${v.problemas.length ? `<ul class="videos-problema">${v.problemas.map((p) => `<li>
        <p><span class="chip ${p.estado === 'caido' ? 'chip-vencido' : 'chip-pendiente'}">${p.estado === 'caido' ? 'Borrado' : 'Privado o bloqueado'}</span>
          <a href="https://www.youtube.com/watch?v=${esc(p.video_id)}" target="_blank" rel="noopener noreferrer">Abrir en YouTube</a></p>
        ${(p.usos || []).map((u) => `<div class="video-uso"><p><strong>${esc(u.curso)}</strong> · módulo ${u.modulo} ·
            <a href="#/aula/${esc(u.slug)}/${u.material_id}">${esc(u.material)}</a></p>
          ${u.tipo === 'video' && !u.en_texto ? `<form class="video-cambiar" data-material="${u.material_id}">
            <input name="url" type="url" required placeholder="Pegá el enlace del video de reemplazo (https://www.youtube.com/watch?v=…)" aria-label="Nuevo enlace">
            <button class="boton-chico" type="submit">Reemplazar</button></form>`
          : '<p class="nota">El enlace está dentro del texto de la lectura: avisá y se reemplaza en el material.</p>'}</div>`).join('')}
      </li>`).join('')}</ul>
      <p class="nota">Buscá en YouTube un video público sobre el mismo tema, en español, de una fuente confiable. Al reemplazarlo deja de figurar en esta lista.</p>` : ''}
    </section>`;
  }
  function activarVideos() {
    $main.querySelectorAll('form.video-cambiar').forEach((f) => { f.onsubmit = async (ev) => {
      ev.preventDefault();
      const b = f.querySelector('button'); b.disabled = true;
      try {
        await API.adminCambiarVideo(f.dataset.material, f.url.value.trim());
        avisar('Video reemplazado. El próximo control lo va a revisar.');
        vistaAdmin('copia');
      } catch (e) { avisar(e.message, 'error'); b.disabled = false; }
    }; });
  }
  function seccionCalidadExamenes(lista) {
    const con = (lista || []).filter((x) => x.revisar || x.faciles);
    return `<section class="panel seccion-videos">
      <h2 class="titulo-seccion">Calidad de los exámenes</h2>
      ${con.length ? `<div class="tabla-envoltura"><table class="tabla tabla-compacta"><thead><tr><th>Curso</th><th>Para revisar</th><th>Respuesta dudosa</th><th>Muy fáciles</th><th></th></tr></thead>
        <tbody>${con.map((x) => `<tr><td>${esc(x.titulo)}</td><td>${x.revisar || '—'}</td><td>${x.clave ? `<strong class="texto-alerta">${x.clave}</strong>` : '—'}</td>
          <td>${x.faciles || '—'}</td><td><a class="boton-chico" href="#/admin/preguntas/${esc(x.slug)}">Ver preguntas</a></td></tr>`).join('')}</tbody></table></div>`
        : '<p>No hay preguntas para revisar. Se analizan a medida que los alumnos rinden.</p>'}
    </section>`;
  }

  async function vistaPreguntas(slug, editar) {
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const [pregs0, uso, analisis] = await Promise.all([API.adminPreguntas(c.id), API.adminUsoPreguntas(c.id).catch(() => ({})),
      API.adminAnalisisPreguntas(c.id).catch(() => ({}))]);
    const orden = leerLocal('orden-preguntas') || 'revisar';
    const PRIOR = { clave: 0, confunde: 1, dificil: 2, facil: 3, bien: 4, pocos: 5 };
    const pregs = orden === 'revisar'
      ? pregs0.slice().sort((a, b) => (PRIOR[(analisis[a.id] || {}).alerta] ?? 6) - (PRIOR[(analisis[b.id] || {}).alerta] ?? 6))
      : pregs0;
    const cuenta = (al) => pregs0.filter((p) => (analisis[p.id] || {}).alerta === al).length;
    const nRevisar = cuenta('clave') + cuenta('confunde') + cuenta('dificil');
    const activas = pregs.filter((p) => p.activa !== false).length;
    const formPregunta = (p) => {
      const ops = p ? p.opciones.slice() : ['', '', '', ''];
      return `<form class="panel formulario editor-pregunta" data-id="${p ? p.id : ''}">
        <label class="campo"><span>Enunciado</span><textarea name="enunciado" rows="3" maxlength="1000" required>${esc(p?.enunciado || '')}</textarea></label>
        <fieldset class="campo"><legend>Opciones <small>(marcá la correcta; de 2 a 6)</small></legend>
          <ol class="editor-opciones">${ops.map((o, k) => `<li><input type="radio" name="correcta" value="${k}" ${p ? (k === p.correcta ? 'checked' : '') : k === 0 ? 'checked' : ''} aria-label="Correcta">
            <input name="op" value="${esc(o)}" maxlength="400" placeholder="Opción ${k + 1}">
            <button type="button" class="enlace-boton" data-quitar title="Quitar opción">Quitar</button></li>`).join('')}</ol>
          <button type="button" class="enlace-boton" data-agregar>+ Agregar opción</button>
        </fieldset>
        <label class="check-visto"><input type="checkbox" name="activa" ${p?.activa === false ? '' : 'checked'}> Activa (entra en el sorteo del examen)</label>
        <p class="form-error" role="alert"></p>
        <div class="acciones"><button class="boton boton-senal" type="submit">Guardar</button>
          <button class="boton boton-claro" type="button" data-cancelar>Cancelar</button></div>
      </form>`;
    };
    pintar(`<div class="envoltura bloque angosta">
      <p class="volver"><a href="#/curso/${esc(slug)}">${esc(c.titulo)}</a></p>
      <h1 class="titulo-seccion">Preguntas del examen</h1>
      <p class="nota">Banco de ${pregs.length} preguntas (${activas} activas). En cada intento el sistema sortea ${c.examen_preguntas || 0}
        y mezcla las opciones. Duración ${c.examen_minutos || 0} min, nota mínima ${c.examen_nota_minima || 0} %,
        ${c.examen_intentos || 0} intentos${c.requiere_proyecto ? ', con proyecto final' : ''}.</p>
      ${activas < (c.examen_preguntas || 0) ? `<p class="aviso-bloque">Hay menos preguntas activas (${activas}) que las que sortea el examen (${c.examen_preguntas}). Cada examen va a tener ${activas}.</p>` : ''}
      <p class="nota">Las preguntas que ya salieron en algún examen no se pueden borrar (se perdería el registro): desactivalas.</p>
      <section class="panel resumen-analisis">
        <h2 class="titulo-seccion">Análisis de las preguntas</h2>
        ${Object.keys(analisis).length ? `<ul class="analisis-totales">
          <li class="al-clave"><strong>${cuenta('clave')}</strong> respuesta posiblemente mal marcada</li>
          <li class="al-confunde"><strong>${cuenta('confunde')}</strong> confunden a los que aprueban</li>
          <li class="al-dificil"><strong>${cuenta('dificil')}</strong> muy difíciles</li>
          <li class="al-facil"><strong>${cuenta('facil')}</strong> muy fáciles</li>
          <li class="al-bien"><strong>${cuenta('bien')}</strong> funcionan bien</li>
          <li class="al-pocos"><strong>${pregs0.length - Object.values(analisis).filter((a) => a.alerta !== 'pocos').length}</strong> con pocas respuestas todavía</li></ul>
          <p class="nota">Se calcula con todos los exámenes entregados. Una pregunta necesita al menos 5 respuestas para analizarse.
            Si corregís la respuesta marcada, las notas ya puestas no cambian.</p>`
          : '<p class="nota">Todavía nadie rindió este examen. El análisis aparece cuando haya exámenes entregados.</p>'}
        <label class="orden-preguntas">Mostrar: <select id="sel-orden"><option value="revisar" ${orden === 'revisar' ? 'selected' : ''}>Primero las que hay que revisar</option>
          <option value="original" ${orden === 'original' ? 'selected' : ''}>En el orden del banco</option></select></label>
      </section>
      <div class="acciones"><button class="boton" type="button" id="btn-nueva">+ Agregar pregunta</button></div>
      <div id="nueva"></div>
      <ol class="banco-preguntas">${pregs.map((p) => `
        <li data-id="${p.id}" class="${p.activa === false ? 'inactiva' : ''}">
          <p class="banco-enunciado">${esc(p.enunciado)} ${p.activa === false ? '<span class="chip chip-gris">Inactiva</span>' : ''}</p>
          ${bloqueAnalisis(p, analisis[p.id])}
          <p class="banco-acciones"><small>${uso[p.id] ? `Salió en ${uso[p.id]} examen${uso[p.id] === 1 ? '' : 'es'}` : 'Todavía no salió'}</small>
            <button type="button" class="enlace-boton" data-editar>Editar</button>
            <button type="button" class="enlace-boton" data-activar>${p.activa === false ? 'Activar' : 'Desactivar'}</button>
            ${uso[p.id] ? '' : '<button type="button" class="enlace-boton peligro" data-borrar>Borrar</button>'}</p>
        </li>`).join('')}
      </ol>
    </div>`);
    const recargar = () => vistaPreguntas(slug);
    document.getElementById('sel-orden').onchange = (ev) => { guardarLocal('orden-preguntas', ev.target.value); recargar(); };
    const activarForm = (f, p) => {
      const lista = f.querySelector('.editor-opciones');
      const renumerar = () => lista.querySelectorAll('li').forEach((li, k) => { li.querySelector('[type=radio]').value = k; li.querySelector('[name=op]').placeholder = `Opción ${k + 1}`; });
      f.querySelector('[data-agregar]').onclick = () => {
        if (lista.children.length >= 6) return avisar('Hasta 6 opciones.', 'error');
        const li = lista.lastElementChild.cloneNode(true);
        li.querySelector('[name=op]').value = ''; li.querySelector('[type=radio]').checked = false;
        lista.appendChild(li); renumerar(); enganchar();
      };
      const enganchar = () => lista.querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => {
        if (lista.children.length <= 2) return avisar('Mínimo 2 opciones.', 'error');
        b.closest('li').remove(); renumerar();
        if (!lista.querySelector('[type=radio]:checked')) lista.querySelector('[type=radio]').checked = true;
      }; });
      enganchar();
      f.querySelector('[data-cancelar]').onclick = recargar;
      f.onsubmit = (ev) => { ev.preventDefault(); enviar(f, async (d) => {
        const ops = [...f.querySelectorAll('[name=op]')].map((x) => x.value.trim());
        const enunciado = (d.get('enunciado') || '').trim();
        if (enunciado.length < 5) throw new Error('Escribí el enunciado.');
        if (ops.some((o) => !o)) throw new Error('Completá todas las opciones o quitá las vacías.');
        if (new Set(ops.map((o) => o.toLowerCase())).size !== ops.length) throw new Error('Hay opciones repetidas.');
        const cor = Number(d.get('correcta'));
        if (!(cor >= 0 && cor < ops.length)) throw new Error('Marcá cuál es la correcta.');
        if (p && uso[p.id] && p.correcta !== cor && !confirm('Esta pregunta ya salió en exámenes. Cambiar la respuesta correcta no modifica las notas ya puestas. ¿Seguir?')) return;
        await API.adminGuardarPregunta({ id: p?.id, curso_id: c.id, enunciado, opciones: ops, correcta: cor, activa: f.activa.checked });
        avisar('Pregunta guardada.'); recargar();
      }); };
    };
    document.getElementById('btn-nueva').onclick = () => {
      const cont = document.getElementById('nueva'); cont.innerHTML = formPregunta(null);
      activarForm(cont.querySelector('form'), null); cont.querySelector('textarea').focus();
    };
    $main.querySelectorAll('.banco-preguntas > li').forEach((li) => {
      const p = pregs.find((x) => x.id === li.dataset.id);
      li.querySelector('[data-editar]').onclick = () => { li.innerHTML = formPregunta(p); activarForm(li.querySelector('form'), p); };
      li.querySelector('[data-activar]').onclick = async () => {
        try { await API.adminGuardarPregunta({ ...p, activa: p.activa === false }); recargar(); } catch (e) { avisar(e.message, 'error'); }
      };
      const bb = li.querySelector('[data-borrar]');
      if (bb) bb.onclick = async () => {
        if (!confirm('¿Borrar esta pregunta? No se puede deshacer.')) return;
        try { await API.adminBorrarPregunta(p.id); avisar('Pregunta borrada.'); recargar(); } catch (e) { avisar(e.message, 'error'); }
      };
    });
    if (editar) $main.querySelector(`[data-id="${editar}"] [data-editar]`)?.click();
  }

  // ---------- Panel de administración ----------
  const admin = {
    filas: [], certs: [], perfiles: [], cursos: [], filtro: { curso: '', estado: '', texto: '' },
    filtroCert: { texto: '', estado: '' }, confirmar: null, diasInactivo: 14,
  };
  const DIA = 864e5;
  const haceDias = (d) => d ? Math.floor((Date.now() - new Date(d).getTime()) / DIA) : null;
  const nombreLista = (p) => `${p.grado ? p.grado + ' ' : ''}${p.apellido || ''}${p.nombre ? ', ' + p.nombre : ''}`;
  const enlaceFicha = (id, p) => `<a class="enlace-ficha" href="#/admin/alumno/${id}">${esc(nombreLista(p))}</a>`;
  const maxFecha = (...xs) => xs.filter(Boolean).sort().pop() || null;

  function estadoTexto(f) {
    const e = estadoInsc(f);
    if (e === 'pendiente') return 'Pendiente';
    if (e === 'rechazada') return 'Rechazada';
    return f.revocada ? 'Suspendida' : vigente(f) ? 'Vigente' : 'Vencida';
  }
  const chipEstado = (t) => `<span class="chip ${t === 'Vigente' ? 'chip-ok' : t === 'Pendiente' ? 'chip-pendiente' : 'chip-vencido'}">${t}</span>`;

  async function vistaAdmin(seccion, id) {
    if (!requiereSesion()) return;
    if (!estado.perfil?.es_admin) return error(new Error('Esta sección es solo para el responsable de los cursos.'));
    if (seccion === 'alumno') return vistaFicha(id);
    if (seccion === 'preguntas') return vistaPreguntas(id);
    if (seccion === 'informe' && admin.filas.length) return pintarInforme();
    cargando();
    const [insc, prog, mats, intentos, certs, cursos, perfiles, pend, extra] = await Promise.all([
      API.adminInscripciones(), API.adminProgreso(), API.adminTotalMateriales(),
      API.adminIntentos(), API.adminCertificados(), API.cursos(), API.adminPerfiles(),
      API.adminPendientes().catch(() => null),
      seccion === 'consultas' ? API.adminConsultas() : seccion === 'opiniones' ? Promise.all([API.adminEncuestas(), API.adminImpacto().catch(() => [])])
        : seccion === 'entregas' ? API.adminEntregas()
        : seccion === 'copia' ? Promise.all([API.adminVideos().catch(() => null), API.adminPreguntasARevisar().catch(() => [])]) : null,
    ]);
    admin.consPend = pend ? pend.consultas || 0 : 0;
    admin.pend = pend || {};
    const cursoPor = Object.fromEntries(cursos.map((c) => [c.id, c]));
    const totalPorCurso = {};
    mats.filter((m) => m.tipo !== 'video').forEach((m) => { const k = m.modulos.curso_id; totalPorCurso[k] = (totalPorCurso[k] || 0) + 1; });
    const vistosPor = {}, ultimoVisto = {};
    prog.filter((p) => p.materiales?.tipo !== 'video').forEach((p) => {
      const k = p.usuario_id + '|' + p.materiales.modulos.curso_id;
      vistosPor[k] = (vistosPor[k] || 0) + 1;
      ultimoVisto[k] = maxFecha(ultimoVisto[k], p.completado_en);
    });
    const intPor = {};
    intentos.forEach((t) => { (intPor[t.usuario_id + '|' + t.curso_id] ||= []).push(t); });
    const certPor = {};
    certs.filter((k) => k.estado !== 'anulado').forEach((k) => { certPor[k.usuario_id + '|' + k.curso_id] = k; });
    const perfilPor = Object.fromEntries(perfiles.map((p) => [p.id, p]));
    admin.filas = insc.map((i) => {
      const k = i.usuario_id + '|' + i.curso_id;
      const todos = intPor[k] || [];
      const its = todos.filter((t) => t.estado !== 'en_curso');
      const notas = its.map((t) => Number(t.nota)).filter((n) => !isNaN(n));
      const f = {
        ...i,
        perfiles: { ...i.perfiles, ...(perfilPor[i.usuario_id] || {}) },
        avance: Math.round(((vistosPor[k] || 0) / (totalPorCurso[i.curso_id] || 1)) * 100),
        actividad: maxFecha(ultimoVisto[k], ...todos.map((t) => t.iniciado_en), i.aprobada_en),
        ex: {
          usados: its.length, max: (cursoPor[i.curso_id]?.examen_intentos || 0) + (i.intentos_extra || 0),
          mejor: notas.length ? Math.max(...notas) : null, enCurso: todos.some((t) => t.estado === 'en_curso'),
          cert: certPor[k] || null,
        },
      };
      f.estadoTxt = estadoTexto(f);
      return f;
    });
    admin.certs = certs; admin.perfiles = perfiles; admin.cursos = cursos;
    admin.confirmar = null;
    if (seccion === 'consultas') return pintarConsultasAdmin(extra || []);
    if (seccion === 'opiniones') return pintarOpiniones(extra ? extra[0] : [], extra ? extra[1] : []);
    if (seccion === 'entregas') return pintarEntregasAdmin(extra || []);
    if (seccion === 'informe') return pintarInforme();
    if (seccion === 'copia') { admin.mant = extra || [null, []]; return pintarCopia(); }
    ({ inscripciones: pintarAdmin, seguimiento: pintarSeguimiento, certificados: pintarCertificadosAdmin }[seccion] || pintarSolicitudes)();
  }

  const copiaVieja = () => { const p = admin.pend || {}; return !p.ultima_copia || haceDias(p.ultima_copia) > 30; };
  function pestanasAdmin(activa) {
    const pendCuentas = admin.perfiles.filter((p) => p.estado === 'pendiente').length;
    const pendInsc = admin.filas.filter((f) => estadoInsc(f) === 'pendiente').length;
    const pendCert = admin.certs.filter((k) => k.estado === 'pendiente').length;
    const tab = (clave, href, texto, n) => `<a href="${href}" class="${activa === clave ? 'activa' : ''}" ${activa === clave ? 'aria-current="page"' : ''}>${texto}
      ${n ? `<span class="pestana-contador">${n}</span>` : ''}</a>`;
    return `<nav class="pestanas" aria-label="Secciones del panel">
      ${tab('sol', '#/admin', 'Solicitudes', pendCuentas + pendInsc)}
      ${tab('insc', '#/admin/inscripciones', 'Inscripciones', 0)}
      ${tab('seg', '#/admin/seguimiento', 'Seguimiento', 0)}
      ${tab('cert', '#/admin/certificados', 'Certificados', pendCert)}
      ${tab('cons', '#/admin/consultas', 'Consultas', admin.consPend || 0)}
      ${tab('ent', '#/admin/entregas', 'Proyectos', (admin.pend && admin.pend.entregas) || 0)}
      ${tab('opi', '#/admin/opiniones', 'Opiniones', 0)}
      ${tab('inf', '#/admin/informe', 'Informe', 0)}
      ${tab('copia', '#/admin/copia', 'Mantenimiento', copiaVieja() || (admin.pend && admin.pend.videos_problema) ? '!' : 0)}
    </nav>`;
  }

  function textoExamen(ex) {
    if (ex.cert) return ex.cert.estado === 'pendiente' ? `Aprobado · ${formatoNota(ex.mejor)} % · certificado pendiente` : `Aprobado · ${formatoNota(ex.mejor)} %`;
    if (ex.enCurso) return 'Rindiendo ahora';
    if (!ex.usados) return 'Sin rendir';
    return `${ex.usados} de ${ex.max} intentos · mejor ${formatoNota(ex.mejor)} %`;
  }

  // ---------- Solicitudes ----------
  function pintarSolicitudes() {
    const cuentas = admin.perfiles.filter((p) => p.estado === 'pendiente' && !p.es_admin);
    const rechazadas = admin.perfiles.filter((p) => p.estado === 'rechazada');
    const pedidos = admin.filas.filter((f) => estadoInsc(f) === 'pendiente')
      .sort((a, b) => new Date(a.inscripto_en) - new Date(b.inscripto_en));
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('sol')}

      <section class="seccion-panel">
        <div class="seccion-cabecera">
          <h2 class="titulo-seccion">Cuentas nuevas</h2>
          ${cuentas.length > 1 ? `<button class="boton boton-claro" type="button" id="btn-todas-cuentas">Aprobar las ${cuentas.length} cuentas</button>` : ''}
        </div>
        <p class="nota">Personas que se registraron y esperan tu aprobación. Hasta que no las apruebes no pueden pedir inscripción a ningún curso.</p>
        ${cuentas.length ? `<div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Persona</th><th>Unidad</th><th>Legajo</th><th>Se registró</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>${cuentas.map((p) => `<tr>
            <td>${enlaceFicha(p.id, p)}<br><small>${esc(p.email)}</small></td>
            <td>${esc(p.unidad) || '—'}</td><td>${esc(p.legajo) || '—'}</td>
            <td class="nw">${fecha(p.creado_en)}</td>
            <td><div class="acciones-fila">
              <button class="boton-chico boton-chico-ok" data-cuenta-si="${p.id}">Aprobar</button>
              <button class="boton-chico" data-cuenta-no="${p.id}">Rechazar</button>
            </div></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="vacio-bloque">No hay cuentas esperando aprobación.</p>'}
      </section>

      <section class="seccion-panel">
        <div class="seccion-cabecera">
          <h2 class="titulo-seccion">Inscripciones pendientes</h2>
          ${pedidos.length > 1 ? `<button class="boton boton-claro" type="button" id="btn-todas-insc">Aprobar las ${pedidos.length} inscripciones</button>` : ''}
        </div>
        <p class="nota">Al aprobar una inscripción empiezan a correr los días de acceso del curso. Si la cuenta de esa persona estaba pendiente, también queda aprobada.</p>
        ${pedidos.length ? `<div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Alumno</th><th>Unidad</th><th>Curso</th><th>Pedida</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>${pedidos.map((f) => `<tr>
            <td>${enlaceFicha(f.usuario_id, f.perfiles)}<br><small>${esc(f.perfiles.email)}${f.perfiles.estado === 'pendiente' ? ' · <strong>cuenta pendiente</strong>' : ''}</small></td>
            <td>${esc(f.perfiles.unidad) || '—'}</td>
            <td>${esc(f.cursos.titulo)}</td>
            <td class="nw">${fecha(f.inscripto_en)}</td>
            <td><div class="acciones-fila">
              <button class="boton-chico boton-chico-ok" data-insc-si="${f.id}">Aprobar</button>
              <button class="boton-chico" data-insc-no="${f.id}">Rechazar</button>
            </div></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="vacio-bloque">No hay inscripciones esperando aprobación.</p>'}
      </section>

      ${rechazadas.length ? `<details class="plegable">
        <summary>Cuentas rechazadas (${rechazadas.length})</summary>
        <div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Persona</th><th>Unidad</th><th>Se registró</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>${rechazadas.map((p) => `<tr>
            <td>${enlaceFicha(p.id, p)}<br><small>${esc(p.email)}</small></td>
            <td>${esc(p.unidad) || '—'}</td><td class="nw">${fecha(p.creado_en)}</td>
            <td><button class="boton-chico" data-cuenta-si="${p.id}">Aprobar</button></td></tr>`).join('')}</tbody>
        </table></div></details>` : ''}
    </div>`);

    $main.querySelectorAll('[data-cuenta-si]').forEach((b) => b.onclick = () => resolverCuentas([b.dataset.cuentaSi], true, b));
    $main.querySelectorAll('[data-cuenta-no]').forEach((b) => b.onclick = () => resolverCuentas([b.dataset.cuentaNo], false, b));
    $main.querySelectorAll('[data-insc-si]').forEach((b) => b.onclick = () => resolverInscripciones([b.dataset.inscSi], true, b));
    $main.querySelectorAll('[data-insc-no]').forEach((b) => b.onclick = () => resolverInscripciones([b.dataset.inscNo], false, b));
    const tc = document.getElementById('btn-todas-cuentas');
    if (tc) tc.onclick = () => resolverCuentas(cuentas.map((p) => p.id), true, tc);
    const ti = document.getElementById('btn-todas-insc');
    if (ti) ti.onclick = () => resolverInscripciones(pedidos.map((f) => f.id), true, ti);
  }

  async function resolverCuentas(ids, aprobar, boton, repintar = pintarSolicitudes) {
    if (boton) { boton.disabled = true; }
    try {
      for (const id of ids) {
        const r = await API.adminResolverCuenta(id, aprobar);
        const p = admin.perfiles.find((x) => x.id === id);
        if (p) Object.assign(p, r);
        admin.filas.filter((f) => f.usuario_id === id).forEach((f) => {
          f.perfiles.estado = r.estado;
          if (!aprobar && estadoInsc(f) === 'pendiente') { f.estado = 'rechazada'; f.estadoTxt = estadoTexto(f); }
        });
      }
      avisar(ids.length > 1 ? `${ids.length} cuentas aprobadas.` : aprobar ? 'Cuenta aprobada.' : 'Cuenta rechazada.');
      repintar(); actualizarContador();
    } catch (e) { avisar(e.message, 'error'); if (boton) boton.disabled = false; }
  }

  async function resolverInscripciones(ids, aprobar, boton, repintar = pintarSolicitudes) {
    if (boton) { boton.disabled = true; }
    try {
      for (const id of ids) {
        const r = await API.adminResolverInscripcion(id, aprobar);
        const f = admin.filas.find((x) => x.id === id);
        if (f) {
          Object.assign(f, r);
          f.estadoTxt = estadoTexto(f);
          if (aprobar) {
            f.perfiles.estado = 'aprobada';
            const p = admin.perfiles.find((x) => x.id === f.usuario_id);
            if (p) p.estado = 'aprobada';
          }
        }
      }
      avisar(ids.length > 1 ? `${ids.length} inscripciones aprobadas.` : aprobar ? 'Inscripción aprobada.' : 'Inscripción rechazada.');
      repintar(); actualizarContador();
    } catch (e) { avisar(e.message, 'error'); if (boton) boton.disabled = false; }
  }

  // ---------- Inscripciones ----------
  function filtrarAdmin() {
    const { curso, estado: est, texto } = admin.filtro;
    const t = texto.toLowerCase();
    return admin.filas.filter((f) =>
      (!curso || f.curso_id === curso) &&
      (!est || f.estadoTxt === est) &&
      (!t || [f.perfiles.nombre, f.perfiles.apellido, f.perfiles.email, f.perfiles.unidad, f.perfiles.legajo]
        .join(' ').toLowerCase().includes(t)));
  }

  function pintarAdmin() {
    const cursos = [...new Map(admin.filas.map((f) => [f.curso_id, f.cursos])).entries()];
    const filas = filtrarAdmin();
    const cuenta = (e) => admin.filas.filter((f) => f.estadoTxt === e).length;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('insc')}
      <dl class="resumen-admin">
        <div><dt>Inscripciones</dt><dd>${admin.filas.length}</dd></div>
        <div><dt>Vigentes</dt><dd>${cuenta('Vigente')}</dd></div>
        <div><dt>Pendientes de aprobar</dt><dd>${cuenta('Pendiente')}</dd></div>
        <div><dt>Aprobaron el examen</dt><dd>${admin.filas.filter((f) => f.ex.cert).length}</dd></div>
      </dl>
      <div class="filtros">
        <label class="campo"><span>Buscar</span><input id="f-texto" type="search" placeholder="Nombre, unidad, email o legajo" value="${esc(admin.filtro.texto)}"></label>
        <label class="campo"><span>Curso</span><select id="f-curso"><option value="">Todos</option>
          ${cursos.map(([id, c]) => `<option value="${id}" ${admin.filtro.curso === id ? 'selected' : ''}>${esc(c.titulo)}</option>`).join('')}</select></label>
        <label class="campo"><span>Estado</span><select id="f-estado"><option value="">Todos</option>
          ${['Pendiente', 'Vigente', 'Vencida', 'Suspendida', 'Rechazada'].map((e) => `<option ${admin.filtro.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
        <button class="boton boton-claro" type="button" id="btn-csv">Descargar Excel (CSV)</button>
      </div>
      <div class="tabla-envoltura">
        <table class="tabla">
          <thead><tr><th>Alumno</th><th>Unidad</th><th>Curso</th><th>Vence</th><th>Avance</th><th>Examen</th><th>Acceso</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>
            ${filas.map((f) => `<tr>
              <td>${enlaceFicha(f.usuario_id, f.perfiles)}<br><small>${esc(f.perfiles.email)}${f.perfiles.legajo ? ` · Leg. ${esc(f.perfiles.legajo)}` : ''}</small></td>
              <td>${esc(f.perfiles.unidad)}</td>
              <td>${esc(f.cursos.titulo)}</td>
              <td class="nw">${estadoInsc(f) === 'aprobada' ? fecha(f.vence_en) : '—'}</td>
              <td class="nw"><span class="mini-barra"><span style="width:${f.avance}%"></span></span> ${f.avance}%</td>
              <td><small class="${f.ex.cert ? 'texto-ok' : ''}">${esc(textoExamen(f.ex))}</small></td>
              <td>${chipEstado(f.estadoTxt)}</td>
              <td><div class="acciones-fila">
                ${estadoInsc(f) === 'pendiente' ? `<button class="boton-chico boton-chico-ok" data-insc-si="${f.id}">Aprobar</button>
                  <button class="boton-chico" data-insc-no="${f.id}">Rechazar</button>`
                : estadoInsc(f) === 'rechazada' ? `<button class="boton-chico" data-insc-si="${f.id}">Aprobar</button>`
                : `<button class="boton-chico" data-extender="${f.id}">+30 días</button>
                  <button class="boton-chico" data-revocar="${f.id}">${f.revocada ? 'Reactivar' : 'Suspender'}</button>
                  ${!f.ex.cert && f.ex.usados >= f.ex.max && f.ex.max > 0 ? `<button class="boton-chico" data-intento="${f.id}">+1 intento</button>` : ''}`}
              </div></td></tr>`).join('') || '<tr><td colspan="8" class="vacio">No hay inscripciones con esos filtros.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`);

    const refiltrar = (k) => (e) => { admin.filtro[k] = e.target.value; pintarAdmin(); if (k === 'texto') { const i = document.getElementById('f-texto'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
    document.getElementById('f-texto').oninput = refiltrar('texto');
    document.getElementById('f-curso').onchange = refiltrar('curso');
    document.getElementById('f-estado').onchange = refiltrar('estado');
    document.getElementById('btn-csv').onclick = () => exportarCSV(filas);
    $main.querySelectorAll('[data-insc-si]').forEach((b) => b.onclick = () => resolverInscripciones([b.dataset.inscSi], true, b, pintarAdmin));
    $main.querySelectorAll('[data-insc-no]').forEach((b) => b.onclick = () => resolverInscripciones([b.dataset.inscNo], false, b, pintarAdmin));
    $main.querySelectorAll('[data-extender]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.extender);
      const base = Math.max(Date.now(), new Date(f.vence_en).getTime());
      actualizarFila(f, { vence_en: new Date(base + 30 * DIA).toISOString() }, 'Acceso extendido 30 días.');
    });
    $main.querySelectorAll('[data-revocar]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.revocar);
      actualizarFila(f, { revocada: !f.revocada }, f.revocada ? 'Acceso reactivado.' : 'Acceso suspendido.');
    });
    $main.querySelectorAll('[data-intento]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.intento);
      actualizarFila(f, { intentos_extra: (f.intentos_extra || 0) + 1 }, 'Se habilitó un intento más.');
    });
  }

  async function actualizarFila(f, cambios, mensaje, repintar = pintarAdmin) {
    try {
      const r = await API.adminActualizarInscripcion(f.id, cambios);
      Object.assign(f, r);
      f.estadoTxt = estadoTexto(f);
      if ('intentos_extra' in cambios) f.ex.max += 1;
      avisar(mensaje);
      repintar();
    } catch (e) { avisar(e.message, 'error'); }
  }

  function exportarCSV(filas) {
    const cab = ['Grado', 'Apellido', 'Nombre', 'Legajo', 'Unidad', 'Email', 'Curso', 'Solicitud', 'Vence', 'Avance %', 'Última actividad', 'Examen', 'Certificado', 'Estado'];
    const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lineas = filas.map((f) => [f.perfiles.grado, f.perfiles.apellido, f.perfiles.nombre, f.perfiles.legajo, f.perfiles.unidad,
      f.perfiles.email, f.cursos.titulo, fecha(f.inscripto_en), estadoInsc(f) === 'aprobada' ? fecha(f.vence_en) : '', f.avance,
      f.actividad ? fecha(f.actividad) : '', textoExamen(f.ex), f.ex.cert ? f.ex.cert.codigo : '', f.estadoTxt].map(celda).join(';'));
    const blob = new Blob(['﻿' + [cab.map(celda).join(';'), ...lineas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `inscriptos-${new Date().toISOString().slice(0, 10)}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- Seguimiento ----------
  const barra = (pct) => `<span class="barra-h" role="img" aria-label="${pct}%"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></span>`;
  const promedio = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

  function alertas() {
    const dias = admin.diasInactivo;
    return admin.filas.filter((f) => vigente(f) && !f.ex.cert).map((f) => {
      const sin = haceDias(f.actividad || f.aprobada_en || f.inscripto_en);
      const vence = Math.ceil((new Date(f.vence_en) - Date.now()) / DIA);
      const motivos = [];
      if (sin >= dias) motivos.push(`Sin actividad hace ${sin} días`);
      if (vence <= 7) motivos.push(`Vence en ${vence} ${vence === 1 ? 'día' : 'días'}`);
      return { f, sin, vence, motivos };
    }).filter((a) => a.motivos.length).sort((a, b) => a.vence - b.vence);
  }

  function pintarSeguimiento() {
    const aprobadas = admin.filas.filter((f) => estadoInsc(f) === 'aprobada');
    const porCurso = admin.cursos.map((c) => {
      const fs = aprobadas.filter((f) => f.curso_id === c.id);
      const rindieron = fs.filter((f) => f.ex.mejor != null);
      return {
        c, n: fs.length,
        pend: admin.filas.filter((f) => f.curso_id === c.id && estadoInsc(f) === 'pendiente').length,
        avance: Math.round(promedio(fs.map((f) => f.avance)) || 0),
        completos: fs.filter((f) => f.avance === 100).length,
        aprob: fs.filter((f) => f.ex.cert).length,
        nota: promedio(rindieron.map((f) => f.ex.mejor)),
      };
    });
    const unidades = {};
    admin.perfiles.filter((p) => !p.es_admin && p.estado === 'aprobada').forEach((p) => {
      const u = (p.unidad || 'Sin unidad').trim();
      unidades[u] ||= { personas: 0, insc: 0, aprob: 0, avances: [] };
      unidades[u].personas++;
    });
    aprobadas.forEach((f) => {
      const u = (f.perfiles.unidad || 'Sin unidad').trim();
      unidades[u] ||= { personas: 0, insc: 0, aprob: 0, avances: [] };
      unidades[u].insc++; unidades[u].avances.push(f.avance); if (f.ex.cert) unidades[u].aprob++;
    });
    const filasU = Object.entries(unidades).sort((a, b) => b[1].insc - a[1].insc);
    const al = alertas();
    const emails = [...new Set(al.map((a) => a.f.perfiles.email).filter(Boolean))];
    const mailto = `mailto:${encodeURIComponent(M.contacto)}?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent('Tu curso en ' + M.nombre)}`;

    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('seg')}

      <section class="seccion-panel">
        <div class="seccion-cabecera">
          <h2 class="titulo-seccion">Alumnos que necesitan un empujón</h2>
          <label class="campo campo-linea"><span>Sin actividad desde hace</span>
            <select id="f-dias">${[7, 14, 30].map((d) => `<option value="${d}" ${admin.diasInactivo === d ? 'selected' : ''}>${d} días o más</option>`).join('')}</select></label>
        </div>
        <p class="nota">Inscripciones vigentes, sin examen aprobado, que no registran actividad en ese plazo o vencen en los próximos 7 días.</p>
        ${al.length ? `<div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Alumno</th><th>Unidad</th><th>Curso</th><th>Avance</th><th>Última actividad</th><th>Vence</th><th>Motivo</th></tr></thead>
          <tbody>${al.map(({ f, motivos }) => `<tr>
            <td>${enlaceFicha(f.usuario_id, f.perfiles)}<br><small>${esc(f.perfiles.email)}</small></td>
            <td>${esc(f.perfiles.unidad) || '—'}</td><td>${esc(f.cursos.titulo)}</td>
            <td class="nw"><span class="mini-barra"><span style="width:${f.avance}%"></span></span> ${f.avance}%</td>
            <td class="nw">${f.actividad ? fecha(f.actividad) : 'Nunca entró al material'}</td>
            <td class="nw">${fecha(f.vence_en)}</td>
            <td>${motivos.map((m) => `<span class="chip ${/Vence/.test(m) ? 'chip-vencido' : 'chip-pendiente'}">${esc(m)}</span>`).join(' ')}</td>
          </tr>`).join('')}</tbody></table></div>
          <div class="acciones"><a class="boton boton-claro" href="${mailto}">Escribirles por email (${emails.length})</a></div>`
        : '<p class="vacio-bloque">Nadie para avisar: todos los alumnos vigentes tuvieron actividad reciente.</p>'}
      </section>

      <section class="seccion-panel">
        <h2 class="titulo-seccion">Por curso</h2>
        <div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Curso</th><th>Inscriptos</th><th>Pendientes</th><th>Avance promedio</th><th>Completaron el material</th><th>Aprobaron el examen</th><th>Nota promedio</th></tr></thead>
          <tbody>${porCurso.map((x) => `<tr>
            <td><strong>${esc(x.c.titulo)}</strong></td>
            <td>${x.n}</td><td>${x.pend || '—'}</td>
            <td class="nw">${barra(x.avance)} ${x.avance}%</td>
            <td>${x.completos}</td>
            <td class="nw">${x.aprob}${x.n ? ` <small>(${Math.round((100 * x.aprob) / x.n)} %)</small>` : ''}</td>
            <td>${x.nota != null ? formatoNota(Math.round(x.nota * 10) / 10) + ' %' : '—'}</td>
          </tr>`).join('')}</tbody></table></div>
        <p class="nota">La nota promedio toma la mejor nota de cada alumno que rindió.</p>
      </section>

      <section class="seccion-panel">
        <h2 class="titulo-seccion">Por unidad</h2>
        ${filasU.length ? `<div class="tabla-envoltura"><table class="tabla">
          <thead><tr><th>Unidad</th><th>Personas</th><th>Inscripciones</th><th>Avance promedio</th><th>Cursos aprobados</th></tr></thead>
          <tbody>${filasU.map(([u, d]) => { const av = Math.round(promedio(d.avances) || 0); return `<tr>
            <td><strong>${esc(u)}</strong></td><td>${d.personas}</td><td>${d.insc}</td>
            <td class="nw">${barra(av)} ${av}%</td>
            <td class="nw">${d.aprob}${d.insc ? ` <small>(${Math.round((100 * d.aprob) / d.insc)} %)</small>` : ''}</td>
          </tr>`; }).join('')}</tbody></table></div>`
        : '<p class="vacio-bloque">Todavía no hay alumnos aprobados.</p>'}
        <p class="nota">La unidad es la que cada alumno escribió al registrarse. Si ves la misma unidad escrita de dos formas, podés corregirla desde la ficha del alumno en Supabase (tabla perfiles).</p>
      </section>
    </div>`);
    document.getElementById('f-dias').onchange = (e) => { admin.diasInactivo = Number(e.target.value); pintarSeguimiento(); };
  }

  // ---------- Ficha del alumno ----------
  async function vistaFicha(id) {
    cargando();
    const [d, cursos] = await Promise.all([API.adminAlumno(id), API.cursos()]);
    const cursoPor = Object.fromEntries(cursos.map((c) => [c.id, c]));
    const mats = Object.fromEntries(await Promise.all(d.insc.map(async (i) => [i.curso_id, await API.materiales(i.curso_id)])));
    const visto = Object.fromEntries(d.prog.map((p) => [p.material_id, p.completado_en]));
    const p = d.perfil;
    const estadoCuenta = p.es_admin ? 'Responsable' : { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' }[p.estado || 'aprobada'];
    const hd = haceDias(p.ultimo_acceso);
    const ultimo = p.ultimo_acceso ? `${fecha(p.ultimo_acceso)} (${hd === 0 ? 'hoy' : hd === 1 ? 'ayer' : `hace ${hd} días`})` : 'Sin registro';

    const tarjetaCurso = (i) => {
      const c = cursoPor[i.curso_id] || i.cursos;
      const ms = (mats[i.curso_id] || []).sort((a, b) => a.modulos.orden - b.modulos.orden || a.orden - b.orden);
      const vistos = ms.filter((m) => visto[m.id]).length;
      const pct = ms.length ? Math.round((100 * vistos) / ms.length) : 0;
      const its = d.ints.filter((t) => t.curso_id === i.curso_id);
      const cert = d.certs.find((k) => k.curso_id === i.curso_id && k.estado !== 'anulado');
      const f = { ...i }; const est = estadoTexto(f);
      const modulos = (c.modulos || []).map((mo) => {
        const delMod = ms.filter((m) => m.modulo_id === mo.id);
        return `<li><strong>Módulo ${mo.orden}: ${esc(mo.titulo)}</strong>
          <ul class="ficha-materiales">${delMod.map((m) => `<li class="${visto[m.id] ? 'visto' : ''}">
            <span class="tilde ${visto[m.id] ? 'tilde-si' : ''}" aria-label="${visto[m.id] ? 'Visto' : 'Pendiente'}"></span>
            ${esc(m.titulo)}${visto[m.id] ? ` <small>${fecha(visto[m.id])}</small>` : ''}</li>`).join('')}</ul></li>`;
      }).join('');
      return `<article class="panel ficha-curso">
        <div class="ficha-curso-cab">
          <h3>${esc(c.titulo)}</h3>${chipEstado(est)}
        </div>
        <p class="curso-meta">Solicitud: ${fecha(i.inscripto_en)}${i.aprobada_en ? ` · Aprobada: ${fecha(i.aprobada_en)}` : ''}${estadoInsc(i) === 'aprobada' ? ` · Vence: ${fecha(i.vence_en)}` : ''}</p>
        <div class="acciones-fila ficha-acciones">
          ${estadoInsc(i) === 'pendiente' ? `<button class="boton-chico boton-chico-ok" data-insc-si="${i.id}">Aprobar inscripción</button><button class="boton-chico" data-insc-no="${i.id}">Rechazar</button>`
          : estadoInsc(i) === 'rechazada' ? `<button class="boton-chico" data-insc-si="${i.id}">Aprobar inscripción</button>`
          : `<button class="boton-chico" data-extender="${i.id}">+30 días</button><button class="boton-chico" data-revocar="${i.id}">${i.revocada ? 'Reactivar' : 'Suspender'}</button>
             ${!cert && its.filter((t) => t.estado !== 'en_curso').length >= (c.examen_intentos || 0) + (i.intentos_extra || 0) && c.examen_intentos ? `<button class="boton-chico" data-intento="${i.id}">+1 intento</button>` : ''}`}
        </div>
        <p class="ficha-avance">${barra(pct)} <strong>${pct}%</strong> del material (${vistos} de ${ms.length})</p>
        <details class="plegable"><summary>Material visto, módulo por módulo</summary><ol class="ficha-modulos">${modulos}</ol></details>
        <h4>Examen final</h4>
        ${its.length ? `<table class="tabla tabla-compacta"><thead><tr><th>Fecha</th><th>Resultado</th><th>Nota</th></tr></thead><tbody>
          ${its.map((t) => `<tr><td class="nw">${fecha(t.iniciado_en)}</td>
            <td>${t.estado === 'en_curso' ? 'Rindiendo' : t.estado === 'vencido' ? 'Fuera de tiempo' : t.aprobado ? '<span class="texto-ok">Aprobado</span>' : 'Desaprobado'}</td>
            <td>${t.nota != null ? formatoNota(t.nota) + ' %' : '—'}${t.total ? ` <small>(${t.correctas} de ${t.total})</small>` : ''}</td></tr>`).join('')}
        </tbody></table>` : '<p class="nota">Todavía no rindió.</p>'}
        ${cert ? `<p class="ficha-cert">Certificado <strong>${esc(cert.codigo)}</strong> · ${cert.estado === 'pendiente' ? 'pendiente de revisión del proyecto' : 'emitido el ' + fecha(cert.emitido_en)}</p>` : ''}
      </article>`;
    };

    pintar(`<div class="envoltura bloque">
      <p class="volver"><a href="#/admin/inscripciones">Panel del responsable</a></p>
      <div class="ficha-cab">
        <div>
          <h1 class="titulo-grande">${esc(nombreLista(p))}</h1>
          <p class="bajada">${esc(p.email)}</p>
        </div>
        <span class="chip ${p.estado === 'aprobada' || p.es_admin ? 'chip-ok' : p.estado === 'pendiente' ? 'chip-pendiente' : 'chip-vencido'}">Cuenta ${estadoCuenta.toLowerCase()}</span>
      </div>
      ${p.estado === 'pendiente' ? `<div class="aviso-bloque">Esta cuenta espera tu aprobación.
        <div class="acciones"><button class="boton boton-senal" type="button" id="btn-ap-cuenta">Aprobar cuenta</button>
        <button class="boton boton-claro" type="button" id="btn-re-cuenta">Rechazar</button></div></div>` : ''}
      ${p.estado === 'rechazada' ? `<div class="acciones"><button class="boton" type="button" id="btn-ap-cuenta">Aprobar cuenta</button></div>` : ''}
      <dl class="ficha-datos">
        <div><dt>Grado</dt><dd>${esc(p.grado) || '—'}</dd></div>
        <div><dt>Unidad</dt><dd>${esc(p.unidad) || '—'}</dd></div>
        <div><dt>Legajo</dt><dd>${esc(p.legajo) || '—'}</dd></div>
        <div><dt>Se registró</dt><dd>${fecha(p.creado_en)}</dd></div>
        <div><dt>Último acceso</dt><dd>${ultimo}</dd></div>
        <div><dt>Certificados</dt><dd>${d.certs.filter((k) => k.estado === 'emitido').length}</dd></div>
      </dl>
      <h2 class="titulo-seccion">Cursos</h2>
      ${d.insc.length ? `<div class="ficha-cursos">${d.insc.map(tarjetaCurso).join('')}</div>` : '<p class="vacio-bloque">No pidió inscripción a ningún curso.</p>'}
    </div>`);

    const recargar = () => vistaFicha(id);
    const ac = document.getElementById('btn-ap-cuenta');
    if (ac) ac.onclick = async () => { ac.disabled = true; try { await API.adminResolverCuenta(id, true); avisar('Cuenta aprobada.'); actualizarContador(); recargar(); } catch (e) { avisar(e.message, 'error'); ac.disabled = false; } };
    const rc = document.getElementById('btn-re-cuenta');
    if (rc) rc.onclick = async () => { rc.disabled = true; try { await API.adminResolverCuenta(id, false); avisar('Cuenta rechazada.'); actualizarContador(); recargar(); } catch (e) { avisar(e.message, 'error'); rc.disabled = false; } };
    const accion = (sel, fn) => $main.querySelectorAll(sel).forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { await fn(b); actualizarContador(); recargar(); } catch (e) { avisar(e.message, 'error'); b.disabled = false; }
    });
    const inscDe = (b, k) => d.insc.find((x) => x.id === b.dataset[k]);
    accion('[data-insc-si]', async (b) => { await API.adminResolverInscripcion(b.dataset.inscSi, true); avisar('Inscripción aprobada.'); });
    accion('[data-insc-no]', async (b) => { await API.adminResolverInscripcion(b.dataset.inscNo, false); avisar('Inscripción rechazada.'); });
    accion('[data-extender]', async (b) => {
      const i = inscDe(b, 'extender');
      await API.adminActualizarInscripcion(i.id, { vence_en: new Date(Math.max(Date.now(), new Date(i.vence_en).getTime()) + 30 * DIA).toISOString() });
      avisar('Acceso extendido 30 días.');
    });
    accion('[data-revocar]', async (b) => { const i = inscDe(b, 'revocar'); await API.adminActualizarInscripcion(i.id, { revocada: !i.revocada }); avisar(i.revocada ? 'Acceso reactivado.' : 'Acceso suspendido.'); });
    accion('[data-intento]', async (b) => { const i = inscDe(b, 'intento'); await API.adminActualizarInscripcion(i.id, { intentos_extra: (i.intentos_extra || 0) + 1 }); avisar('Se habilitó un intento más.'); });
  }

  // ---------- Certificados (panel) ----------
  const ESTADOS_CERT = { pendiente: 'Pendiente', emitido: 'Emitido', anulado: 'Anulado' };

  function pintarCertificadosAdmin() {
    const { texto, estado: est } = admin.filtroCert;
    const t = texto.toLowerCase();
    const lista = admin.certs.filter((k) => (!est || k.estado === est) &&
      (!t || [k.nombre, k.codigo, k.curso_titulo, k.perfiles?.email, k.perfiles?.unidad].join(' ').toLowerCase().includes(t)));
    const cuenta = (e) => admin.certs.filter((k) => k.estado === e).length;
    pintar(`<div class="envoltura bloque">
      <h1 class="titulo-grande">Panel del responsable</h1>
      ${pestanasAdmin('cert')}
      <dl class="resumen-admin resumen-3">
        <div><dt>Emitidos</dt><dd>${cuenta('emitido')}</dd></div>
        <div><dt>Pendientes de revisión</dt><dd>${cuenta('pendiente')}</dd></div>
        <div><dt>Anulados</dt><dd>${cuenta('anulado')}</dd></div>
      </dl>
      ${cuenta('pendiente') ? `<p class="aviso-bloque">Los certificados <strong>pendientes</strong> son de alumnos que aprobaron un examen que requiere proyecto final.
        Cuando recibas y revises su proyecto, tocá <strong>Emitir</strong>.</p>` : ''}
      <div class="filtros filtros-2">
        <label class="campo"><span>Buscar</span><input id="fc-texto" type="search" placeholder="Nombre, código, curso, email o unidad" value="${esc(texto)}"></label>
        <label class="campo"><span>Estado</span><select id="fc-estado"><option value="">Todos</option>
          ${Object.entries(ESTADOS_CERT).map(([v, l]) => `<option value="${v}" ${est === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="tabla-envoltura">
        <table class="tabla">
          <thead><tr><th>Código</th><th>Otorgado a</th><th>Curso</th><th>Nota</th><th>Emisión</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>
            ${lista.map((k) => `<tr>
              <td class="nw"><strong>${esc(k.codigo)}</strong></td>
              <td>${esc(k.nombre)}<br><small>${esc(k.perfiles?.email || '')}${k.perfiles?.unidad ? ` · ${esc(k.perfiles.unidad)}` : ''}</small></td>
              <td>${esc(k.curso_titulo)}</td>
              <td class="nw">${k.nota != null ? formatoNota(k.nota) + ' %' : '—'}</td>
              <td class="nw">${k.emitido_en ? fecha(k.emitido_en) : '—'}</td>
              <td><span class="chip ${k.estado === 'emitido' ? 'chip-ok' : k.estado === 'pendiente' ? 'chip-pendiente' : 'chip-vencido'}">${ESTADOS_CERT[k.estado]}</span>
                ${k.estado === 'anulado' && k.motivo ? `<br><small>${esc(k.motivo)}</small>` : ''}</td>
              <td><div class="acciones-fila">
                ${k.estado === 'pendiente' ? `<button class="boton-chico boton-chico-ok" data-emitir="${k.id}">Emitir</button>` : ''}
                ${k.estado === 'emitido' ? `<button class="boton-chico" data-pdf="${k.id}">PDF</button>
                  <button class="boton-chico ${admin.confirmar === k.id ? 'boton-chico-peligro' : ''}" data-anular="${k.id}">${admin.confirmar === k.id ? 'Confirmar anulación' : 'Anular'}</button>` : ''}
                ${k.estado === 'anulado' ? `<button class="boton-chico" data-reactivar="${k.id}">Reactivar</button>` : ''}
              </div></td></tr>`).join('') || '<tr><td colspan="7" class="vacio">No hay certificados con esos filtros.</td></tr>'}
          </tbody>
        </table>
      </div>
      <p class="nota">Un certificado anulado sigue apareciendo en la verificación pública, pero como <strong>anulado</strong>.</p>
    </div>`);

    const re = (k) => (e) => { admin.filtroCert[k] = e.target.value; pintarCertificadosAdmin(); if (k === 'texto') { const i = document.getElementById('fc-texto'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
    document.getElementById('fc-texto').oninput = re('texto');
    document.getElementById('fc-estado').onchange = re('estado');
    const buscar = (id) => admin.certs.find((k) => k.id === id);
    $main.querySelectorAll('[data-emitir]').forEach((b) => b.onclick = () =>
      actualizarCert(buscar(b.dataset.emitir), { estado: 'emitido', emitido_en: new Date().toISOString() }, 'Certificado emitido.'));
    $main.querySelectorAll('[data-anular]').forEach((b) => b.onclick = () => {
      if (admin.confirmar !== b.dataset.anular) { admin.confirmar = b.dataset.anular; return pintarCertificadosAdmin(); }
      actualizarCert(buscar(b.dataset.anular), { estado: 'anulado', motivo: 'Anulado por el responsable el ' + fecha(new Date()) }, 'Certificado anulado.');
    });
    $main.querySelectorAll('[data-reactivar]').forEach((b) => b.onclick = () =>
      actualizarCert(buscar(b.dataset.reactivar), { estado: 'emitido', motivo: '' }, 'Certificado reactivado.'));
    $main.querySelectorAll('[data-pdf]').forEach((b) => b.onclick = () => descargarCertificado(buscar(b.dataset.pdf), b));
  }

  async function actualizarCert(k, cambios, mensaje) {
    try {
      const r = await API.adminActualizarCertificado(k.id, cambios);
      Object.assign(k, r);
      admin.confirmar = null;
      avisar(mensaje);
      pintarCertificadosAdmin();
    } catch (e) { avisar(e.message, 'error'); }
  }

  // =================================================================
  //  ROUTER
  // =================================================================
  async function enrutar() {
    detenerReloj();
    detenerLectura();
    pintarNav();
    if (!API.configurado) return vistaSinConfigurar();
    const [ruta, query] = (location.hash.slice(1) || '/').split('?');
    const p = ruta.split('/').filter(Boolean);
    try {
      switch (p[0]) {
        case undefined: return await vistaInicio();
        case 'curso': return await vistaCurso(p[1], query === 'inscribir');
        case 'aula': return await vistaAula(p[1], p[2]);
        case 'mis-cursos': return await vistaMisCursos();
        case 'ingresar': return vistaIngresar();
        case 'registro': return vistaRegistro();
        case 'recuperar': return vistaRecuperar();
        case 'nueva-clave': return vistaNuevaClave();
        case 'perfil': return vistaPerfil();
        case 'admin': return await vistaAdmin(p[1], p[2]);
        case 'examen': return await vistaExamen(p[1]);
        case 'certificados': return await vistaCertificados();
        case 'verificar': return await vistaVerificar(decodeURIComponent(p[1] || ''));
        case 'rutas': return await vistaRutas();
        case 'repaso': return await vistaRepaso(p[1]);
        case 'opinar': return await vistaOpinar(p[1]);
        case 'consultas': return await vistaConsultas(p[1], query);
        case 'proyecto': return await vistaProyecto(p[1]);
        case 'impacto': return await vistaImpacto(p[1]);
        case 'notas': return await vistaNotas(p[1]);
        default: return error(new Error('Esa página no existe.'));
      }
    } catch (e) { error(e); }
  }

  async function cargarSesion(sesion) {
    estado.sesion = sesion;
    estado.perfil = null;
    if (sesion) {
      try { estado.perfil = await API.perfil(sesion.user.id); } catch (_) { /* perfil aún no disponible */ }
      API.registrarAcceso().catch(() => {});
    }
  }

  // Franja "sin conexión" y envío de las marcas pendientes al volver la señal
  function avisoRed() {
    let el = document.getElementById('red-aviso');
    if (!el) {
      el = Object.assign(document.createElement('div'), { id: 'red-aviso', className: 'red-aviso', hidden: true });
      el.setAttribute('role', 'status');
      document.body.prepend(el);
    }
    const off = !navigator.onLine || API.sinConexion;
    const n = API.marcasPendientes();
    el.hidden = !off && !n;
    el.textContent = off ? `Sin conexión: estás viendo lo guardado en este dispositivo.${n ? ` ${n} marca${n === 1 ? '' : 's'} de "visto" se envía${n === 1 ? '' : 'n'} al volver la señal.` : ''}`
      : n ? `Enviando ${n} marca${n === 1 ? '' : 's'} de "visto"…` : '';
  }
  async function alVolverLaRed() {
    const n = await API.sincronizar().catch(() => 0);
    avisoRed();
    if (n) { avisar(`Volvió la conexión: se guardaron ${n} marca${n === 1 ? '' : 's'} de "visto".`); enrutar(); }
  }

  async function iniciar() {
    pintarMarca();
    if (API.configurado) {
      API.alCambiarRed(avisoRed);
      window.addEventListener('online', alVolverLaRed);
      window.addEventListener('offline', avisoRed);
      await cargarSesion(await API.sesion());
      let ultimoUsuario = estado.sesion?.user.id ?? null;
      API.alCambiarSesion(async (evento, sesion) => {
        if (evento === 'PASSWORD_RECOVERY') { await cargarSesion(sesion); return ir('#/nueva-clave'); }
        const uid = sesion?.user.id ?? null;
        if (uid === ultimoUsuario) { estado.sesion = sesion; return; }  // solo renovación del token
        ultimoUsuario = uid;
        await cargarSesion(sesion);
        enrutar();
      });
    }
    window.addEventListener('hashchange', enrutar);
    enrutar();
    if (API.configurado) { avisoRed(); alVolverLaRed(); }
  }

  iniciar();
})();
