// Asistencia a Reserva (Recepcionista y Dueno)
// Busca la reserva de hoy por telefono y registra si el cliente asistio o no
import { datos, guardar } from './db.js';
import { Auth } from './auth.js';
import { CONFIG } from './config.js';
import { hoyISO, aMin, minAhora, pad } from './util.js';

// Convierte minutos del dia a "HH:mm"
const aHora = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);

// Error que sabe en que campo de la pantalla se debe mostrar
const falla = (campo, msg) => Object.assign(new Error(msg), { campo });

// Deja solo los numeros del telefono (quita espacios, parentesis y guiones)
const tel10 = s => (s || '').replace(/[\s()-]/g, '');

export const Asistencia = {
  // Busca la reserva de HOY que sigue pendiente (activa) con ese telefono; si hay varias, la mas temprana
  buscar(tel) {
    const hoy = hoyISO();
    return datos.reservas
      .filter(r => r.estado === 'activa' && r.fecha === hoy && tel10(r.telefono) === tel)
      .sort((a, b) => a.hora.localeCompare(b.hora))[0] || null;
  },

  // Ventana en la que se puede registrar la llegada: de 30 min antes a 30 min despues de la hora de la reserva
  ventana(r) {
    const h = aMin(r.hora);
    return { desde: h - CONFIG.TOL_ANTES_MIN, hasta: h + CONFIG.TOL_DESPUES_MIN };
  },

  // Registra la asistencia de una reserva pendiente:
  //   asistio = true  -> solo si llego entre 30 min antes y 30 min despues de su hora; la reserva pasa a "ocupada"
  //                      y la mesa se pone roja en ese momento
  //   asistio = false -> solo cuando ya paso la tolerancia (30 min despues de su hora); pasa a "noasistio"
  //                      y la mesa queda disponible
  // En los dos casos se guarda el detalle en el campo "asistencia" de la misma reserva.
  async marcar(id, asistio, horaLlegada, observaciones) {
    const r = datos.reservas.find(x => x.id === id);
    if (!r || r.estado !== 'activa') throw new Error('Esa reserva ya no esta pendiente (la cancelaron o ya se registro).');

    const { desde, hasta } = this.ventana(r);

    if (asistio) {
      const ll = aMin(horaLlegada);
      if (ll < desde || ll > hasta) {
        throw falla('e_alleg', `La reserva es a las ${r.hora}: la llegada solo se puede registrar de ${aHora(desde)} a ${aHora(hasta)}.`);
      }
      if (r.fecha === hoyISO() && ll > minAhora()) {
        throw falla('e_alleg', 'La hora de llegada no puede ser mayor a la hora actual.');
      }
    } else if (minAhora() <= hasta) {
      throw falla('e_aasis', `Todavia hay tolerancia: el cliente puede llegar hasta las ${aHora(hasta)}. Despues de esa hora puedes marcar que no asistio.`);
    }

    const s = Auth.actual();
    return guardar('reservas', id, {
      ...r,
      estado: asistio ? 'ocupada' : 'noasistio',
      asistencia: {
        asistio: !!asistio,
        horaLlegada: asistio ? horaLlegada : '',
        observaciones,
        registradaEn: new Date().toISOString(),
        registradaPor: s ? s.nombre : ''
      }
    });
  }
};
