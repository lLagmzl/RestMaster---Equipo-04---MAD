// RestMaster - Sprint 2 (avance)
// Sprint 1: HU1 Iniciar sesion - HU3 Menu por rol - HU4 Plano de mesas y estados
// Sprint 2: HU6 Registrar reserva + administracion de mesas (agregar, capacidad, estado, eliminar y mover)
//           HU10 Ver inventario - HU11 Agregar producto (tambien editar y eliminar)
//           Editar y cancelar reserva
//           Asistencia a Reserva (Sprint 3: buscar por telefono y marcar asistencia)
//           Asistencia del Personal (Sprint 3: entrada, salida, agregar, editar y eliminar personal + reglas de horario)
// Sprint 3 (avance): Actualizar usuario (login, solo el Dueno con su contrasena) y Notificaciones de reservas proximas
import { iniciarDB, onCambio, modo } from './db.js';
import { Auth } from './auth.js';
import { Mesas, Reservas, validar } from './mesas.js';
import { Inventario, NO_LETRAS } from './inventario.js';
import { Asistencia } from './asistencia.js';
import { Empleados, Personal } from './personal.js';
import { Notif } from './notificaciones.js';
import { CONFIG, TW, TH, MW, MH } from './config.js';
import { pad, hoyISO, esc, fechaValida, fmtFecha, minAhora, masDias } from './util.js';

/* ---------- Atajos y variables generales ---------- */

// Atajo para document.querySelector
const $ = s => document.querySelector(s);

// Ruta de una imagen de assets/img (todas son .png)
const img = n => `assets/img/${n}.png`;

// Convierte una medida en pixeles a porcentaje (para que el plano sea responsivo)
const pc = (v, t) => (v / t * 100).toFixed(3) + '%';

// Nombre del estado que se muestra en pantalla
const ETQ = {
  disponible: 'Disponible',
  reservada: 'Reservada',
  ocupada: 'Ocupada',
  fuera: 'Fuera de servicio'
};

// Hora actual redondeada, entre las 07:00 y las 14:00
const horaAhora = () => pad(Math.min(14, Math.max(7, new Date().getHours()))) + ':00';

// Estado de la pantalla: fecha y hora que se ven, mesa seleccionada, filtro activo y si esta procesando algo
// dist = modo mover mesas - nueva = mesa que se esta configurando - moverListo = mesa recien creada
const estado = {
  vFecha: hoyISO(),
  vHora: horaAhora(),
  sel: null,
  filtro: 'todas',
  ocupado: false,
  dist: false,
  nueva: null,
  moverListo: null
};

// Revisa si el usuario con sesion tiene cierto permiso
const perm = k => {
  const s = Auth.actual();
  return !!(s && s[k]);
};
const puede = () => perm('puedeReservar');

// Muestra la pantalla de login o la del sistema
const mostrar = v => {
  $('#login').hidden = v !== 'login';
  $('#app').hidden = v !== 'app';
};

/* ---------- Avisos y dialogos ---------- */

// Mensaje emergente que se quita solo a los 5 segundos
function toast(msg, tipo = 'info') {
  const t = document.createElement('div');
  t.className = 'toast ' + tipo;
  t.textContent = msg;
  t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 5000);
}

// Ventana emergente (modal) y la funcion que se usa para cerrarla con Esc
let cierreModal = null;

function abrirModal(html) {
  $('#modal').innerHTML = html;
  $('#overlay').hidden = false;
  const f = $('#modal').querySelector('input:not([readonly]),select,button');
  if (f) f.focus();
}

function cerrarModal() {
  $('#overlay').hidden = true;
  $('#modal').innerHTML = '';
  cierreModal = null;
}

// Cuadro de confirmacion con botones Si / No. Regresa true si elige Si
function confirmar(titulo, msg) {
  return new Promise(res => {
    $('#confirmBox').innerHTML = `<h3>${esc(titulo)}</h3><p>${esc(msg)}</p><div class="acciones"><button class="si" id="cSi" type="button">Si</button><button class="no2" id="cNo" type="button">No</button></div>`;
    $('#overlay2').hidden = false;
    $('#cNo').focus();

    const fin = v => {
      $('#overlay2').hidden = true;
      res(v);
    };
    $('#cSi').onclick = () => fin(true);
    $('#cNo').onclick = () => fin(false);
  });
}

/* ---------- HU1 - Login ---------- */
function iniciarLogin() {
  // Iconos del ojo para mostrar / ocultar la contrasena
  const OJO_ABIERTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>');
  const OJO_CERRADO = $('#ojo').getAttribute('src');

  // Boton del ojo: cambia el campo entre password y texto
  $('#verClave').onclick = e => {
    const i = $('#clave');
    const ver = i.type === 'password';
    i.type = ver ? 'text' : 'password';
    $('#ojo').src = ver ? OJO_ABIERTO : OJO_CERRADO;
    e.currentTarget.setAttribute('aria-pressed', ver);
    e.currentTarget.setAttribute('aria-label', ver ? 'Ocultar contrasena' : 'Mostrar contrasena');
  };

  // Actualizar usuario: pide primero la contrasena del Dueno
  $('#btnActUsuario').onclick = pedirDueno;

  // Al enviar el formulario se validan los campos y se intenta iniciar sesion
  $('#formLogin').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    const u = $('#usuario').value;
    const p = $('#clave').value;

    // Mensajes de campos vacios
    $('#errUsuario').textContent = u.trim() ? '' : 'Escribe tu usuario.';
    $('#errClave').textContent = p ? '' : 'Escribe tu contrasena.';
    $('#errLogin').textContent = '';
    if (!u.trim() || !p) return;

    // Se bloquea el boton mientras se valida
    estado.ocupado = true;
    $('#btnLogin').disabled = true;
    $('#btnLogin').textContent = 'VALIDANDO...';

    let s = null;
    try {
      s = await Auth.login(u, p);
    } catch (e) {
      toast(e.message, 'error');
    }

    estado.ocupado = false;
    $('#btnLogin').disabled = false;
    $('#btnLogin').textContent = 'INGRESAR';

    // Usuario o contrasena incorrectos
    if (!s) {
      $('#errLogin').textContent = 'Usuario o contrasena incorrectos.';
      toast('Usuario o contrasena incorrectos.', 'error');
      $('#clave').value = '';
      $('#clave').focus();
      return;
    }

    // Acceso correcto
    $('#formLogin').reset();
    entrarApp(s);
    toast('Acceso correcto! Bienvenido.', 'exito');
  };
}

/* ---------- Actualizar usuario: solo el Dueno (pide su contrasena) ---------- */

// Ventana que pide la contrasena de administrador (la del Dueno)
function pedirDueno() {
  if (estado.ocupado) return;

  abrirModal(`<form id="formDueno" class="win2 chica" novalidate><div class="hd">Ingrese contraseña de administrador</div><div class="bd">
    <label for="f_dueno" style="font-weight:700">Contraseña</label><input id="f_dueno" type="password" autocomplete="off" style="width:100%;height:36px;border:1px solid #bbb;padding:4px 8px;margin-top:6px"><p class="err" id="e_dueno" role="alert"></p>
    <div class="fub"><button class="si" id="dOk" type="submit">Aceptar</button><button class="no2" id="bDx" type="button">Cancelar</button></div></div></form>`);

  $('#bDx').onclick = cerrarModal;

  $('#formDueno').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    const c = $('#f_dueno').value;
    if (!c) {
      $('#e_dueno').textContent = 'Escribe la contraseña.';
      $('#f_dueno').focus();
      return;
    }

    estado.ocupado = true;
    $('#dOk').disabled = true;

    let ok = false;
    try {
      ok = await Auth.esDueno(c);
    } catch (e) {
      toast(e.message, 'error');
    }

    estado.ocupado = false;
    if (!$('#dOk')) return;
    $('#dOk').disabled = false;

    if (!ok) {
      $('#e_dueno').textContent = 'Contraseña incorrecta.';
      toast('Contraseña incorrecta.', 'error');
      $('#f_dueno').value = '';
      $('#f_dueno').focus();
      return;
    }

    cerrarModal();
    formUsuario();
  };
}

// Ventana para actualizar el nombre y la contrasena del Gerente o de la Recepcionista
function formUsuario() {
  const lista = Auth.editables();

  abrirModal(`<form id="formUsr" class="win2" novalidate><div class="hd">Actualizar Usuario<button type="button" id="uX" aria-label="Cerrar">✕</button></div><div class="bd">
    <div class="fu"><label for="u_rol">Rol</label><select id="u_rol">${lista.map(u => `<option value="${esc(u.id)}">${esc(u.rol)}</option>`).join('')}</select></div>
    <div class="fu"><label for="u_nom">Nombre</label><input id="u_nom" maxlength="40" autocomplete="off"></div>
    <div class="fu"><label for="u_cla">Contraseña</label><input id="u_cla" maxlength="30" autocomplete="off"></div>
    <p class="err" id="e_usr" role="alert"></p>
    <div class="fub"><button class="azulb" id="uCargar" type="button">Cargar Datos</button><button class="si" id="uAct" type="submit">Actualizar</button></div></div></form>`);

  $('#uX').onclick = cerrarModal;

  // Al cambiar de rol se limpian los campos
  $('#u_rol').onchange = () => {
    $('#u_nom').value = '';
    $('#u_cla').value = '';
    $('#u_cla').placeholder = '';
    $('#e_usr').textContent = '';
  };

  // Cargar datos: trae el nombre actual del rol elegido.
  // La contrasena se guarda cifrada (no se puede mostrar), por eso se escribe una nueva.
  $('#uCargar').onclick = () => {
    const u = Auth.editables().find(x => x.id === $('#u_rol').value);
    if (!u) {
      $('#e_usr').textContent = 'No se encontró el rol.';
      return;
    }
    $('#u_nom').value = u.nombre;
    $('#u_cla').value = '';
    $('#e_usr').textContent = '';
    $('#u_cla').placeholder = 'Escribe la nueva contraseña';
    $('#u_cla').focus();
  };

  // Actualizar: valida y guarda en la base de datos
  $('#formUsr').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    estado.ocupado = true;
    $('#uAct').disabled = true;

    try {
      await Auth.actualizarUsuario($('#u_rol').value, $('#u_nom').value, $('#u_cla').value);
      $('#e_usr').textContent = '';
      $('#u_cla').value = '';
      toast('Usuario actualizado correctamente.', 'exito');
    } catch (e) {
      $('#e_usr').textContent = e.message;
      toast(e.message, 'error');
    } finally {
      estado.ocupado = false;
      if ($('#uAct')) $('#uAct').disabled = false;
    }
  };
}

