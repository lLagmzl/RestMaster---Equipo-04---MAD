// HU1 - Iniciar sesion
// HU3 - Permisos del menu por rol
import { datos, guardar } from './db.js';
import { sha256 } from './util.js';
import { AVATARES } from './config.js';

export const Auth = {
  // Valida el usuario y la contrasena.
  // El usuario no distingue mayusculas/minusculas y se ignoran los espacios al inicio y al final.
  // La contrasena si tiene que ser exacta.
  async login(usuario, clave) {
    const nombre = usuario.trim().toLowerCase();
    const u = datos.usuarios.find(x => x.nombre.toLowerCase() === nombre);

    if (!u || u.claveHash !== await sha256(clave)) return null;

    // La sesion se guarda por pestana
    sessionStorage.setItem('rm.sesion', JSON.stringify({ id: u.id }));
    return this.conAvatar(u);
  },

  // Regresa el usuario que tiene la sesion abierta (o null si no hay)
  actual() {
    try {
      const s = JSON.parse(sessionStorage.getItem('rm.sesion'));
      const u = datos.usuarios.find(x => x.id === s.id);
      return u ? this.conAvatar(u) : null;
    } catch (e) {
      return null;
    }
  },

  // Revisa si la contrasena escrita es la del Dueno (se usa para entrar a "Actualizar usuario")
  async esDueno(clave) {
    const d = datos.usuarios.find(x => x.id === 'dueno');
    return !!d && d.claveHash === await sha256(clave);
  },

  // Usuarios que el Dueno puede actualizar (todos menos el propio Dueno), en el orden del sistema
  editables() {
    return datos.usuarios
      .filter(x => x.id !== 'dueno')
      .sort((a, b) => ['gerente', 'recepcionista'].indexOf(a.id) - ['gerente', 'recepcionista'].indexOf(b.id));
  },

  // Cambia el nombre de usuario y la contrasena de un rol (HU Actualizar usuario).
  // Reglas del prototipo: sin campos vacios, nombre solo letras, contrasena solo letras y numeros,
  // y el nombre no puede repetirse con otro usuario (incluido el Dueno).
  async actualizarUsuario(id, nombre, clave) {
    nombre = (nombre || '').trim().replace(/\s+/g, ' ');
    clave = (clave || '').trim();

    if (!nombre || !clave) throw new Error('No se permiten campos vacíos.');
    if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ ]+$/.test(nombre)) throw new Error('El nombre solo debe contener letras (sin números).');
    if (!/^[a-zA-Z0-9]+$/.test(clave)) throw new Error('La contraseña solo debe contener letras y números.');

    const u = this.editables().find(x => x.id === id);
    if (!u) throw new Error('No se encontró el rol.');

    if (datos.usuarios.some(x => x.id !== id && x.nombre.toLowerCase() === nombre.toLowerCase())) {
      throw new Error('Ese nombre ya lo usa otro usuario.');
    }

    // Se conserva el resto del documento (rol y permisos) y solo cambian nombre y contrasena (cifrada)
    return guardar('usuarios', id, { ...u, nombre, claveHash: await sha256(clave) });
  },

  // Le agrega al usuario la imagen de su avatar
  conAvatar(u) {
    return { ...u, img: AVATARES[u.id] || AVATARES.recepcionista };
  }
};
