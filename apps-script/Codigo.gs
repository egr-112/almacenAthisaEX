/**
 * ============================================================
 *  WEB ALMACÉN – "Servidor" (Google Apps Script)
 * ============================================================
 *  Este archivo NO se sube a GitHub Pages para funcionar: se pega en
 *  tu hoja de Google en  Extensiones > Apps Script.
 *  (Lo guardamos también en GitHub solo como copia y para aprender.)
 *
 *  Qué hace:
 *   - Recibe las peticiones de la web (doPost).
 *   - Comprueba usuario, contraseña y sesión.
 *   - Lee y escribe en las pestañas de la hoja (nuestra "base de datos").
 *   - Envía avisos por correo y dentro de la web.
 *
 *  Funciones que puedes ejecutar tú a mano (menú "🔧 Gestión web"
 *  de la hoja, o desde el editor con el botón ▶ Ejecutar):
 *   - instalar()            -> crea las pestañas y el usuario admin
 *   - restaurarClave()      -> pone una contraseña temporal a un usuario
 *   - activarAvisoDiario()  -> revisa avisos todos los días a las 7:00
 *   - revisionDiaria()      -> revisa avisos ahora mismo
 * ============================================================
 */

// ================== CONFIGURACIÓN (puedes cambiarla) ==================
const APP_NOMBRE = 'Almacén ATHISA';
const ZONA_HORARIA = 'Europe/Madrid';
const HORAS_SESION = 12;               // tiempo que dura la sesión iniciada
const MARGEN_KM_AVISO = 1000;          // avisar cuando falten menos de estos km para una revisión
const DIAS_RECORDAR_KM = 15;           // recordar al conductor si no actualiza km en estos días
const PORCENTAJE_AVISO_CONTRATO = 90;  // avisar al llegar a este % de km contratados del renting
const DIAS_AVISO_FIN_CONTRATO = 30;    // avisar cuando falten estos días para el fin del renting
const ITERACIONES_HASH = 300;          // cuántas veces se "cifra" la contraseña (más = más seguro y más lento)
const URL_WEB = '';                    // opcional: pega aquí la dirección de tu web de GitHub Pages para que salga en los correos

// Usuario a restaurar cuando ejecutes restaurarClave() DESDE EL EDITOR
// (si lo ejecutas desde el menú de la hoja, te lo pregunta en pantalla).
const USUARIO_A_RESTAURAR = 'admin';

// ================== ESTRUCTURA DE LA "BASE DE DATOS" ==================
// Cada clave es una pestaña de la hoja y la lista son sus columnas.
const TABLAS = {
  Usuarios:            ['usuario', 'nombre', 'email', 'rol', 'hash', 'sal', 'activo', 'debeCambiarClave', 'creado'],
  Sesiones:            ['token', 'usuario', 'caduca'],
  Codigos:             ['usuario', 'codigoHash', 'caduca'],
  Vehiculos:           ['id', 'matricula', 'marca', 'modelo', 'conductor', 'kmActuales', 'fechaKm', 'empresaRenting', 'numContrato', 'finContrato', 'kmContratados', 'estado', 'notas'],
  InventarioVehiculo:  ['id', 'vehiculoId', 'elemento', 'cantidad', 'estado', 'notas'],
  Revisiones:          ['id', 'vehiculoId', 'tipo', 'intervaloKm', 'ultimaKm', 'ultimaFecha', 'notas'],
  HistorialKm:         ['fecha', 'vehiculoId', 'km', 'usuario'],
  HistorialRevisiones: ['fecha', 'vehiculoId', 'tipo', 'km', 'usuario', 'notas'],
  Articulos:           ['id', 'codigo', 'descripcion', 'categoria', 'unidad', 'stock', 'stockMinimo', 'ubicacion', 'activo'],
  Movimientos:         ['id', 'fecha', 'articuloId', 'tipo', 'cantidad', 'usuario', 'vehiculoId', 'motivo'],
  Solicitudes:         ['id', 'fecha', 'usuario', 'articuloId', 'descripcion', 'cantidad', 'motivo', 'estado', 'fechaEstado', 'gestionadoPor', 'notas'],
  Recepciones:         ['id', 'fecha', 'solicitudId', 'articuloId', 'descripcion', 'cantidad', 'albaran', 'usuario', 'notas'],
  Avisos:              ['id', 'fecha', 'usuario', 'texto', 'clave', 'leido']
};
const PESTANAS_OCULTAS = ['Sesiones', 'Codigos'];

// Roles: admin (todo), almacen (gestiona almacén y recepciones), usuario (consulta y solicita)
const TODOS = ['admin', 'almacen', 'usuario'];
const GESTION = ['admin', 'almacen'];
const ADMIN = ['admin'];

const ESTADOS_SOLICITUD = ['PENDIENTE', 'PEDIDA', 'PARCIAL', 'RECIBIDA', 'ENTREGADA', 'RECHAZADA'];

// ================== LISTA DE ACCIONES QUE PUEDE PEDIR LA WEB ==================
// roles: null = no hace falta haber iniciado sesión
const ACCIONES = {
  login:                  { roles: null, fn: login_ },
  olvideClave:            { roles: null, fn: olvideClave_ },
  restablecerConCodigo:   { roles: null, fn: restablecerConCodigo_ },

  yo:                     { roles: TODOS, fn: function (d, u) { return publico_(u); } },
  salir:                  { roles: TODOS, fn: salir_ },
  cambiarClave:           { roles: TODOS, fn: cambiarClave_ },
  inicio:                 { roles: TODOS, fn: inicio_ },
  listarAvisos:           { roles: TODOS, fn: listarAvisos_ },
  marcarAvisosLeidos:     { roles: TODOS, fn: marcarAvisosLeidos_ },
  listarNombresUsuarios:  { roles: TODOS, fn: listarNombresUsuarios_ },

  listarVehiculos:        { roles: TODOS, fn: listarVehiculos_ },
  historialVehiculo:      { roles: TODOS, fn: historialVehiculo_ },
  actualizarKm:           { roles: TODOS, fn: actualizarKm_ },
  guardarVehiculo:        { roles: ADMIN, fn: guardarVehiculo_ },
  guardarRevision:        { roles: ADMIN, fn: guardarRevision_ },
  borrarRevision:         { roles: ADMIN, fn: borrarRevision_ },
  marcarRevisionHecha:    { roles: GESTION, fn: marcarRevisionHecha_ },
  guardarInventario:      { roles: GESTION, fn: guardarInventario_ },
  borrarInventario:       { roles: GESTION, fn: borrarInventario_ },

  listarArticulos:        { roles: TODOS, fn: listarArticulos_ },
  guardarArticulo:        { roles: GESTION, fn: guardarArticulo_ },
  registrarMovimiento:    { roles: TODOS, fn: registrarMovimiento_ },
  listarMovimientos:      { roles: TODOS, fn: listarMovimientos_ },

  crearSolicitud:         { roles: TODOS, fn: crearSolicitud_ },
  listarSolicitudes:      { roles: TODOS, fn: listarSolicitudes_ },
  cambiarEstadoSolicitud: { roles: GESTION, fn: cambiarEstadoSolicitud_ },

  registrarRecepcion:     { roles: GESTION, fn: registrarRecepcion_ },
  resumenRecepcion:       { roles: TODOS, fn: resumenRecepcion_ },

  listarUsuarios:         { roles: ADMIN, fn: listarUsuarios_ },
  guardarUsuario:         { roles: ADMIN, fn: guardarUsuario_ },
  restablecerClaveUsuario:{ roles: ADMIN, fn: restablecerClaveUsuario_ }
};

