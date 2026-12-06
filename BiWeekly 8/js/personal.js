// Asistencia del Personal (Dueno y Gerente)
// Empleados = lista del personal del restaurante (coleccion "empleados")
// Personal  = registros de entrada y salida de cada dia (coleccion "personal")
// Falta para el proximo avance: editar y eliminar personal.
import { datos, guardar } from './db.js';
import { Auth } from './auth.js';
import { CONFIG } from './config.js';
import { hoyISO, aMin, minAhora, fechaValida } from './util.js';

// Solo letras (con acentos y enie) y espacios
const LETRAS = /^[a-zA-Z\u00E1\u00E9\u00ED\u00F3\u00FA\u00C1\u00C9\u00CD\u00D3\u00DA\u00F1\u00D1\u00FC\u00DC ]+$/;
const TEL10 = /^\d{10}$/;

// Quita espacios de mas: "  Ana   Maria " -> "Ana Maria"
const limpio = t => (t || '').trim().replace(/\s+/g, ' ');

// Id unico para registros nuevos (no se repite aunque dos personas guarden al mismo tiempo)
const nuevoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const Empleados = {
  // Todo el personal
  todos() {
    return datos.empleados;
  },

  // Nombre completo: nombre + apellido paterno + apellido materno
  completo(e) {
    return [e.nombre, e.apPaterno, e.apMaterno].filter(Boolean).join(' ');
  },

  // Personal ordenado por nombre completo
  ordenados() {
    return [...this.todos()].sort((a, b) => this.completo(a).localeCompare(this.completo(b), 'es'));
  },

  // Busca a una persona por su nombre completo
  porNombre(n) {
    const x = limpio(n).toLowerCase();
    return this.todos().find(e => this.completo(e).toLowerCase() === x) || null;
  },

  // Valida el formulario de Agregar Personal. Regresa un objeto con los errores (vacio si todo esta bien)
  // idIgnorar = persona que se esta editando (se usara en el proximo avance)
  validar(d, idIgnorar) {
    const e = {};
    const v = k => limpio(d[k]);

    // Nombre y apellidos: solo letras
    if (!v('nombre')) e.nombre = 'Escribe el nombre.';
    else if (!LETRAS.test(v('nombre')) || v('nombre').length < 2 || v('nombre').length > 30) e.nombre = 'Solo letras (2 a 30 caracteres).';

    if (!v('apPaterno')) e.apPaterno = 'Escribe el apellido paterno.';
    else if (!LETRAS.test(v('apPaterno')) || v('apPaterno').length < 2 || v('apPaterno').length > 25) e.apPaterno = 'Solo letras (2 a 25 caracteres).';

    if (v('apMaterno') && (!LETRAS.test(v('apMaterno')) || v('apMaterno').length < 2 || v('apMaterno').length > 25)) e.apMaterno = 'Solo letras (2 a 25 caracteres).';

    // Puesto
    if (!CONFIG.PUESTOS.includes(d.puesto)) e.puesto = 'Selecciona el puesto.';

    // Telefono de 10 digitos
    if (!v('telefono')) e.telefono = 'Escribe el telefono.';
    else if (!TEL10.test(v('telefono'))) e.telefono = 'El telefono debe tener 10 digitos.';

    // Correo (opcional)
    if (v('correo') && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('correo')) || v('correo').length > 60)) e.correo = 'El correo no es valido (ejemplo: nombre@correo.com).';

    // Domicilio
    if (!v('domicilio')) e.domicilio = 'Escribe el domicilio.';
    else if (v('domicilio').length < 5 || v('domicilio').length > 80) e.domicilio = 'El domicilio debe tener de 5 a 80 caracteres.';

    // Fecha de ingreso: fecha real y no posterior a hoy
    if (!d.ingreso) e.ingreso = 'Selecciona la fecha de ingreso.';
    else if (!fechaValida(d.ingreso) || d.ingreso > hoyISO()) e.ingreso = 'La fecha de ingreso no puede ser posterior a hoy.';

    // Contacto de emergencia
    if (!v('emergNombre')) e.emergNombre = 'Escribe el contacto de emergencia.';
    else if (!LETRAS.test(v('emergNombre')) || v('emergNombre').length < 2 || v('emergNombre').length > 50) e.emergNombre = 'Solo letras (2 a 50 caracteres).';

    if (!v('emergTel')) e.emergTel = 'Escribe el telefono de emergencia.';
    else if (!TEL10.test(v('emergTel'))) e.emergTel = 'El telefono debe tener 10 digitos.';

    // No puede haber dos personas con el mismo nombre completo
    if (!e.nombre && !e.apPaterno && !e.apMaterno) {
      const c = this.completo({ nombre: v('nombre'), apPaterno: v('apPaterno'), apMaterno: v('apMaterno') }).toLowerCase();
      if (this.todos().some(x => x.id !== idIgnorar && this.completo(x).toLowerCase() === c)) e.nombre = 'Ya existe una persona del personal con ese nombre completo.';
    }

    return e;
  },

  // Deja los datos listos para guardar (sin espacios de mas, correo en minusculas)
  normal(d) {
    const v = k => limpio(d[k]);
    return {
      nombre: v('nombre'),
      apPaterno: v('apPaterno'),
      apMaterno: v('apMaterno'),
      puesto: d.puesto,
      telefono: v('telefono'),
      correo: v('correo').toLowerCase(),
      domicilio: v('domicilio'),
      ingreso: d.ingreso,
      emergNombre: v('emergNombre'),
      emergTel: v('emergTel')
    };
  },

  // Agrega a una persona nueva al personal
  async agregar(d) {
    return guardar('empleados', nuevoId('E'), this.normal(d));
  }
};

