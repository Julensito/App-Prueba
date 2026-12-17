import type { ChallengeBlock, MissionContent } from '../../shared/types.js';

/**
 * Contenido de las siete misiones de OPERACIÓN RECUPERAR LA LUZ.
 * Este archivo solo vive en el servidor: los equipos reciben el contenido
 * de una misión únicamente cuando la han desbloqueado con su QR.
 */
export interface MissionDefinition extends MissionContent {
  /** Texto de ambientación para la página del PDF de QR. */
  pdfFlavor: string;
  /** Solucionario y criterios de corrección (solo administrador). */
  adminGuide: string[];
  /** Bloques que solo se muestran cuando las misiones 1-6 están aprobadas. */
  gatedChallenge?: ChallengeBlock[];
}

export const MISSIONS: MissionDefinition[] = [
  {
    number: 1,
    letter: 'L',
    name: 'Laboratorio de Inteligencia Artificial',
    theme: 'Prompt Engineering',
    zone: 'Aula de informática, junto a los ordenadores',
    zoneHint: 'Donde las máquinas esperan instrucciones en fila.',
    narrative:
      'ORÁCULO, la inteligencia artificial de la agencia, ha sufrido un apagón de contexto. Sigue funcionando, pero ya no entiende lo que le pedimos: sus últimas instrucciones han quedado hechas pedazos en la memoria. Si no reconstruimos un prompt perfecto, ORÁCULO no podrá ayudarnos a devolver la luz.',
    instructions: [
      'Leed los ocho fragmentos recuperados de la memoria de ORÁCULO.',
      'Asignad cada fragmento útil a uno de los seis componentes de un prompt: Rol, Contexto, Objetivo, Instrucciones, Estilo y Formato de salida.',
      'Dos fragmentos son ruido: identificadlos y explicad por qué estropean un prompt.',
      'Después escribid vuestro propio prompt completo (con los seis componentes) para el nuevo encargo que aparece abajo.',
      'Si tenéis acceso a una herramienta de IA, probad vuestro prompt y adjuntad una captura del resultado.',
    ],
    challenge: [
      {
        type: 'fragments',
        title: 'Fragmentos recuperados de la memoria de ORÁCULO',
        items: [
          { code: 'A', text: 'Devuelve el resultado en una tabla de tres columnas: Elemento, Texto e Indicaciones visuales.' },
          { code: 'B', text: 'Hazlo bonito.' },
          { code: 'C', text: 'Actúa como director/a de arte especializado en campañas culturales para público joven.' },
          { code: 'D', text: 'Incluye un titular de un máximo de seis palabras, un subtítulo y una llamada a la acción. Evita los tecnicismos.' },
          { code: 'E', text: 'La escuela organiza «La Noche de la Luz», una exposición nocturna de proyectos creados con IA. El público son familias y jóvenes de 16 a 25 años.' },
          { code: 'F', text: 'Escribe lo que quieras sobre inteligencia artificial.' },
          { code: 'G', text: 'Tono inspirador y cercano; estética futurista con luces azules y violetas.' },
          { code: 'H', text: 'Diseña el texto y la descripción visual de un cartel que consiga el máximo de inscripciones.' },
        ],
      },
      {
        type: 'callout',
        tone: 'secret',
        title: 'Nuevo encargo para ORÁCULO',
        text: 'Crear el guion de un vídeo vertical de 30 segundos para redes sociales que anuncie la OPERACIÓN RECUPERAR LA LUZ a los alumnos de otros cursos y consiga que quieran participar la próxima vez.',
      },
    ],
    fields: [
      { id: 'clasificacion', label: 'Clasificación de fragmentos (p. ej. Rol = X, Contexto = Y…)', rows: 4, required: true },
      { id: 'ruido', label: 'Fragmentos de ruido y por qué no sirven', rows: 3, required: true },
      { id: 'prompt', label: 'Vuestro prompt completo para el nuevo encargo (marcad cada componente)', rows: 10, required: true },
    ],
    deliverable: 'Respuesta escrita obligatoria. Opcional: captura de pantalla del resultado generado por la IA.',
    fileRequired: false,
    reward: 'Letra L — ORÁCULO vuelve a entender a los humanos.',
    pdfFlavor: 'ORÁCULO ha perdido el contexto. Quien domine las instrucciones dominará la máquina.',
    adminGuide: [
      'Clasificación correcta: Rol = C · Contexto = E · Objetivo = H · Instrucciones = D · Estilo = G · Formato de salida = A.',
      'Ruido: B («Hazlo bonito», es vago y subjetivo, no da criterios) y F («Escribe lo que quieras…», no define objetivo y contradice el encargo).',
      'El prompt propio debe contener los seis componentes de forma explícita y coherente con el guion de 30 s (rol de guionista/creador de contenido, contexto de la escuela y la gimcana, objetivo de motivar la participación, instrucciones de duración/escenas, estilo y formato, p. ej. tabla por segundos).',
      'Aprobar si hay al menos 5 de 6 fragmentos bien asignados, los dos de ruido detectados y un prompt propio completo.',
    ],
  },
  {
    number: 2,
    letter: 'U',
    name: 'Universo del Diseño',
    theme: 'Diseño gráfico, branding e identidad visual',
    zone: 'Aula de diseño o tablón de anuncios con carteles',
    zoneHint: 'Donde los carteles hablan sin decir una palabra.',
    narrative:
      'HALO Robotics, una start-up de robótica educativa, ha perdido su identidad visual tras un fallo en sus servidores. Solo quedan tres propuestas de tarjeta de presentación de su web. Sus valores son claros: confianza, innovación y claridad. Solo una propuesta los representa. Las otras dos podrían hundir la marca.',
    instructions: [
      'Analizad las tres propuestas de diseño que aparecen abajo.',
      'Para cada una, revisad: contraste, tipografía, composición, coherencia visual y legibilidad.',
      'Elegid la propuesta que mejor representa a HALO Robotics y justificad la decisión.',
      'Detectad al menos un error concreto en cada propuesta descartada.',
      'Proponed una mejora para la propuesta ganadora: ninguna es perfecta.',
    ],
    challenge: [
      { type: 'designProposals' },
      {
        type: 'callout',
        tone: 'info',
        title: 'Ficha de marca',
        text: 'HALO Robotics · Robótica educativa para colegios · Público: docentes y familias · Valores: confianza, innovación y claridad.',
      },
    ],
    fields: [
      { id: 'eleccion', label: 'Propuesta elegida y justificación', rows: 4, required: true },
      { id: 'errores', label: 'Errores detectados en las propuestas descartadas (contraste, tipografía, composición, coherencia, legibilidad)', rows: 7, required: true },
      { id: 'mejora', label: 'Mejora propuesta para la propuesta ganadora', rows: 3, required: true },
    ],
    deliverable: 'Respuesta escrita obligatoria. Opcional: foto de un boceto en papel con vuestra mejora.',
    fileRequired: false,
    reward: 'Letra U — la marca vuelve a brillar con identidad propia.',
    pdfFlavor: 'Una marca sin identidad es invisible. Tres propuestas, una sola verdad.',
    adminGuide: [
      'Propuesta correcta: C (fondo azul marino, tipografía sans-serif única, jerarquía clara, un solo color de acento, composición alineada).',
      'Propuesta A: contraste muy bajo (amarillo sobre blanco), demasiadas tipografías (cursiva + display + serif), tipografía decorativa ilegible en el nombre, composición centrada y abarrotada.',
      'Propuesta B: texto gris sobre gris oscuro (contraste insuficiente), tipografía informal tipo cómic incoherente con «confianza», elementos desalineados, cuerpo de texto diminuto, colores rosa/naranja sin relación con los valores.',
      'Mejoras válidas para C: aumentar el contraste/tamaño del eslogan pequeño, añadir un icono o símbolo del logotipo, más espacio en blanco en el pie, botón más visible, etc.',
    ],
  },
  {
    number: 3,
    letter: 'M',
    name: 'Máquina de Aplicaciones',
    theme: 'Desarrollo de aplicaciones y UX/UI',
    zone: 'Pasillo principal, junto a la entrada',
    zoneHint: 'Por donde todos pasan y nadie se detiene.',
    narrative:
      'La app RECICLA+, que permite pedir la recogida de materiales reciclables a domicilio, ha sido saboteada. Su plan de desarrollo y sus pantallas han quedado desordenados y los usuarios abandonan la aplicación sin terminar. Hay que volver a montar la máquina pieza a pieza.',
    instructions: [
      'Ordenad las fases del proyecto de desarrollo de la app (usad las flechas).',
      'Ordenad las pantallas del flujo de usuario, desde que abre la app hasta que sigue su recogida.',
      'Estudiad el informe de usabilidad y proponed una solución concreta al problema.',
      'El orden de las listas se incluye automáticamente en vuestra entrega.',
    ],
    challenge: [
      {
        type: 'sortable',
        id: 'fases',
        title: 'Fases del desarrollo (desordenadas)',
        items: [
          'Desarrollo (programación de la app)',
          'Investigación de usuarios',
          'Lanzamiento en las tiendas de aplicaciones',
          'Wireframes y arquitectura de la información',
          'Pruebas con usuarios y corrección de errores',
          'Definición de requisitos y funcionalidades',
          'Mantenimiento y mejora continua',
          'Prototipo y diseño de la interfaz (UI)',
        ],
      },
      {
        type: 'sortable',
        id: 'flujo',
        title: 'Flujo de pantallas de RECICLA+ (desordenado)',
        items: [
          'Elegir fecha y hora de recogida',
          'Pantalla de bienvenida (splash)',
          'Confirmación de la recogida',
          'Registro / inicio de sesión',
          'Seguimiento del camión en tiempo real',
          'Onboarding: cómo funciona en 3 pasos',
          'Seleccionar tipo de material',
          'Inicio (panel principal)',
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Informe de usabilidad',
        text: 'El 60 % de los usuarios abandona en la pantalla «Elegir fecha y hora». Esa pantalla tiene un formulario de 12 campos, el botón «Continuar» es gris claro y está al final de la página, los errores solo se muestran al pulsar el botón y el calendario no se puede usar bien en el móvil.',
      },
    ],
    fields: [
      { id: 'problema', label: '¿Cuál es el problema principal de usabilidad y por qué ocurre?', rows: 3, required: true },
      { id: 'solucion', label: 'Vuestra solución (qué cambiaríais en la pantalla y por qué)', rows: 6, required: true },
    ],
    deliverable: 'Orden de las dos listas + respuesta escrita. Opcional: foto de un boceto (wireframe) de la pantalla mejorada.',
    fileRequired: false,
    reward: 'Letra M — la máquina vuelve a funcionar en orden.',
    pdfFlavor: 'Cada pantalla tiene su lugar. Cada fase, su momento. Ordenad el caos.',
    adminGuide: [
      'Fases: Investigación de usuarios → Requisitos → Wireframes/arquitectura → Prototipo y UI → Desarrollo → Pruebas → Lanzamiento → Mantenimiento.',
      'Flujo: Splash → Onboarding → Registro/login → Inicio → Seleccionar material → Elegir fecha y hora → Confirmación → Seguimiento.',
      'Solución esperada: reducir campos (rellenar con datos ya conocidos), dividir en pasos, botón principal visible y con contraste (fijo abajo en móvil), validación en tiempo real, selector de fecha nativo o franjas horarias táctiles, indicador de progreso.',
      'Aceptar pequeñas variaciones razonadas (p. ej. onboarding antes o después del registro).',
    ],
  },
  {
    number: 4,
    letter: 'I',
    name: 'Información Clasificada',
    theme: 'Bases de datos',
    zone: 'Secretaría o junto a un archivador / estantería',
    zoneHint: 'Donde los papeles guardan secretos ordenados.',
    narrative:
      'La base de datos de TECNOSTORE, una tienda de material creativo, ha sido parcialmente destruida por un virus. Solo hemos rescatado tres tablas. Entre ellas se esconde información clave… y un error de organización que provocó el desastre.',
    instructions: [
      'Estudiad las tablas CLIENTES, PRODUCTOS y PEDIDOS.',
      'Responded a las cuatro preguntas del expediente.',
      'Para la consulta, indicad el resultado y, si sabéis, escribid la consulta SQL.',
    ],
    challenge: [
      {
        type: 'table',
        title: 'Tabla CLIENTES',
        headers: ['id_cliente', 'nombre', 'ciudad', 'email'],
        rows: [
          ['C01', 'Lucía Romero', 'Granada', 'lucia.romero@mail.es'],
          ['C02', 'Marcos Vidal', 'Málaga', 'mvidal@mail.es'],
          ['C03', 'Aitana Gil', 'Sevilla', 'aitana.g@mail.es'],
          ['C04', 'Hugo Navas', 'Granada', 'hugo.navas@mail.es'],
          ['C02', 'Sara Ortega', 'Córdoba', 'sara.o@mail.es'],
        ],
      },
      {
        type: 'table',
        title: 'Tabla PRODUCTOS',
        headers: ['id_producto', 'nombre', 'categoría', 'precio (€)'],
        rows: [
          ['P10', 'Tableta gráfica', 'Diseño', '89,00'],
          ['P11', 'Auriculares Pro', 'Audio', '59,90'],
          ['P12', 'Licencia IA Creativa', 'Software', '120,00'],
          ['P13', 'Webcam 4K', 'Vídeo', '74,50'],
        ],
      },
      {
        type: 'table',
        title: 'Tabla PEDIDOS',
        headers: ['id_pedido', 'id_cliente', 'id_producto', 'cantidad', 'fecha'],
        rows: [
          ['1001', 'C01', 'P12', '1', '03/11/2026'],
          ['1002', 'C04', 'P10', '2', '05/11/2026'],
          ['1003', 'C03', 'P11', '1', '09/11/2026'],
          ['1004', 'C01', 'P13', '1', '12/11/2026'],
          ['1005', 'C04', 'P12', '1', '15/11/2026'],
          ['1006', 'C02', 'P11', '3', '18/11/2026'],
        ],
      },
      {
        type: 'list',
        ordered: true,
        items: [
          'Registro: ¿qué cliente hizo el pedido 1005 y en qué ciudad vive?',
          'Dato único: además de id_cliente, ¿qué campo de CLIENTES debería ser único y podría usarse como clave alternativa?',
          'Consulta: ¿cuánto ha gastado en total el cliente C04? (Pista: precio × cantidad).',
          'Error: hay un error de organización de los datos que hace imposible saber quién hizo uno de los pedidos. ¿Cuál es y cómo lo arreglaríais?',
        ],
      },
    ],
    fields: [
      { id: 'registro', label: '1. Registro encontrado', rows: 2, required: true },
      { id: 'unico', label: '2. Dato único', rows: 2, required: true },
      { id: 'consulta', label: '3. Resultado de la consulta (y SQL, si la sabéis)', rows: 4, required: true },
      { id: 'error', label: '4. Error de organización y solución', rows: 4, required: true },
    ],
    deliverable: 'Respuesta escrita obligatoria. Opcional: foto de vuestros cálculos.',
    fileRequired: false,
    reward: 'Letra I — la información clasificada vuelve a estar a salvo.',
    pdfFlavor: 'Los datos no mienten, pero pueden esconderse. Encontrad la clave.',
    adminGuide: [
      '1. Pedido 1005 → C04, Hugo Navas, Granada.',
      '2. El email (cada cliente tiene uno distinto). id_producto es la clave de PRODUCTOS.',
      '3. C04: 2 × 89,00 + 1 × 120,00 = 298,00 €. SQL de ejemplo: SELECT SUM(pr.precio * pe.cantidad) FROM PEDIDOS pe JOIN PRODUCTOS pr ON pe.id_producto = pr.id_producto WHERE pe.id_cliente = \'C04\';',
      '4. La clave primaria C02 está duplicada (Marcos Vidal y Sara Ortega). El pedido 1006 es ambiguo. Solución: clave primaria única (p. ej. Sara = C05) y restricción PRIMARY KEY/UNIQUE.',
    ],
  },
  {
    number: 5,
    letter: 'È',
    name: 'Estrategia de Posicionamiento',
    theme: 'SEO, SEM y GEO',
    zone: 'Recepción o hall de entrada',
    zoneHint: 'Lo primero que encuentra quien llega buscando algo.',
    narrative:
      'Estudio PRISMA, un pequeño estudio de fotografía que imparte cursos de edición con IA en el barrio de Valdeluz, ha desaparecido de Internet: ni Google ni los asistentes de IA lo mencionan. Sin visibilidad, cerrará en un mes. Vuestra misión es diseñar su estrategia para volver a aparecer.',
    instructions: [
      'Leed la ficha del negocio y su diagnóstico.',
      'Cread una palabra clave SEO de cola larga y explicad la intención de búsqueda.',
      'Redactad un anuncio SEM respetando los límites de caracteres.',
      'Escribid un título y una meta descripción optimizados.',
      'Dad una recomendación GEO para que un asistente de IA identifique y recomiende el negocio.',
    ],
    challenge: [
      {
        type: 'callout',
        tone: 'info',
        title: 'Ficha del negocio',
        text: 'Estudio PRISMA · Calle del Faro 12, Valdeluz · Sesiones de retrato, fotografía de producto y cursos de edición fotográfica con IA (4 sesiones, 89 €) · Lunes a sábado de 10:00 a 20:00 · 4,8 ★ en 37 reseñas en papel, ninguna en Internet.',
      },
      {
        type: 'list',
        items: [
          'La web se titula «Inicio» y no tiene meta descripción.',
          'No tiene ficha de empresa en mapas ni directorios.',
          'La dirección y el teléfono aparecen escritos de forma distinta en cada red social.',
          'No hay preguntas frecuentes ni datos estructurados.',
          'Nunca ha hecho publicidad online.',
        ],
      },
    ],
    fields: [
      { id: 'keyword', label: 'Palabra clave SEO y su intención de búsqueda', rows: 2, required: true },
      { id: 'sem_t1', label: 'Anuncio SEM · Título 1', maxChars: 30, rows: 1, required: true },
      { id: 'sem_t2', label: 'Anuncio SEM · Título 2', maxChars: 30, rows: 1, required: true },
      { id: 'sem_d', label: 'Anuncio SEM · Descripción', maxChars: 90, rows: 2, required: true },
      { id: 'title', label: 'Etiqueta title de la web', maxChars: 60, rows: 1, required: true },
      { id: 'meta', label: 'Meta descripción optimizada', maxChars: 155, rows: 3, required: true },
      { id: 'geo', label: 'Recomendación GEO (para asistentes de IA)', rows: 5, required: true },
    ],
    deliverable: 'Respuesta escrita obligatoria con todos los campos.',
    fileRequired: false,
    reward: 'Letra È — Estudio PRISMA vuelve a estar en el mapa.',
    pdfFlavor: 'Lo que no se encuentra, no existe. Devolved la visibilidad a quien la perdió.',
    adminGuide: [
      'Keyword de cola larga local, p. ej. «curso edición fotos con IA en Valdeluz» (intención transaccional/local).',
      'SEM: títulos ≤ 30 caracteres y descripción ≤ 90 con beneficio + llamada a la acción (p. ej. «Reserva tu plaza»).',
      'Title ≤ 60 con keyword y ubicación; meta descripción ≤ 155 con propuesta de valor y CTA.',
      'GEO válido: datos estructurados schema.org (LocalBusiness, Course), NAP coherente en todas partes, ficha en mapas/directorios, reseñas online, sección de FAQ con respuestas directas, contenido claro de quiénes son/qué ofrecen/precios, menciones en webs de confianza.',
    ],
  },
  {
    number: 6,
    letter: 'R',
    name: 'Rescate del E-commerce',
    theme: 'Comercio electrónico y experiencia de compra',
    zone: 'Cafetería o junto a la máquina expendedora',
    zoneHint: 'Donde se paga, se elige y se compra cada día.',
    narrative:
      'NOCTUA, una tienda online de lámparas de diseño, recibe 8.000 visitas al mes… pero solo el 0,3 % compra. El 78 % de los carritos se abandona en el paso de envío. Hemos conseguido una captura de su ficha de producto. Investigad qué está ahuyentando a los clientes.',
    instructions: [
      'Analizad la captura de la ficha de producto de NOCTUA y los datos del informe.',
      'Identificad TRES problemas distintos.',
      'Para cada problema indicad la categoría (usabilidad, confianza, métodos de pago, diseño, accesibilidad o conversión) y proponed una solución.',
      'Indicad qué métrica usaríais para comprobar que vuestras soluciones funcionan.',
    ],
    challenge: [
      { type: 'storeMock' },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Informe de analítica',
        text: 'Visitas/mes: 8.000 · Conversión: 0,3 % · Abandono de carrito: 78 % (en el paso «Envío») · 64 % de las visitas llegan desde el móvil · Tiempo medio en la ficha: 12 s.',
      },
    ],
    fields: [
      { id: 'p1', label: 'Problema 1 · categoría · solución', rows: 3, required: true },
      { id: 'p2', label: 'Problema 2 · categoría · solución', rows: 3, required: true },
      { id: 'p3', label: 'Problema 3 · categoría · solución', rows: 3, required: true },
      { id: 'kpi', label: 'Métrica para medir la mejora', rows: 2, required: true },
    ],
    deliverable: 'Respuesta escrita obligatoria. Opcional: foto de un boceto de la ficha mejorada.',
    fileRequired: false,
    reward: 'Letra R — los clientes vuelven a confiar en NOCTUA.',
    pdfFlavor: 'Visitantes hay. Compradores, no. Algo se interpone entre el deseo y el pago.',
    adminGuide: [
      'Problemas presentes en la captura: gastos de envío ocultos hasta el final (+12,90 €) → conversión/confianza; registro obligatorio → usabilidad/conversión; solo transferencia bancaria → métodos de pago; web «No segura», sin reseñas ni política de devoluciones → confianza; botón de compra gris claro y pequeño → diseño/accesibilidad; texto diminuto y sin contraste, imágenes sin texto alternativo → accesibilidad; pop-up de newsletter que tapa la pantalla en móvil → usabilidad.',
      'Soluciones: mostrar envío desde la ficha (o envío gratis a partir de X €), compra como invitado, tarjeta/Bizum/PayPal, HTTPS + reseñas + devoluciones visibles, CTA grande y con contraste, cumplir WCAG, pop-up no intrusivo.',
      'Métricas: tasa de conversión, tasa de abandono de carrito, tasa de clic en «Añadir al carrito», tiempo hasta compra.',
    ],
  },
  {
    number: 7,
    letter: 'E',
    name: 'El Expediente Final',
    theme: 'Integración de todos los conocimientos',
    zone: 'Puerta del aula principal (la que está a oscuras)',
    zoneHint: 'Donde empezó la oscuridad.',
    narrative:
      'Habéis recuperado seis archivos. Pero el mecanismo que devuelve la luz al aula está protegido en un último expediente cifrado. Solo un equipo que haya superado todas las pruebas anteriores podrá abrirlo.',
    instructions: [
      'El expediente solo se abre cuando las misiones 1 a 6 están aprobadas.',
      'Descifrad el mensaje del expediente usando la clave del acertijo.',
      'Relacionad cada letra recuperada con su misión y con un aprendizaje del curso.',
      'Haced una foto de todo el equipo con el mensaje descifrado escrito en un papel.',
    ],
    challenge: [
      {
        type: 'callout',
        tone: 'warning',
        title: 'Expediente sellado',
        text: 'Este expediente permanece cifrado hasta que las misiones 1 a 6 hayan sido aprobadas por el centro de mando.',
      },
    ],
    gatedChallenge: [
      {
        type: 'callout',
        tone: 'secret',
        title: 'Acertijo de la clave',
        text: 'No soy un número cualquiera: soy tantos pasos como letras habéis recuperado hasta ahora. Cada letra del mensaje ha avanzado ese número de posiciones en el alfabeto (A, B, C… sin la Ñ). Haced que retrocedan y la luz hablará.',
      },
      {
        type: 'cipher',
        title: 'Mensaje cifrado',
        text: 'RG RAF BAKRBK IAGTJU KR IUTUIOSOKTZU YK IUSVGXZK',
      },
      {
        type: 'paragraph',
        text: 'Cuando lo tengáis, la séptima letra será vuestra y podréis escribir la palabra final en la pantalla principal. Recordad: está en francés y su acento importa.',
      },
    ],
    fields: [
      { id: 'clave', label: 'Clave del acertijo', rows: 1, required: true },
      { id: 'mensaje', label: 'Mensaje descifrado', rows: 2, required: true },
      { id: 'mapa', label: 'Mapa de misiones: cada letra, su misión y un aprendizaje', rows: 7, required: true },
    ],
    deliverable: 'Respuesta escrita + foto obligatoria del equipo con el mensaje descifrado.',
    fileRequired: true,
    reward: 'Letra E — el mecanismo de la luz está listo para activarse.',
    pdfFlavor: 'El último expediente. La última letra. La luz espera al otro lado de esta puerta.',
    adminGuide: [
      'Clave: 6 (las seis letras recuperadas). Cifrado César con desplazamiento 6.',
      'Mensaje: «LA LUZ VUELVE CUANDO EL CONOCIMIENTO SE COMPARTE».',
      'Mapa: L-Prompt Engineering, U-Diseño, M-Apps/UX, I-Bases de datos, È-SEO/SEM/GEO, R-E-commerce, E-Integración, cada una con un aprendizaje razonable.',
      'Debe adjuntar la foto del equipo con el mensaje escrito.',
    ],
  },
];

export function getMission(n: number): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.number === n);
}
