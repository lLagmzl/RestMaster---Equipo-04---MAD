// Notificaciones de reservas proximas (Reservar Mesas - Recepcionista y Dueno)
// Muestra las reservas activas de manana en adelante. No usa colecciones nuevas: lee la coleccion "reservas".
import { datos } from './db.js';
import { hoyISO } from './util.js';

export const Notif = {
  // Reservas activas con fecha posterior a hoy, ordenadas por fecha y hora
  proximas() {
    const hoy = hoyISO();
    return datos.reservas
      .filter(r => r.estado === 'activa' && r.fecha > hoy)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
  }
};
