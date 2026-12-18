// =====================================================================
//  MARCA Y CERTIFICADOS — textos de la academia
//  Podés editar este archivo cuando quieras. Las claves de Supabase
//  quedan aparte, en config.js.
// =====================================================================

window.CONFIG = window.CONFIG || {};

CONFIG.MARCA = {
  nombre: 'Academia Gafrago',
  iniciales: 'AG',
  lema: 'Formación práctica en datos y tecnología',
  responsable: 'Capitán Gabriel Francisco Gonzalez',
  titulo: 'Licenciado en Sistemas Aéreos y Aeroespaciales',
  presentacion:
    'Diseño y dicto cursos prácticos para que el personal pueda trabajar mejor con datos, ' +
    'tecnología, comunicación y conducción en su día a día. Cada curso está pensado para ' +
    'aplicarse en la unidad desde la primera clase.',
  contacto: 'gafrago@gmail.com',
  aviso: 'Iniciativa personal de capacitación. No es un sitio oficial de la Fuerza Aérea Argentina.',
};

CONFIG.CERTIFICADO = {
  // Quién firma. Si querés agregar tu grado, escribilo en firma_nombre.
  firma_nombre: 'Gabriel Francisco Gonzalez',
  firma_cargo: 'Responsable académico · Academia Gafrago',
  // Leyenda obligatoria al pie de cada certificado
  leyenda: 'Curso de capacitación de carácter no formal. No constituye título oficial. ' +
           'Iniciativa personal: no es un certificado de la Fuerza Aérea Argentina.',
};

CONFIG.GRADOS = [
  'Voluntario', 'Cabo', 'Cabo Principal', 'Suboficial Auxiliar', 'Suboficial Ayudante',
  'Suboficial Principal', 'Suboficial Mayor', 'Alférez', 'Teniente', 'Primer Teniente',
  'Capitán', 'Mayor', 'Vicecomodoro', 'Comodoro', 'Brigadier', 'Personal Civil',
];

// Áreas del catálogo, en el orden en que se muestran en la página de inicio.
// El área de cada curso se carga en la base de datos (columna "area" de cursos).
CONFIG.AREAS = [
  'Computación y seguridad',
  'Ofimática',
  'Datos e informes',
  'Inteligencia artificial',
  'Organización y procesos',
  'Comunicación escrita',
  'Conducción y gestión',
  'Seguridad operacional y defensa',
  'Idiomas',
];

// Sugerencias "¿Por dónde empezar?" de la portada (para visitantes y alumnos
// sin cursos en marcha). "curso" es el nombre corto (slug) del curso.
CONFIG.EMPEZAR = [
  { si: 'Si casi no usás la computadora', curso: 'windows' },
  { si: 'Si ya usás la PC todos los días', curso: 'excel' },
  { si: 'Si querés aprovechar la inteligencia artificial', curso: 'ia' },
  { si: 'Si tenés personal a cargo', curso: 'liderazgo' },
];

// Curso destacado (opcional): si escribís acá el nombre corto de un curso,
// aparece una franja "Curso destacado" debajo de la portada. Vacío = sin franja.
CONFIG.DESTACADO = '';