/* ---------- HU3 - Menu por rol ---------- */

// Prepara la pantalla del sistema segun el usuario que inicio sesion
function entrarApp(s) {
  mostrar('app');

  // Avatar, nombre y rol en el encabezado
  $('#avatar').src = s.img;
  $('#rol').textContent = `${s.nombre} - ${s.rol.toUpperCase()}`;

  // Fecha de hoy
  const f = new Date();
  const dia = f.toLocaleDateString('es-MX', { weekday: 'long' });
  const mes = f.toLocaleDateString('es-MX', { month: 'long' });
  $('#fechaHoy').textContent = `Hoy es ${dia} ${f.getDate()} de ${mes} de ${f.getFullYear()}`;

  // Se reinicia el estado del plano
  Object.assign(estado, { vFecha: hoyISO(), vHora: horaAhora(), sel: null, filtro: 'todas' });
  $('#vFecha').value = estado.vFecha;
  $('#vHora').value = estado.vHora;
  setDist(false);
  limpiarAsis();

  // Botones del menu segun los permisos del rol
  $('#btnNavReservas').disabled = !s.puedeReservar;        // bloqueado
  $('#btnNavAsis').disabled = !s.puedeAsistencia;          // bloqueado
  $('#btnNavPers').disabled = !s.puedeAsistenciaPersonal;  // bloqueado
  $('#btnNavInv').hidden = !s.puedeInventario;             // oculto

  if (s.puedeReservar) {
    construirMapa();
    refrescar();
  }

  // Pantalla inicial: mesas, inventario o ninguna si el rol no tiene acceso
  pintarBadgeInv();
  irA(s.puedeReservar ? 'mesas' : s.puedeInventario ? 'inv' : null);

  // Aviso si hay productos con pocas existencias (solo Gerente y Dueno)
  const bajos = s.puedeInventario ? Inventario.bajos().length : 0;
  if (bajos) setTimeout(() => toast(`Inventario: ${bajos} producto(s) con pocas existencias.`, 'aviso'), 500);

  // Aviso si hay reservas para manana (solo Recepcionista y Dueno)
  const manana = s.puedeReservar ? Notif.proximas().filter(r => r.fecha === masDias(1)).length : 0;
  if (manana) setTimeout(() => toast(`Mañana hay ${manana} reserva(s). Revisa «Notificaciones» en Reservar Mesas.`, 'aviso'), 1100);
}

// Cambia de vista (solo si el usuario tiene permiso)
function irA(v) {
  const ok = {
    mesas: perm('puedeReservar'),
    asis: perm('puedeAsistencia'),
    inv: perm('puedeInventario'),
    pers: perm('puedeAsistenciaPersonal')
  };
  if (v && !ok[v]) return;
  if (estado.dist && v !== 'mesas') setDist(false);

  // Se muestra solo la vista elegida
  document.querySelector('.sala').hidden = v !== 'mesas';
  $('#vistaAsis').hidden = v !== 'asis';
  $('#vistaInv').hidden = v !== 'inv';
  $('#vistaPers').hidden = v !== 'pers';

  // Se marca el boton activo del menu
  $('#btnNavReservas').classList.toggle('act', v === 'mesas');
  $('#btnNavAsis').classList.toggle('act', v === 'asis');
  $('#btnNavInv').classList.toggle('act', v === 'inv');
  $('#btnNavPers').classList.toggle('act', v === 'pers');

  if (v === 'mesas') refrescar();
  else if (v === 'inv') pintarInventario();
  else if (v === 'asis') setTimeout(() => $('#a_buscar').focus(), 0);
  else if (v === 'pers') {
    prepararPersonal();
    setTimeout(() => $('#pe_nom').focus(), 0);
  }
}

/* ---------- HU4 - Plano de mesas y estados ---------- */

// Dibuja el plano: paredes, cocina, caja y las mesas
function construirMapa() {
  const m = $('#mapa');
  m.innerHTML = '';

  // Paredes
  CONFIG.PAREDES.forEach(([x, y, w, h]) => {
    const d = document.createElement('div');
    d.className = 'pared';
    Object.assign(d.style, { left: pc(x, MW), top: pc(y, MH), width: pc(w, MW), height: pc(h, MH) });
    m.append(d);
  });

  // Lugares fijos (cocina y caja) con su texto
  CONFIG.LUGARES.forEach(([t, k, ix, iy, iw, , ty]) => {
    const i = document.createElement('img');
    i.src = img(k);
    i.alt = '';
    Object.assign(i.style, { left: pc(ix, MW), top: pc(iy, MH), width: pc(iw, MW) });
    m.append(i);

    const d = document.createElement('div');
    d.className = 'lug';
    d.textContent = t;
    const w = 110;
    Object.assign(d.style, { left: pc(ix + iw / 2 - w / 2, MW), top: pc(ty, MH), width: pc(w, MW) });
    m.append(d);
  });

  // Mesas (cada una es un boton)
  Mesas.todas().forEach(mesa => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mesa disponible';
    b.dataset.id = mesa.id;
    b.title = 'Clic: seleccionar - Doble clic: ocupar / liberar';
    b.style.left = pc(mesa.x, MW);
    b.style.top = pc(mesa.y, MH);
    b.innerHTML = `<img src="${img('pin')}" alt=""><span>Mesa ${mesa.id}</span><small></small>`;
    m.append(b);
  });

  pintarBorrador();
}