export const Personal = {
  // Registros de asistencia de hoy, ordenados por hora de entrada
  hoy() {
    const hoy = hoyISO();
    return datos.personal.filter(r => r.fecha === hoy).sort((a, b) => a.entrada.localeCompare(b.entrada));
  },

  // Registro de hoy que todavia no tiene salida (la persona sigue en turno)
  abierto(nombre) {
    const n = limpio(nombre).toLowerCase();
    return this.hoy().find(r => !r.salida && r.nombre.toLowerCase() === n) || null;
  },

  // Valida nombre, hora y turno. conTurno = true para la entrada (la salida no pide turno)
  validar(d, conTurno) {
    const e = {};
    const n = limpio(d.nombre);

    if (!n) e.nombre = 'Seleccione al empleado de la lista.';
    else if (conTurno && !Empleados.porNombre(n)) e.nombre = 'Seleccione un empleado de la lista (si es nuevo, primero agreguelo en "Personal del restaurante").';

    if (!CONFIG.HORAS_PERSONAL.includes(d.hora)) e.hora = 'Seleccione una hora valida.';
    else if (aMin(d.hora) > minAhora()) e.hora = 'La hora no puede ser posterior a la hora actual.';

    if (conTurno && !CONFIG.TURNOS.some(t => t.valor === d.turno)) e.turno = 'Seleccione el turno.';

    return e;
  },

  // Registra la ENTRADA de hoy. Regresa { e } con los errores o { r } con el registro guardado
  async entrada(d) {
    const e = this.validar(d, true);

    // Una persona no puede tener dos entradas abiertas el mismo dia
    if (!e.nombre) {
      const ab = this.abierto(d.nombre);
      if (ab) e.nombre = `${ab.nombre} ya tiene una entrada abierta hoy (${ab.entrada}). Registre primero su salida.`;
    }

    // Si ya salio antes, la nueva entrada no puede ser antes de esa salida
    if (!e.nombre && !e.hora) {
      const n = limpio(d.nombre).toLowerCase();
      const ult = this.hoy().filter(r => r.salida && r.nombre.toLowerCase() === n).map(r => r.salida).sort().pop();
      if (ult && d.hora < ult) e.hora = `La entrada no puede ser anterior a su ultima salida de hoy (${ult}).`;
    }
    if (Object.keys(e).length) return { e };

    const emp = Empleados.porNombre(d.nombre);
    const s = Auth.actual();
    const id = nuevoId('P');
    const r = await guardar('personal', id, {
      empleadoId: emp.id,
      nombre: Empleados.completo(emp),
      fecha: hoyISO(),
      turno: d.turno,
      entrada: d.hora,
      salida: '',
      entradaPor: s ? s.nombre : ''
    });
    return { r };
  },

  // Registra la SALIDA de hoy (necesita una entrada abierta y no puede ser antes de la entrada)
  async salida(d) {
    const e = this.validar(d, false);
    let ab = null;

    if (!e.nombre) {
      ab = this.abierto(d.nombre);
      if (!ab) e.nombre = 'No hay una entrada abierta hoy para ese nombre. Registre primero la entrada.';
    }
    if (ab && !e.hora && d.hora < ab.entrada) e.hora = `La salida no puede ser anterior a la entrada (${ab.entrada}).`;
    if (Object.keys(e).length) return { e };

    const s = Auth.actual();
    const r = await guardar('personal', ab.id, { ...ab, salida: d.hora, salidaPor: s ? s.nombre : '' });
    return { r };
  }
};
