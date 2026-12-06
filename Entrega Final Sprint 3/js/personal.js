// Asistencia del Personal (Dueno y Gerente)
// Empleados = lista del personal del restaurante (coleccion "empleados")
// Personal  = registros de entrada y salida de cada dia (coleccion "personal")
// Incluye: agregar, editar y eliminar personal + reglas de horario (puntual, retardo, salida anticipada)
import { datos, guardar, guardarVarios, borrar } from './db.js';
import { Auth } from './auth.js';
import { CONFIG } from './config.js';
import { hoyISO, aMin, minAhora, fechaValida, pad } from './util.js';

// Solo letras (con acentos y enie) y espacios
const LETRAS = /^[a-zA-Z\u00E1\u00E9\u00ED\u00F3\u00FA\u00C1\u00C9\u00CD\u00D3\u00DA\u00F1\u00D1\u00FC\u00DC ]+$/;
const TEL10 = /^\d{10}$/;

// Fecha de ingreso minima aceptada
const INGRESO_MIN = '2000-01-01';

// Quita espacios de mas: "  Ana   Maria " -> "Ana Maria"
const limpio = t => (t || '').trim().replace(/\s+/g, ' ');

// Convierte minutos del dia a "HH:mm"
const aHora = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);

// Id unico para registros nuevos (no se repite aunque dos personas guarden al mismo tiempo)
const nuevoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const Empleados = {
  // Todo el personal
  todos() {
    return datos.empleados;
  },

  // Busca a una persona por su id
  porId(id) {
    return this.todos().find(e => e.id === id) || null;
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

  // Valida el formulario de Agregar / Editar Personal. Regresa un objeto con los errores (vacio si todo esta bien)
  // idIgnorar = persona que se esta editando (para que no choque consigo misma en las repeticiones)
  validar(d, idIgnorar) {
    const e = {};
    const v = k => limpio(d[k]);
    const otros = this.todos().filter(x => x.id !== idIgnorar);

    // Nombre y apellidos: solo letras
    if (!v('nombre')) e.nombre = 'Escribe el nombre.';
    else if (!LETRAS.test(v('nombre')) || v('nombre').length < 2 || v('nombre').length > 30) e.nombre = 'Solo letras (2 a 30 caracteres).';

    if (!v('apPaterno')) e.apPaterno = 'Escribe el apellido paterno.';
    else if (!LETRAS.test(v('apPaterno')) || v('apPaterno').length < 2 || v('apPaterno').length > 25) e.apPaterno = 'Solo letras (2 a 25 caracteres).';

    if (v('apMaterno') && (!LETRAS.test(v('apMaterno')) || v('apMaterno').length < 2 || v('apMaterno').length > 25)) e.apMaterno = 'Solo letras (2 a 25 caracteres).';

    // Puesto
    if (!CONFIG.PUESTOS.includes(d.puesto)) e.puesto = 'Selecciona el puesto.';

    // Telefono de 10 digitos y que no lo tenga otra persona del personal
    if (!v('telefono')) e.telefono = 'Escribe el telefono.';
    else if (!TEL10.test(v('telefono'))) e.telefono = 'El telefono debe tener 10 digitos.';
    else if (otros.some(x => x.telefono === v('telefono'))) e.telefono = 'Ese telefono ya esta registrado con otra persona.';

    // Correo (opcional) y que no se repita
    if (v('correo') && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('correo')) || v('correo').length > 60)) e.correo = 'El correo no es valido (ejemplo: nombre@correo.com).';
    else if (v('correo') && otros.some(x => (x.correo || '').toLowerCase() === v('correo').toLowerCase())) e.correo = 'Ese correo ya esta registrado con otra persona.';

    // Domicilio
    if (!v('domicilio')) e.domicilio = 'Escribe el domicilio.';
    else if (v('domicilio').length < 5 || v('domicilio').length > 80) e.domicilio = 'El domicilio debe tener de 5 a 80 caracteres.';

    // Fecha de ingreso: fecha real, desde el 2000 y no posterior a hoy
    if (!d.ingreso) e.ingreso = 'Selecciona la fecha de ingreso.';
    else if (!fechaValida(d.ingreso) || d.ingreso > hoyISO()) e.ingreso = 'La fecha de ingreso no puede ser posterior a hoy.';
    else if (d.ingreso < INGRESO_MIN) e.ingreso = 'La fecha de ingreso no es valida (debe ser del 2000 en adelante).';

    // Contacto de emergencia: nombre en letras y telefono distinto al del empleado
    if (!v('emergNombre')) e.emergNombre = 'Escribe el contacto de emergencia.';
    else if (!LETRAS.test(v('emergNombre')) || v('emergNombre').length < 2 || v('emergNombre').length > 50) e.emergNombre = 'Solo letras (2 a 50 caracteres).';

    if (!v('emergTel')) e.emergTel = 'Escribe el telefono de emergencia.';
    else if (!TEL10.test(v('emergTel'))) e.emergTel = 'El telefono debe tener 10 digitos.';
    else if (!e.telefono && v('emergTel') === v('telefono')) e.emergTel = 'El telefono de emergencia debe ser distinto al del empleado.';

    // No puede haber dos personas con el mismo nombre completo
    if (!e.nombre && !e.apPaterno && !e.apMaterno) {
      const c = this.completo({ nombre: v('nombre'), apPaterno: v('apPaterno'), apMaterno: v('apMaterno') }).toLowerCase();
      if (otros.some(x => this.completo(x).toLowerCase() === c)) e.nombre = 'Ya existe una persona del personal con ese nombre completo.';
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
  },

  // Actualiza los datos de una persona. Si cambia su nombre, tambien se corrige en sus registros de asistencia
  async actualizar(id, d) {
    const act = this.porId(id);
    if (!act) throw new Error('Esa persona ya no existe (alguien la eliminó). Cierra la ventana y revisa la tabla.');

    // Se vuelve a validar contra los datos mas recientes (otra persona pudo agregar un telefono igual)
    const e = this.validar(d, id);
    if (Object.keys(e).length) throw new Error(Object.values(e)[0]);

    const r = await guardar('empleados', id, { ...act, ...this.normal(d) });

    // El nombre de cada registro se guardo como texto: si cambio, se actualiza para que no quede el nombre viejo
    const nombre = this.completo(r);
    const regs = datos.personal.filter(p => p.empleadoId === id && p.nombre !== nombre).map(p => ({ ...p, nombre }));
    if (regs.length) await guardarVarios('personal', regs);
    return r;
  },

  // Regresa el motivo por el que NO se puede eliminar a esa persona (o '' si se puede)
  motivoNoEliminar(e) {
    if (Personal.abierto(e)) return `${this.completo(e)} está en turno (entró a las ${Personal.abierto(e).entrada}). Registra primero su salida.`;
    return '';
  },

  // Elimina a una persona del personal. Sus registros de asistencia anteriores se conservan como historial
  async eliminar(id) {
    const e = this.porId(id);
    if (!e) throw new Error('Esa persona ya fue eliminada.');
    const m = this.motivoNoEliminar(e);
    if (m) throw new Error(m);
    await borrar('empleados', id);
    return e;
  }
};