// Actualiza el color y el texto de cada mesa segun la fecha y hora que se estan viendo
function refrescar() {
  if ($('#app').hidden || !$('#mapa').children.length) return;

  const mesas = Mesas.todas();
  const cuenta = { disponible: 0, reservada: 0, ocupada: 0, fuera: 0 };

  // Si cambio el numero de mesas se vuelve a dibujar el plano
  if (document.querySelectorAll('.mesa[data-id]').length !== mesas.length) construirMapa();

  document.querySelectorAll('.mesa[data-id]').forEach(b => {
    const id = +b.dataset.id;
    const m = Mesas.porId(id);
    if (!m) return;

    // La posicion puede cambiar (mover mesas), tambien desde otra computadora
    if (!(arrastre && arrastre.id === id)) {
      b.style.left = pc(m.x, MW);
      b.style.top = pc(m.y, MH);
    }

    const est = Reservas.estadoMesa(id, estado.vFecha, estado.vHora);
    cuenta[est]++;

    // Clase de color, mesa seleccionada y mesas atenuadas por el filtro
    b.className = `mesa ${est}${estado.sel === id ? ' sel' : ''}${estado.filtro !== 'todas' && estado.filtro !== est ? ' atenuada' : ''}`;
    b.setAttribute('aria-pressed', estado.sel === id);
    b.setAttribute('aria-label', `Mesa ${id}, ${m.cap} personas, ${ETQ[est]}.`);
    b.querySelector('small').textContent = ETQ[est];
  });

  // Resumen de mesas en el panel
  $('#resumen').innerHTML = `<b>Mesas: ${mesas.length}</b><br>Disponibles: ${cuenta.disponible}<br>Reservadas: ${cuenta.reservada}<br>Ocupadas: ${cuenta.ocupada}<br>Fuera de servicio: ${cuenta.fuera}`;

  // Se marca el boton del filtro activo
  document.querySelectorAll('.pb[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === estado.filtro));

  pintarPanel();
  pintarBadgeNot();
}

// Numerito rojo del boton Notificaciones con las reservas proximas
function pintarBadgeNot() {
  const n = puede() ? Notif.proximas().length : 0;
  const b = $('#badgeNot');
  b.hidden = !n;
  b.textContent = n;
  b.title = `${n} reserva(s) próxima(s)`;
  b.setAttribute('aria-label', b.title);
}

// Ventana de notificaciones: reservas de manana en adelante (solo Recepcionista y Dueno)
function abrirNotificaciones() {
  if (!puede()) return;

  abrirModal(`<div class="win notif" style="max-width:640px"><h3 class="nt"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="#000" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-6l-4 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path fill="#fff" d="M11 6h2v6h-2zM11 13.5h2v2h-2z"/></svg>NOTIFICACIONES</h3>
    <p class="hint" style="text-align:center">Reservaciones próximas de los clientes (de mañana en adelante)</p>
    <div class="tw2"><table class="tnot"><thead><tr><th>Cliente</th><th>Mesa</th><th>Fecha</th><th>Hora</th><th>Estado</th></tr></thead><tbody id="tbNot"></tbody></table></div>
    <div class="acciones" style="justify-content:flex-end"><button class="reg" id="nRegresar" type="button">Regresar</button></div></div>`);

  pintarTablaNot();
  $('#nRegresar').onclick = cerrarModal;
}

// Llena la tabla de notificaciones (tambien se actualiza sola si cambian las reservas con la ventana abierta)
function pintarTablaNot() {
  const t = $('#tbNot');
  if (!t) return;

  const l = Notif.proximas();
  const man = masDias(1);
  t.innerHTML = l.length
    ? l.map(r => `<tr><td>${esc(r.nombre)}</td><td>${r.mesaId}</td><td>${fmtFecha(r.fecha)}${r.fecha === man ? ' <span class="tagi bajo">Mañana</span>' : ''}</td><td>${esc(r.hora)}</td><td>Reservada</td></tr>`).join('')
    : '<tr><td colspan="5" class="vacio">No hay reservaciones próximas.</td></tr>';
}

// Muestra en el panel la informacion de la mesa seleccionada y activa/desactiva el boton de reservar
function pintarPanel() {
  const id = estado.sel;
  const i = $('#info');
  const bR = $('#bReservar');
  const bE = $('#bEditar');
  const bC = $('#bCancelar');

  bR.disabled = bE.disabled = bC.disabled = true;
  bR.classList.remove('listo');

  // En modo mover mesas no se muestra la informacion de la mesa
  if (estado.dist) {
    i.textContent = '';
    i.hidden = true;
    return;
  }
  i.hidden = false;

  const m = id && Mesas.porId(id);
  if (!m) {
    i.textContent = 'Selecciona una mesa. Doble clic: ocupar / liberar.';
    return;
  }

  const est = Reservas.estadoMesa(id, estado.vFecha, estado.vHora);
  const r = Reservas.enSlot(id, estado.vFecha, estado.vHora);

  let h = `<b>Mesa ${id}</b> (max. ${m.cap}) - ${ETQ[est]}`;
  if (r) h += `<br>${esc(r.nombre)}${r.personas ? ' - ' + r.personas + ' pers.' : ''} - ${esc(r.hora)}`;

  if (est === 'ocupada') h += '<br>Doble clic para liberar.';
  else if (est === 'disponible') h += '<br>Doble clic para ocupar.';
  else if (est === 'fuera') h += '<br>No se puede reservar. Ver "Administrar Mesas".';


  // Horas que ya tiene reservadas esa mesa en el dia que se esta viendo
  const otras = Reservas.activas()
    .filter(x => x.mesaId === id && x.fecha === estado.vFecha && x.estado === 'activa')
    .map(x => x.hora)
    .sort();
  if (otras.length) h += `<br>Reservas ese dia: ${otras.join(', ')}`;

  i.innerHTML = h;

  // Solo se puede reservar una mesa disponible; editar y cancelar solo si esta reservada (y el rol tiene permiso)
  bR.disabled = !(est === 'disponible' && puede());
  bR.classList.toggle('listo', !bR.disabled);
  bE.disabled = bC.disabled = !(est === 'reservada' && puede());
}

// Doble clic en una mesa: ocupar (cliente sin reserva) o liberar
async function cambioRapido(id) {
  if (!puede() || estado.dist) return;

  estado.sel = id;
  refrescar();

  const est = Reservas.estadoMesa(id, estado.vFecha, estado.vHora);
  const r = Reservas.enSlot(id, estado.vFecha, estado.vHora);

  try {
    if (est === 'fuera') {
      toast(`La Mesa ${id} esta fuera de servicio.`, 'error');
    } else if (est === 'disponible') {
      // Ocupar: solo se permite en la fecha de hoy
      if (estado.vFecha !== hoyISO()) return toast('Solo puedes ocupar una mesa en la fecha de hoy. Usa "Ir a hoy / ahora".', 'error');
      if (!await confirmar('Ocupar mesa', `Estas seguro de ocupar la Mesa ${id}?`)) return;

      await Reservas.ocupar(id, estado.vFecha, estado.vHora);
      refrescar();
      toast(`Mesa ${id} ocupada.`, 'exito');
    } else if (est === 'ocupada') {
      // Liberar la mesa
      if (!await confirmar('Liberar mesa', `Estas seguro de cambiar la Mesa ${id} a un estado disponible?`)) return;

      await Reservas.liberar(r.id);
      refrescar();
      toast(`Mesa ${id} disponible.`, 'exito');
    } else {
      toast(`La Mesa ${id} esta reservada. Usa "Editar Reserva" o "Cancelar Reserva".`, 'info');
    }
  } catch (e) {
    toast(e.message, 'error');
    refrescar();
  }
}

/* ---------- HU6 - Registrar, editar y cancelar reserva ---------- */

// Cancela la reserva de la mesa seleccionada (antes pregunta si esta segura)
async function cancelarSeleccionada() {
  if (!puede()) return;

  const r = Reservas.enSlot(estado.sel, estado.vFecha, estado.vHora);
  if (!r || r.estado !== 'activa') return;

  const fecha = r.fecha.split('-').reverse().join('/');
  if (!await confirmar('Cancelar reserva', `Estas seguro de cancelar la reserva de ${r.nombre} (Mesa ${r.mesaId}, ${fecha} ${r.hora})?`)) return;

  try {
    await Reservas.cancelar(r.id);
    refrescar();
    toast('Reserva cancelada. La mesa vuelve a estar disponible si no tiene otra reserva en ese horario.', 'exito');
  } catch (e) {
    toast(e.message, 'error');
    refrescar();
  }
}

// Abre el formulario de reserva de mesas: nuevo (sin editId) o para editar una reserva (con su id)
function formulario(datos, editId) {
  if (!puede()) return;

  const ed = !!editId;
  const v = { nombre: '', telefono: '', correo: '', personas: '', ...datos };

  // Genera una fila del formulario (etiqueta con icono + campo + mensaje de error)
  const fila = (id, et, ico, ctl) => `<div class="fila"><label class="lab" for="f_${id}">${et}<img src="${img(ico)}" alt=""></label><div class="fc">${ctl}<p class="err" id="e_${id}" role="alert"></p></div></div>`;

  // Genera un input
  const inp = (id, tipo, val, ex = '') => `<input id="f_${id}" type="${tipo}" value="${esc(val)}" ${ex}>`;

  // Al editar se puede cambiar de mesa (las que estan en servicio y la actual); al crear la mesa es fija
  const opciones = Mesas.todas().filter(m => !m.fuera || m.id === v.mesaId);
  const mesaCtl = ed
    ? `<select id="f_mesaId">${opciones.map(m => `<option value="${m.id}" ${m.id === v.mesaId ? 'selected' : ''}>Mesa ${m.id} (max. ${m.cap})</option>`).join('')}</select>`
    : `<div class="mesaTxt" id="f_mesaId"><b>Mesa ${v.mesaId}</b>&nbsp;(max. ${Mesas.porId(v.mesaId).cap} personas)</div>`;

  // Horas del selector (si la reserva tiene una hora fuera de la lista, se agrega para no perderla)
  const horas = (!v.hora || CONFIG.HORAS.includes(v.hora)) ? CONFIG.HORAS : [...CONFIG.HORAS, v.hora];

  abrirModal(`<form id="formRes" class="win" novalidate><h3>Reserva de Mesas</h3><div class="cols"><div>
    ${fila('nombre', 'Nombre', 'iNom', inp('nombre', 'text', v.nombre, 'maxlength="60"'))}
    ${fila('telefono', 'Telefono', 'iTel', inp('telefono', 'tel', v.telefono))}
    ${fila('correo', 'Correo', 'iCor', inp('correo', 'email', v.correo))}
    ${fila('fecha', 'Fecha', 'iFec', `<div class="fecha">${inp('fecha', 'date', v.fecha, `min="${hoyISO()}"`)}<button class="calb" id="bCal" type="button" aria-label="Abrir calendario"><img src="${img('iCal')}" alt=""></button></div>`)}
    ${fila('hora', 'Hora', 'iHor', `<select id="f_hora">${horas.map(h => `<option ${h === v.hora ? 'selected' : ''}>${h}</option>`).join('')}</select>`)}
    ${fila('personas', 'Personas', 'iPer', `<div class="spin"><input id="f_personas" class="spv" role="spinbutton" readonly value="1"><div class="sb"><button type="button" id="spUp" aria-label="Aumentar personas">+</button><button type="button" id="spDn" aria-label="Disminuir personas">-</button></div></div>`)}
    ${fila('mesa', 'Mesa', 'iMesa', mesaCtl)}
    </div><div class="der"><div class="g">${ed ? `<button class="fb act" id="bOk" type="submit">Actualizar Datos<img src="${img('iAct')}" alt=""></button>` : ''}</div>
    <div class="g">${ed ? '' : `<button class="fb ok" id="bOk" type="submit">Confirmar Reserva<img src="${img('iOk')}" alt=""></button>`}<button class="fb no" id="bNo" type="button">${ed ? 'Cerrar' : 'Cancelar Reserva'}<img src="${img('iNo')}" alt=""></button></div></div></div></form>`);

  // Boton del calendario
  $('#bCal').onclick = () => {
    const f = $('#f_fecha');
    if (f.showPicker) {
      try {
        f.showPicker();
      } catch (e) {
        f.focus();
      }
    } else {
      f.focus();
    }
  };

  // Lee los datos que se capturaron en el formulario
  const leer = () => ({
    nombre: $('#f_nombre').value.trim(),
    telefono: $('#f_telefono').value.trim(),
    correo: $('#f_correo').value.trim(),
    fecha: $('#f_fecha').value,
    hora: $('#f_hora').value,
    personas: $('#f_personas').value,
    mesaId: ed ? Number($('#f_mesaId').value) : v.mesaId
  });

  // Contador de personas (entre 1 y la capacidad de la mesa elegida)
  const capDe = () => Mesas.porId(ed ? Number($('#f_mesaId').value) : v.mesaId).cap;
  const setP = n => {
    const cap = capDe();
    const x = Math.min(cap, Math.max(1, Math.trunc(Number(n)) || 1));
    $('#f_personas').value = x;
    $('#spUp').disabled = x >= cap;
    $('#spDn').disabled = x <= 1;
  };
  $('#spUp').onclick = () => setP(+$('#f_personas').value + 1);
  $('#spDn').onclick = () => setP(+$('#f_personas').value - 1);
  if (ed) $('#f_mesaId').onchange = () => setP(+$('#f_personas').value); // al cambiar de mesa se ajusta a su capacidad
  setP(v.personas);

  // Cerrar / cancelar: si hay cambios sin guardar pregunta antes de cerrar
  const inicial = JSON.stringify(leer());
  const txtOk = ed ? 'Actualizar Datos' : 'Confirmar Reserva';
  const salir = async () => {
    if (JSON.stringify(leer()) !== inicial && !await confirmar('Descartar cambios', 'Hay cambios sin guardar. Deseas descartarlos?')) return;
    cerrarModal();
  };
  cierreModal = salir;
  $('#bNo').onclick = salir;

  // Confirmar reserva / actualizar datos
  $('#formRes').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    // Se validan los datos y se muestran los errores debajo de cada campo
    const d = leer();
    const e = validar(d, editId);
    ['nombre', 'telefono', 'correo', 'fecha', 'hora', 'personas', 'mesa'].forEach(k => {
      $('#e_' + k).textContent = e[k] || '';
    });

    // Si hay errores, se enfoca el primer campo con error
    const p = Object.keys(e)[0];
    if (p) {
      const el = $('#f_' + (p === 'mesa' ? (ed ? 'mesaId' : 'personas') : p));
      if (el && el.focus) el.focus();
      toast(ed ? 'No se pudo actualizar: revisa los datos marcados.' : 'Datos incorrectos: revisa los campos marcados.', 'error');
      return;
    }

    // Se guarda la reserva en la base de datos
    estado.ocupado = true;
    const bo = $('#bOk');
    bo.disabled = true;
    bo.firstChild.textContent = 'Guardando...';

    try {
      d.personas = Number(d.personas);
      if (Reservas.conflicto(d, editId)) throw new Error('La mesa ya no esta disponible en ese horario.');

      if (ed) await Reservas.actualizar(editId, d);
      else await Reservas.crear(d);

      estado.ocupado = false;
      cerrarModal();

      // El plano se mueve a la fecha y hora de la reserva
      Object.assign(estado, { vFecha: d.fecha, vHora: d.hora, sel: d.mesaId });
      $('#vFecha').value = d.fecha;
      $('#vHora').value = d.hora;
      refrescar();
      toast(ed ? 'Reserva actualizada correctamente. Los datos se actualizaron.' : 'Reserva confirmada. La mesa cambio a Reservada.', 'exito');
    } catch (err) {
      estado.ocupado = false;
      bo.disabled = false;
      bo.firstChild.textContent = txtOk;
      toast((ed ? 'No se pudo actualizar: ' : '') + err.message, 'error');
    }
  };
}

