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
   * datos = { codigo, nombre, curso, carga_horaria, nota, emitido_en, con_proyecto }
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

    // marco
    doc.setFillColor(...AZUL); doc.rect(0, 0, 14, H, 'F');
    doc.setFillColor(...AMARILLO); doc.rect(14, 0, 2.2, H, 'F');
    doc.setDrawColor(211, 220, 226); doc.setLineWidth(0.4); doc.rect(24, 10, W - 34, H - 20);

    // logo: G angular con rombo
    dibujarG(doc, 33, 19, 22, AZUL);

    // marca
    f('BarlowCondensed', 'bold'); doc.setFontSize(20); doc.setTextColor(...AZUL);
    doc.text(M.nombre, 61, 28.5);
    f('Barlow', 'normal'); doc.setFontSize(10); doc.setTextColor(...GRIS);
    doc.text(M.lema || '', 62, 34.5);

    // cuerpo
    const centro = (W + 24) / 2 - 3, anchoUtil = W - 80;
    doc.setTextColor(...AZUL); f('BarlowCondensed', 'bold'); doc.setFontSize(34);
    doc.text('Certificado de aprobación', centro, 66, { align: 'center' });

    f('Barlow', 'normal'); doc.setFontSize(13); doc.setTextColor(...GRIS);
    doc.text('Se certifica que', centro, 80, { align: 'center' });

    f('BarlowCondensed', 'bold'); doc.setTextColor(...TINTA);
    ajustar(doc, datos.nombre, anchoUtil, 34, 20);
    doc.text(datos.nombre, centro, 96, { align: 'center' });
    const anchoNombre = Math.min(doc.getTextWidth(datos.nombre) + 16, anchoUtil);
    doc.setFillColor(...AMARILLO); doc.rect(centro - anchoNombre / 2, 99.5, anchoNombre, 1.3, 'F');

    f('Barlow', 'normal'); doc.setFontSize(13); doc.setTextColor(...GRIS);
    doc.text(datos.con_proyecto ? 'aprobó el curso y su proyecto final' : 'aprobó el curso', centro, 112, { align: 'center' });

    f('BarlowCondensed', 'bold'); doc.setTextColor(...AZUL);
    ajustar(doc, datos.curso, anchoUtil, 24, 15);
    doc.text(datos.curso, centro, 124, { align: 'center' });

    f('Barlow', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...TINTA);
    const nota = datos.nota != null ? ` y una calificación de ${String(datos.nota).replace('.', ',')} % en el examen final` : '';
    const detalle = `con una carga horaria de ${datos.carga_horaria} horas${nota}.`;
    doc.text(detalle, centro, 135, { align: 'center', maxWidth: anchoUtil });
    doc.text(`Emitido el ${fechaLarga(datos.emitido_en)}.`, centro, 142, { align: 'center' });

    // sello T2 (entre la firma y el código QR)
    dibujarSello(doc, centro + 20, 170, 17, f);

    // firma
    const fx = 70;
    doc.setDrawColor(...TINTA); doc.setLineWidth(0.3); doc.line(fx - 34, 170, fx + 34, 170);
    f('Barlow', 'bold'); doc.setFontSize(11); doc.setTextColor(...TINTA);
    doc.text(K.firma_nombre || M.responsable, fx, 175.5, { align: 'center' });
    f('Barlow', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRIS);
    doc.text(K.firma_cargo || 'Responsable del curso', fx, 180.5, { align: 'center' });

    // QR de verificación
    const base = location.pathname.replace(/index\.html$/, '');
    const url = `${location.origin}${base}#/verificar/${datos.codigo}`;
    const qr = window.qrcode(0, 'M');
    qr.addData(url); qr.make();
    const n = qr.getModuleCount(), lado = 30, celda = lado / n, qx = W - 22 - lado, qy = 150;
    doc.setFillColor(...TINTA);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (qr.isDark(i, j)) doc.rect(qx + j * celda, qy + i * celda, celda + 0.02, celda + 0.02, 'F');
    }
    f('Barlow', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    const tx = qx - 5;
    doc.text('Verificá este certificado', tx, qy + 9, { align: 'right' });
    doc.text('escaneando el código o en', tx, qy + 13.5, { align: 'right' });
    doc.setTextColor(...AZUL);
    doc.text(`${location.host}${base}#/verificar`, tx, qy + 18, { align: 'right' });
    f('BarlowCondensed', 'bold'); doc.setFontSize(12); doc.setTextColor(...TINTA);
    doc.text(datos.codigo, tx, qy + 25, { align: 'right' });
    doc.link(qx, qy, lado, lado, { url });

    // leyenda
    f('Barlow', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    doc.text(K.leyenda || '', centro, 193, { align: 'center', maxWidth: W - 70 });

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