// ================== PUNTO DE ENTRADA DE LA WEB ==================
function doPost(e) {
  let respuesta;
  const lock = LockService.getScriptLock();
  try {
    const peticion = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    lock.waitLock(20000); // evita que dos personas escriban a la vez y se pisen
    respuesta = { ok: true, datos: ejecutar_(peticion.accion, peticion.datos || {}, peticion.token) };
  } catch (err) {
    respuesta = { ok: false, error: err.message };
  } finally {
    try { lock.releaseLock(); } catch (x) { /* nada */ }
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}

// Si abres la URL del script en el navegador verás este mensaje (sirve para comprobar que funciona)
function doGet() {
  return ContentService.createTextOutput('✅ API de ' + APP_NOMBRE + ' funcionando.');
}

function ejecutar_(accion, datos, token) {
  const a = ACCIONES[accion];
  if (!a) throw new Error('Acción desconocida: ' + accion);
  if (!a.roles) return a.fn(datos);
  const u = usuarioDeToken_(token);
  if (!u) throw new Error('SESION_CADUCADA');
  if (u.debeCambiarClave === 'SI' && ['cambiarClave', 'yo', 'salir'].indexOf(accion) < 0) {
    throw new Error('Debes cambiar tu contraseña antes de continuar.');
  }
  if (a.roles.indexOf(u.rol) < 0) throw new Error('No tienes permiso para hacer esto.');
  return a.fn(datos, u, token);
}

// ================== AYUDANTES PARA LEER/ESCRIBIR LA HOJA ==================
function libro_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function hoja_(nombre) {
  const h = libro_().getSheetByName(nombre);
  if (!h) throw new Error('Falta la pestaña "' + nombre + '". Ejecuta instalar() desde el menú 🔧 Gestión web.');
  return h;
}

// Devuelve las filas de una pestaña como lista de objetos: [{id:'..', matricula:'..', _fila: 2}, ...]
function leer_(nombre) {
  const valores = hoja_(nombre).getDataRange().getValues();
  const cabecera = valores.shift() || [];
  const lista = [];
  valores.forEach(function (fila, i) {
    if (!fila.some(function (c) { return c !== '' && c !== null; })) return; // fila vacía
    const o = { _fila: i + 2 };
    cabecera.forEach(function (col, j) {
      const v = fila[j];
      o[col] = v instanceof Date ? fecha_(v) : String(v === null || v === undefined ? '' : v);
    });
    lista.push(o);
  });
  return lista;
}

function insertar_(nombre, obj) {
  const fila = TABLAS[nombre].map(function (c) { return obj[c] === undefined || obj[c] === null ? '' : String(obj[c]); });
  hoja_(nombre).appendRow(fila);
  return obj;
}

function actualizar_(nombre, numFila, cambios) {
  const cab = TABLAS[nombre];
  const rango = hoja_(nombre).getRange(numFila, 1, 1, cab.length);
  const valores = rango.getValues()[0];
  cab.forEach(function (c, j) {
    if (Object.prototype.hasOwnProperty.call(cambios, c)) valores[j] = cambios[c] === null || cambios[c] === undefined ? '' : String(cambios[c]);
  });
  rango.setValues([valores]);
}

function borrarFilas_(nombre, filas) {
  const h = hoja_(nombre);
  filas.sort(function (a, b) { return b - a; }).forEach(function (f) { h.deleteRow(f); }); // de abajo arriba
}

function buscar_(nombre, campo, valor) {
  return leer_(nombre).filter(function (o) { return String(o[campo]) === String(valor); })[0] || null;
}

function obligatorio_(obj, msg) { if (!obj) throw new Error(msg); return obj; }

function limpio_(o) {
  const c = {};
  Object.keys(o).forEach(function (k) { if (k !== '_fila' && k !== 'hash' && k !== 'sal') c[k] = o[k]; });
  return c;
}

function num_(v) { const n = Number(String(v === undefined || v === null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function txt_(v) { return String(v === undefined || v === null ? '' : v).trim(); }
function id_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function fecha_(d) { return Utilities.formatDate(d, ZONA_HORARIA, 'yyyy-MM-dd HH:mm'); }
function ahora_() { return fecha_(new Date()); }
function hoy_() { return Utilities.formatDate(new Date(), ZONA_HORARIA, 'yyyy-MM-dd'); }
function mes_(m) { return /^\d{4}-\d{2}$/.test(m || '') ? m : Utilities.formatDate(new Date(), ZONA_HORARIA, 'yyyy-MM'); }

// ================== CONTRASEÑAS Y SESIONES ==================
// La contraseña nunca se guarda: se guarda su "huella" (hash) mezclada con una "sal" aleatoria.
function hash_(clave, sal) {
  let h = sal + '|' + clave;
  for (let i = 0; i < ITERACIONES_HASH; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + sal, Utilities.Charset.UTF_8)
      .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  }
  return h;
}

function bytesAleatorios_() {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
}

function claveTemporal_() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return bytesAleatorios_().slice(0, 10).map(function (b) { return abc[(b & 255) % abc.length]; }).join('');
}

function codigoNumerico_() {
  return bytesAleatorios_().slice(0, 6).map(function (b) { return String((b & 255) % 10); }).join('');
}

function validarClaveNueva_(clave) {
  if (String(clave || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
}

function fijarClave_(u, nueva, debeCambiar) {
  const sal = Utilities.getUuid();
  actualizar_('Usuarios', u._fila, { sal: sal, hash: hash_(nueva, sal), debeCambiarClave: debeCambiar ? 'SI' : 'NO' });
}

function publico_(u) {
  return { usuario: u.usuario, nombre: u.nombre, email: u.email, rol: u.rol, debeCambiarClave: u.debeCambiarClave === 'SI' };
}

function login_(d) {
  const usuario = txt_(d.usuario).toLowerCase();
  const cache = CacheService.getScriptCache();
  const k = 'fallos_' + usuario;
  const fallos = num_(cache.get(k));
  if (fallos >= 5) throw new Error('Demasiados intentos fallidos. Espera 15 minutos o pide al administrador que restaure tu contraseña.');
  const u = buscar_('Usuarios', 'usuario', usuario);
  if (!u || u.activo !== 'SI' || hash_(String(d.clave || ''), u.sal) !== u.hash) {
    cache.put(k, String(fallos + 1), 900);
    throw new Error('Usuario o contraseña incorrectos.');
  }
  cache.remove(k);
  limpiarSesiones_();
  const token = Utilities.getUuid() + Utilities.getUuid();
  insertar_('Sesiones', { token: token, usuario: usuario, caduca: new Date(Date.now() + HORAS_SESION * 3600000).toISOString() });
  return { token: token, usuario: publico_(u) };
}

function usuarioDeToken_(token) {
  if (!token) return null;
  const s = buscar_('Sesiones', 'token', token);
  if (!s || new Date(s.caduca) < new Date()) return null;
  const u = buscar_('Usuarios', 'usuario', s.usuario);
  return u && u.activo === 'SI' ? u : null;
}

function limpiarSesiones_() {
  const ahora = new Date();
  borrarFilas_('Sesiones', leer_('Sesiones').filter(function (s) { return new Date(s.caduca) < ahora; }).map(function (s) { return s._fila; }));
}

function cerrarSesionesDe_(usuario) {
  borrarFilas_('Sesiones', leer_('Sesiones').filter(function (s) { return s.usuario === usuario; }).map(function (s) { return s._fila; }));
}

function salir_(d, u, token) {
  const s = buscar_('Sesiones', 'token', token);
  if (s) borrarFilas_('Sesiones', [s._fila]);
  return true;
}

function cambiarClave_(d, u) {
  if (hash_(String(d.actual || ''), u.sal) !== u.hash) throw new Error('La contraseña actual no es correcta.');
  validarClaveNueva_(d.nueva);
  if (d.nueva === d.actual) throw new Error('La nueva contraseña debe ser distinta de la actual.');
  fijarClave_(u, d.nueva, false);
  return publico_(buscar_('Usuarios', 'usuario', u.usuario));
}

// --- "He olvidado mi contraseña": se envía un código de 6 cifras al correo del usuario ---
function olvideClave_(d) {
  const usuario = txt_(d.usuario).toLowerCase();
  const mensaje = 'Si el usuario existe y tiene correo, le hemos enviado un código. Revisa tu correo (también la carpeta de spam).';
  const u = buscar_('Usuarios', 'usuario', usuario);
  if (!u || u.activo !== 'SI' || !u.email) return mensaje;
  borrarFilas_('Codigos', leer_('Codigos').filter(function (c) { return c.usuario === usuario; }).map(function (c) { return c._fila; }));
  const codigo = codigoNumerico_();
  insertar_('Codigos', { usuario: usuario, codigoHash: hash_(codigo, usuario), caduca: new Date(Date.now() + 15 * 60000).toISOString() });
  enviarCorreo_(u.email, 'Código para cambiar tu contraseña',
    'Hola ' + u.nombre + ',\n\nTu código para crear una nueva contraseña es: ' + codigo +
    '\n\nCaduca en 15 minutos. Si no lo has pedido tú, ignora este correo.');
  return mensaje;
}

function restablecerConCodigo_(d) {
  const usuario = txt_(d.usuario).toLowerCase();
  const cache = CacheService.getScriptCache();
  const k = 'codigo_' + usuario;
  if (num_(cache.get(k)) >= 5) throw new Error('Demasiados intentos. Pide un código nuevo dentro de 15 minutos.');
  const c = buscar_('Codigos', 'usuario', usuario);
  if (!c || new Date(c.caduca) < new Date() || hash_(txt_(d.codigo), usuario) !== c.codigoHash) {
    cache.put(k, String(num_(cache.get(k)) + 1), 900);
    throw new Error('Código incorrecto o caducado.');
  }
  validarClaveNueva_(d.nueva);
  const u = obligatorio_(buscar_('Usuarios', 'usuario', usuario), 'Usuario no encontrado.');
  fijarClave_(u, d.nueva, false);
  borrarFilas_('Codigos', [c._fila]);
  cerrarSesionesDe_(usuario);
  cache.remove(k);
  CacheService.getScriptCache().remove('fallos_' + usuario);
  return 'Contraseña cambiada. Ya puedes entrar con la nueva.';
}

// ================== AVISOS (web + correo) ==================
function enviarCorreo_(email, asunto, texto) {
  if (!email) return;
  try {
    MailApp.sendEmail({ to: email, subject: '[' + APP_NOMBRE + '] ' + asunto, body: texto + (URL_WEB ? '\n\nEntra en la web: ' + URL_WEB : '') });
  } catch (e) {
    console.warn('No se pudo enviar el correo a ' + email + ': ' + e.message);
  }
}

function usuariosConRol_(roles) {
  return leer_('Usuarios').filter(function (u) { return u.activo === 'SI' && roles.indexOf(u.rol) >= 0; });
}

/**
 * Crea un aviso en la web (campanita) para cada destinatario y le manda un correo.
 * opciones.clave: si ya se avisó con la misma clave en los últimos 7 días, no se repite.
 * opciones.asunto: asunto del correo (false = sin correo).
 */
function notificar_(destinatarios, texto, opciones) {
  const op = opciones || {};
  const previos = op.clave ? leer_('Avisos') : [];
  const hace7dias = fecha_(new Date(Date.now() - 7 * 86400000));
  destinatarios.forEach(function (u) {
    if (op.excepto && u.usuario === op.excepto) return;
    if (op.clave && previos.some(function (a) { return a.usuario === u.usuario && a.clave === op.clave && a.fecha >= hace7dias; })) return;
    insertar_('Avisos', { id: id_(), fecha: ahora_(), usuario: u.usuario, texto: texto, clave: op.clave || '', leido: 'NO' });
    if (op.asunto !== false) enviarCorreo_(u.email, op.asunto || 'Nuevo aviso', texto);
  });
}

function listarAvisos_(d, u) {
  const mios = leer_('Avisos').filter(function (a) { return a.usuario === u.usuario; });
  return {
    noLeidos: mios.filter(function (a) { return a.leido !== 'SI'; }).length,
    avisos: mios.slice(-30).reverse().map(limpio_)
  };
}

function marcarAvisosLeidos_(d, u) {
  leer_('Avisos').forEach(function (a) {
    if (a.usuario === u.usuario && a.leido !== 'SI') actualizar_('Avisos', a._fila, { leido: 'SI' });
  });
  return true;
}

function listarNombresUsuarios_() {
  return leer_('Usuarios').filter(function (u) { return u.activo === 'SI'; })
    .map(function (u) { return { usuario: u.usuario, nombre: u.nombre }; });
}

// ================== PANTALLA DE INICIO ==================
function inicio_(d, u) {
  const vehiculos = listarVehiculos_().filter(function (v) { return v.estado !== 'BAJA'; });
  const revisiones = [];
  vehiculos.forEach(function (v) {
    v.revisiones.forEach(function (r) {
      if (r.estado !== 'ok') revisiones.push({ vehiculoId: v.id, matricula: v.matricula, tipo: r.tipo, faltanKm: r.faltanKm, estado: r.estado });
    });
  });
  revisiones.sort(function (a, b) { return a.faltanKm - b.faltanKm; });
  const stockBajo = leer_('Articulos').filter(function (a) {
    return a.activo !== 'NO' && num_(a.stockMinimo) > 0 && num_(a.stock) <= num_(a.stockMinimo);
  }).map(function (a) { return { id: a.id, descripcion: a.descripcion, stock: num_(a.stock), stockMinimo: num_(a.stockMinimo), unidad: a.unidad }; });
  const solicitudes = leer_('Solicitudes');
  return {
    revisiones: revisiones,
    stockBajo: stockBajo,
    solicitudesAbiertas: solicitudes.filter(function (s) { return ['PENDIENTE', 'PEDIDA', 'PARCIAL'].indexOf(s.estado) >= 0; }).length,
    misSolicitudes: solicitudes.filter(function (s) { return s.usuario === u.usuario; }).slice(-5).reverse().map(limpio_),
    misVehiculos: vehiculos.filter(function (v) { return v.conductor === u.usuario; })
      .map(function (v) { return { id: v.id, matricula: v.matricula, kmActuales: v.kmActuales, fechaKm: v.fechaKm }; })
  };
}

// ================== VEHÍCULOS ==================
function estadoRevision_(faltan) {
  if (faltan <= 0) return 'vencida';
  if (faltan <= MARGEN_KM_AVISO) return 'proxima';
  return 'ok';
}

function listarVehiculos_() {
  const revisiones = leer_('Revisiones');
  const inventario = leer_('InventarioVehiculo');
  return leer_('Vehiculos').map(function (v) {
    const km = num_(v.kmActuales);
    const revs = revisiones.filter(function (r) { return r.vehiculoId === v.id; }).map(function (r) {
      const proxima = num_(r.ultimaKm) + num_(r.intervaloKm);
      const faltan = proxima - km;
      const o = limpio_(r);
      o.proximaKm = proxima; o.faltanKm = faltan; o.estado = estadoRevision_(faltan);
      return o;
    });
    const kmContratados = num_(v.kmContratados);
    const o = limpio_(v);
    o.revisiones = revs;
    o.inventario = inventario.filter(function (i) { return i.vehiculoId === v.id; }).map(limpio_);
    o.usoContrato = kmContratados ? Math.round(km / kmContratados * 100) : null;
    o.diasFinContrato = v.finContrato ? Math.ceil((new Date(v.finContrato + 'T00:00:00') - new Date()) / 86400000) : null;
    return o;
  });
}

function vehiculo_(id) {
  return obligatorio_(listarVehiculos_().filter(function (v) { return v.id === id; })[0], 'Vehículo no encontrado.');
}

function historialVehiculo_(d) {
  return {
    km: leer_('HistorialKm').filter(function (h) { return h.vehiculoId === d.vehiculoId; }).slice(-30).reverse().map(limpio_),
    revisiones: leer_('HistorialRevisiones').filter(function (h) { return h.vehiculoId === d.vehiculoId; }).reverse().map(limpio_)
  };
}

function guardarVehiculo_(d) {
  const campos = ['matricula', 'marca', 'modelo', 'conductor', 'empresaRenting', 'numContrato', 'finContrato', 'kmContratados', 'estado', 'notas'];
  const obj = {};
  campos.forEach(function (c) { if (c in d) obj[c] = txt_(d[c]); });
  if ('matricula' in obj) obj.matricula = obj.matricula.toUpperCase().replace(/[\s-]/g, '');
  const otro = obj.matricula ? buscar_('Vehiculos', 'matricula', obj.matricula) : null;

  if (d.id) {
    const v = obligatorio_(buscar_('Vehiculos', 'id', d.id), 'Vehículo no encontrado.');
    if (otro && otro.id !== d.id) throw new Error('Ya existe otro vehículo con esa matrícula.');
    actualizar_('Vehiculos', v._fila, obj);
    return d.id;
  }
  if (!obj.matricula) throw new Error('La matrícula es obligatoria.');
  if (otro) throw new Error('Ya existe un vehículo con esa matrícula.');
  const km = Math.round(num_(d.kmActuales));
  const nuevo = Object.assign({ id: id_(), kmActuales: km, fechaKm: ahora_(), estado: 'ACTIVO' }, obj);
  if (!nuevo.estado) nuevo.estado = 'ACTIVO';
  insertar_('Vehiculos', nuevo);
  if (km) insertar_('HistorialKm', { fecha: ahora_(), vehiculoId: nuevo.id, km: km, usuario: 'alta' });
  return nuevo.id;
}

function actualizarKm_(d, u) {
  const v = obligatorio_(buscar_('Vehiculos', 'id', d.vehiculoId), 'Vehículo no encontrado.');
  const km = Math.round(num_(d.km));
  if (km <= 0) throw new Error('Escribe los km que marca el cuentakilómetros.');
  const corregir = d.corregir === true && u.rol === 'admin';
  if (km < num_(v.kmActuales) && !corregir) throw new Error('Los km no pueden ser menores que los últimos apuntados (' + v.kmActuales + ').');
  actualizar_('Vehiculos', v._fila, { kmActuales: km, fechaKm: ahora_() });
  insertar_('HistorialKm', { fecha: ahora_(), vehiculoId: v.id, km: km, usuario: u.usuario });
  avisosVehiculo_(vehiculo_(v.id));
  return km;
}

function guardarRevision_(d) {
  const v = obligatorio_(buscar_('Vehiculos', 'id', d.vehiculoId), 'Vehículo no encontrado.');
  if (!txt_(d.tipo)) throw new Error('Indica el tipo de revisión.');
  if (num_(d.intervaloKm) <= 0) throw new Error('Indica cada cuántos km se hace.');
  const obj = {
    vehiculoId: v.id, tipo: txt_(d.tipo), intervaloKm: Math.round(num_(d.intervaloKm)),
    ultimaKm: txt_(d.ultimaKm) === '' ? num_(v.kmActuales) : Math.round(num_(d.ultimaKm)),
    ultimaFecha: txt_(d.ultimaFecha), notas: txt_(d.notas)
  };
  if (d.id) {
    const r = obligatorio_(buscar_('Revisiones', 'id', d.id), 'Revisión no encontrada.');
    actualizar_('Revisiones', r._fila, obj);
    return d.id;
  }
  obj.id = id_();
  insertar_('Revisiones', obj);
  return obj.id;
}

function borrarRevision_(d) {
  const r = obligatorio_(buscar_('Revisiones', 'id', d.id), 'Revisión no encontrada.');
  borrarFilas_('Revisiones', [r._fila]);
  return true;
}

function marcarRevisionHecha_(d, u) {
  const r = obligatorio_(buscar_('Revisiones', 'id', d.id), 'Revisión no encontrada.');
  const v = obligatorio_(buscar_('Vehiculos', 'id', r.vehiculoId), 'Vehículo no encontrado.');
  const km = txt_(d.km) === '' ? num_(v.kmActuales) : Math.round(num_(d.km));
  actualizar_('Revisiones', r._fila, { ultimaKm: km, ultimaFecha: hoy_() });
  insertar_('HistorialRevisiones', { fecha: ahora_(), vehiculoId: v.id, tipo: r.tipo, km: km, usuario: u.usuario, notas: txt_(d.notas) });
  if (km > num_(v.kmActuales)) {
    actualizar_('Vehiculos', v._fila, { kmActuales: km, fechaKm: ahora_() });
    insertar_('HistorialKm', { fecha: ahora_(), vehiculoId: v.id, km: km, usuario: u.usuario });
  }
  return true;
}

function guardarInventario_(d) {
  obligatorio_(buscar_('Vehiculos', 'id', d.vehiculoId), 'Vehículo no encontrado.');
  if (!txt_(d.elemento)) throw new Error('Indica el elemento.');
  const obj = { vehiculoId: d.vehiculoId, elemento: txt_(d.elemento), cantidad: num_(d.cantidad) || 1, estado: txt_(d.estado) || 'OK', notas: txt_(d.notas) };
  if (d.id) {
    const i = obligatorio_(buscar_('InventarioVehiculo', 'id', d.id), 'Elemento no encontrado.');
    actualizar_('InventarioVehiculo', i._fila, obj);
    return d.id;
  }
  obj.id = id_();
  insertar_('InventarioVehiculo', obj);
  return obj.id;
}

function borrarInventario_(d) {
  const i = obligatorio_(buscar_('InventarioVehiculo', 'id', d.id), 'Elemento no encontrado.');
  borrarFilas_('InventarioVehiculo', [i._fila]);
  return true;
}

// Avisos de un vehículo: revisiones, km contratados y fin de contrato
function avisosVehiculo_(v) {
  if (v.estado === 'BAJA') return;
  const gestores = usuariosConRol_(GESTION);
  v.revisiones.forEach(function (r) {
    if (r.estado === 'ok') return;
    const texto = r.estado === 'vencida'
      ? '🔴 ' + v.matricula + ': revisión "' + r.tipo + '" VENCIDA (se ha pasado ' + (-r.faltanKm) + ' km).'
      : '🟡 ' + v.matricula + ': revisión "' + r.tipo + '" dentro de ' + r.faltanKm + ' km.';
    notificar_(gestores, texto, { clave: 'rev_' + r.id + '_' + r.estado + '_' + r.proximaKm, asunto: 'Revisión ' + v.matricula });
  });
  if (v.usoContrato !== null && v.usoContrato >= PORCENTAJE_AVISO_CONTRATO) {
    notificar_(gestores, '⚠️ ' + v.matricula + ' lleva el ' + v.usoContrato + '% de los km contratados con el renting (' + v.kmActuales + ' de ' + v.kmContratados + ').',
      { clave: 'contrato_' + v.id + '_' + Math.floor(v.usoContrato / 5), asunto: 'Km del renting ' + v.matricula });
  }
  if (v.diasFinContrato !== null && v.diasFinContrato <= DIAS_AVISO_FIN_CONTRATO) {
    notificar_(gestores, '📅 El renting de ' + v.matricula + ' termina el ' + v.finContrato + ' (' + v.diasFinContrato + ' días).',
      { clave: 'fin_' + v.id, asunto: 'Fin de renting ' + v.matricula });
  }
}

// ================== ALMACÉN ==================
function listarArticulos_() {
  return leer_('Articulos').map(limpio_);
}

function guardarArticulo_(d, u) {
  const campos = ['codigo', 'descripcion', 'categoria', 'unidad', 'stockMinimo', 'ubicacion', 'activo'];
  const obj = {};
  campos.forEach(function (c) { if (c in d) obj[c] = txt_(d[c]); });
  if (d.id) {
    const a = obligatorio_(buscar_('Articulos', 'id', d.id), 'Artículo no encontrado.');
    if ('descripcion' in obj && !obj.descripcion) throw new Error('La descripción es obligatoria.');
    actualizar_('Articulos', a._fila, obj); // el stock NO se toca aquí: solo con movimientos
    return d.id;
  }
  if (!obj.descripcion) throw new Error('La descripción es obligatoria.');
  const nuevo = Object.assign({ id: id_(), stock: 0, stockMinimo: 0, unidad: 'ud', activo: 'SI' }, obj);
  if (!nuevo.unidad) nuevo.unidad = 'ud';
  nuevo.activo = 'SI';
  insertar_('Articulos', nuevo);
  if (num_(d.stockInicial) > 0) movimiento_(nuevo.id, 'ENTRADA', num_(d.stockInicial), u, '', 'Stock inicial');
  return nuevo.id;
}

/**
 * Único sitio donde cambia el stock.
 *  ENTRADA: suma   | SALIDA: resta (consumo)   | AJUSTE: cantidad = recuento real
 */
function movimiento_(articuloId, tipo, cantidad, u, vehiculoId, motivo) {
  const a = obligatorio_(buscar_('Articulos', 'id', articuloId), 'Artículo no encontrado.');
  const stock = num_(a.stock);
  let delta;
  if (tipo === 'ENTRADA') delta = cantidad;
  else if (tipo === 'SALIDA') {
    if (cantidad > stock) throw new Error('No hay suficiente stock de "' + a.descripcion + '" (quedan ' + stock + ').');
    delta = -cantidad;
  } else if (tipo === 'AJUSTE') delta = cantidad - stock;
  else throw new Error('Tipo de movimiento no válido.');
  const nuevo = stock + delta;
  actualizar_('Articulos', a._fila, { stock: nuevo });
  insertar_('Movimientos', {
    id: id_(), fecha: ahora_(), articuloId: articuloId, tipo: tipo, cantidad: tipo === 'AJUSTE' ? delta : cantidad,
    usuario: u.usuario, vehiculoId: vehiculoId || '', motivo: motivo || ''
  });
  const minimo = num_(a.stockMinimo);
  if (minimo > 0 && nuevo <= minimo && stock > minimo) {
    notificar_(usuariosConRol_(GESTION), '📉 Stock bajo: "' + a.descripcion + '" quedan ' + nuevo + ' ' + (a.unidad || '') + ' (mínimo ' + minimo + ').',
      { asunto: 'Stock bajo: ' + a.descripcion });
  }
  return nuevo;
}

function registrarMovimiento_(d, u) {
  const tipo = txt_(d.tipo).toUpperCase();
  if (tipo !== 'SALIDA' && GESTION.indexOf(u.rol) < 0) throw new Error('Solo almacén o administrador pueden hacer entradas y ajustes.');
  const cantidad = num_(d.cantidad);
  if (cantidad < 0 || (cantidad === 0 && tipo !== 'AJUSTE')) throw new Error('La cantidad debe ser mayor que 0.');
  return movimiento_(d.articuloId, tipo, cantidad, u, txt_(d.vehiculoId), txt_(d.motivo));
}

function listarMovimientos_(d) {
  const mes = mes_(d.mes);
  const articulos = {}; leer_('Articulos').forEach(function (a) { articulos[a.id] = a; });
  const vehiculos = {}; leer_('Vehiculos').forEach(function (v) { vehiculos[v.id] = v; });
  const movs = leer_('Movimientos').filter(function (m) { return m.fecha.indexOf(mes) === 0; }).map(function (m) {
    const o = limpio_(m);
    const a = articulos[m.articuloId] || {};
    o.descripcion = a.descripcion || '(borrado)'; o.unidad = a.unidad || '';
    o.matricula = m.vehiculoId && vehiculos[m.vehiculoId] ? vehiculos[m.vehiculoId].matricula : '';
    return o;
  });
  const consumo = {};
  movs.forEach(function (m) {
    if (m.tipo !== 'SALIDA') return;
    if (!consumo[m.articuloId]) consumo[m.articuloId] = { articuloId: m.articuloId, descripcion: m.descripcion, unidad: m.unidad, cantidad: 0 };
    consumo[m.articuloId].cantidad += num_(m.cantidad);
  });
  return {
    mes: mes,
    movimientos: movs.reverse(),
    consumo: Object.keys(consumo).map(function (k) { return consumo[k]; }).sort(function (a, b) { return b.cantidad - a.cantidad; })
  };
}

// ================== SOLICITUDES DE MATERIAL ==================
function crearSolicitud_(d, u) {
  const cantidad = num_(d.cantidad);
  if (cantidad <= 0) throw new Error('Indica la cantidad.');
  let descripcion = txt_(d.descripcion);
  let a = null;
  if (d.articuloId) {
    a = obligatorio_(buscar_('Articulos', 'id', d.articuloId), 'Artículo no encontrado.');
    descripcion = a.descripcion;
  }
  if (!descripcion) throw new Error('Describe el material que necesitas.');
  const s = {
    id: id_(), fecha: ahora_(), usuario: u.usuario, articuloId: a ? a.id : '', descripcion: descripcion,
    cantidad: cantidad, motivo: txt_(d.motivo), estado: 'PENDIENTE', fechaEstado: ahora_(), gestionadoPor: '', notas: ''
  };
  insertar_('Solicitudes', s);
  notificar_(usuariosConRol_(GESTION),
    '🛒 ' + (u.nombre || u.usuario) + ' solicita ' + cantidad + ' × ' + descripcion +
    (a ? ' (en almacén hay ' + a.stock + ')' : ' (NUEVO: no está en el almacén)') + (s.motivo ? '. Motivo: ' + s.motivo : ''),
    { asunto: 'Nueva solicitud de material', excepto: u.usuario });
  return s.id;
}

function recibidoPorSolicitud_() {
  const r = {};
  leer_('Recepciones').forEach(function (x) { if (x.solicitudId) r[x.solicitudId] = (r[x.solicitudId] || 0) + num_(x.cantidad); });
  return r;
}

function nombresUsuarios_() {
  const n = {}; leer_('Usuarios').forEach(function (u) { n[u.usuario] = u.nombre || u.usuario; });
  return n;
}

function listarSolicitudes_(d) {
  const recibido = recibidoPorSolicitud_();
  const nombres = nombresUsuarios_();
  let lista = leer_('Solicitudes');
  if (d.mes) lista = lista.filter(function (s) { return s.fecha.indexOf(mes_(d.mes)) === 0; });
  if (d.abiertas) lista = lista.filter(function (s) { return ['PENDIENTE', 'PEDIDA', 'PARCIAL'].indexOf(s.estado) >= 0; });
  return lista.reverse().map(function (s) {
    const o = limpio_(s);
    o.nombre = nombres[s.usuario] || s.usuario;
    o.recibido = recibido[s.id] || 0;
    return o;
  });
}

function cambiarEstadoSolicitud_(d, u) {
  const s = obligatorio_(buscar_('Solicitudes', 'id', d.id), 'Solicitud no encontrada.');
  const estado = txt_(d.estado).toUpperCase();
  if (ESTADOS_SOLICITUD.indexOf(estado) < 0) throw new Error('Estado no válido.');
  if (estado === 'ENTREGADA' && s.estado !== 'ENTREGADA') {
    if (!s.articuloId) throw new Error('Este material no está dado de alta en el almacén. Recepciónalo primero.');
    movimiento_(s.articuloId, 'SALIDA', num_(s.cantidad), u, '', 'Entrega a ' + s.usuario + ' (solicitud)');
  }
  actualizar_('Solicitudes', s._fila, { estado: estado, fechaEstado: ahora_(), gestionadoPor: u.usuario, notas: txt_(d.notas) || s.notas });
  const solicitante = buscar_('Usuarios', 'usuario', s.usuario);
  if (solicitante && solicitante.usuario !== u.usuario) {
    notificar_([solicitante], 'Tu solicitud de ' + s.cantidad + ' × ' + s.descripcion + ' ahora está: ' + estado + (txt_(d.notas) ? ' (' + txt_(d.notas) + ')' : ''),
      { asunto: 'Tu solicitud: ' + estado });
  }
  return true;
}

// ================== RECEPCIÓN DE MERCANCÍA ==================
function registrarRecepcion_(d, u) {
  const cantidad = num_(d.cantidad);
  if (cantidad <= 0) throw new Error('Indica la cantidad recibida.');
  let s = null;
  let articuloId = txt_(d.articuloId);
  let descripcion = txt_(d.descripcion);
  if (d.solicitudId) {
    s = obligatorio_(buscar_('Solicitudes', 'id', d.solicitudId), 'Solicitud no encontrada.');
    articuloId = articuloId || s.articuloId;
    descripcion = descripcion || s.descripcion;
  }
  // Material nuevo: se da de alta en el almacén al recibirlo
  if (!articuloId && d.crearArticulo) {
    if (!descripcion) throw new Error('Indica qué material ha llegado.');
    articuloId = id_();
    insertar_('Articulos', { id: articuloId, codigo: '', descripcion: descripcion, categoria: txt_(d.categoria), unidad: txt_(d.unidad) || 'ud', stock: 0, stockMinimo: 0, ubicacion: '', activo: 'SI' });
    if (s) actualizar_('Solicitudes', s._fila, { articuloId: articuloId });
  }
  if (articuloId) {
    const a = obligatorio_(buscar_('Articulos', 'id', articuloId), 'Artículo no encontrado.');
    descripcion = descripcion || a.descripcion;
    movimiento_(articuloId, 'ENTRADA', cantidad, u, '', 'Recepción' + (txt_(d.albaran) ? ' albarán ' + txt_(d.albaran) : ''));
  }
  if (!descripcion) throw new Error('Indica qué material ha llegado.');
  insertar_('Recepciones', {
    id: id_(), fecha: ahora_(), solicitudId: s ? s.id : '', articuloId: articuloId, descripcion: descripcion,
    cantidad: cantidad, albaran: txt_(d.albaran), usuario: u.usuario, notas: txt_(d.notas)
  });
  if (s) {
    const total = recibidoPorSolicitud_()[s.id] || 0;
    const estado = total >= num_(s.cantidad) ? 'RECIBIDA' : 'PARCIAL';
    actualizar_('Solicitudes', s._fila, { estado: estado, fechaEstado: ahora_(), gestionadoPor: u.usuario });
    const solicitante = buscar_('Usuarios', 'usuario', s.usuario);
    if (solicitante) {
      notificar_([solicitante], '📬 Ha llegado material de tu solicitud: ' + cantidad + ' × ' + descripcion + ' (recibido ' + total + ' de ' + s.cantidad + ').',
        { asunto: 'Ha llegado tu material', excepto: u.usuario });
    }
  }
  return true;
}

function resumenRecepcion_(d) {
  const mes = mes_(d.mes);
  const recibido = recibidoPorSolicitud_();
  const nombres = nombresUsuarios_();
  const solicitudes = leer_('Solicitudes').filter(function (s) { return s.fecha.indexOf(mes) === 0; }).map(function (s) {
    const o = limpio_(s);
    o.nombre = nombres[s.usuario] || s.usuario;
    o.recibido = recibido[s.id] || 0;
    o.diferencia = o.recibido - num_(s.cantidad);
    return o;
  });
  const recepciones = leer_('Recepciones').filter(function (r) { return r.fecha.indexOf(mes) === 0; }).reverse().map(function (r) {
    const o = limpio_(r); o.nombre = nombres[r.usuario] || r.usuario; return o;
  });
  const activas = solicitudes.filter(function (s) { return s.estado !== 'RECHAZADA'; });
  return {
    mes: mes,
    solicitudes: solicitudes.reverse(),
    recepciones: recepciones,
    totales: {
      solicitadas: activas.length,
      completas: activas.filter(function (s) { return s.recibido >= num_(s.cantidad) || s.estado === 'ENTREGADA' || s.estado === 'RECIBIDA'; }).length,
      parciales: activas.filter(function (s) { return s.recibido > 0 && s.recibido < num_(s.cantidad) && s.estado !== 'ENTREGADA'; }).length,
      sinRecibir: activas.filter(function (s) { return s.recibido === 0 && ['PENDIENTE', 'PEDIDA'].indexOf(s.estado) >= 0; }).length,
      rechazadas: solicitudes.length - activas.length
    }
  };
}

// ================== USUARIOS (solo admin) ==================
function listarUsuarios_() {
  return leer_('Usuarios').map(function (u) {
    const p = publico_(u); p.activo = u.activo; p.creado = u.creado; return p;
  });
}

function guardarUsuario_(d, admin) {
  const usuario = txt_(d.usuario).toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new Error('El usuario debe tener 3-30 caracteres: letras sin tilde, números, punto, guion.');
  const rol = txt_(d.rol) || 'usuario';
  if (TODOS.indexOf(rol) < 0) throw new Error('Rol no válido.');
  const activo = d.activo === 'NO' ? 'NO' : 'SI';
  const existente = buscar_('Usuarios', 'usuario', usuario);
  if (existente) {
    if (usuario === admin.usuario && (rol !== 'admin' || activo !== 'SI')) throw new Error('No puedes quitarte a ti mismo el rol de administrador ni desactivarte.');
    actualizar_('Usuarios', existente._fila, { nombre: txt_(d.nombre), email: txt_(d.email), rol: rol, activo: activo });
    if (activo === 'NO') cerrarSesionesDe_(usuario);
    return { usuario: usuario };
  }
  const clave = claveTemporal_();
  const sal = Utilities.getUuid();
  insertar_('Usuarios', {
    usuario: usuario, nombre: txt_(d.nombre) || usuario, email: txt_(d.email), rol: rol,
    hash: hash_(clave, sal), sal: sal, activo: activo, debeCambiarClave: 'SI', creado: ahora_()
  });
  if (d.email) {
    enviarCorreo_(txt_(d.email), 'Tu acceso a la web',
      'Hola ' + (txt_(d.nombre) || usuario) + ',\n\nYa tienes acceso.\nUsuario: ' + usuario + '\nContraseña temporal: ' + clave +
      '\n\nAl entrar te pedirá que la cambies.');
  }
  return { usuario: usuario, claveTemporal: clave };
}

function restablecerClaveUsuario_(d) {
  return { usuario: txt_(d.usuario).toLowerCase(), claveTemporal: restaurar_(d.usuario) };
}

// Pone una contraseña temporal a un usuario (lo usan el admin desde la web y el script de restauración)
function restaurar_(usuarioTexto) {
  const usuario = txt_(usuarioTexto).toLowerCase();
  let u = buscar_('Usuarios', 'usuario', usuario);
  const clave = claveTemporal_();
  if (!u) {
    if (usuario !== 'admin') throw new Error('No existe el usuario "' + usuario + '".');
    // Emergencia: si el usuario admin se borró, se vuelve a crear
    const sal = Utilities.getUuid();
    insertar_('Usuarios', { usuario: 'admin', nombre: 'Administrador', email: Session.getEffectiveUser().getEmail(), rol: 'admin', hash: hash_(clave, sal), sal: sal, activo: 'SI', debeCambiarClave: 'SI', creado: ahora_() });
    return clave;
  }
  fijarClave_(u, clave, true);
  actualizar_('Usuarios', u._fila, { activo: 'SI' });
  cerrarSesionesDe_(usuario);
  CacheService.getScriptCache().remove('fallos_' + usuario);
  if (u.email) {
    enviarCorreo_(u.email, 'Contraseña restablecida',
      'Hola ' + u.nombre + ',\n\nTu nueva contraseña temporal es: ' + clave + '\n\nAl entrar te pedirá que la cambies.');
  }
  return clave;
}

// ============================================================
//  FUNCIONES PARA EJECUTAR A MANO (menú de la hoja o editor)
// ============================================================
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🔧 Gestión web')
    .addItem('1. Instalar / reparar pestañas', 'instalar')
    .addItem('2. Activar aviso diario (7:00)', 'activarAvisoDiario')
    .addSeparator()
    .addItem('🔑 Restaurar contraseña de un usuario', 'restaurarClave')
    .addItem('🔔 Revisar avisos ahora', 'revisionDiaria')
    .addToUi();
}

function mostrar_(mensaje) {
  Logger.log(mensaje);
  try { SpreadsheetApp.getUi().alert(mensaje); } catch (e) { /* desde el editor: mira el "Registro de ejecución" */ }
}

/** Crea (o repara) todas las pestañas y, si no hay usuarios, crea el usuario "admin". */
function instalar() {
  const ss = libro_();
  ss.setSpreadsheetTimeZone(ZONA_HORARIA);
  Object.keys(TABLAS).forEach(function (nombre) {
    let h = ss.getSheetByName(nombre);
    if (!h) h = ss.insertSheet(nombre);
    const cab = TABLAS[nombre];
    if (h.getMaxColumns() < cab.length) h.insertColumnsAfter(h.getMaxColumns(), cab.length - h.getMaxColumns());
    h.getRange(1, 1, h.getMaxRows(), cab.length).setNumberFormat('@'); // todo como texto (evita que "0012" pase a 12)
    h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#1f3b57').setFontColor('#ffffff');
    h.setFrozenRows(1);
    if (PESTANAS_OCULTAS.indexOf(nombre) >= 0) h.hideSheet();
  });
  ['Hoja 1', 'Hoja1', 'Sheet1'].forEach(function (n) {
    const h = ss.getSheetByName(n);
    if (h && h.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(h);
  });
  let mensaje = '✅ Pestañas creadas/revisadas correctamente.';
  if (leer_('Usuarios').length === 0) {
    const clave = restaurar_('admin');
    mensaje += '\n\nSe ha creado el usuario administrador:\n  Usuario: admin\n  Contraseña temporal: ' + clave +
      '\n\n¡Apúntala! Al entrar en la web te pedirá cambiarla.';
  }
  mostrar_(mensaje);
}

/**
 * SCRIPT DE RESTAURACIÓN DE CONTRASEÑA
 *  - Desde la hoja: menú 🔧 Gestión web > Restaurar contraseña (te pregunta el usuario).
 *  - Desde el editor: cambia USUARIO_A_RESTAURAR (arriba del todo), elige restaurarClave y pulsa ▶ Ejecutar.
 *    La contraseña temporal sale en el "Registro de ejecución".
 *  Si el usuario "admin" no existe, lo vuelve a crear.
 */
function restaurarClave() {
  let usuario = USUARIO_A_RESTAURAR;
  try {
    const ui = SpreadsheetApp.getUi();
    const r = ui.prompt('Restaurar contraseña', '¿De qué usuario? (por ejemplo: admin)', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    usuario = r.getResponseText();
  } catch (e) { /* ejecutado desde el editor: usamos USUARIO_A_RESTAURAR */ }
  const clave = restaurar_(usuario);
  mostrar_('🔑 Contraseña restaurada.\n\nUsuario: ' + txt_(usuario).toLowerCase() + '\nContraseña temporal: ' + clave +
    '\n\nAl entrar le pedirá cambiarla. (Si tiene correo, también se le ha enviado.)');
}

/** Programa revisionDiaria() todos los días entre las 7 y las 8 de la mañana. */
function activarAvisoDiario() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'revisionDiaria') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('revisionDiaria').timeBased().everyDays(1).atHour(7).inTimezone(ZONA_HORARIA).create();
  mostrar_('✅ Aviso diario activado: cada mañana se revisarán revisiones, km, renting y stock.');
}

/** Revisa todo y crea avisos (web + correo). No repite el mismo aviso en 7 días. */
function revisionDiaria() {
  const usuarios = leer_('Usuarios');
  const limite = fecha_(new Date(Date.now() - DIAS_RECORDAR_KM * 86400000));
  listarVehiculos_().forEach(function (v) {
    if (v.estado === 'BAJA') return;
    avisosVehiculo_(v);
    const conductor = usuarios.filter(function (u) { return u.usuario === v.conductor && u.activo === 'SI'; })[0];
    if (conductor && (!v.fechaKm || v.fechaKm < limite)) {
      notificar_([conductor], '🚐 Recuerda apuntar los km de ' + v.matricula + ' (última vez: ' + (v.fechaKm || 'nunca') + ').',
        { clave: 'km_' + v.id, asunto: 'Apunta los km de ' + v.matricula });
    }
  });
  const gestores = usuariosConRol_(GESTION);
  leer_('Articulos').forEach(function (a) {
    if (a.activo !== 'NO' && num_(a.stockMinimo) > 0 && num_(a.stock) <= num_(a.stockMinimo)) {
      notificar_(gestores, '📉 Stock bajo: "' + a.descripcion + '" quedan ' + a.stock + ' ' + (a.unidad || '') + ' (mínimo ' + a.stockMinimo + ').',
        { clave: 'stock_' + a.id, asunto: 'Stock bajo: ' + a.descripcion });
    }
  });
  limpiarSesiones_();
  // Borra avisos de más de 90 días para que la hoja no crezca sin parar
  const viejo = fecha_(new Date(Date.now() - 90 * 86400000));
  borrarFilas_('Avisos', leer_('Avisos').filter(function (a) { return a.fecha < viejo; }).map(function (a) { return a._fila; }));
  Logger.log('Revisión diaria terminada.');
}