/* ---------- Administrar mesas: agregar, capacidad, estado, eliminar y mover ---------- */

// Dibuja en el plano una vista previa de la mesa nueva mientras se termina de configurar
function pintarBorrador() {
  const m = $('#mapa');
  const n = estado.nueva;
  let g = m.querySelector('.mesa.borr');

  if (!n) {
    if (g) g.remove();
    return;
  }

  if (!g) {
    g = document.createElement('div');
    g.setAttribute('aria-hidden', 'true');
    g.innerHTML = `<img src="${img('pin')}" alt=""><span></span><small></small>`;
    m.append(g);
  }

  g.style.left = pc(n.x, MW);
  g.style.top = pc(n.y, MH);
  g.className = 'mesa borr ' + (n.fuera === null ? 'sinconf' : n.fuera ? 'fuera' : 'disponible');
  g.querySelector('span').textContent = 'Mesa ' + n.id;
  g.querySelector('small').textContent = n.fuera === null ? 'Nueva - sin configurar' : (n.fuera ? 'Fuera de servicio' : 'Disponible') + ' (nueva)';
}

// Activa o desactiva el modo mover mesas
function setDist(v) {
  estado.dist = v;
  $('#mapa').classList.toggle('dist', v);
  $('#bannerDist').hidden = !v;
  $('#bAdmin').disabled = v;
  if ($('#mapa').children.length) refrescar();
}

// Mesa que se esta arrastrando en este momento
let arrastre = null;

// Permite arrastrar las mesas con el mouse o el dedo (solo en modo mover)
function iniciarArrastre() {
  const mapa = $('#mapa');

  // Al presionar una mesa se guarda desde donde se agarro
  mapa.addEventListener('pointerdown', e => {
    if (!estado.dist) return;

    const b = e.target.closest('.mesa[data-id]');
    if (!b) return;
    e.preventDefault();

    const id = +b.dataset.id;
    const m = Mesas.porId(id);
    const r = mapa.getBoundingClientRect();
    const s = r.width / MW;
    arrastre = { b, id, m, s, r, ox: (e.clientX - r.left) / s - m.x, oy: (e.clientY - r.top) / s - m.y, x: m.x, y: m.y };

    b.setPointerCapture(e.pointerId);
    estado.sel = id;
    document.querySelectorAll('.mesa[data-id]').forEach(z => z.classList.toggle('sel', +z.dataset.id === id));
  });

  // Mientras se arrastra la mesa sigue al mouse; se marca en rojo si el lugar no es valido
  mapa.addEventListener('pointermove', e => {
    if (!arrastre) return;

    const a = arrastre;
    a.x = Math.round(Math.min(MW - TW, Math.max(0, (e.clientX - a.r.left) / a.s - a.ox)));
    a.y = Math.round(Math.min(MH - TH, Math.max(0, (e.clientY - a.r.top) / a.s - a.oy)));
    a.b.style.left = pc(a.x, MW);
    a.b.style.top = pc(a.y, MH);
    a.b.classList.toggle('malo', Mesas.choca(a.x, a.y, a.id));
  });

  // Al soltar se guarda la nueva posicion; si no es valida la mesa regresa a su lugar
  const fin = async () => {
    if (!arrastre) return;

    const a = arrastre;
    arrastre = null;
    a.b.classList.remove('malo');

    try {
      await Mesas.mover(a.id, a.x, a.y);
    } catch (err) {
      a.b.style.left = pc(a.m.x, MW);
      a.b.style.top = pc(a.m.y, MH);
      toast(err.message, 'error');
    }
  };
  mapa.addEventListener('pointerup', fin);
  mapa.addEventListener('pointercancel', fin);
}

// Cuando la mesa nueva ya tiene capacidad y estado, se guarda en la base de datos
async function intentarCrear() {
  const n = estado.nueva;
  if (!n || n.creando || n.cap < 1 || n.fuera === null) return;

  n.creando = true;
  try {
    const m = await Mesas.agregar(n.cap, n.fuera, n.id, [n.x, n.y]);
    estado.nueva = null;
    estado.sel = m.id;
    estado.moverListo = m.id;
    construirMapa();
    refrescar();
    pintarAdmin();
    toast(`Mesa ${m.id} lista (${m.cap} personas, ${m.fuera ? 'fuera de servicio' : 'en servicio'}). Puedes ajustar su capacidad; luego pulsa "Mover mesas" para acomodarla.`, 'exito');
  } catch (e) {
    n.creando = false;
    toast(e.message, 'error');
  }
}

// Cierra la ventana de administrar mesas (si hay una mesa sin terminar, pregunta antes)
async function salirAdmin() {
  if (estado.nueva && !await confirmar('Mesa sin terminar', `La Mesa ${estado.nueva.id} aun no tiene capacidad y estado. Si cierras se descartara. Descartar?`)) return;

  estado.nueva = null;
  estado.moverListo = null;
  pintarBorrador();
  cerrarModal();
}

// Abre la ventana de administrar mesas
function adminMesas() {
  if (!puede()) return;

  estado.nueva = null;
  estado.moverListo = null;

  abrirModal(`<div class="win" style="max-width:680px"><h3>Administrar Mesas</h3>
    <p class="hint">Cambia la capacidad de una mesa, ponla fuera de servicio si esta rota o en mal estado, agrega mesas nuevas, elimina las que ya no existan o mueve su lugar en el plano.</p>
    <div class="lm" id="listaMesas"></div><p class="hint guia" id="hintAdm" aria-live="polite"></p>
    <div class="acciones" style="margin-top:10px"><button class="si" id="bAdd" type="button">+ Agregar mesa</button><button class="azulb" id="bMover" type="button">Mover mesas</button><button class="no2" id="bAdmX" type="button">Cerrar</button></div></div>`);

  cierreModal = salirAdmin;
  pintarAdmin();
  $('#bAdmX').onclick = salirAdmin;

  // Agregar mesa: se prepara una fila nueva con el primer numero libre y un lugar libre del plano
  $('#bAdd').onclick = () => {
    if (estado.nueva) return;

    const usados = new Set(Mesas.todas().map(m => m.id));
    let id = 1;
    while (usados.has(id)) id++;

    const pos = Mesas.buscarLibre();
    if (!pos) {
      toast('No hay espacio libre en el plano para otra mesa.', 'error');
      return;
    }

    estado.nueva = { id, cap: 0, fuera: null, x: pos[0], y: pos[1], creando: false };
    estado.moverListo = null;
    pintarAdmin();
  };

  // Mover mesas: se cierra la ventana y se activa el modo de arrastrar
  $('#bMover').onclick = () => {
    if (estado.nueva) return;

    estado.moverListo = null;
    cerrarModal();
    setDist(true);
    toast('Arrastra cada mesa con el mouse a su lugar. Cuando acabes pulsa "Terminar", o "Seguir editando mesas" para volver.', 'info');
  };

  // Estado (en servicio / fuera de servicio) de la mesa nueva
  $('#listaMesas').onchange = e => {
    if (e.target.id === 'nuevaEstado' && estado.nueva) {
      estado.nueva.fuera = e.target.value === '' ? null : e.target.value === 'fuera';
      intentarCrear();
      pintarAdmin();
    }
  };

  // Botones de cada fila de la lista
  $('#listaMesas').onclick = async e => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const a = b.dataset.a;

    // Capacidad de la mesa nueva
    if (a === 'nup' || a === 'ndn') {
      const n = estado.nueva;
      if (n && !n.creando) {
        n.cap = Math.min(CONFIG.CAP_MAX, Math.max(0, n.cap + (a === 'nup' ? 1 : -1)));
        intentarCrear();
        pintarAdmin();
      }
      return;
    }

    // Descartar la mesa nueva
    if (a === 'desc') {
      estado.nueva = null;
      pintarAdmin();
      return;
    }

    // Acciones sobre una mesa que ya existe
    const id = +b.dataset.id;
    const m = Mesas.porId(id);
    if (!m) return;

    try {
      if (a === 'up' || a === 'dn') {
        await Mesas.setCap(id, m.cap + (a === 'up' ? 1 : -1));
      } else if (a === 'fuera') {
        const f = !m.fuera;
        if (!await confirmar(f ? 'Fuera de servicio' : 'Poner en servicio', f ? `Poner la Mesa ${id} fuera de servicio? No se podra reservar ni ocupar.` : `Volver a poner la Mesa ${id} en servicio?`)) return;

        await Mesas.setFuera(id, f);
        toast(f ? `Mesa ${id} fuera de servicio.` : `Mesa ${id} en servicio.`, 'exito');
      } else if (a === 'del') {
        if (!await confirmar('Eliminar mesa', `Eliminar la Mesa ${id}? Esta accion no se puede deshacer.`)) return;

        await Mesas.eliminar(id);
        if (estado.sel === id) estado.sel = null;
        if (estado.moverListo === id) estado.moverListo = null;
        construirMapa();
        toast(`Mesa ${id} eliminada.`, 'exito');
      }
    } catch (err) {
      toast(err.message, 'error');
    }

    refrescar();
    pintarAdmin();
  };
}

