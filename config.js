// =====================================================================
//  CONFIGURACIÓN — es el único archivo que necesitás editar
// =====================================================================

window.CONFIG = {
  // 1) Datos de tu proyecto Supabase
  //    URL: Project Settings > Data API (o el botón "Connect")
  //    Clave: Project Settings > API Keys > "Publishable key" (empieza con sb_publishable_)
  //    Esa clave está pensada para ir en el navegador: la seguridad real
  //    la dan las reglas de la base de datos. NUNCA pongas la "secret key".
  SUPABASE_URL: 'https://xdvmpmpifjzuxqxucbmz.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_XvCYLb0V28u6X-owQxtBlQ_19qLXYwR',

  // 2) Tu marca personal
  MARCA: {
    nombre: 'Aula González',
    iniciales: 'GFG',
    lema: 'Capacitación digital para el personal de la Fuerza Aérea',
    responsable: 'Primer Teniente Gabriel Francisco González',
    titulo: 'Licenciado en Sistemas Aéreos y Aeroespaciales',
    presentacion:
      'Diseño y dicto cursos prácticos para que el personal pueda trabajar mejor con datos, ' +
      'tecnología y herramientas digitales en su día a día. Cada curso está pensado para ' +
      'aplicarse en la unidad desde la primera clase.',
    contacto: 'gafrago@gmail.com',
    // Aclaración al pie de todas las páginas
    aviso: 'Iniciativa personal de capacitación. No es un sitio oficial de la Fuerza Aérea Argentina.',
  },

  // 3) Grados que aparecen como sugerencia en el formulario de registro
  GRADOS: [
    'Voluntario', 'Cabo', 'Cabo Principal', 'Suboficial Auxiliar', 'Suboficial Ayudante',
    'Suboficial Principal', 'Suboficial Mayor', 'Alférez', 'Teniente',
    'Primer Teniente', 'Capitán', 'Mayor', 'Vicecomodoro', 'Comodoro', 'Brigadier',
    'Personal Civil',
  ],
};
