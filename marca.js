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
    'tecnología y herramientas digitales en su día a día. Cada curso está pensado para ' +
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