// Dibuja la lista de mesas dentro de la ventana de administrar mesas
function pintarAdmin() {
  const l = $('#listaMesas');
  if (!l) return;

  const n = estado.nueva;

  // Cuadrito de color del estado
  const sw = c => `<i class="sw ${c}" aria-hidden="true"></i>`;

  // Control + / - de capacidad (id vacio = mesa nueva; min = capacidad minima)
  const spin = (sube, baja, id, cap, min, etiqueta, brilla) => {
    const d = id ? ` data-id="${id}"` : '';
    return `<div class="spin ${brilla ? 'glow' : ''}" aria-label="${etiqueta}"><input class="spv" readonly role="spinbutton" aria-valuemin="1" aria-valuemax="${CONFIG.CAP_MAX}" aria-valuenow="${cap}" value="${cap < 1 ? '- pers.' : cap + ' pers.'}"><div class="sb"><button type="button" data-a="${sube}"${d} aria-label="Aumentar capacidad" ${cap >= CONFIG.CAP_MAX ? 'disabled' : ''}>+</button><button type="button" data-a="${baja}"${d} aria-label="Disminuir capacidad" ${cap <= min ? 'disabled' : ''}>-</button></div></div>`;
  };

  // Una fila por cada mesa
  let h = Mesas.todas().map(m => `<div class="rm"><b>${sw(Reservas.estadoMesa(m.id, estado.vFecha, estado.vHora))}Mesa ${m.id}</b>
    <span class="${m.fuera ? 'st-f' : ''}">${m.fuera ? 'Fuera de servicio' : 'En servicio'}</span>
    ${spin('up', 'dn', m.id, m.cap, 1, `Capacidad de la Mesa ${m.id}`, false)}
    <button class="mini" type="button" data-a="fuera" data-id="${m.id}">${m.fuera ? 'Poner en servicio' : 'Fuera de servicio'}</button>
    <button class="mini rojo" type="button" data-a="del" data-id="${m.id}">Eliminar</button></div>`).join('');

  // Fila de la mesa nueva (los campos que faltan brillan)
  if (n) {
    h += `<div class="rm nueva"><b>${sw(n.fuera === null ? 'sinconf' : n.fuera ? 'fuera' : 'disponible')}Mesa ${n.id}<br><small>nueva</small></b>
    <select id="nuevaEstado" class="${n.fuera === null ? 'glow' : ''}" aria-label="Estado de la mesa nueva"><option value="" ${n.fuera === null ? 'selected' : ''}>Elegir estado...</option><option value="servicio" ${n.fuera === false ? 'selected' : ''}>En servicio</option><option value="fuera" ${n.fuera === true ? 'selected' : ''}>Fuera de servicio</option></select>
    ${spin('nup', 'ndn', 0, n.cap, 0, 'Capacidad de la mesa nueva', n.cap < 1)}
    <span></span>
    <button class="mini rojo" type="button" data-a="desc">Descartar</button></div>`;
  }

  l.innerHTML = h || '<p style="padding:12px">No hay mesas. Usa "Agregar mesa".</p>';
  if (n) l.scrollTop = l.scrollHeight;

  // Botones de abajo y mensaje de ayuda
  const listo = !n && estado.moverListo && Mesas.porId(estado.moverListo);
  pintarBorrador();
  $('#bAdd').disabled = !!n;
  $('#bMover').disabled = !!n;
  $('#bMover').classList.toggle('listo2', !!listo);
  $('#hintAdm').textContent = n
    ? `Elige la capacidad y el estado de la Mesa ${n.id} (campos iluminados). La veras en el plano; cuando esten los dos queda creada.`
    : listo ? `Mesa ${estado.moverListo} lista. Pulsa "Mover mesas" para acomodarla en el plano.` : '';
}

/* ---------- HU10 / HU11 - Inventario (Gerente y Dueno) ---------- */

// Numerito rojo del menu con los productos que tienen pocas existencias
function pintarBadgeInv() {
  const n = perm('puedeInventario') ? Inventario.bajos().length : 0;
  const b = $('#badgeInv');
  b.hidden = !n;
  b.textContent = n;
  b.title = `${n} producto(s) con pocas existencias`;
  b.setAttribute('aria-label', b.title);
}

// Dibuja la tabla de productos y el aviso de existencias
function pintarInventario() {
  if (!perm('puedeInventario')) return;

  const l = Inventario.todos();

  // Una fila por producto (color segun las existencias)
  $('#tbInv').innerHTML = l.length ? l.map(p => {
    const nv = Inventario.nivel(p.cantidad);
    const et = p.cantidad === 0 ? 'Agotado' : nv === 'critico' ? 'Muy pocas!' : nv === 'bajo' ? 'Pocas' : '';

    return `<tr class="${nv}"><td>${p.id}</td><td>${esc(p.nombre)}</td><td>$${p.precio.toFixed(2)}</td><td><b>${p.cantidad}</b>${et ? ` <span class="tagi ${nv}">${et}</span>` : ''}</td>
      <td><button class="rb ed" type="button" data-a="ed" data-id="${p.id}" aria-label="Editar ${esc(p.nombre)}">Editar</button></td>
      <td><button class="rb del" type="button" data-a="del" data-id="${p.id}" aria-label="Eliminar ${esc(p.nombre)}">Eliminar</button></td></tr>`;
  }).join('') : '<tr><td colspan="6" class="vacio">No hay productos. Pulsa "Agregar Producto".</td></tr>';

  // Cuadro de aviso con los productos que hay que reabastecer
  const bj = Inventario.bajos();
  const al = $('#alertaInv');
  al.hidden = !bj.length;

  if (bj.length) {
    const crit = bj.some(p => p.cantidad <= CONFIG.STOCK_MUY_POCO);
    al.className = 'alerta ' + (crit ? 'critico' : 'bajo');
    al.innerHTML = `<b>${crit ? 'Atencion! ' : ''}Quedan pocas existencias de ${bj.length} producto(s):</b> ${bj.map(p => `${esc(p.nombre)} (${p.cantidad})`).join(', ')}. Es necesario reabastecer.`;
  }

  pintarBadgeInv();
}

// Formulario para agregar un producto (id vacio) o editar uno existente
function formProducto(id) {
  if (!perm('puedeInventario')) return;

  const ed = id != null;
  const p = ed ? Inventario.todos().find(x => x.id === id) : null;
  if (ed && !p) return;

  abrirModal(`<form id="formProd" class="pdlg" novalidate><div class="ph"><img src="${img('invProd')}" alt=""><h3>Producto</h3></div>
    <label for="p_nom">Nombre del Producto:</label><input id="p_nom" autocomplete="off" value="${p ? esc(p.nombre) : ''}"><p class="err" id="e_nombre" role="alert"></p>
    <label for="p_pre">Precio:</label><input id="p_pre" inputmode="decimal" autocomplete="off" value="${p ? p.precio : ''}"><p class="err" id="e_precio" role="alert"></p>
    <label for="p_can">Cantidad:</label><input id="p_can" inputmode="numeric" autocomplete="off" value="${p ? p.cantidad : ''}"><p class="err" id="e_cantidad" role="alert"></p>
    <div class="pb2"><button class="pg" id="pGuardar" type="submit">GUARDAR</button><button class="pc" id="pCancelar" type="button">CANCELAR</button></div></form>`);

  const leer = () => ({ nombre: $('#p_nom').value, precio: $('#p_pre').value, cantidad: $('#p_can').value });
  const campos = { nombre: '#p_nom', precio: '#p_pre', cantidad: '#p_can' };

  // Borde verde si el campo esta bien y rojo si esta mal (mientras se escribe)
  const marcar = k => {
    const e = Inventario.validar(leer(), id);
    const i = $(campos[k]);
    i.classList.toggle('ok', !e[k]);
    i.classList.toggle('bad', !!e[k] && i.value !== '');
  };

  // Los campos solo dejan escribir lo permitido
  $('#p_nom').addEventListener('input', e => {
    e.target.value = e.target.value.replace(NO_LETRAS, '').slice(0, 25);
    marcar('nombre');
  });
  $('#p_pre').addEventListener('input', e => {
    let v = e.target.value.replace(/[^\d.]/g, '');
    const [ent, ...resto] = v.split('.');
    v = resto.length ? ent + '.' + resto.join('').slice(0, 2) : ent;
    e.target.value = v.slice(0, 6);
    marcar('precio');
  });
  $('#p_can').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 3);
    marcar('cantidad');
  });

  // Cancelar: si hay cambios sin guardar pregunta antes de cerrar
  const inicial = JSON.stringify(leer());
  const salir = async () => {
    if (JSON.stringify(leer()) !== inicial && !await confirmar('Descartar cambios', 'Hay cambios sin guardar. Deseas descartarlos?')) return;
    cerrarModal();
  };
  cierreModal = salir;
  $('#pCancelar').onclick = salir;

  // Guardar: se validan los datos y se guarda en la base de datos
  $('#formProd').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    const d = leer();
    const e = Inventario.validar(d, id);
    ['nombre', 'precio', 'cantidad'].forEach(k => {
      $('#e_' + k).textContent = e[k] || '';
    });

    // Si hay errores se enfoca el primer campo con error
    const k0 = Object.keys(e)[0];
    if (k0) {
      $(campos[k0]).focus();
      toast('Verifica que el nombre, el precio y la cantidad sean validos.', 'error');
      return;
    }

    estado.ocupado = true;
    $('#pGuardar').disabled = true;

    try {
      if (ed) {
        await Inventario.actualizar(id, d);
        toast('Producto actualizado correctamente.', 'exito');
      } else {
        await Inventario.agregar(d);
        toast('Producto guardado correctamente.', 'exito');
      }

      estado.ocupado = false;
      cerrarModal();
      pintarInventario();

      // Aviso si el producto quedo con pocas existencias
      const n = Inventario.normal(d);
      if (n.cantidad <= CONFIG.STOCK_POCO) toast(`Quedan ${n.cantidad} unidad(es) de ${n.nombre}. Es necesario reabastecer.`, 'aviso');
    } catch (err) {
      estado.ocupado = false;
      $('#pGuardar').disabled = false;
      toast(err.message, 'error');
    }
  };
}

