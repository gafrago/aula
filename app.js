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
  const vigente = (i) => i && !i.revocada && new Date(i.vence_en) > new Date();
  const ir = (ruta) => { location.hash = ruta; };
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
    document.getElementById('marca-iniciales').textContent = M.iniciales;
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
      ${estado.perfil?.es_admin ? '<a href="#/admin">Panel</a>' : ''}
      <a href="#/perfil">Mi perfil</a>
      <button class="nav-salir" type="button" id="btn-salir">Salir</button>`;
    document.getElementById('btn-salir').onclick = async () => { await API.salir(); ir('#/'); };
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
      (Project Settings → API). La guía <code>LEEME.md</code> explica cada paso.</p>
    </div></div>`);
  }

  // ---------- Inicio ----------
  async function vistaInicio() {
    cargando();
    const [cursos, insc] = await Promise.all([
      API.cursos(),
      estado.sesion ? API.misInscripciones() : Promise.resolve([]),
    ]);
    const porCurso = Object.fromEntries(insc.map((i) => [i.curso_id, i]));
    const destacado = cursos[0];

    pintar(`
      <section class="portada">
        <div class="portada-interior">
          <div class="portada-texto">
            <p class="portada-lema">${esc(M.lema)}</p>
            <h1 class="portada-titulo">${destacado ? esc(destacado.titulo) : esc(M.nombre)}</h1>
            ${destacado ? `<p class="portada-sub">${esc(destacado.subtitulo)}</p>
            <dl class="datos-curso">
              <div><dt>Nivel</dt><dd>${esc(destacado.nivel)}</dd></div>
              <div><dt>Carga horaria</dt><dd>${destacado.carga_horaria} h</dd></div>
              <div><dt>Acceso</dt><dd>${destacado.duracion_dias} días</dd></div>
              <div><dt>Costo</dt><dd>Sin costo</dd></div>
            </dl>
            <div class="acciones">
              ${botonCurso(destacado, porCurso[destacado.id])}
              <a class="boton boton-claro" href="#/curso/${esc(destacado.slug)}">Ver el programa</a>
            </div>` : ''}
          </div>
          ${destacado ? `<div class="portada-ruta" aria-label="Programa del curso">
            ${ruta(destacado.modulos, { compacta: true })}
          </div>` : ''}
        </div>
      </section>

      <section class="envoltura bloque">
        <h2 class="titulo-seccion">Cursos disponibles</h2>
        ${cursos.length ? `<div class="lista-cursos">${cursos.map((c) => `
          <article class="curso-fila">
            <div>
              <h3><a href="#/curso/${esc(c.slug)}">${esc(c.titulo)}</a></h3>
              <p>${esc(c.subtitulo)}</p>
              <p class="curso-meta">${c.modulos.length} módulos, ${c.carga_horaria} h, acceso por ${c.duracion_dias} días</p>
            </div>
            ${estadoChip(porCurso[c.id])}
          </article>`).join('')}</div>`
        : '<p>Todavía no hay cursos publicados.</p>'}
      </section>

      <section class="envoltura bloque responsable">
        <div class="responsable-sello" aria-hidden="true"><span>${esc(M.iniciales)}</span></div>
        <div>
          <h2 class="titulo-seccion">Quién dicta los cursos</h2>
          <p class="responsable-nombre">${esc(M.responsable)}</p>
          <p class="responsable-titulo">${esc(M.titulo)}</p>
          <p>${esc(M.presentacion)}</p>
        </div>
      </section>`);
  }

  function estadoChip(i) {
    if (!i) return '';
    if (vigente(i)) return `<span class="chip chip-ok">Inscripto, ${diasRestantes(i.vence_en)} días de acceso</span>`;
    return '<span class="chip chip-vencido">Acceso vencido</span>';
  }

  function botonCurso(c, i) {
    if (vigente(i)) return `<a class="boton boton-senal" href="#/aula/${esc(c.slug)}">Continuar el curso</a>`;
    if (i) return `<a class="boton" href="#/curso/${esc(c.slug)}">Ver estado del acceso</a>`;
    return `<a class="boton boton-senal" href="#/curso/${esc(c.slug)}?inscribir">Inscribirme gratis</a>`;
  }

  // ---------- Detalle del curso ----------
  async function vistaCurso(slug, autoInscribir) {
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    let insc = null;
    if (estado.sesion) insc = (await API.misInscripciones()).find((i) => i.curso_id === c.id) || null;

    let accion;
    if (vigente(insc)) {
      accion = `<a class="boton boton-senal" href="#/aula/${esc(c.slug)}">Entrar al aula</a>
        <p class="nota">Tu acceso vence el <strong>${fecha(insc.vence_en)}</strong>.</p>`;
    } else if (insc) {
      accion = `<p class="nota nota-alerta">Tu acceso ${insc.revocada ? 'fue suspendido' : `venció el ${fecha(insc.vence_en)}`}.
        Para solicitar una extensión escribí a <a href="mailto:${esc(M.contacto)}">${esc(M.contacto)}</a>.</p>`;
    } else {
      accion = `<button class="boton boton-senal" type="button" id="btn-inscribir">Inscribirme gratis</button>
        <p class="nota">Al inscribirte tenés <strong>${c.duracion_dias} días</strong> de acceso al material.</p>`;
    }

    pintar(`
      <div class="envoltura bloque detalle">
        <div class="detalle-principal">
          <p class="volver"><a href="#/">Cursos</a></p>
          <h1 class="titulo-grande">${esc(c.titulo)}</h1>
          <p class="bajada">${esc(c.subtitulo)}</p>
          <div class="texto">${md(c.descripcion)}</div>
          <h2 class="titulo-seccion">Programa</h2>
          ${ruta(c.modulos)}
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
        btn.disabled = true; btn.textContent = 'Inscribiendo…';
        try {
          await API.inscribirse(c.id);
          avisar('Listo, ya estás inscripto.');
          ir('#/aula/' + c.slug);
        } catch (e) { avisar(e.message, 'error'); btn.disabled = false; btn.textContent = 'Inscribirme gratis'; }
      };
      btn.onclick = inscribir;
      if (autoInscribir && estado.sesion) inscribir();
    }
  }

  // ---------- Aula ----------
  async function vistaAula(slug, materialId) {
    if (!requiereSesion()) return;
    cargando();
    const c = await API.curso(slug);
    if (!c) return error(new Error('No encontramos ese curso.'));
    const [insc, mats, prog] = await Promise.all([
      API.misInscripciones().then((l) => l.find((i) => i.curso_id === c.id)),
      API.materiales(c.id),
      API.progreso(estado.sesion.user.id),
    ]);
    if (!estado.perfil?.es_admin && !vigente(insc)) return ir('#/curso/' + slug);

    // ordenar material por módulo y orden
    mats.sort((a, b) => a.modulos.orden - b.modulos.orden || a.orden - b.orden);
    const vistos = new Set(prog.map((p) => p.material_id));
    const actual = mats.find((m) => m.id === materialId) || mats.find((m) => !vistos.has(m.id)) || mats[0];
    if (!actual) {
      return pintar(`<div class="envoltura angosta"><div class="panel"><h1 class="titulo-seccion">${esc(c.titulo)}</h1>
        <p>El material de este curso se está preparando. Volvé pronto.</p></div></div>`);
    }
    const idx = mats.indexOf(actual);
    const ant = mats[idx - 1], sig = mats[idx + 1];
    const pct = Math.round((mats.filter((m) => vistos.has(m.id)).length / mats.length) * 100);
    const modsCompletos = new Set(c.modulos
      .filter((mo) => { const de = mats.filter((m) => m.modulo_id === mo.id); return de.length && de.every((m) => vistos.has(m.id)); })
      .map((mo) => mo.id));

    pintar(`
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
          </ol>
        </aside>

        <article class="aula-contenido">
          <p class="aula-ubicacion">Módulo ${actual.modulos.orden}: ${esc(actual.modulos.titulo)}</p>
          <h1 class="titulo-grande">${esc(actual.titulo)}</h1>
          <p class="aula-minutos">${actual.minutos} minutos aprox.</p>
          <div id="material">${renderMaterial(actual)}</div>
          <div class="aula-pie">
            <label class="check-visto">
              <input type="checkbox" id="chk-visto" ${vistos.has(actual.id) ? 'checked' : ''}>
              Marcar como visto
            </label>
            <div class="aula-nav">
              ${ant ? `<a class="boton boton-claro" href="#/aula/${esc(slug)}/${ant.id}">Anterior</a>` : ''}
              ${sig ? `<a class="boton boton-senal" href="#/aula/${esc(slug)}/${sig.id}" id="btn-sig">Siguiente</a>` : ''}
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
      if (yt) {
        return `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="${esc(m.titulo)}"
          allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>`;
      }
      return `<div class="recurso"><a class="boton" href="${esc(m.url)}" target="_blank" rel="noopener">Ver el video</a></div>`;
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

  // ---------- Mis cursos ----------
  async function vistaMisCursos() {
    if (!requiereSesion()) return;
    cargando();
    const insc = await API.misInscripciones();
    pintar(`<div class="envoltura bloque angosta">
      <h1 class="titulo-grande">Mis cursos</h1>
      ${insc.length ? `<div class="lista-cursos">${insc.map((i) => `
        <article class="curso-fila">
          <div>
            <h3><a href="#/${vigente(i) ? 'aula' : 'curso'}/${esc(i.cursos.slug)}">${esc(i.cursos.titulo)}</a></h3>
            <p class="curso-meta">Inscripción: ${fecha(i.inscripto_en)}. ${vigente(i) ? `Acceso hasta el ${fecha(i.vence_en)}` : 'Acceso vencido'}.</p>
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
      if (r.session) { avisar('Cuenta creada.'); ir(sessionStorage.getItem('volverA') || '#/'); return; }
      pintar(`<div class="envoltura angosta bloque"><div class="panel">
        <h1 class="titulo-seccion">Revisá tu correo</h1>
        <p>Te enviamos un enlace a <strong>${esc(d.get('email'))}</strong> para confirmar tu cuenta.
        Abrilo desde este mismo navegador. Si no llega en unos minutos, revisá la carpeta de spam.</p>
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
  const admin = { filas: [], filtro: { curso: '', estado: '', texto: '' } };

  async function vistaAdmin() {
    if (!requiereSesion()) return;
    if (!estado.perfil?.es_admin) return error(new Error('Esta sección es solo para el responsable de los cursos.'));
    cargando();
    const [insc, prog, mats] = await Promise.all([API.adminInscripciones(), API.adminProgreso(), API.adminTotalMateriales()]);
    const totalPorCurso = {};
    mats.forEach((m) => { const k = m.modulos.curso_id; totalPorCurso[k] = (totalPorCurso[k] || 0) + 1; });
    const vistosPor = {};
    prog.forEach((p) => { const k = p.usuario_id + '|' + p.materiales.modulos.curso_id; vistosPor[k] = (vistosPor[k] || 0) + 1; });
    admin.filas = insc.map((i) => ({
      ...i,
      avance: Math.round(((vistosPor[i.usuario_id + '|' + i.curso_id] || 0) / (totalPorCurso[i.curso_id] || 1)) * 100),
      estadoTxt: i.revocada ? 'Suspendida' : vigente(i) ? 'Vigente' : 'Vencida',
    }));
    pintarAdmin();
  }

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
      <dl class="resumen-admin">
        <div><dt>Inscripciones</dt><dd>${admin.filas.length}</dd></div>
        <div><dt>Vigentes</dt><dd>${cuenta('Vigente')}</dd></div>
        <div><dt>Vencidas</dt><dd>${cuenta('Vencida')}</dd></div>
        <div><dt>Completaron el curso</dt><dd>${admin.filas.filter((f) => f.avance === 100).length}</dd></div>
      </dl>
      <div class="filtros">
        <label class="campo"><span>Buscar</span><input id="f-texto" type="search" placeholder="Nombre, unidad, email o legajo" value="${esc(admin.filtro.texto)}"></label>
        <label class="campo"><span>Curso</span><select id="f-curso"><option value="">Todos</option>
          ${cursos.map(([id, c]) => `<option value="${id}" ${admin.filtro.curso === id ? 'selected' : ''}>${esc(c.titulo)}</option>`).join('')}</select></label>
        <label class="campo"><span>Estado</span><select id="f-estado"><option value="">Todos</option>
          ${['Vigente', 'Vencida', 'Suspendida'].map((e) => `<option ${admin.filtro.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
        <button class="boton boton-claro" type="button" id="btn-csv">Descargar Excel (CSV)</button>
      </div>
      <div class="tabla-envoltura">
        <table class="tabla">
          <thead><tr><th>Alumno</th><th>Unidad</th><th>Curso</th><th>Inscripción</th><th>Vence</th><th>Avance</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>
            ${filas.map((f) => `<tr>
              <td><strong>${esc(f.perfiles.grado)} ${esc(f.perfiles.apellido)}, ${esc(f.perfiles.nombre)}</strong><br><small>${esc(f.perfiles.email)}${f.perfiles.legajo ? ` · Leg. ${esc(f.perfiles.legajo)}` : ''}</small></td>
              <td>${esc(f.perfiles.unidad)}</td>
              <td>${esc(f.cursos.titulo)}</td>
              <td>${fecha(f.inscripto_en)}</td>
              <td>${fecha(f.vence_en)}</td>
              <td><span class="mini-barra"><span style="width:${f.avance}%"></span></span> ${f.avance}%</td>
              <td><span class="chip ${f.estadoTxt === 'Vigente' ? 'chip-ok' : 'chip-vencido'}">${f.estadoTxt}</span></td>
              <td><div class="acciones-fila">
                <button class="boton-chico" data-extender="${f.id}">+30 días</button>
                <button class="boton-chico" data-revocar="${f.id}">${f.revocada ? 'Reactivar' : 'Suspender'}</button>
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
    $main.querySelectorAll('[data-extender]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.extender);
      const base = Math.max(Date.now(), new Date(f.vence_en).getTime());
      actualizarFila(f, { vence_en: new Date(base + 30 * 864e5).toISOString() }, 'Acceso extendido 30 días.');
    });
    $main.querySelectorAll('[data-revocar]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.revocar);
      actualizarFila(f, { revocada: !f.revocada }, f.revocada ? 'Acceso reactivado.' : 'Acceso suspendido.');
    });
  }

  async function actualizarFila(f, cambios, mensaje) {
    try {
      const r = await API.adminActualizarInscripcion(f.id, cambios);
      Object.assign(f, r);
      f.estadoTxt = f.revocada ? 'Suspendida' : vigente(f) ? 'Vigente' : 'Vencida';
      avisar(mensaje);
      pintarAdmin();
    } catch (e) { avisar(e.message, 'error'); }
  }

  function exportarCSV(filas) {
    const cab = ['Grado', 'Apellido', 'Nombre', 'Legajo', 'Unidad', 'Email', 'Curso', 'Inscripción', 'Vence', 'Avance %', 'Estado'];
    const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lineas = filas.map((f) => [f.perfiles.grado, f.perfiles.apellido, f.perfiles.nombre, f.perfiles.legajo, f.perfiles.unidad,
      f.perfiles.email, f.cursos.titulo, fecha(f.inscripto_en), fecha(f.vence_en), f.avance, f.estadoTxt].map(celda).join(';'));
    const blob = new Blob(['﻿' + [cab.map(celda).join(';'), ...lineas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `inscriptos-${new Date().toISOString().slice(0, 10)}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // =================================================================
  //  ROUTER
  // =================================================================
  async function enrutar() {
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
        case 'admin': return await vistaAdmin();
        default: return error(new Error('Esa página no existe.'));
      }
    } catch (e) { error(e); }
  }

  async function cargarSesion(sesion) {
    estado.sesion = sesion;
    estado.perfil = null;
    if (sesion) { try { estado.perfil = await API.perfil(sesion.user.id); } catch (_) { /* perfil aún no disponible */ } }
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