export const Personal = {
  // Registros de asistencia de hoy, ordenados por hora de entrada
  hoy() {
    const hoy = hoyISO();
    return datos.personal.filter(r => r.fecha === hoy).sort((a, b) => a.entrada.localeCompare(b.entrada));
  },

  // Registro de hoy de esa persona que todavia no tiene salida (sigue en turno)
  abierto(emp) {
    return this.hoy().find(r => !r.salida && r.empleadoId === emp.id) || null;
  },

  // Clasifica una hora de entrada segun las reglas del restaurante:
  //   Puntual (hasta HORA_ENTRADA + tolerancia) - Retardo (hasta LIMITE_ENTRADA) - Fuera (despues del limite: falta)
  estadoEntrada(hora) {
    const m = aMin(hora);
    const ini = aMin(CONFIG.HORA_ENTRADA);
    if (m <= ini + CONFIG.TOL_ENTRADA_MIN) return { tipo: 'Puntual', min: 0 };
    if (m <= aMin(CONFIG.LIMITE_ENTRADA)) return { tipo: 'Retardo', min: m - ini };
    return { tipo: 'Fuera', min: m - ini };
  },

  // Valida nombre, hora y turno. conTurno = true para la entrada (la salida no pide turno)
  validar(d, conTurno) {
    const e = {};
    const n = limpio(d.nombre);

    if (!n) e.nombre = 'Seleccione al empleado de la lista.';
    else if (!Empleados.porNombre(n)) e.nombre = 'Seleccione un empleado de la lista (si es nuevo, primero agréguelo en "Personal del restaurante").';

    if (!CONFIG.HORAS_PERSONAL.includes(d.hora)) e.hora = 'Seleccione una hora válida.';
    else if (aMin(d.hora) > minAhora()) e.hora = 'La hora no puede ser posterior a la hora actual.';

    if (conTurno && !CONFIG.TURNOS.some(t => t.valor === d.turno)) e.turno = 'Seleccione el turno.';

    return e;
  },

  // Revisa todas las reglas SIN guardar. Regresa:
  //   e     = errores por campo (si hay, no se puede registrar)
  //   aviso = texto para pedir confirmacion (retardo o salida anticipada); '' si no hace falta
  //   emp / ab / est = datos que usan entrada() y salida()
  revisar(tipo, d) {
    const ent = tipo === 'entrada';
    const e = this.validar(d, ent);
    const emp = e.nombre ? null : Empleados.porNombre(d.nombre);
    let aviso = '';
    let ab = null;
    let est = null;

    if (ent) {
      // Una persona no puede tener dos entradas abiertas el mismo dia
      if (emp && this.abierto(emp)) e.nombre = `${Empleados.completo(emp)} ya tiene una entrada abierta hoy (${this.abierto(emp).entrada}). Registre primero su salida.`;

      // Si ya salio antes, la nueva entrada no puede ser antes de esa salida
      if (emp && !e.nombre && !e.hora) {
        const ult = this.hoy().filter(r => r.salida && r.empleadoId === emp.id).map(r => r.salida).sort().pop();
        if (ult && d.hora < ult) e.hora = `La entrada no puede ser anterior a su última salida de hoy (${ult}).`;
      }

      // Reglas de horario: puntual / retardo / fuera de horario
      if (!e.hora) {
        est = this.estadoEntrada(d.hora);
        if (est.tipo === 'Fuera') {
          e.hora = `La entrada solo se puede registrar hasta las ${CONFIG.LIMITE_ENTRADA}. Después de esa hora se considera falta del día.`;
        } else if (CONFIG.VALIDAR_HORA_REAL && minAhora() - aMin(d.hora) > CONFIG.TOL_REGISTRO_MIN) {
          e.hora = `La hora de entrada debe ser la hora actual (máximo ${CONFIG.TOL_REGISTRO_MIN} min antes). Ahora son las ${aHora(minAhora())}.`;
        } else if (est.tipo === 'Retardo') {
          aviso = `${Empleados.completo(emp || { nombre: d.nombre })} llega con ${est.min} min de retraso (el turno inicia a las ${CONFIG.HORA_ENTRADA}). La entrada de las ${d.hora} se guardará como RETARDO. ¿Deseas continuar?`;
        }
      }
    } else {
      // La salida necesita una entrada abierta hoy
      if (emp) {
        ab = this.abierto(emp);
        if (!ab) e.nombre = 'No hay una entrada abierta hoy para ese nombre. Registre primero la entrada.';
      }

      // Minimo de estancia y salida anticipada
      if (ab && !e.hora) {
        const min = aMin(ab.entrada) + CONFIG.ESTANCIA_MIN;
        if (aMin(d.hora) < min) e.hora = `La salida debe ser al menos ${CONFIG.ESTANCIA_MIN} min después de la entrada (${ab.entrada}). Hora mínima: ${aHora(min)}.`;
        else if (aMin(d.hora) < aMin(CONFIG.HORA_SALIDA)) aviso = `El turno termina a las ${CONFIG.HORA_SALIDA}. La salida de las ${d.hora} se guardará como SALIDA ANTICIPADA. ¿Deseas continuar?`;
      }
    }

    return { e, aviso, emp, ab, est };
  },

  // Registra la ENTRADA de hoy. Regresa { e } con los errores o { r } con el registro guardado
  async entrada(d) {
    const x = this.revisar('entrada', d);
    if (Object.keys(x.e).length) return { e: x.e };

    const s = Auth.actual();
    const r = await guardar('personal', nuevoId('P'), {
      empleadoId: x.emp.id,
      nombre: Empleados.completo(x.emp),
      fecha: hoyISO(),
      turno: d.turno,
      entrada: d.hora,
      estado: x.est.tipo,        // Puntual o Retardo
      retardoMin: x.est.min,     // minutos de retraso (0 si fue puntual)
      salida: '',
      entradaPor: s ? s.nombre : ''
    });
    return { r };
  },

  // Registra la SALIDA de hoy (necesita una entrada abierta y respeta las reglas de horario)
  async salida(d) {
    const x = this.revisar('salida', d);
    if (Object.keys(x.e).length) return { e: x.e };

    const s = Auth.actual();
    const r = await guardar('personal', x.ab.id, {
      ...x.ab,
      salida: d.hora,
      salidaEstado: aMin(d.hora) < aMin(CONFIG.HORA_SALIDA) ? 'Anticipada' : 'Normal',
      salidaPor: s ? s.nombre : ''
    });
    return { r };
  }
};