// Botones de la pantalla de inventario: agregar, editar y eliminar
function iniciarInventario() {
  $('#bAddProd').onclick = () => formProducto(null);

  $('#tbInv').onclick = async e => {
    const b = e.target.closest('button[data-a]');
    if (!b || !perm('puedeInventario')) return;

    const id = +b.dataset.id;
    if (b.dataset.a === 'ed') return formProducto(id);

    // Eliminar (pide confirmacion)
    const p = Inventario.todos().find(x => x.id === id);
    if (!p) return;
    if (!await confirmar('Eliminar producto', `Eliminar este producto? (${p.nombre})`)) return;

    try {
      await Inventario.eliminar(id);
      pintarInventario();
      toast('Producto eliminado correctamente.', 'exito');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

/* ---------- Asistencia a Reserva: buscar por telefono y marcar asistencia ---------- */

// Campos donde se muestran los datos de la reserva encontrada
const A_CAMPOS = ['a_nom', 'a_tel', 'a_fec', 'a_hor', 'a_per', 'a_mesa'];

// Id de la reserva que esta cargada en pantalla (null si no se ha buscado nada) y si se esta guardando
let asisActual = null;
let asisGuardando = false;

// Deja la pantalla vacia (al entrar, al salir de sesion, al cancelar o cuando no se encuentra nada)
function limpiarAsis() {
  asisActual = null;
  [...A_CAMPOS, 'a_buscar', 'a_lleg', 'a_obs'].forEach(i => {
    const e = $('#' + i);
    e.value = '';
    e.classList.remove('ok', 'bad');
  });
  $('#a_si').checked = false;
  $('#a_no').checked = false;
  $('#a_lleg').disabled = false;
  ['e_abus', 'e_aasis', 'e_alleg', 'e_aobs'].forEach(i => { $('#' + i).textContent = ''; });
}

function iniciarAsistencia() {
  const b = $('#a_buscar');
  const lleg = $('#a_lleg');

  // El telefono solo deja escribir numeros (maximo 10); verde si esta completo y rojo si falta
  b.addEventListener('input', () => {
    b.value = b.value.replace(/\D/g, '').slice(0, 10);
    const v = /^\d{10}$/.test(b.value);
    b.classList.toggle('ok', v);
    b.classList.toggle('bad', b.value !== '' && !v);
  });

  // Enter tambien busca
  b.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('#a_btnBuscar').click();
    }
  });

  // Hora de llegada: solo numeros y ":" (si escribe 1430 se convierte en 14:30)
  lleg.addEventListener('input', () => {
    let v = lleg.value.replace(/[^\d:]/g, '');
    if (/^\d{3,4}$/.test(v)) v = v.slice(0, 2) + ':' + v.slice(2);
    lleg.value = v.slice(0, 5);
  });

  // Buscar: valida el telefono y carga los datos de la reserva de hoy
  $('#a_btnBuscar').onclick = () => {
    if (!perm('puedeAsistencia')) return;

    const t = b.value.trim();
    const e = $('#e_abus');
    A_CAMPOS.forEach(i => { $('#' + i).value = ''; });
    asisActual = null;

    if (!t) {
      e.textContent = 'Ingrese el telefono del cliente.';
      b.focus();
      return;
    }
    if (!/^\d{10}$/.test(t)) {
      e.textContent = 'El telefono debe contener 10 numeros.';
      b.focus();
      return;
    }

    const r = Asistencia.buscar(t);
    if (!r) {
      e.textContent = 'No existe una reserva para hoy con ese telefono.';
      toast('No existe una reserva para hoy con ese telefono.', 'aviso');
      return;
    }

    e.textContent = '';
    asisActual = r.id;
    $('#a_nom').value = r.nombre;
    $('#a_tel').value = r.telefono;
    $('#a_fec').value = r.fecha.split('-').reverse().join('/');
    $('#a_hor').value = r.hora;
    $('#a_per').value = r.personas;
    $('#a_mesa').value = 'Mesa ' + r.mesaId;
  };

  // SI y NO funcionan como una sola opcion. SI sugiere la hora actual; NO bloquea la hora de llegada
  $('#a_si').onchange = () => {
    if (!$('#a_si').checked) return;
    $('#a_no').checked = false;
    lleg.disabled = false;
    $('#e_aasis').textContent = '';
    if (!lleg.value) {
      const d = new Date();
      lleg.value = pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
  };
  $('#a_no').onchange = () => {
    if ($('#a_no').checked) {
      $('#a_si').checked = false;
      lleg.value = '';
      lleg.disabled = true;
      $('#e_aasis').textContent = '';
      $('#e_alleg').textContent = '';
    } else {
      lleg.disabled = false;
    }
  };

  // Cancelar: limpia toda la pantalla para empezar de nuevo (no cancela la reserva)
  $('#a_btnCancelar').onclick = limpiarAsis;

  // Marcar asistencia: valida y guarda en la base de datos
  $('#a_btnMarcar').onclick = async () => {
    if (!perm('puedeAsistencia') || asisGuardando) return;
    ['e_aasis', 'e_alleg', 'e_aobs'].forEach(i => { $('#' + i).textContent = ''; });

    if (!asisActual) {
      $('#e_abus').textContent = 'Primero busque una reserva.';
      toast('Primero busque una reserva.', 'error');
      b.focus();
      return;
    }

    const si = $('#a_si').checked;
    const no = $('#a_no').checked;
    const hora = lleg.value.trim();
    const obs = $('#a_obs').value.trim();
    const err = {};

    if (si === no) err.e_aasis = 'Por favor selecciona solo una opcion: Si o No para asistencia.';
    if (si && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) err.e_alleg = 'Ingresa una hora de llegada valida en formato HH:mm (00:00 a 23:59).';
    if (!obs) err.e_aobs = 'Por favor, escriba una observacion.';

    Object.entries(err).forEach(([k, m]) => { $('#' + k).textContent = m; });
    if (Object.keys(err).length) {
      toast('Revisa los datos marcados.', 'error');
      return;
    }

    asisGuardando = true;
    $('#a_btnMarcar').disabled = true;
    try {
      const r = await Asistencia.marcar(asisActual, si, hora, obs);

      // El plano de Reservar Mesas se deja en la fecha y hora de la reserva, para que se vea el cambio de la mesa
      Object.assign(estado, { vFecha: r.fecha, vHora: r.hora, sel: r.mesaId });
      $('#vFecha').value = r.fecha;
      $('#vHora').value = r.hora;
      refrescar();

      toast(
        si
          ? `Asistencia registrada correctamente. La Mesa ${r.mesaId} cambio a Ocupada (roja).`
          : `Asistencia registrada. El cliente no llego: la Mesa ${r.mesaId} quedo Disponible (verde).`,
        'exito'
      );
      limpiarAsis();
    } catch (e) {
      console.error(e);
      // Si el error es de un campo (hora de llegada o SI/NO) se muestra debajo de ese campo
      if (e.campo) $('#' + e.campo).textContent = e.message;
      toast(e.message || 'No se pudo guardar la asistencia. Intenta de nuevo.', 'error');
    } finally {
      asisGuardando = false;
      $('#a_btnMarcar').disabled = false;
    }
  };
}

/* ---------- Asistencia del Personal (Dueno y Gerente): entrada, salida, agregar, editar y eliminar personal ---------- */

// Hora actual redondeada hacia abajo a bloques de 15 min, entre las 07:00 y las 15:00
function horaSlotActual() {
  const m = Math.min(15 * 60, Math.max(7 * 60, Math.floor(minAhora() / 15) * 15));
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

// Etiquetas de colores de un registro: Puntual / Retardo (entrada) y Salida anticipada
function etiquetasPers(r) {
  let h = '';
  if (r.estado === 'Retardo') h += `<span class="tagi ret">Retardo ${r.retardoMin} min</span>`;
  else if (r.estado === 'Puntual') h += '<span class="tagi pun">Puntual</span>';
  if (r.salidaEstado === 'Anticipada') h += '<span class="tagi ant">Salida anticipada</span>';
  return h ? `<br>${h}` : '';
}

// Dibuja "Registros de hoy" y llena la lista de nombres del formulario
function pintarListaPers() {
  if (!perm('puedeAsistenciaPersonal')) return;

  const l = Personal.hoy();
  $('#listaPers').innerHTML = l.length
    ? l.map(r => `<li><button type="button" data-n="${esc(r.nombre)}" aria-label="Usar el nombre ${esc(r.nombre)}"><b>${esc(r.nombre)}</b><br><span>${esc(r.turno)} · Entrada ${r.entrada} · ${r.salida ? 'Salida ' + r.salida : '<em>En turno</em>'}</span>${etiquetasPers(r)}</button></li>`).join('')
    : '<li class="vacio2">Todavía no hay registros hoy.</li>';

  // Se conserva el nombre elegido aunque se vuelva a dibujar la lista
  const sel = $('#pe_nom');
  const v = sel.value;
  const emps = Empleados.ordenados();
  sel.innerHTML = emps.length
    ? '<option value="">— Seleccione al empleado —</option>' + emps.map(e => `<option value="${esc(Empleados.completo(e))}">${esc(Empleados.completo(e))} (${esc(e.puesto)})</option>`).join('')
    : '<option value="">No hay personal registrado</option>';
  if (emps.some(e => Empleados.completo(e) === v)) sel.value = v;
}

// Dibuja la tabla "Personal del restaurante"
function pintarPlantilla() {
  if (!perm('puedeAsistenciaPersonal')) return;

  const l = Empleados.ordenados();
  $('#tbEmp').innerHTML = l.length ? l.map(e => `<tr><td class="izq"><b>${esc(Empleados.completo(e))}</b></td><td><span class="tagi pue">${esc(e.puesto)}</span></td><td>${esc(e.telefono)}</td><td>${e.correo ? esc(e.correo) : '—'}</td><td>${fmtFecha(e.ingreso)}</td>
      <td><button class="rb ed" type="button" data-a="ed" data-id="${esc(e.id)}" aria-label="Editar ${esc(Empleados.completo(e))}">Editar</button></td>
      <td><button class="rb del" type="button" data-a="del" data-id="${esc(e.id)}" aria-label="Eliminar ${esc(Empleados.completo(e))}">Eliminar</button></td></tr>`).join('')
    : '<tr><td colspan="7" class="vacio">No hay personal registrado. Pulsa «Agregar Personal».</td></tr>';
}

// Deja el formulario listo (fecha de hoy, hora actual, turno y sin errores)
function prepararPersonal() {
  $('#pe_fec').value = fmtFecha(hoyISO());
  $('#pe_hor').value = horaSlotActual();
  $('#pe_tur').value = CONFIG.TURNOS[0].valor;
  $('#pe_nom').value = '';
  ['e_penom', 'e_pehor', 'e_peturno'].forEach(i => {
    $('#' + i).textContent = '';
  });
  pintarListaPers();
  pintarPlantilla();
}

// Formulario para agregar a una persona al personal (o editarla si se manda emp)
function formEmpleado(emp = null) {
  if (!perm('puedeAsistenciaPersonal')) return;
  const ed = !!emp;

  // [campo, etiqueta, tipo, clase]
  const F = [
    ['nombre', 'Nombre(s)', 'text'], ['apPaterno', 'Apellido paterno', 'text'], ['apMaterno', 'Apellido materno (opcional)', 'text'],
    ['puesto', 'Puesto', 'select'], ['telefono', 'Teléfono (10 dígitos)', 'tel'], ['correo', 'Correo electrónico (opcional)', 'text'],
    ['domicilio', 'Domicilio', 'text', 'full'], ['ingreso', 'Fecha de ingreso', 'date'],
    ['emergNombre', 'Contacto de emergencia (nombre)', 'text'], ['emergTel', 'Teléfono de emergencia (10 dígitos)', 'tel']
  ];
  const campo = ([k, t, tipo, cl]) => `<div class="${cl || ''}"><label for="em_${k}">${t}:</label>${tipo === 'select'
    ? `<select id="em_${k}"><option value="">— Seleccione —</option>${CONFIG.PUESTOS.map(x => `<option>${x}</option>`).join('')}</select>`
    : `<input id="em_${k}" type="${tipo === 'date' ? 'date' : 'text'}"${tipo === 'tel' ? ' inputmode="numeric"' : ''}${tipo === 'date' ? ` min="2000-01-01" max="${hoyISO()}"` : ''} autocomplete="off">`}<p class="err" id="e_em_${k}" role="alert"></p></div>`;

  abrirModal(`<form id="formEmp" class="pdlg ancho" novalidate><div class="ph"><img src="${img('pUser')}" alt=""><h3>${ed ? 'Editar Personal' : 'Agregar Personal'}</h3></div><div class="eg">${F.map(campo).join('')}</div>
    <div class="pb2"><button class="pg" id="emGuardar" type="submit">GUARDAR</button><button class="pc" id="emCancelar" type="button">CANCELAR</button></div></form>`);

  const leer = () => Object.fromEntries(F.map(([k]) => [k, $('#em_' + k).value]));

  // Al editar, el formulario se llena con los datos actuales de la persona
  if (ed) F.forEach(([k]) => {
    $('#em_' + k).value = emp[k] || '';
  });

  // Borde verde si el campo esta bien y rojo si esta mal (mientras se escribe)
  const marcar = k => {
    const e = Empleados.validar(leer(), emp && emp.id);
    const i = $('#em_' + k);
    i.classList.toggle('ok', !e[k] && i.value !== '');
    i.classList.toggle('bad', !!e[k] && i.value !== '');
  };

  // Los campos solo dejan escribir lo permitido
  F.forEach(([k, , tipo]) => {
    $('#em_' + k).addEventListener(tipo === 'select' || tipo === 'date' ? 'change' : 'input', ev => {
      if (['nombre', 'apPaterno', 'apMaterno', 'emergNombre'].includes(k)) ev.target.value = ev.target.value.replace(NO_LETRAS, '').slice(0, k === 'emergNombre' ? 50 : 30);
      if (tipo === 'tel') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 10);
      if (k === 'domicilio') ev.target.value = ev.target.value.slice(0, 80);
      if (k === 'correo') ev.target.value = ev.target.value.replace(/\s/g, '').slice(0, 60);
      marcar(k);
    });
  });

  // Cancelar: si hay datos escritos pregunta antes de cerrar
  const inicial = JSON.stringify(leer());
  const salir = async () => {
    if (JSON.stringify(leer()) !== inicial && !await confirmar('Descartar cambios', 'Hay cambios sin guardar. Deseas descartarlos?')) return;
    cerrarModal();
  };
  cierreModal = salir;
  $('#emCancelar').onclick = salir;

  // Guardar: se validan los datos y se guarda en la base de datos
  $('#formEmp').onsubmit = async ev => {
    ev.preventDefault();
    if (estado.ocupado) return;

    const d = leer();
    const e = Empleados.validar(d, emp && emp.id);
    F.forEach(([k]) => {
      $('#e_em_' + k).textContent = e[k] || '';
    });

    // Si hay errores se enfoca el primer campo con error
    const k0 = F.map(f => f[0]).find(k => e[k]);
    if (k0) {
      $('#em_' + k0).focus();
      toast('Verifica los datos marcados en rojo.', 'error');
      return;
    }

    // Al editar, si no cambio nada se avisa y no se guarda
    if (ed && JSON.stringify(Empleados.normal(d)) === JSON.stringify(Empleados.normal(emp))) {
      toast('No hiciste ningún cambio.', 'aviso');
      return;
    }

    estado.ocupado = true;
    $('#emGuardar').disabled = true;

    try {
      if (ed) await Empleados.actualizar(emp.id, d);
      else await Empleados.agregar(d);
      estado.ocupado = false;
      cerrarModal();
      pintarPlantilla();
      pintarListaPers();
      toast(ed ? 'Los datos del personal se actualizaron correctamente.' : 'Personal registrado correctamente. Ya aparece en la lista de asistencia.', 'exito');
    } catch (err) {
      estado.ocupado = false;
      $('#emGuardar').disabled = false;
      toast(err.message, 'error');
    }
  };
}

// Ventana con las reglas de horario (los datos salen de config.js, asi siempre coinciden con lo que valida el sistema)
function abrirReglas() {
  const h = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const ini = CONFIG.HORA_ENTRADA.split(':').reduce((a, b) => a * 60 + +b);
  const tope = h(ini + CONFIG.TOL_ENTRADA_MIN);

  // [etiqueta, color, cuando, que pasa]
  const R = [
    ['Puntual', 'pun', `Entrada de ${CONFIG.HORA_ENTRADA} a ${tope}`, 'Se registra sin avisos.'],
    ['Retardo', 'ret', `Entrada después de las ${tope} y hasta las ${CONFIG.LIMITE_ENTRADA}`, 'Pide confirmación y se guardan los minutos de retraso.'],
    ['Falta', 'fal', `Entrada después de las ${CONFIG.LIMITE_ENTRADA}`, 'Ya no se puede registrar la entrada ese día.'],
    ['Salida anticipada', 'ant', `Salida antes de las ${CONFIG.HORA_SALIDA}`, 'Pide confirmación y se marca en el registro.'],
    ['Salida normal', 'pun', `Salida a las ${CONFIG.HORA_SALIDA}`, 'Se registra sin avisos.']
  ];
  const nota = [
    `La salida debe ser al menos ${CONFIG.ESTANCIA_MIN} min después de la entrada.`,
    'No se permiten horas futuras ni dos entradas abiertas.',
    CONFIG.VALIDAR_HORA_REAL ? `La hora de entrada debe ser la hora actual (máx. ${CONFIG.TOL_REGISTRO_MIN} min antes).` : ''
  ].filter(Boolean);

  abrirModal(`<div class="pdlg reglas-dlg" role="document"><div class="ph"><img src="${img('iHor')}" alt=""><h3>Reglas de asistencia</h3></div>
    <p class="rg-sub">Turno único de ${CONFIG.HORA_ENTRADA} a ${CONFIG.HORA_SALIDA}</p>
    <div class="rg-lista">${R.map(([t, c, cu, q]) => `<div class="rg-fila"><span class="tagi ${c}">${t}</span><div><b>${cu}</b><br><span>${q}</span></div></div>`).join('')}</div>
    <ul class="rg-nota">${nota.map(n => `<li>${n}</li>`).join('')}</ul>
    <div class="pb2"><button class="pg" id="rgCerrar" type="button">ENTENDIDO</button></div></div>`);
  cierreModal = cerrarModal;
  $('#rgCerrar').onclick = cerrarModal;
}

// Botones de la pantalla: agregar, editar y eliminar personal, registros de hoy, entrada y salida
function iniciarPersonal() {
  $('#pe_hor').innerHTML = CONFIG.HORAS_PERSONAL.map(h => `<option>${h}</option>`).join('');
  $('#pe_tur').innerHTML = CONFIG.TURNOS.map(t => `<option value="${t.valor}">${t.texto}</option>`).join('');
  $('#bAddEmp').onclick = () => formEmpleado();

  $('#bReglas').onclick = abrirReglas;

  // Editar o eliminar a una persona de la tabla
  $('#tbEmp').onclick = async e => {
    const b = e.target.closest('button[data-a]');
    if (!b || !perm('puedeAsistenciaPersonal') || estado.ocupado) return;

    const emp = Empleados.porId(b.dataset.id);
    if (!emp) {
      toast('Esa persona ya no existe. La tabla se actualizó.', 'aviso');
      pintarPlantilla();
      return;
    }
    if (b.dataset.a === 'ed') {
      formEmpleado(emp);
      return;
    }

    // Eliminar: primero se revisa que no este en turno y luego se pide confirmacion
    const nombre = Empleados.completo(emp);
    const motivo = Empleados.motivoNoEliminar(emp);
    if (motivo) {
      toast(motivo, 'error');
      return;
    }
    if (!await confirmar('Eliminar personal', `¿Estás seguro de eliminar a ${nombre}? Esta acción no se puede deshacer. Sus registros de asistencia anteriores se conservan.`)) return;

    estado.ocupado = true;
    try {
      await Empleados.eliminar(emp.id);
      if ($('#pe_nom').value === nombre) $('#pe_nom').value = '';
      pintarPlantilla();
      pintarListaPers();
      toast(`${nombre} se eliminó del personal.`, 'exito');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      estado.ocupado = false;
    }
  };

  // Clic en un registro de hoy: pone ese nombre en el formulario
  $('#listaPers').onclick = e => {
    const b = e.target.closest('button[data-n]');
    if (b) {
      $('#pe_nom').value = b.dataset.n;
      $('#pe_nom').focus();
    }
  };

  // Registrar entrada o salida (primero se revisan las reglas; retardo y salida anticipada piden confirmacion)
  const registrar = async tipo => {
    if (!perm('puedeAsistenciaPersonal') || estado.ocupado) return;

    const d = { nombre: $('#pe_nom').value, hora: $('#pe_hor').value, turno: $('#pe_tur').value };
    ['e_penom', 'e_pehor', 'e_peturno'].forEach(i => {
      $('#' + i).textContent = '';
    });

    // Con errores: se muestran en su campo y se enfoca el primero
    const mostrar = er => {
      if (er.nombre) $('#e_penom').textContent = er.nombre;
      if (er.hora) $('#e_pehor').textContent = er.hora;
      if (er.turno) $('#e_peturno').textContent = er.turno;
      $('#' + (er.nombre ? 'pe_nom' : er.hora ? 'pe_hor' : 'pe_tur')).focus();
      toast(Object.values(er)[0], 'error');
    };

    estado.ocupado = true;
    $('#pe_ent').disabled = true;
    $('#pe_sal').disabled = true;

    try {
      // 1) Revisar reglas sin guardar
      const x = Personal.revisar(tipo, d);
      if (Object.keys(x.e).length) {
        mostrar(x.e);
        return;
      }

      // 2) Retardo o salida anticipada: pedir confirmacion
      if (x.aviso && !await confirmar(tipo === 'entrada' ? 'Entrada con retardo' : 'Salida anticipada', x.aviso)) return;

      // 3) Guardar (vuelve a validar por si algo cambio mientras se confirmaba)
      const r = tipo === 'entrada' ? await Personal.entrada(d) : await Personal.salida(d);
      if (r.e) {
        mostrar(r.e);
        return;
      }

      toast(tipo === 'entrada'
        ? `Entrada registrada: ${r.r.nombre} · ${r.r.turno} · ${r.r.entrada} (${r.r.estado === 'Retardo' ? 'retardo de ' + r.r.retardoMin + ' min' : 'puntual'}).`
        : `Salida registrada: ${r.r.nombre} · ${r.r.salida}${r.r.salidaEstado === 'Anticipada' ? ' (salida anticipada)' : ''}.`, 'exito');
      $('#pe_nom').value = '';
      $('#pe_hor').value = horaSlotActual();
      pintarListaPers();
      $('#pe_nom').focus();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      estado.ocupado = false;
      $('#pe_ent').disabled = false;
      $('#pe_sal').disabled = false;
    }
  };
  $('#pe_ent').onclick = () => registrar('entrada');
  $('#pe_sal').onclick = () => registrar('salida');
}

/* ---------- Arranque ---------- */

// Asigna todos los eventos de la pagina
function eventos() {
  // Botones del menu lateral
  $('#btnNavReservas').onclick = () => irA('mesas');
  $('#btnNavAsis').onclick = () => irA('asis');
  $('#btnNavInv').onclick = () => irA('inv');
  $('#btnNavPers').onclick = () => irA('pers');

  // Se llenan las horas del selector del panel
  $('#vHora').innerHTML = CONFIG.HORAS.map(h => `<option>${h}</option>`).join('');

  // Plano: clic selecciona, doble clic ocupa o libera
  const mapa = $('#mapa');
  mapa.addEventListener('click', e => {
    const b = e.target.closest('.mesa');
    if (b) {
      estado.sel = +b.dataset.id;
      refrescar();
    }
  });
  mapa.addEventListener('dblclick', e => {
    const b = e.target.closest('.mesa');
    if (b) cambioRapido(+b.dataset.id);
  });
  // Con teclado: Shift + Enter hace lo mismo que el doble clic
  mapa.addEventListener('keydown', e => {
    const b = e.target.closest('.mesa');
    if (b && e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      cambioRapido(+b.dataset.id);
    }
  });

  // Fecha y hora del panel
  $('#vFecha').onchange = e => {
    if (fechaValida(e.target.value)) {
      estado.vFecha = e.target.value;
      refrescar();
    }
  };
  $('#vHora').onchange = e => {
    estado.vHora = e.target.value;
    refrescar();
  };
  $('#btnHoy').onclick = () => {
    Object.assign(estado, { vFecha: hoyISO(), vHora: horaAhora() });
    $('#vFecha').value = estado.vFecha;
    $('#vHora').value = estado.vHora;
    refrescar();
  };

  // Botones de filtro (Disponible, Ocupada, Reservada, Todas)
  document.querySelectorAll('.pb[data-f]').forEach(b => {
    b.onclick = () => {
      estado.filtro = b.dataset.f;
      refrescar();
    };
  });

  // Reservar, editar / cancelar reserva y administrar mesas
  $('#bReservar').onclick = () => formulario({ mesaId: estado.sel, fecha: estado.vFecha, hora: estado.vHora });

  // Editar la reserva de la mesa seleccionada (abre el mismo formulario con sus datos)
  $('#bEditar').onclick = () => {
    const r = Reservas.enSlot(estado.sel, estado.vFecha, estado.vHora);
    if (r && r.estado === 'activa') formulario(r, r.id);
  };

  // Cancelar la reserva (pide confirmacion)
  $('#bCancelar').onclick = cancelarSeleccionada;
  $('#bAdmin').onclick = adminMesas;
  $('#bNotif').onclick = abrirNotificaciones;

  // Modo mover mesas: terminar o volver a la ventana de administrar mesas
  $('#bFinDist').onclick = () => {
    setDist(false);
    toast('Posiciones guardadas.', 'exito');
  };
  $('#bSeguir').onclick = () => {
    setDist(false);
    adminMesas();
  };
  iniciarArrastre();
  iniciarInventario();
  iniciarAsistencia();
  iniciarPersonal();

  // Cerrar sesion: vuelve a la pantalla de inicio de sesion
  $('#btnSalir').onclick = () => {
    sessionStorage.removeItem('rm.sesion');
    cerrarModal();
    estado.sel = null;
    estado.nueva = null;
    estado.moverListo = null;
    setDist(false);
    limpiarAsis();
    $('#formLogin').reset();
    ['#errUsuario', '#errClave', '#errLogin'].forEach(i => {
      $(i).textContent = '';
    });
    mostrar('login');
    $('#usuario').focus();
    toast('Sesion cerrada.', 'info');
  };

  // Boton X: cerrar el sistema
  $('#btnCerrarSistema').onclick = async () => {
    if (!await confirmar('Cerrar el sistema', 'Deseas cerrar el sistema?')) return;

    // El navegador solo lo permite si la pestana la abrio el propio programa
    window.close();
    document.body.insertAdjacentHTML('beforeend', '<div id="cerrado"><div><h2>Sistema cerrado</h2><p>Ya puedes cerrar esta pestana.</p><button type="button" onclick="location.reload()">Volver a abrir</button></div></div>');
  };

  // Tecla Esc: cierra primero la confirmacion y despues la ventana emergente
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('#overlay2').hidden) $('#cNo').click();
    else if (!$('#overlay').hidden) (cierreModal || cerrarModal)();
  });
}

