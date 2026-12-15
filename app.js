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
      <a href="#/certificados">Certificados</a>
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
      (Project Settings → API). La guía de instalación explica cada paso.</p>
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
            ${c.examen_preguntas ? (() => { const r = resumenExamen(ex); return `
              <li class="wp wp-examen ${r.clase}">
                <span class="wp-marca" aria-hidden="true"></span>
                <span class="wp-num">Final</span>
                <a class="wp-titulo" href="#/examen/${esc(slug)}">Examen y certificado</a>
                <span class="wp-resumen">${esc(r.texto)}</span>
              </li>`; })() : ''}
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
              ${sig ? `<a class="boton boton-senal" href="#/aula/${esc(slug)}/${sig.id}" id="btn-sig">Siguiente</a>`
                : c.examen_preguntas ? `<a class="boton boton-senal" href="#/examen/${esc(slug)}" id="btn-sig">Ir al examen final</a>` : ''}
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
  const admin = {
    filas: [], certs: [], filtro: { curso: '', estado: '', texto: '' },
    filtroCert: { texto: '', estado: '' }, confirmar: null,
  };

  async function vistaAdmin(pestana) {
    if (!requiereSesion()) return;
    if (!estado.perfil?.es_admin) return error(new Error('Esta sección es solo para el responsable de los cursos.'));
    cargando();
    const [insc, prog, mats, intentos, certs, cursos] = await Promise.all([
      API.adminInscripciones(), API.adminProgreso(), API.adminTotalMateriales(),
      API.adminIntentos(), API.adminCertificados(), API.cursos(),
    ]);
    const cursoPor = Object.fromEntries(cursos.map((c) => [c.id, c]));
    const totalPorCurso = {};
    mats.forEach((m) => { const k = m.modulos.curso_id; totalPorCurso[k] = (totalPorCurso[k] || 0) + 1; });
    const vistosPor = {};
    prog.forEach((p) => { const k = p.usuario_id + '|' + p.materiales.modulos.curso_id; vistosPor[k] = (vistosPor[k] || 0) + 1; });
    const intPor = {};
    intentos.forEach((t) => { (intPor[t.usuario_id + '|' + t.curso_id] ||= []).push(t); });
    const certPor = {};
    certs.filter((k) => k.estado !== 'anulado').forEach((k) => { certPor[k.usuario_id + '|' + k.curso_id] = k; });
    admin.filas = insc.map((i) => {
      const k = i.usuario_id + '|' + i.curso_id;
      const its = (intPor[k] || []).filter((t) => t.estado !== 'en_curso');
      const notas = its.map((t) => Number(t.nota)).filter((n) => !isNaN(n));
      return {
        ...i,
        avance: Math.round(((vistosPor[k] || 0) / (totalPorCurso[i.curso_id] || 1)) * 100),
        estadoTxt: i.revocada ? 'Suspendida' : vigente(i) ? 'Vigente' : 'Vencida',
        ex: {
          usados: its.length, max: (cursoPor[i.curso_id]?.examen_intentos || 0) + (i.intentos_extra || 0),
          mejor: notas.length ? Math.max(...notas) : null, enCurso: (intPor[k] || []).some((t) => t.estado === 'en_curso'),
          cert: certPor[k] || null,
        },
      };
    });
    admin.certs = certs;
    admin.confirmar = null;
    if (pestana === 'certificados') pintarCertificadosAdmin(); else pintarAdmin();
  }

  const pestanasAdmin = (activa) => `
    <nav class="pestanas" aria-label="Secciones del panel">
      <a href="#/admin" class="${activa === 'insc' ? 'activa' : ''}" ${activa === 'insc' ? 'aria-current="page"' : ''}>Inscripciones</a>
      <a href="#/admin/certificados" class="${activa === 'cert' ? 'activa' : ''}" ${activa === 'cert' ? 'aria-current="page"' : ''}>Certificados
        ${admin.certs.filter((k) => k.estado === 'pendiente').length ? `<span class="pestana-contador">${admin.certs.filter((k) => k.estado === 'pendiente').length}</span>` : ''}</a>
    </nav>`;

  function textoExamen(ex) {
    if (ex.cert) return ex.cert.estado === 'pendiente' ? `Aprobado · ${formatoNota(ex.mejor)} % · certificado pendiente` : `Aprobado · ${formatoNota(ex.mejor)} %`;
    if (ex.enCurso) return 'Rindiendo ahora';
    if (!ex.usados) return 'Sin rendir';
    return `${ex.usados} de ${ex.max} intentos · mejor ${formatoNota(ex.mejor)} %`;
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
      ${pestanasAdmin('insc')}
      <dl class="resumen-admin">
        <div><dt>Inscripciones</dt><dd>${admin.filas.length}</dd></div>
        <div><dt>Vigentes</dt><dd>${cuenta('Vigente')}</dd></div>
        <div><dt>Completaron el material</dt><dd>${admin.filas.filter((f) => f.avance === 100).length}</dd></div>
        <div><dt>Aprobaron el examen</dt><dd>${admin.filas.filter((f) => f.ex.cert).length}</dd></div>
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
          <thead><tr><th>Alumno</th><th>Unidad</th><th>Curso</th><th>Vence</th><th>Avance</th><th>Examen</th><th>Acceso</th><th><span class="sr">Acciones</span></th></tr></thead>
          <tbody>
            ${filas.map((f) => `<tr>
              <td><strong>${esc(f.perfiles.grado)} ${esc(f.perfiles.apellido)}, ${esc(f.perfiles.nombre)}</strong><br><small>${esc(f.perfiles.email)}${f.perfiles.legajo ? ` · Leg. ${esc(f.perfiles.legajo)}` : ''}</small></td>
              <td>${esc(f.perfiles.unidad)}</td>
              <td>${esc(f.cursos.titulo)}</td>
              <td>${fecha(f.vence_en)}</td>
              <td><span class="mini-barra"><span style="width:${f.avance}%"></span></span> ${f.avance}%</td>
              <td><small class="${f.ex.cert ? 'texto-ok' : ''}">${esc(textoExamen(f.ex))}</small></td>
              <td><span class="chip ${f.estadoTxt === 'Vigente' ? 'chip-ok' : 'chip-vencido'}">${f.estadoTxt}</span></td>
              <td><div class="acciones-fila">
                <button class="boton-chico" data-extender="${f.id}">+30 días</button>
                <button class="boton-chico" data-revocar="${f.id}">${f.revocada ? 'Reactivar' : 'Suspender'}</button>
                ${!f.ex.cert && f.ex.usados >= f.ex.max && f.ex.max > 0 ? `<button class="boton-chico" data-intento="${f.id}">+1 intento</button>` : ''}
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
    $main.querySelectorAll('[data-intento]').forEach((b) => b.onclick = () => {
      const f = admin.filas.find((x) => x.id === b.dataset.intento);
      actualizarFila(f, { intentos_extra: (f.intentos_extra || 0) + 1 }, 'Se habilitó un intento más.');
    });
  }

  async function actualizarFila(f, cambios, mensaje) {
    try {
      const r = await API.adminActualizarInscripcion(f.id, cambios);
      Object.assign(f, r);
      f.estadoTxt = f.revocada ? 'Suspendida' : vigente(f) ? 'Vigente' : 'Vencida';
      if ('intentos_extra' in cambios) f.ex.max += 1;
      avisar(mensaje);
      pintarAdmin();
    } catch (e) { avisar(e.message, 'error'); }
  }

  function exportarCSV(filas) {
    const cab = ['Grado', 'Apellido', 'Nombre', 'Legajo', 'Unidad', 'Email', 'Curso', 'Inscripción', 'Vence', 'Avance %', 'Examen', 'Certificado', 'Estado'];
    const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lineas = filas.map((f) => [f.perfiles.grado, f.perfiles.apellido, f.perfiles.nombre, f.perfiles.legajo, f.perfiles.unidad,
      f.perfiles.email, f.cursos.titulo, fecha(f.inscripto_en), fecha(f.vence_en), f.avance, textoExamen(f.ex),
      f.ex.cert ? f.ex.cert.codigo : '', f.estadoTxt].map(celda).join(';'));
    const blob = new Blob(['﻿' + [cab.map(celda).join(';'), ...lineas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `inscriptos-${new Date().toISOString().slice(0, 10)}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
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
        case 'admin': return await vistaAdmin(p[1]);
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
