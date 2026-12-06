// Configuracion del restaurante (Sprint 1)
// Los datos salen del prototipo de alta fidelidad.

export const CONFIG = {
  // Cada reserva u ocupacion bloquea la mesa 120 minutos
  DURACION_MIN: 120,

  // Horario del restaurante
  APERTURA: '07:00',
  CIERRE: '15:00',

  // Horas para registrar entrada / salida del personal: cada 15 min, de 07:00 a 15:00
  HORAS_PERSONAL: Array.from({ length: 33 }, (_, i) => {
    const m = 7 * 60 + i * 15;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }),

  // Horas disponibles para reservar: de 07:00 a 14:00
  HORAS: Array.from({ length: 8 }, (_, i) => String(i + 7).padStart(2, '0') + ':00'),

  // Asistencia a reserva: el cliente puede llegar hasta 30 min antes de su hora y hasta 30 min despues (tolerancia)
  TOL_ANTES_MIN: 30,
  TOL_DESPUES_MIN: 30,

  // Maximo de personas permitido
  CAP_MAX: 20,

  // Asistencia del personal: el local maneja un solo turno
  TURNOS: [{ valor: 'Único', texto: 'Único (7:00 am – 3:00 pm)' }],

  // Reglas de horario del personal (turno único de 07:00 a 15:00)
  HORA_ENTRADA: '07:00',     // hora en que inicia el turno
  TOL_ENTRADA_MIN: 15,       // tolerancia: hasta 07:15 la entrada es PUNTUAL
  LIMITE_ENTRADA: '09:00',   // de 07:16 a 09:00 es RETARDO; después de 09:00 ya no se puede registrar entrada (falta)
  HORA_SALIDA: '15:00',      // salir antes de esta hora es SALIDA ANTICIPADA
  ESTANCIA_MIN: 60,          // la salida debe ser al menos 60 min después de la entrada

  // true = la hora de ENTRADA debe ser la hora real (máx. TOL_REGISTRO_MIN antes de la hora actual).
  // Evita registrar una entrada "puntual" a las 7:00 estando a las 11:00.
  // Ponlo en false SOLO para pruebas o demostraciones fuera del horario del restaurante.
  VALIDAR_HORA_REAL: true,
  TOL_REGISTRO_MIN: 15,

  // Puestos que se pueden elegir al agregar personal
  PUESTOS: ['Gerente', 'Recepcionista', 'Mesero(a)', 'Cocinero(a)', 'Ayudante de cocina', 'Cajero(a)', 'Limpieza'],

  // Personal inicial (datos de ejemplo del prototipo). Solo se cargan si la coleccion "empleados" esta vacia
  EMPLEADOS_INICIALES: [
    { nombre: 'Glenda', apPaterno: 'Ramírez', apMaterno: 'Soto', puesto: 'Gerente', telefono: '6421000001', correo: 'glenda.ramirez@restmaster.com', domicilio: 'Calle Allende 245, Col. Centro', ingreso: '2022-03-14', emergNombre: 'Carlos Ramírez', emergTel: '6421100001' },
    { nombre: 'Dulce', apPaterno: 'Herrera', apMaterno: 'Luna', puesto: 'Recepcionista', telefono: '6421000002', correo: 'dulce.herrera@restmaster.com', domicilio: 'Calle Hidalgo 118, Col. Benito Juárez', ingreso: '2023-06-05', emergNombre: 'María Luna', emergTel: '6421100002' },
    { nombre: 'Ana', apPaterno: 'Ibarra', apMaterno: 'Gámez', puesto: 'Cocinero(a)', telefono: '6421000003', correo: 'ana.ibarra@restmaster.com', domicilio: 'Calle Guerrero 77, Col. Sonora', ingreso: '2024-01-15', emergNombre: 'José Ibarra', emergTel: '6421100003' },
    { nombre: 'Luis Fernando', apPaterno: 'Ortega', apMaterno: 'Ruiz', puesto: 'Cocinero(a)', telefono: '6421000004', correo: '', domicilio: 'Calle Morelos 310, Col. Los Naranjos', ingreso: '2022-09-01', emergNombre: 'Elena Ruiz', emergTel: '6421100004' },
    { nombre: 'Marco Antonio', apPaterno: 'Valdez', apMaterno: 'Cota', puesto: 'Mesero(a)', telefono: '6421000005', correo: '', domicilio: 'Calle Obregón 52, Col. Jardines', ingreso: '2024-08-19', emergNombre: 'Sofía Cota', emergTel: '6421100005' },
    { nombre: 'Rosa María', apPaterno: 'Acosta', apMaterno: 'León', puesto: 'Ayudante de cocina', telefono: '6421000006', correo: '', domicilio: 'Calle Juárez 190, Col. Centro', ingreso: '2025-02-10', emergNombre: 'Pedro Acosta', emergTel: '6421100006' }
  ].map((e, i) => ({ id: 'E' + (i + 1), ...e })),

  // Inventario: 10 unidades o menos = "pocas", 3 o menos = "muy pocas"
  STOCK_POCO: 10,
  STOCK_MUY_POCO: 3,

  // Mesas iniciales: [id, capacidad, x, y]
  // Las coordenadas son sobre un plano de 862 x 653
  MESAS_BASE: [
    [1, 2, 144, 21],
    [2, 2, 324, 21],
    [3, 4, 144, 171],
    [4, 4, 324, 169],
    [5, 4, 144, 334],
    [6, 4, 324, 334],
    [7, 6, 427, 241],
    [8, 6, 539, 21],
    [9, 4, 539, 169],
    [10, 4, 527, 334],
    [11, 6, 718, 21],
    [12, 8, 718, 165],
    [13, 8, 718, 334]
  ].map(([id, cap, x, y]) => ({ id, cap, x, y, fuera: false })),

  // Paredes del plano: [x, y, ancho, alto]
  PAREDES: [
    [99, 0, 18, 237],
    [0, 218, 117, 19],
    [468, 0, 18, 132],
    [820, 0, 17, 230],
    [0, 455, 117, 18],
    [99, 455, 18, 198],
    [816, 451, 17, 202]
  ],

  // Zonas donde no se pueden colocar mesas (Cocina y Caja): [x, y, ancho, alto]
  ZONAS_FIJAS: [
    [0, 0, 117, 237],
    [0, 455, 117, 198]
  ],

  // Lugares fijos (cocina y caja): [texto, imagen, x, y, ancho, (sin usar), y del texto]
  LUGARES: [
    ['Cocina', 'cocina', 17, 72, 64, 25, 145],
    ['Caja', 'caja', 12, 513, 64, 30, 583]
  ],

  // Usuarios iniciales (equivalen a la tabla tblLogin).
  // La contrasena se guarda como hash SHA-256 en la base de datos.
  USUARIOS_INICIALES: [
    {
      id: 'dueno',
      rol: 'Dueño',
      nombre: 'Horacio',
      clave: '789',
      puedeReservar: true,
      puedeAsistencia: true,
      puedeInventario: true,
      puedeAsistenciaPersonal: true
    },
    {
      id: 'gerente',
      rol: 'Gerente',
      nombre: 'Glenda',
      clave: '456',
      puedeReservar: false,
      puedeAsistencia: false,
      puedeInventario: true,
      puedeAsistenciaPersonal: true
    },
    {
      id: 'recepcionista',
      rol: 'Recepcionista',
      nombre: 'Dulce',
      clave: '123',
      puedeReservar: true,
      puedeAsistencia: true,
      puedeInventario: false,
      puedeAsistenciaPersonal: false
    }
  ]
};

// Foto de perfil que se muestra en el encabezado segun el usuario
export const AVATARES = {
  dueno: 'assets/img/avatar-dueno.png',
  gerente: 'assets/img/avatar-gerente.png',
  recepcionista: 'assets/img/avatar-recepcionista.png'
};

// Tamano de cada mesa (TW, TH) y del plano completo (MW, MH)
export const TW = 86;
export const TH = 66;
export const MW = 862;
export const MH = 653;