// Inicia el sistema: conecta la base de datos y decide si muestra el login o el menu
async function iniciar() {
  eventos();
  iniciarLogin();

  // El boton de login se bloquea mientras conecta con la base de datos
  $('#btnLogin').disabled = true;
  $('#btnActUsuario').disabled = true;
  $('#btnLogin').textContent = 'CONECTANDO...';

  try {
    await iniciarDB();
  } catch (e) {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', `<div id="errCarga"><div><b>No se pudo conectar con la base de datos (${modo}).</b><br>${esc(e.message || e)}<br><br>Revisa js/firebase-config.js y las reglas de Firestore.</div></div>`);
    return;
  }

  $('#btnLogin').disabled = false;
  $('#btnActUsuario').disabled = false;
  $('#btnLogin').textContent = 'INGRESAR';

  // Cada vez que cambian los datos se actualiza el plano, la lista de administrar y el inventario
  onCambio(() => {
    refrescar();
    pintarTablaNot();
    pintarAdmin();
    pintarInventario();
    pintarBadgeInv();
    pintarListaPers();
    pintarPlantilla();
  });

  // Si ya habia una sesion abierta en la pestana, entra directo
  const s = Auth.actual();
  if (s) entrarApp(s);
  else mostrar('login');
}

iniciar();
