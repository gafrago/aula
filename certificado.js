// =====================================================================
//  Certificado en PDF con código QR de verificación
//  Las librerías y tipografías se cargan solo cuando se genera uno.
// =====================================================================
(function () {
  const LIBS = [
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
    'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  ];
  const FUENTES = [
    ['Barlow-Regular.ttf', 'Barlow', 'normal'],
    ['Barlow-SemiBold.ttf', 'Barlow', 'bold'],
    ['BarlowCondensed-SemiBold.ttf', 'BarlowCondensed', 'normal'],
    ['BarlowCondensed-Bold.ttf', 'BarlowCondensed', 'bold'],
  ];
  const AZUL = [15, 43, 64], AMARILLO = [245, 196, 0], GRIS = [90, 107, 120], TINTA = [19, 33, 44];
  let listo = null;
  const cacheFuentes = {};

  function cargarScript(src) {
    return new Promise((ok, mal) => {
      if (document.querySelector(`script[src="${src}"]`)) return ok();
      const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => mal(new Error('No se pudo cargar ' + src)) });
      document.head.appendChild(s);
    });
  }

  async function base64(url) {
    const buf = await (await fetch(url)).arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  async function preparar() {
    if (!listo) {
      listo = (async () => {
        for (const src of LIBS) await cargarScript(src);
        await Promise.all(FUENTES.map(async ([archivo]) => {
          try { cacheFuentes[archivo] = await base64('fuentes/' + archivo); } catch (_) { /* se usa Helvetica */ }
        }));
      })().catch((e) => { listo = null; throw e; });
    }
    return listo;
  }

  function fechaLarga(d) {
    return new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  // Ajusta el tamaño de un texto para que entre en un ancho dado
  function ajustar(doc, texto, ancho, max, min) {
    let t = max;
    doc.setFontSize(t);
    while (t > min && doc.getTextWidth(texto) > ancho) { t -= 1; doc.setFontSize(t); }
    return t;
  }


  // G angular (logo V2). x, y = esquina superior izquierda; lado en mm
  function dibujarG(doc, x, y, lado, color) {
    const k = lado / 120;
    const P = [[98, 36], [76, 14], [44, 14], [18, 40], [18, 80], [44, 106], [76, 106], [100, 82], [100, 64], [68, 64]];
    doc.setDrawColor(...color); doc.setLineWidth(13 * k);
    doc.setLineJoin('miter'); doc.setLineCap('square');
    const d = P.slice(1).map((q, i) => [(q[0] - P[i][0]) * k, (q[1] - P[i][1]) * k]);
    doc.lines(d, x + P[0][0] * k, y + P[0][1] * k, [1, 1], 'S', false);
    doc.setLineCap('butt');
    rombo(doc, x + 56 * k, y + 60 * k, 15 * k);
  }

  function rombo(doc, cx, cy, r) {
    doc.setFillColor(...AMARILLO);
    doc.lines([[r, r], [-r, r], [-r, -r], [r, -r]], cx, cy - r, [1, 1], 'F', true);
  }

  // Sello circular T2: anillo con texto y la G en el centro
  function dibujarSello(doc, cx, cy, R, f) {
    doc.setDrawColor(...AZUL);
    doc.setLineWidth(0.7); doc.circle(cx, cy, R, 'S');
    doc.setLineWidth(0.35); doc.circle(cx, cy, R * 0.6, 'S');
    const texto = 'ACADEMIA GAFRAGO · DATOS Y TECNOLOGÍA · ';
    f('BarlowCondensed', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...AZUL);
    const rTexto = R * 0.73;                       // línea de base del texto
    const anchos = [...texto].map((ch) => doc.getTextWidth(ch));
    const total = anchos.reduce((a, b) => a + b, 0);
    const escala = (2 * Math.PI * rTexto) / total;  // repartir en toda la vuelta
    // que "ACADEMIA GAFRAGO" quede centrado arriba
    const anchoNombre = [...'ACADEMIA GAFRAGO'].reduce((t, ch) => t + doc.getTextWidth(ch), 0);
    let recorrido = -anchoNombre / 2;
    [...texto].forEach((ch, i) => {
      const w = anchos[i];
      const phi = ((recorrido + w / 2) * escala) / rTexto;       // ángulo desde arriba, sentido horario
      const px = cx + rTexto * Math.sin(phi), py = cy - rTexto * Math.cos(phi);
      const x0 = px - (w / 2) * Math.cos(phi), y0 = py - (w / 2) * Math.sin(phi);
      if (ch.trim()) doc.text(ch, x0, y0, { angle: -phi * 180 / Math.PI });
      recorrido += w;
    });
    const lado = R * 0.9;
    dibujarG(doc, cx - lado / 2, cy - lado / 2, lado, AZUL);
  }

  /**
   * datos = { codigo, nombre, curso, carga_horaria, nota, emitido_en, con_proyecto, ruta, modulos: [{orden, titulo}] }
   *   ruta = true: certificado de ruta (cada punto es un curso)
   */
  async function generar(datos) {
    await preparar();
    const C = window.CONFIG, M = C.MARCA, K = C.CERTIFICADO || {};
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297, H = 210;

    // tipografías (si no cargan, queda Helvetica)
    let conBarlow = true;
    for (const [archivo, familia, estilo] of FUENTES) {
      if (!cacheFuentes[archivo]) { conBarlow = false; continue; }
      doc.addFileToVFS(archivo, cacheFuentes[archivo]);
      doc.addFont(archivo, familia, estilo);
    }
    const f = (familia, estilo) => doc.setFont(conBarlow ? familia : 'helvetica', estilo);

    // fondo: cuadrícula de carta de navegación
    doc.setDrawColor(232, 238, 242); doc.setLineWidth(0.15);
    for (let x = 10; x < W; x += 10) doc.line(x, 0, x, H);
    for (let y = 10; y < H; y += 10) doc.line(0, y, W, y);

    const X0 = 18, XF = W - 18;

    // logo y marca
    dibujarG(doc, X0 - 2, 12, 19, AZUL);
    f('BarlowCondensed', 'bold'); doc.setFontSize(19); doc.setTextColor(...AZUL);
    doc.text(M.nombre, X0 + 20, 21);
    f('Barlow', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GRIS);
    doc.text(M.lema || '', X0 + 20.5, 26.5);

    // sello T2 arriba a la derecha
    dibujarSello(doc, XF - 15, 29, 15, f);

    // título y alumno
    f('BarlowCondensed', 'bold'); doc.setFontSize(30); doc.setTextColor(...AZUL);
    doc.text(datos.ruta ? 'Certificado de ruta de formación' : 'Certificado de aprobación', X0, 58);
    f('Barlow', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...GRIS);
    doc.text('Se certifica que', X0, 68);
    f('BarlowCondensed', 'bold'); doc.setTextColor(...TINTA);
    ajustar(doc, datos.nombre, XF - X0 - 40, 34, 20);
    doc.text(datos.nombre, X0, 82);

    // frase con el curso en negrita (en una o dos líneas)
    const nota = datos.nota != null ? `, con ${String(datos.nota).replace('.', ',')} % en el examen final` : '';
    const partes = [
      ['normal', datos.ruta ? 'aprobó todos los cursos de la ruta de formación ' : datos.con_proyecto ? 'completó la ruta y el proyecto final del curso ' : 'completó la ruta del curso '],
      ['bold', datos.curso],
      ['normal', `, ${datos.carga_horaria} horas${nota}.`],
    ];
    doc.setFontSize(11.5);
    const ancho = (p) => { f('Barlow', p[0]); return doc.getTextWidth(p[1]); };
    const escribir = (lista, y) => {
      let x = X0;
      lista.forEach((p) => { f('Barlow', p[0]); doc.setTextColor(...(p[0] === 'bold' ? AZUL : TINTA)); doc.text(p[1], x, y); x += doc.getTextWidth(p[1]); });
    };
    if (partes.reduce((t, p) => t + ancho(p), 0) <= XF - X0) escribir(partes, 92);
    else { escribir(partes.slice(0, 2), 92); escribir([['normal', partes[2][1].replace(/^, /, '')]], 98); }

    // ruta: un waypoint por módulo y el examen final
    const mods = (datos.modulos || []).slice(0, 8);
    const puntos = mods.map((m) => [(datos.ruta ? 'Curso ' : 'Módulo ') + m.orden, m.titulo])
      .concat(datos.ruta ? [['Ruta', 'completa']] : [[datos.con_proyecto ? 'Examen y proyecto' : 'Examen final', datos.con_proyecto ? 'aprobados' : 'aprobado']]);
    const ry = 122, rx0 = X0 + 18, rx1 = XF - 18;
    const paso = puntos.length > 1 ? (rx1 - rx0) / (puntos.length - 1) : 0;
    const px = (i) => puntos.length > 1 ? rx0 + i * paso : (rx0 + rx1) / 2;
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.4);
    doc.setLineDashPattern([1.6, 1.2], 0);
    if (puntos.length > 1) doc.line(rx0, ry, rx1, ry);
    doc.setLineDashPattern([], 0);
    const anchoEtiqueta = Math.min(paso || 60, 60) - 4;
    puntos.forEach(([arriba, abajo], i) => {
      const x = px(i);
      rombo(doc, x, ry, 3.4);
      f('Barlow', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...AZUL);
      doc.text(arriba, x, ry + 8.5, { align: 'center' });
      f('Barlow', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIS);
      const lineas = doc.splitTextToSize(abajo, anchoEtiqueta).slice(0, 2);
      doc.text(lineas, x, ry + 12.5, { align: 'center', lineHeightFactor: 1.2 });
    });

    // firma
    doc.setDrawColor(...TINTA); doc.setLineWidth(0.3); doc.line(X0, 170, X0 + 62, 170);
    f('Barlow', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...TINTA);
    doc.text(K.firma_nombre || M.responsable, X0, 175.5);
    f('Barlow', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(K.firma_cargo || 'Responsable del curso', X0, 180);

    // fecha
    f('Barlow', 'normal'); doc.setFontSize(10); doc.setTextColor(...TINTA);
    doc.text(`Emitido el ${fechaLarga(datos.emitido_en)}`, X0 + 100, 180, { align: 'center' });

    // QR de verificación
    const base = location.pathname.replace(/index\.html$/, '');
    const url = `${location.origin}${base}#/verificar/${datos.codigo}`;
    const qr = window.qrcode(0, 'M');
    qr.addData(url); qr.make();
    const n = qr.getModuleCount(), lado = 28, celda = lado / n, qx = XF - lado, qy = 154;
    doc.setFillColor(255, 255, 255); doc.rect(qx - 2, qy - 2, lado + 4, lado + 4, 'F');
    doc.setFillColor(...TINTA);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (qr.isDark(i, j)) doc.rect(qx + j * celda, qy + i * celda, celda + 0.02, celda + 0.02, 'F');
    }
    f('Barlow', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIS);
    const tx = qx - 5;
    doc.text('Verificá este certificado escaneando', tx, qy + 8, { align: 'right' });
    doc.text('el código o en', tx, qy + 12, { align: 'right' });
    doc.setTextColor(...AZUL);
    doc.text(`${location.host}${base}#/verificar`, tx, qy + 16, { align: 'right' });
    f('BarlowCondensed', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...TINTA);
    doc.text(datos.codigo, tx, qy + 22.5, { align: 'right' });
    doc.link(qx, qy, lado, lado, { url });

    // leyenda
    f('Barlow', 'normal'); doc.setFontSize(7); doc.setTextColor(...GRIS);
    doc.text(K.leyenda || '', X0, 196, { maxWidth: XF - X0 });

    doc.setProperties({ title: `Certificado ${datos.codigo}`, subject: datos.curso, author: M.nombre });
    return doc;
  }

  window.Certificado = {
    preparar,
    async descargar(datos) {
      const doc = await generar(datos);
      const limpio = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_');
      doc.save(`Certificado_${limpio(datos.curso)}_${datos.codigo}.pdf`);
    },
    async blob(datos) { return (await generar(datos)).output('blob'); },
  };
})();
