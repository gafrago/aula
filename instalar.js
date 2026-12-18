// Invitación a instalar la Academia como app en el celular.
// Android (Chrome, Edge, Samsung Internet): botón "Instalar" que abre el cuadro del sistema.
// iPhone (Safari): no permite un botón, así que se muestran los dos pasos para hacerlo a mano.
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  const yaInstalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (yaInstalada) return;
  let guardado = {};
  try { guardado = JSON.parse(localStorage.getItem('instalar-app') || '{}'); } catch (e) { /* sin almacenamiento */ }
  // si la cerró, no insistir hasta dentro de 7 días
  if (guardado.cerrado && Date.now() - guardado.cerrado < 7 * 864e5) return;

  const ua = navigator.userAgent;
  const esIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esSafari = esIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  const esCelular = /Android|iPhone|iPad|iPod/.test(ua) || esIOS;
  let evento = null;

  function cerrar() {
    document.getElementById('instalar-app')?.remove();
    try { localStorage.setItem('instalar-app', JSON.stringify({ cerrado: Date.now() })); } catch (e) { /* nada */ }
  }

  function mostrar(html) {
    if (document.getElementById('instalar-app')) return;
    const d = document.createElement('div');
    d.id = 'instalar-app';
    d.className = 'instalar-app';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Instalar la app');
    d.innerHTML = `<img src="iconos/icono-192.png" alt="" width="44" height="44">
      <div class="instalar-texto">${html}</div>
      <button type="button" class="instalar-cerrar" aria-label="Cerrar">×</button>`;
    document.body.appendChild(d);
    d.querySelector('.instalar-cerrar').addEventListener('click', cerrar);
    d.querySelector('.instalar-boton')?.addEventListener('click', async () => {
      if (!evento) return;
      evento.prompt();
      const r = await evento.userChoice;
      evento = null;
      if (r.outcome === 'accepted') d.remove(); else cerrar();
    });
  }

  // Android: el navegador avisa que se puede instalar
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    evento = e;
    if (!esCelular) return; // en la computadora no molestar
    mostrar(`<strong>Instalá la Academia en tu celular</strong>
      <span>Se abre como una app, desde un ícono en tu pantalla.</span>
      <button type="button" class="boton boton-senal instalar-boton">Instalar</button>`);
  });
  window.addEventListener('appinstalled', () => document.getElementById('instalar-app')?.remove());

  // iPhone con Safari: instrucciones
  if (esSafari) {
    setTimeout(() => mostrar(`<strong>Instalá la Academia en tu iPhone</strong>
      <span>Tocá <b>Compartir</b> <svg class="ico-compartir" viewBox="0 0 20 24" aria-hidden="true"><path d="M10 2v13M5 7l5-5 5 5M3 11v10h14V11" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      abajo y después <b>Agregar a inicio</b>.</span>`), 1500);
  } else if (esIOS) {
    setTimeout(() => mostrar(`<strong>Para instalar la Academia</strong>
      <span>Abrí este enlace en <b>Safari</b> y tocá Compartir → <b>Agregar a inicio</b>.</span>`), 1500);
  }
})();
