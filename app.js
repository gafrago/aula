// =====================================================================
//  Aplicación: rutas, pantallas y acciones
// =====================================================================
(function () {
  const C = window.CONFIG;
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
      nav.innerHTML = `<a href="#/ingresar">Ingresar</a><a class="nav-cta" href="#/registro">Crear cuenta</a>`;
      return;
    }
    nav.innerHTML = `
      <a href="#/mis-cursos">Mis cursos</a>
      <a href="#/certificados">Certificados</a>
      ${estado.perfil?.es_admin ? '<a href="#/admin" class="nav-panel">Panel <span class="nav-contador" id="nav-pend" hidden></span></a>' : ''}
      <a href="#/perfil">Mi perfil</a>
      <button class="nav-salir" type="button" id="btn-salir">Salir</button>`;
    document.getElementById('btn-salir').onclick = async () => { await API.salir(); ir('#/'); };
    if (estado.perfil?.es_admin) actualizarContador();
  }

  async function actualizarContador() {
    try {
      const p = await API.adminPendientes();
      const n = p ? p.cuentas + p.inscripciones : 0;
      const el = document.getElementById('nav-pend');
      if (!el) return;
      el.textContent = n; el.hidden = !n;
      el.setAttribute('aria-label', `${n} solicitudes pendientes`);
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
    const [cursos, insc, prog, pend] = await Promise.all([
      API.cursos(),
      uid ? API.misInscripciones() : Promise.resolve([]),
      uid && !esAdmin ? API.progreso(uid).catch(() => []) : Promise.resolve([]),
      esAdmin ? API.adminPendientes().catch(() => null) : Promise.resolve(null),
    ]);
    const porCurso = Object.fromEntries(insc.map((i) => [i.curso_id, i]));
    const AREAS = C.AREAS || [];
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
          <article class="curso-fila" data-buscar="${esc((c.titulo + ' ' + (c.subtitulo || '')).toLowerCase())}">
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
    const avisoAdmin = esAdmin ? `
      <div class="envoltura"><div class="aviso-admin ${nPend ? 'hay' : ''}">
        ${nPend ? `<strong>${nPend} solicitud${nPend === 1 ? '' : 'es'} pendiente${nPend === 1 ? '' : 's'}</strong>
          (${pend.cuentas || 0} de cuenta y ${pend.inscripciones || 0} de inscripción).`
        : 'No hay solicitudes pendientes.'}
        <a class="boton boton-chico" href="#/admin">Ir al Panel</a>
      </div></div>` : '';
    const dest = C.DESTACADO && cursos.find((c) => c.slug === C.DESTACADO);
    const franja = dest ? `
      <div class="envoltura"><div class="destacado-franja">
        <span class="destacado-etiqueta">Curso destacado</span>
        <div><a href="#/curso/${esc(dest.slug)}">${esc(dest.titulo)}</a><p>${esc(dest.subtitulo || '')}</p></div>
        ${botonCurso(dest, porCurso[dest.id])}
      </div></div>` : '';

    pintar(`${avisoCuenta()}${portada}${avisoAdmin}${franja}

      <section class="envoltura bloque" id="catalogo">
        <h2 class="titulo-seccion">Cursos disponibles</h2>
        ${cursos.length ? `
        <div class="catalogo-filtros">
          <div class="catalogo-areas" role="group" aria-label="Filtrar por área">
            <button type="button" class="filtro-area activo" data-area="">Todos <span>${cursos.length}</span></button>
            ${grupos.length > 1 ? grupos.map((g) => `<button type="button" class="filtro-area" data-area="${esc(g.area)}">${esc(g.area)} <span>${g.cursos.length}</span></button>`).join('') : ''}
          </div>
          <input type="search" class="catalogo-buscar" placeholder="Buscar un curso…" aria-label="Buscar un curso">
        </div>
        ${grupos.map((g) => `
        <div class="catalogo-grupo" data-area="${esc(g.area)}">
          ${grupos.length > 1 ? `<h3 class="area-titulo">${esc(g.area)}</h3>` : ''}
          <div class="lista-cursos">${g.cursos.map(filaCurso).join('')}</div>
        </div>`).join('')}
        <p class="catalogo-vacio" hidden>No hay cursos que coincidan con la búsqueda.</p>`
        : '<p>Todavía no hay cursos publicados.</p>'}
      </section>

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
    document.getElementById('ir-catalogo')?.addEventListener('click', () =>
      document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' }));
  }

  function activarCatalogo() {
    const botones = [...document.querySelectorAll('.filtro-area')];
    const buscador = document.querySelector('.catalogo-buscar');
    if (!buscador) return;
    let area = '';
    const filtrar = () => {
      const q = buscador.value.trim().toLowerCase();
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
    const [insc, mats, prog, ex] = await Promise.all([
      API.misInscripciones().then((l) => l.find((i) => i.curso_id === c.id)),
      API.materiales(c.id),
      API.progreso(estado.sesion.user.id),
      API.estadoExamen(c.id).catch(() => null),
    ]);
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
                      ${esc(m.titulo)}</a></li>`).join('')}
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
          <div id="material">${renderMaterial(actual)}</div>
          <div class="aula-pie">
            <label class="check-visto">
              <input type="checkbox" id="chk-visto" ${vistos.has(actual.id) ? 'checked' : ''}>
              Marcar como visto
            </label>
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
          ${ex.certificado.estado === 'pendiente' ? textoPendiente() :
            `<p>Tu certificado está listo.</p>
             <div class="acciones"><a class="boton boton-senal" href="#/certificados">Ver mis certificados</a></div>`}
        </div></div>`);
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

  function textoPendiente() {
    return `<p>Aprobaste el examen. Para recibir el certificado, enviá tu <strong>proyecto final</strong> (el PDF del tablero)
      a <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>. El certificado se emite cuando el responsable lo revisa.</p>`;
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
          ? (cert && cert.estado === 'pendiente' ? textoPendiente()
            : `<p>Tu certificado ya está disponible. Código <strong>${esc(cert ? cert.codigo : '')}</strong>.</p>
               <div class="acciones"><button class="boton boton-senal" type="button" id="btn-cert">Descargar el certificado (PDF)</button>
               <a class="boton boton-claro" href="#/certificados">Mis certificados</a></div>`)
          : `<p>Repasá el material, en especial las autoevaluaciones de cada módulo, y volvé a intentarlo.</p>
             <div class="acciones"><a class="boton" href="#/examen/${esc(c.slug)}">Ver intentos disponibles</a>
             <a class="boton boton-claro" href="#/aula/${esc(c.slug)}">Volver al material</a></div>`}
      </div></div>`);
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
    const lista = await API.misCertificados();
    pintar(`<div class="envoltura angosta bloque">
      <h1 class="titulo-grande">Mis certificados</h1>
      ${lista.length ? `<div class="lista-cursos">${lista.map((k) => `
        <article class="curso-fila cert-fila">
          <div>
            <h3>${esc(k.curso_titulo)}</h3>
            <p class="curso-meta">${k.estado === 'pendiente'
              ? 'Examen aprobado. Certificado en revisión del proyecto final'
              : `Emitido el ${fecha(k.emitido_en)} · Código <strong>${esc(k.codigo)}</strong> · ${k.carga_horaria} h`}</p>
          </div>
          ${k.estado === 'pendiente' ? '<span class="chip chip-pendiente">En revisión</span>' : `
          <div class="cert-acciones">
            <button class="boton boton-senal" type="button" data-pdf="${k.id}">Descargar PDF</button>
            <button class="boton boton-claro" type="button" data-copiar="${esc(k.codigo)}">Copiar enlace de verificación</button>
          </div>`}
        </article>`).join('')}</div>`
      : `<div class="panel"><p>Todavía no tenés certificados. Se obtienen aprobando el examen final de cada curso.</p>
         <a class="boton boton-senal" href="#/mis-cursos">Ir a mis cursos</a></div>`}
    </div>`);
    $main.querySelectorAll('[data-pdf]').forEach((b) => b.onclick = () => descargarCertificado(lista.find((k) => k.id === b.dataset.pdf), b));
    $main.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = async () => {
      try { await navigator.clipboard.writeText(urlVerificacion(b.dataset.copiar)); avisar('Enlace copiado.'); }
      catch (_) { avisar(urlVerificacion(b.dataset.copiar)); }
    });
    if (lista.some((k) => k.estado === 'emitido')) Certificado.preparar().catch(() => {});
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
      $r.innerHTML = `<div class="panel verif ${valido ? 'verif-ok' : 'verif-no'}">
        <p class="verif-estado">${valido ? 'Certificado válido' : 'Certificado anulado'}</p>
        <dl class="verif-datos">
          <div><dt>Otorgado a</dt><dd>${esc(v.nombre)}</dd></div>
          <div><dt>Curso</dt><dd>${esc(v.curso)}</dd></div>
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
    pintar(`${avisoCuenta()}<div class="envoltura bloque angosta">
      <h1 class="titulo-grande">Mis cursos</h1>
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

  async function vistaPreguntas(slug) {
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const pregs = await API.adminPreguntas(c.id);
    pintar(`<div class="envoltura bloque angosta">
      <p class="volver"><a href="#/curso/${esc(slug)}">${esc(c.titulo)}</a></p>
      <h1 class="titulo-seccion">Preguntas del examen</h1>
      <p class="nota">Banco de ${pregs.length} preguntas. En cada intento el sistema sortea ${c.examen_preguntas || 0}
        y mezcla las opciones. Duración ${c.examen_minutos || 0} min, nota mínima ${c.examen_nota_minima || 0} %,
        ${c.examen_intentos || 0} intentos${c.requiere_proyecto ? ', con proyecto final' : ''}. La respuesta correcta está marcada.</p>
      <ol class="banco-preguntas">${pregs.map((p) => `
        <li><p class="banco-enunciado">${esc(p.enunciado)}</p>
          <ul>${p.opciones.map((o, k) => `<li class="${k === p.correcta ? 'correcta' : ''}">${esc(o)}${k === p.correcta ? ' <span class="chip chip-ok">Correcta</span>' : ''}</li>`).join('')}</ul>
        </li>`).join('')}
      </ol>
      <p class="nota">Para cambiar preguntas: Supabase → Table Editor → tabla <strong>preguntas</strong> (la correcta es la posición indicada en «correcta», empezando en 0).</p>
    </div>`);
  }

  async function vistaAdmin(seccion, id) {
    if (!requiereSesion()) return;
    if (!estado.perfil?.es_admin) return error(new Error('Esta sección es solo para el responsable de los cursos.'));
    if (seccion === 'alumno') return vistaFicha(id);
    if (seccion === 'preguntas') return vistaPreguntas(id);
    cargando();
    const [insc, prog, mats, intentos, certs, cursos, perfiles] = await Promise.all([
      API.adminInscripciones(), API.adminProgreso(), API.adminTotalMateriales(),
      API.adminIntentos(), API.adminCertificados(), API.cursos(), API.adminPerfiles(),
    ]);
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
    ({ inscripciones: pintarAdmin, seguimiento: pintarSeguimiento, certificados: pintarCertificadosAdmin }[seccion] || pintarSolicitudes)();
  }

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

  async function iniciar() {
    pintarMarca();
    if (API.configurado) {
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
  }

  iniciar();
})();
