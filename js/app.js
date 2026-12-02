// ============================================================
//  APLICACIÓN WEB
//  Organización del archivo:
//   1. Utilidades (formatos, avisos, ventanas)
//   2. Inicio de sesión y contraseñas
//   3. Marco de la página y navegación
//   4. Pantallas: Inicio, Vehículos, Almacén, Solicitudes, Recepción, Usuarios
// ============================================================

// ---------- 1. UTILIDADES ----------
const $ = (selector, el = document) => el.querySelector(selector);
const num = v => Number(String(v ?? '').replace(',', '.')) || 0;
const fmt = v => num(v).toLocaleString('es-ES');
const ROLES = { admin: 'Administrador', almacen: 'Almacén', usuario: 'Usuario' };
const estado = { vehiculos: null, articulos: null, nombres: {} }; // datos guardados en memoria

// Evita que un texto escrito por alguien "rompa" la página (seguridad básica)
function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function mesActual() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function nombreMes(m) {
  const [a, mm] = m.split('-');
  return new Date(a, mm - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
}
const esGestion = () => ['admin', 'almacen'].includes(Sesion.usuario()?.rol);
const esAdmin = () => Sesion.usuario()?.rol === 'admin';
const nombreDe = usuario => estado.nombres[usuario] || usuario || '';

let temporizadorToast;
function toast(mensaje, tipo = 'ok') {
  const t = $('#toast');
  t.textContent = mensaje;
  t.className = 'toast ' + tipo;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => t.classList.add('oculto'), tipo === 'error' ? 6000 : 3000);
}

let cargasActivas = 0;
function cargando(activo) {
  cargasActivas = Math.max(0, cargasActivas + (activo ? 1 : -1));
  document.body.classList.toggle('cargando', cargasActivas > 0);
}

function etiqueta(texto, clase) { return `<span class="etiqueta ${clase || String(texto).toLowerCase()}">${esc(texto)}</span>`; }
const ETIQUETA_REVISION = { ok: ['Al día', 'ok'], proxima: ['Próxima', 'aviso'], vencida: ['Vencida', 'mal'] };
function etiquetaRevision(e) { const [t, c] = ETIQUETA_REVISION[e] || ['—', '']; return etiqueta(t, c); }

// Dibuja una tabla. columnas: [['Título', fila => 'contenido html'], ...]
function tabla(filas, columnas, vacio = 'No hay datos.') {
  if (!filas.length) return `<p class="vacio">${esc(vacio)}</p>`;
  return `<div class="tabla-scroll"><table>
    <thead><tr>${columnas.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr></thead>
    <tbody>${filas.map(f => `<tr>${columnas.map(c => `<td data-titulo="${esc(c[0])}"><div class="celda">${c[1](f)}</div></td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

// ---------- Ventana emergente (modal) y formularios ----------
function abrirModal(titulo, html) {
  $('#modal-titulo').textContent = titulo;
  $('#modal-cuerpo').innerHTML = html;
  $('#modal').classList.remove('oculto');
}
function cerrarModal() {
  $('#modal').classList.add('oculto');
  $('#modal-cuerpo').innerHTML = '';
}

/* Un campo de formulario se describe así:
   { nombre:'km', etiqueta:'Km actuales', tipo:'number', valor:123, requerido:true, ayuda:'texto', opciones:[{v,t}] } */
function campoHTML(c) {
  const v = c.valor ?? '';
  const req = c.requerido ? 'required' : '';
  if (c.tipo === 'checkbox') {
    return `<label class="check" data-campo="${c.nombre}"><input type="checkbox" name="${c.nombre}" ${v ? 'checked' : ''}> ${esc(c.etiqueta)}</label>`;
  }
  let control;
  if (c.tipo === 'select') {
    control = `<select name="${c.nombre}" ${req}>${(c.opciones || []).map(o =>
      `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select>`;
  } else if (c.tipo === 'textarea') {
    control = `<textarea name="${c.nombre}" rows="3" ${req}>${esc(v)}</textarea>`;
  } else {
    control = `<input type="${c.tipo || 'text'}" name="${c.nombre}" value="${esc(v)}" ${req} ${c.extra || ''}>`;
  }
  return `<label data-campo="${c.nombre}">${esc(c.etiqueta)}${c.requerido ? ' *' : ''}${control}${c.ayuda ? `<small>${esc(c.ayuda)}</small>` : ''}</label>`;
}

// Abre un formulario en la ventana. alGuardar(datos) se ejecuta al pulsar el botón.
function formulario(titulo, campos, alGuardar, textoBoton = 'Guardar') {
  abrirModal(titulo, `<form id="form-modal" novalidate>
    ${campos.map(campoHTML).join('')}
    <div class="acciones">
      <button type="button" class="btn sec" onclick="cerrarModal()">Cancelar</button>
      <button type="submit" class="btn">${esc(textoBoton)}</button>
    </div></form>`);
  const f = $('#form-modal');
  f.onsubmit = async e => {
    e.preventDefault();
    // comprobamos los obligatorios solo de los campos visibles
    for (const c of campos) {
      const el = f.elements[c.nombre];
      if (c.requerido && el && !el.closest('label').classList.contains('oculto') && !el.value.trim()) {
        el.focus(); return toast(`Rellena "${c.etiqueta}"`, 'error');
      }
    }
    const datos = {};
    campos.forEach(c => {
      const el = f.elements[c.nombre];
      if (el) datos[c.nombre] = c.tipo === 'checkbox' ? el.checked : el.value.trim();
    });
    const boton = f.querySelector('button[type=submit]');
    boton.disabled = true;
    try {
      await alGuardar(datos);
      cerrarModal();
    } catch (err) {
      toast(err.message, 'error');
      boton.disabled = false;
    }
  };
  const primero = f.querySelector('input:not([type=hidden]), select, textarea');
  if (primero && window.innerWidth > 700) primero.focus();
  return f;
}

function mostrarCampo(form, nombre, visible) {
  const l = form.querySelector(`[data-campo="${nombre}"]`);
  if (l) l.classList.toggle('oculto', !visible);
}

// ---------- Fotos de vehículos ----------
// La foto se pide al script (está en una carpeta privada de Drive) y se guarda
// en el navegador para no volver a descargarla cada vez.
const fotosEnMemoria = {}, fotosPendientes = {};

function fotoHTML(x, clase = '') {
  return `<div class="foto-coche ${clase}"><span>🚐</span>${x.fotoId
    ? `<img data-foto="${esc(x.fotoId)}" data-vehiculo="${esc(x.id)}" alt="Foto de ${esc(x.matricula)}">` : ''}</div>`;
}

function cargarFotos(raiz) {
  raiz.querySelectorAll('img[data-foto]').forEach(async img => {
    const fotoId = img.dataset.foto, vehiculoId = img.dataset.vehiculo;
    let url = fotosEnMemoria[fotoId];
    if (!url) {
      try {
        const guardada = JSON.parse(localStorage.getItem('foto:' + vehiculoId) || 'null');
        if (guardada && guardada.id === fotoId) url = guardada.url;
      } catch (e) { /* nada */ }
    }
    if (!url) {
      try {
        fotosPendientes[fotoId] = fotosPendientes[fotoId] || api('fotoVehiculo', { vehiculoId }, { silencioso: true });
        url = await fotosPendientes[fotoId];
      } catch (e) { delete fotosPendientes[fotoId]; return; }
      if (!url) return;
      try { localStorage.setItem('foto:' + vehiculoId, JSON.stringify({ id: fotoId, url })); } catch (e) { /* sin espacio: da igual */ }
    }
    fotosEnMemoria[fotoId] = url;
    img.src = url;
    img.classList.add('cargada');
  });
}

// Reduce la foto en el móvil/ordenador antes de enviarla (más rápido y ocupa menos)
function reducirImagen(archivo, ladoMaximo = 1200, calidad = 0.8) {
  return new Promise((resolver, fallar) => {
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => {
      const k = Math.min(1, ladoMaximo / Math.max(img.width, img.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.width * k);
      lienzo.height = Math.round(img.height * k);
      lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      resolver(lienzo.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => fallar(new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.'));
    img.src = url;
  });
}

function elegirFoto(vehiculoId) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*'; // en el móvil deja elegir entre cámara y galería
  input.onchange = async () => {
    const archivo = input.files[0];
    if (!archivo) return;
    try {
      toast('Subiendo foto…');
      const imagen = await reducirImagen(archivo);
      await api('subirFotoVehiculo', { vehiculoId, imagen });
      toast('Foto guardada ✔');
      estado.vehiculos = null;
      refrescar();
    } catch (e) { toast(e.message, 'error'); }
  };
  input.click();
}

// ---------- 2. INICIO DE SESIÓN Y CONTRASEÑAS ----------
function mostrarLogin() {
  cerrarModal();
  $('#app').innerHTML = `
    <div class="pantalla-login">
      <form id="f-login" class="tarjeta login">
        <div class="logo">📦</div>
        <h1>${esc(CONFIG.NOMBRE)}</h1>
        <label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" required></label>
        <label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
        <button class="btn ancho">Entrar</button>
        <a href="#" class="enlace" onclick="olvideClave(); return false;">He olvidado mi contraseña</a>
      </form>
    </div>`;
  $('#f-login').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    try {
      const r = await api('login', { usuario: f.elements.usuario.value, clave: f.elements.clave.value });
      Sesion.guardar(r.token, r.usuario);
      arrancar();
    } catch (err) { toast(err.message, 'error'); }
  };
}

function olvideClave() {
  formulario('He olvidado mi contraseña', [
    { nombre: 'usuario', etiqueta: 'Tu usuario', requerido: true, ayuda: 'Te enviaremos un código a tu correo.' }
  ], async d => {
    const mensaje = await api('olvideClave', d);
    toast(mensaje);
    setTimeout(() => introducirCodigo(d.usuario), 50);
  }, 'Enviar código');
}

function introducirCodigo(usuario) {
  formulario('Nueva contraseña', [
    { nombre: 'codigo', etiqueta: 'Código recibido por correo', requerido: true, extra: 'inputmode="numeric" autocomplete="one-time-code"' },
    { nombre: 'nueva', etiqueta: 'Nueva contraseña', tipo: 'password', requerido: true, ayuda: 'Mínimo 8 caracteres.' },
    { nombre: 'repetir', etiqueta: 'Repite la contraseña', tipo: 'password', requerido: true }
  ], async d => {
    if (d.nueva !== d.repetir) throw new Error('Las contraseñas no coinciden.');
    toast(await api('restablecerConCodigo', { usuario, codigo: d.codigo, nueva: d.nueva }));
  }, 'Cambiar contraseña');
}

function pantallaCambioObligatorio() {
  $('#app').innerHTML = `
    <div class="pantalla-login">
      <form id="f-cambio" class="tarjeta login">
        <div class="logo">🔑</div>
        <h1>Crea tu contraseña</h1>
        <p>Es tu primer acceso o te han restablecido la contraseña. Elige una nueva para continuar.</p>
        <label>Contraseña temporal<input name="actual" type="password" autocomplete="current-password" required></label>
        <label>Nueva contraseña<input name="nueva" type="password" autocomplete="new-password" required><small>Mínimo 8 caracteres.</small></label>
        <label>Repite la nueva<input name="repetir" type="password" autocomplete="new-password" required></label>
        <button class="btn ancho">Guardar y entrar</button>
        <a href="#" class="enlace" onclick="salir(); return false;">Salir</a>
      </form>
    </div>`;
  $('#f-cambio').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    if (f.nueva.value !== f.repetir.value) return toast('Las contraseñas no coinciden.', 'error');
    try {
      const u = await api('cambiarClave', { actual: f.actual.value, nueva: f.nueva.value });
      Sesion.guardar(null, u);
      toast('Contraseña cambiada ✔');
      arrancar();
    } catch (err) { toast(err.message, 'error'); }
  };
}

function cambiarMiClave() {
  formulario('Cambiar mi contraseña', [
    { nombre: 'actual', etiqueta: 'Contraseña actual', tipo: 'password', requerido: true },
    { nombre: 'nueva', etiqueta: 'Nueva contraseña', tipo: 'password', requerido: true, ayuda: 'Mínimo 8 caracteres.' },
    { nombre: 'repetir', etiqueta: 'Repite la nueva', tipo: 'password', requerido: true }
  ], async d => {
    if (d.nueva !== d.repetir) throw new Error('Las contraseñas no coinciden.');
    Sesion.guardar(null, await api('cambiarClave', d));
    toast('Contraseña cambiada ✔');
  });
}

async function salir() {
  try { await api('salir'); } catch (e) { /* da igual */ }
  Sesion.borrar();
  location.hash = '';
  mostrarLogin();
}

function menuUsuario() {
  const u = Sesion.usuario();
  abrirModal(u.nombre || u.usuario, `
    <p>Usuario: <b>${esc(u.usuario)}</b><br>Rol: <b>${esc(ROLES[u.rol] || u.rol)}</b></p>
    <div class="lista-botones">
      <button class="btn sec ancho" onclick="cambiarMiClave()">🔑 Cambiar mi contraseña</button>
      <button class="btn peligro ancho" onclick="cerrarModal(); salir()">Salir</button>
    </div>`);
}

// ---------- 3. MARCO DE LA PÁGINA Y NAVEGACIÓN ----------
async function arrancar() {
  if (!Sesion.token) return mostrarLogin();
  const guardado = Sesion.usuario();
  try { estado.nombres = JSON.parse(localStorage.getItem('nombres') || '{}'); } catch (e) { estado.nombres = {}; }

  // Arranque rápido: si ya conocemos al usuario, pintamos la web YA
  // y las comprobaciones (sesión, nombres, avisos) se hacen a la vez en segundo plano.
  const rapido = guardado && !guardado.debeCambiarClave;
  if (rapido) { pintarMarco(); enrutar(); }

  let r;
  try {
    r = await apiLote([{ accion: 'yo' }, { accion: 'listarNombresUsuarios' }, { accion: 'listarAvisos' }], { silencioso: rapido });
  } catch (err) {
    if (!rapido) { toast(err.message, 'error'); mostrarLogin(); }
    return;
  }
  const [yo, nombres, avisos] = r;
  if (!yo.ok) {
    Sesion.borrar(); mostrarLogin();
    if (yo.error === 'SESION_CADUCADA') toast('Tu sesión ha caducado. Vuelve a entrar.', 'error');
    return;
  }
  Sesion.guardar(null, yo.datos);
  if (yo.datos.debeCambiarClave) return pantallaCambioObligatorio();
  if (nombres.ok) {
    estado.nombres = {};
    nombres.datos.forEach(x => { estado.nombres[x.usuario] = x.nombre; });
    localStorage.setItem('nombres', JSON.stringify(estado.nombres));
  }
  if (!rapido || (guardado.rol !== yo.datos.rol)) { pintarMarco(); enrutar(); }
  if (avisos.ok) pintarCampana(avisos.datos.noLeidos);
}

function pintarMarco() {
  const u = Sesion.usuario();
  const menu = [['inicio', '🏠', 'Inicio'], ['vehiculos', '🚐', u.rol === 'usuario' ? 'Mi vehículo' : 'Vehículos'], ['almacen', '📦', 'Almacén'],
    ['solicitudes', '🛒', 'Solicitudes'], ['recepcion', '📬', 'Recepción']];
  if (u.rol === 'admin') menu.push(['usuarios', '👥', 'Usuarios']);
  $('#app').innerHTML = `
    <header class="cabecera">
      <a class="marca" href="#inicio">📦 ${esc(CONFIG.NOMBRE)}</a>
      <div class="cabecera-der">
        <button class="campana" onclick="verAvisos()" aria-label="Avisos">🔔<span id="n-avisos" class="globo oculto"></span></button>
        <button class="btn sec peq" onclick="menuUsuario()">${esc(u.nombre || u.usuario)} ▾</button>
      </div>
    </header>
    <nav class="menu">${menu.map(m => `<a href="#${m[0]}" data-ruta="${m[0]}"><span>${m[1]}</span>${m[2]}</a>`).join('')}</nav>
    <main id="vista"></main>`;
}

const VISTAS = {
  inicio: vistaInicio, vehiculos: vistaVehiculos, vehiculo: vistaFichaVehiculo, almacen: vistaAlmacen,
  solicitudes: vistaSolicitudes, recepcion: vistaRecepcion, usuarios: vistaUsuarios
};

let navegacionActual = 0; // cuenta las veces que se cambia de pantalla

async function enrutar() {
  const vista = $('#vista');
  if (!Sesion.token || !vista) return;
  const [ruta, parametro] = (location.hash.slice(1) || 'inicio').split('/');
  const seccion = ruta === 'vehiculo' ? 'vehiculos' : ruta;
  document.querySelectorAll('.menu a').forEach(a => a.classList.toggle('activo', a.dataset.ruta === seccion));
  // Cada pantalla se dibuja en su propio contenedor. Si el usuario cambia de pantalla
  // antes de que termine de cargar, la pantalla vieja escribe en un contenedor que
  // ya no está en la página y no molesta (antes daba "Cannot read properties of null").
  const mia = ++navegacionActual;
  const clave = 'pantalla:' + (location.hash || '#inicio');
  // Mientras llegan los datos nuevos, enseñamos lo último que se vio en esta pantalla (si lo hay)
  let copia = null;
  try { copia = sessionStorage.getItem(clave); } catch (e) { /* nada */ }
  if (copia) {
    vista.innerHTML = copia;
    cargarFotos(vista);
    vista.classList.add('actualizando');
  } else {
    vista.innerHTML = '<p class="vacio">Cargando…</p>';
  }
  window.scrollTo(0, 0);
  // La pantalla nueva se dibuja aparte y se coloca cuando está lista.
  // Si el usuario cambia de pantalla antes, la vieja se descarta y no molesta.
  const contenedor = document.createElement('div');
  let error = null;
  try {
    await (VISTAS[ruta] || vistaInicio)(contenedor, parametro);
  } catch (err) { error = err; }
  if (mia !== navegacionActual) return; // ya se está mostrando otra pantalla
  vista.classList.remove('actualizando');
  if (error) {
    vista.innerHTML = `<div class="tarjeta error">⚠️ ${esc(error.message)}</div>`;
    return;
  }
  vista.replaceChildren(contenedor);
  const paraGuardar = contenedor.cloneNode(true);
  paraGuardar.querySelectorAll('img[data-foto]').forEach(i => { i.removeAttribute('src'); i.classList.remove('cargada'); });
  try { sessionStorage.setItem(clave, paraGuardar.innerHTML); } catch (e) { /* sin espacio: da igual */ }
}
window.addEventListener('hashchange', enrutar);
const refrescar = () => enrutar();

// ---------- Avisos (campanita) ----------
async function actualizarCampana() {
  try {
    const r = await api('listarAvisos', {}, { silencioso: true });
    pintarCampana(r.noLeidos);
  } catch (e) { /* silencioso */ }
}
function pintarCampana(noLeidos) {
  const g = $('#n-avisos');
  if (!g) return;
  g.textContent = noLeidos > 9 ? '9+' : noLeidos;
  g.classList.toggle('oculto', !noLeidos);
}
setInterval(() => { if (Sesion.token && $('#n-avisos')) actualizarCampana(); }, 120000);

async function verAvisos() {
  const r = await api('listarAvisos');
  abrirModal('Avisos', r.avisos.length
    ? `<ul class="avisos">${r.avisos.map(a => `<li class="${a.leido === 'SI' ? '' : 'nuevo'}"><small>${esc(a.fecha)}</small>${esc(a.texto)}</li>`).join('')}</ul>`
    : '<p class="vacio">No tienes avisos.</p>');
  if (r.noLeidos) { await api('marcarAvisosLeidos', {}, { silencioso: true }); actualizarCampana(); }
}

// ---------- Datos compartidos entre pantallas ----------
async function cargarVehiculos(forzar) {
  if (forzar || !estado.vehiculos) estado.vehiculos = await api('listarVehiculos');
  return estado.vehiculos;
}
async function cargarArticulos(forzar) {
  if (forzar || !estado.articulos) estado.articulos = await api('listarArticulos');
  return estado.articulos;
}
const opcionesUsuarios = () => [{ v: '', t: '— Sin asignar —' }]
  .concat(Object.keys(estado.nombres).map(u => ({ v: u, t: estado.nombres[u] })));

// ============================================================
//  4. PANTALLAS
// ============================================================

// ---------- INICIO ----------
async function vistaInicio(v) {
  const u = Sesion.usuario();
  const d = await api('inicio');
  v.innerHTML = `
    <h2>Hola, ${esc(u.nombre || u.usuario)} 👋</h2>
    <div class="botones-rapidos">
      <button class="btn grande" onclick="dialogoKm()">🚐 Apuntar km</button>
      <button class="btn grande" onclick="dialogoSolicitud()">🛒 Solicitar material</button>
      <button class="btn grande" onclick="dialogoConsumo()">📦 Registrar consumo</button>
    </div>
    <div class="rejilla">
      ${d.misVehiculos.length ? `<div class="tarjeta"><h3>🚐 Mis vehículos</h3>
        ${tabla(d.misVehiculos, [
          ['Matrícula', x => `<a href="#vehiculo/${x.id}">${esc(x.matricula)}</a>`],
          ['Km', x => fmt(x.kmActuales)],
          ['Apuntados', x => esc(x.fechaKm)],
          ['', x => `<button class="btn peq" onclick="dialogoKm('${x.id}')">Apuntar km</button>`]
        ])}</div>` : ''}
      <div class="tarjeta"><h3>🔧 Revisiones próximas o vencidas</h3>
        ${tabla(d.revisiones, [
          ['Vehículo', r => `<a href="#vehiculo/${r.vehiculoId}">${esc(r.matricula)}</a>`],
          ['Revisión', r => esc(r.tipo)],
          ['Faltan', r => r.faltanKm > 0 ? fmt(r.faltanKm) + ' km' : `pasada ${fmt(-r.faltanKm)} km`],
          ['', r => etiquetaRevision(r.estado)]
        ], 'Todas las revisiones al día ✔')}</div>
      <div class="tarjeta"><h3>📉 Stock bajo</h3>
        ${tabla(d.stockBajo, [
          ['Material', a => esc(a.descripcion)],
          ['Quedan', a => `<b class="rojo">${fmt(a.stock)}</b> ${esc(a.unidad)}`],
          ['Mínimo', a => fmt(a.stockMinimo)]
        ], 'Nada por debajo del mínimo ✔')}</div>
      <div class="tarjeta"><h3>🛒 Mis últimas solicitudes</h3>
        ${tabla(d.misSolicitudes, [
          ['Fecha', s => esc(s.fecha.slice(0, 10))],
          ['Material', s => esc(s.descripcion)],
          ['Cant.', s => fmt(s.cantidad)],
          ['Estado', s => etiqueta(s.estado)]
        ], 'Aún no has pedido nada.')}
        ${esGestion() ? `<p><a href="#solicitudes">${d.solicitudesAbiertas} solicitudes abiertas en total →</a></p>` : ''}</div>
    </div>`;
}

// ---------- VEHÍCULOS ----------
async function vistaVehiculos(v) {
  const lista = await cargarVehiculos(true);
  const peor = x => x.revisiones.some(r => r.estado === 'vencida') ? 'vencida' : x.revisiones.some(r => r.estado === 'proxima') ? 'proxima' : 'ok';
  v.innerHTML = `
    <div class="titulo-seccion">
      <h2>${esGestion() ? 'Vehículos' : (lista.length > 1 ? 'Mis vehículos' : 'Mi vehículo')}</h2>
      <div>
        ${lista.length ? '<button class="btn sec" onclick="dialogoKm()">Apuntar km</button>' : ''}
        ${esAdmin() ? '<button class="btn" onclick="formVehiculo()">+ Nuevo vehículo</button>' : ''}
      </div>
    </div>
    ${lista.length ? '' : esGestion()
      ? '<p class="vacio">Todavía no hay vehículos.' + (esAdmin() ? ' Pulsa "+ Nuevo vehículo".' : '') + '</p>'
      : '<div class="tarjeta ayuda">No tienes ningún vehículo asignado. Pide al administrador que te ponga como conductor de tu vehículo.</div>'}
    <div class="rejilla">
      ${lista.map(x => `
        <a class="tarjeta vehiculo ${x.estado === 'BAJA' ? 'apagado' : ''}" href="#vehiculo/${x.id}">
          ${fotoHTML(x)}
          <div class="fila-entre"><span class="matricula">${esc(x.matricula)}</span>${etiquetaRevision(peor(x))}</div>
          <div>${esc(x.marca)} ${esc(x.modelo)}</div>
          <div class="gris">${x.conductor ? '👤 ' + esc(nombreDe(x.conductor)) : 'Sin conductor asignado'}${x.estado !== 'ACTIVO' ? ' · ' + esc(x.estado) : ''}</div>
          <div class="km">${fmt(x.kmActuales)} km</div>
          ${x.usoContrato !== null ? barra(x.usoContrato, `Renting: ${x.usoContrato}% de ${fmt(x.kmContratados)} km`) : ''}
        </a>`).join('')}
    </div>`;
  cargarFotos(v);
}

function barra(porcentaje, texto) {
  const clase = porcentaje >= 100 ? 'mal' : porcentaje >= 90 ? 'aviso' : 'ok';
  return `<div class="barra"><div class="relleno ${clase}" style="width:${Math.min(100, porcentaje)}%"></div></div><small>${esc(texto)}</small>`;
}

async function vistaFichaVehiculo(v, id) {
  const [lista, hist] = await Promise.all([cargarVehiculos(true), api('historialVehiculo', { vehiculoId: id })]);
  const x = lista.find(y => y.id === id);
  if (!x) throw new Error('Vehículo no encontrado.');
  v.innerHTML = `
    <p><a href="#vehiculos">← ${esGestion() ? 'Vehículos' : 'Volver'}</a></p>
    <div class="titulo-seccion">
      <h2><span class="matricula">${esc(x.matricula)}</span> ${esc(x.marca)} ${esc(x.modelo)}</h2>
      <div>
        <button class="btn" onclick="dialogoKm('${x.id}')">Apuntar km</button>
        ${esAdmin() ? `<button class="btn sec" onclick="formVehiculo('${x.id}')">Editar</button>` : ''}
      </div>
    </div>
    <div class="tarjeta foto-ficha">
      ${fotoHTML(x, 'grande')}
      ${esAdmin() ? `<button class="btn sec peq boton-foto" onclick="elegirFoto('${x.id}')">📷 ${x.fotoId ? 'Cambiar foto' : 'Añadir foto'}</button>` : ''}
    </div>
    <div class="rejilla">
      <div class="tarjeta"><h3>Datos</h3>
        <dl class="datos">
          <dt>Km actuales</dt><dd><b>${fmt(x.kmActuales)} km</b> <small class="gris">(${esc(x.fechaKm)})</small></dd>
          <dt>Conductor</dt><dd>${esc(nombreDe(x.conductor)) || '—'}</dd>
          <dt>Estado</dt><dd>${esc(x.estado)}</dd>
          ${x.notas ? `<dt>Notas</dt><dd>${esc(x.notas)}</dd>` : ''}
        </dl></div>
      <div class="tarjeta"><h3>Contrato de renting</h3>
        <dl class="datos">
          <dt>Empresa</dt><dd>${esc(x.empresaRenting) || '—'}</dd>
          <dt>Nº contrato</dt><dd>${esc(x.numContrato) || '—'}</dd>
          <dt>Fin</dt><dd>${esc(x.finContrato) || '—'}${x.diasFinContrato !== null ? ` <small class="gris">(${x.diasFinContrato} días)</small>` : ''}</dd>
          <dt>Km contratados</dt><dd>${x.kmContratados ? fmt(x.kmContratados) : '—'}</dd>
        </dl>
        ${x.usoContrato !== null ? barra(x.usoContrato, `Usado el ${x.usoContrato}% · quedan ${fmt(num(x.kmContratados) - num(x.kmActuales))} km`) : ''}
      </div>
    </div>

    <div class="tarjeta">
      <div class="titulo-seccion"><h3>🔧 Revisiones del renting</h3>
        ${esAdmin() ? `<button class="btn peq" onclick="formRevision('${x.id}')">+ Añadir revisión</button>` : ''}</div>
      ${tabla(x.revisiones, [
        ['Revisión', r => esc(r.tipo)],
        ['Cada', r => fmt(r.intervaloKm) + ' km'],
        ['Última', r => fmt(r.ultimaKm) + ' km' + (r.ultimaFecha ? `<br><small class="gris">${esc(r.ultimaFecha)}</small>` : '')],
        ['Próxima', r => fmt(r.proximaKm) + ' km'],
        ['Faltan', r => r.faltanKm > 0 ? fmt(r.faltanKm) + ' km' : `<b class="rojo">pasada ${fmt(-r.faltanKm)} km</b>`],
        ['Estado', r => etiquetaRevision(r.estado)],
        ['', r => (esGestion() ? `<button class="btn peq" onclick="revisionHecha('${r.id}')">✔ Hecha</button> ` : '') +
          (esAdmin() ? `<button class="btn sec peq" onclick="formRevision('${x.id}','${r.id}')">Editar</button>` : '')]
      ], 'No hay revisiones configuradas.' + (esAdmin() ? ' Añade las que marca tu renting (aceite, filtros, neumáticos…).' : ''))}
    </div>

    <div class="tarjeta">
      <div class="titulo-seccion"><h3>🧰 Inventario del vehículo</h3>
        ${esGestion() ? `<button class="btn peq" onclick="formInventario('${x.id}')">+ Añadir elemento</button>` : ''}</div>
      ${tabla(x.inventario, [
        ['Elemento', i => esc(i.elemento)],
        ['Cant.', i => fmt(i.cantidad)],
        ['Estado', i => etiqueta(i.estado)],
        ['Notas', i => esc(i.notas)],
        ['', i => esGestion() ? `<button class="btn sec peq" onclick="formInventario('${x.id}','${i.id}')">Editar</button>` : '']
      ], 'Sin elementos registrados.')}
    </div>

    <div class="rejilla">
      <div class="tarjeta"><h3>📈 Historial de km</h3>
        ${tabla(hist.km, [['Fecha', h => esc(h.fecha)], ['Km', h => fmt(h.km)], ['Quién', h => esc(nombreDe(h.usuario))]], 'Sin registros.')}</div>
      <div class="tarjeta"><h3>🗂️ Revisiones hechas</h3>
        ${tabla(hist.revisiones, [['Fecha', h => esc(h.fecha.slice(0, 10))], ['Revisión', h => esc(h.tipo)], ['Km', h => fmt(h.km)], ['Notas', h => esc(h.notas)]], 'Sin registros.')}</div>
    </div>`;
  cargarFotos(v);
}

async function dialogoKm(vehiculoId) {
  const lista = (await cargarVehiculos()).filter(x => x.estado !== 'BAJA');
  if (!lista.length) return toast(esGestion() ? 'No hay vehículos dados de alta.' : 'No tienes ningún vehículo asignado.', 'error');
  const yo = Sesion.usuario().usuario;
  lista.sort((a, b) => (b.conductor === yo) - (a.conductor === yo));
  const f = formulario('Apuntar km', [
    { nombre: 'vehiculoId', etiqueta: 'Vehículo', tipo: 'select', valor: vehiculoId || lista[0].id,
      opciones: lista.map(x => ({ v: x.id, t: `${x.matricula} · ${x.marca} ${x.modelo} (${fmt(x.kmActuales)} km)` })) },
    { nombre: 'km', etiqueta: 'Km que marca el cuentakilómetros', tipo: 'number', requerido: true, extra: 'inputmode="numeric" min="0"' },
    ...(esAdmin() ? [{ nombre: 'corregir', etiqueta: 'Corregir un error (permite poner menos km)', tipo: 'checkbox' }] : [])
  ], async d => {
    await api('actualizarKm', d);
    toast('Km guardados ✔');
    estado.vehiculos = null;
    refrescar();
  });
  const ayuda = () => {
    const x = lista.find(y => y.id === f.elements.vehiculoId.value);
    f.elements.km.placeholder = 'Últimos: ' + fmt(x.kmActuales);
  };
  f.elements.vehiculoId.onchange = ayuda; ayuda();
}

function formVehiculo(id) {
  const x = id ? estado.vehiculos.find(y => y.id === id) : {};
  formulario(id ? 'Editar vehículo' : 'Nuevo vehículo', [
    { nombre: 'matricula', etiqueta: 'Matrícula', valor: x.matricula, requerido: true },
    { nombre: 'marca', etiqueta: 'Marca', valor: x.marca },
    { nombre: 'modelo', etiqueta: 'Modelo', valor: x.modelo },
    { nombre: 'conductor', etiqueta: 'Conductor habitual', tipo: 'select', valor: x.conductor, opciones: opcionesUsuarios(),
      ayuda: 'Recibirá recordatorios para apuntar los km.' },
    ...(id ? [] : [{ nombre: 'kmActuales', etiqueta: 'Km actuales', tipo: 'number', extra: 'min="0"' }]),
    { nombre: 'empresaRenting', etiqueta: 'Empresa de renting', valor: x.empresaRenting },
    { nombre: 'numContrato', etiqueta: 'Nº de contrato', valor: x.numContrato },
    { nombre: 'finContrato', etiqueta: 'Fecha fin del contrato', tipo: 'date', valor: x.finContrato },
    { nombre: 'kmContratados', etiqueta: 'Km totales contratados', tipo: 'number', valor: x.kmContratados, extra: 'min="0"' },
    { nombre: 'estado', etiqueta: 'Estado', tipo: 'select', valor: x.estado || 'ACTIVO',
      opciones: [{ v: 'ACTIVO', t: 'Activo' }, { v: 'TALLER', t: 'En taller' }, { v: 'BAJA', t: 'De baja' }] },
    { nombre: 'notas', etiqueta: 'Notas', tipo: 'textarea', valor: x.notas }
  ], async d => {
    if (id) d.id = id;
    const nuevoId = await api('guardarVehiculo', d);
    toast('Vehículo guardado ✔');
    estado.vehiculos = null;
    if (!id) location.hash = 'vehiculo/' + nuevoId; else refrescar();
  });
}

function formRevision(vehiculoId, id) {
  const x = estado.vehiculos.find(y => y.id === vehiculoId);
  const r = id ? x.revisiones.find(y => y.id === id) : {};
  formulario(id ? 'Editar revisión' : 'Nueva revisión', [
    { nombre: 'tipo', etiqueta: 'Revisión', valor: r.tipo, requerido: true, ayuda: 'Ej.: Mantenimiento renting, Aceite y filtros, Neumáticos…', extra: 'list="tipos-revision"' },
    { nombre: 'intervaloKm', etiqueta: 'Cada cuántos km', tipo: 'number', valor: r.intervaloKm, requerido: true, extra: 'min="1"' },
    { nombre: 'ultimaKm', etiqueta: 'Km de la última vez que se hizo', tipo: 'number', valor: r.ultimaKm,
      ayuda: id ? '' : 'Si lo dejas vacío se toman los km actuales.' },
    { nombre: 'ultimaFecha', etiqueta: 'Fecha de la última vez', tipo: 'date', valor: r.ultimaFecha },
    { nombre: 'notas', etiqueta: 'Notas', tipo: 'textarea', valor: r.notas }
  ], async d => {
    Object.assign(d, { vehiculoId, id });
    await api('guardarRevision', d);
    toast('Revisión guardada ✔');
    refrescar();
  });
  $('#form-modal').insertAdjacentHTML('beforeend', `<datalist id="tipos-revision">
    ${['Mantenimiento renting', 'Aceite y filtros', 'Neumáticos', 'Frenos', 'Correa de distribución', 'ITV'].map(t => `<option value="${t}">`).join('')}</datalist>`);
  if (id) {
    $('#form-modal .acciones').insertAdjacentHTML('afterbegin', '<button type="button" class="btn peligro" id="borrar-rev">Borrar</button>');
    $('#borrar-rev').onclick = async () => {
      if (!confirm('¿Borrar esta revisión?')) return;
      try { await api('borrarRevision', { id }); cerrarModal(); toast('Revisión borrada'); refrescar(); }
      catch (e) { toast(e.message, 'error'); }
    };
  }
}

function revisionHecha(id) {
  const x = estado.vehiculos.find(y => y.revisiones.some(r => r.id === id));
  const r = x.revisiones.find(y => y.id === id);
  formulario(`Revisión hecha: ${r.tipo}`, [
    { nombre: 'km', etiqueta: 'Km del vehículo al hacerla', tipo: 'number', valor: x.kmActuales, requerido: true },
    { nombre: 'notas', etiqueta: 'Notas (taller, observaciones…)', tipo: 'textarea' }
  ], async d => {
    d.id = id;
    await api('marcarRevisionHecha', d);
    toast('Revisión registrada ✔');
    refrescar();
  }, 'Registrar');
}

function formInventario(vehiculoId, id) {
  const x = estado.vehiculos.find(y => y.id === vehiculoId);
  const i = id ? x.inventario.find(y => y.id === id) : {};
  formulario(id ? 'Editar elemento' : 'Añadir al inventario', [
    { nombre: 'elemento', etiqueta: 'Elemento', valor: i.elemento, requerido: true, ayuda: 'Ej.: Extintor, Botiquín, Chaleco, Escalera…' },
    { nombre: 'cantidad', etiqueta: 'Cantidad', tipo: 'number', valor: i.cantidad || 1, extra: 'min="0"' },
    { nombre: 'estado', etiqueta: 'Estado', tipo: 'select', valor: i.estado || 'OK',
      opciones: [{ v: 'OK', t: 'OK' }, { v: 'REVISAR', t: 'Revisar' }, { v: 'DAÑADO', t: 'Dañado' }, { v: 'FALTA', t: 'Falta' }] },
    { nombre: 'notas', etiqueta: 'Notas (caducidad, nº serie…)', valor: i.notas }
  ], async d => {
    Object.assign(d, { vehiculoId, id });
    await api('guardarInventario', d);
    toast('Inventario guardado ✔');
    refrescar();
  });
  if (id) {
    $('#form-modal .acciones').insertAdjacentHTML('afterbegin', '<button type="button" class="btn peligro" id="borrar-inv">Borrar</button>');
    $('#borrar-inv').onclick = async () => {
      if (!confirm('¿Borrar este elemento?')) return;
      try { await api('borrarInventario', { id }); cerrarModal(); toast('Elemento borrado'); refrescar(); }
      catch (e) { toast(e.message, 'error'); }
    };
  }
}

// ---------- ALMACÉN ----------
async function vistaAlmacen(v, pestana) {
  const enMovimientos = pestana === 'movimientos';
  v.innerHTML = `
    <div class="titulo-seccion">
      <h2>Almacén</h2>
      <div>
        <button class="btn sec" onclick="dialogoConsumo()">Registrar consumo</button>
        ${esGestion() ? '<button class="btn" onclick="formArticulo()">+ Nuevo artículo</button>' : ''}
      </div>
    </div>
    <div class="pestanas">
      <a href="#almacen" class="${enMovimientos ? '' : 'activo'}">Stock</a>
      <a href="#almacen/movimientos" class="${enMovimientos ? 'activo' : ''}">Consumos y movimientos</a>
    </div>
    <div id="contenido-almacen"></div>`;
  const c = $('#contenido-almacen', v);
  return enMovimientos ? pintarMovimientos(c, mesActual()) : pintarStock(c);
}

async function pintarStock(c) {
  const articulos = await cargarArticulos(true);
  const categorias = [...new Set(articulos.map(a => a.categoria).filter(Boolean))].sort();
  c.innerHTML = `
    <div class="filtros">
      <input type="search" id="buscar-art" placeholder="🔍 Buscar por nombre, código o ubicación">
      <select id="cat-art"><option value="">Todas las categorías</option>${categorias.map(k => `<option>${esc(k)}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" id="bajo-art"> Solo stock bajo</label>
      ${esGestion() ? '<label class="check"><input type="checkbox" id="inact-art"> Ver inactivos</label>' : ''}
    </div>
    <div id="tabla-art"></div>`;
  const pintar = () => {
    const q = $('#buscar-art', c).value.toLowerCase();
    const cat = $('#cat-art', c).value;
    const bajo = $('#bajo-art', c).checked;
    const inactivos = $('#inact-art', c)?.checked;
    const lista = articulos.filter(a =>
      (inactivos || a.activo !== 'NO') &&
      (!cat || a.categoria === cat) &&
      (!bajo || (num(a.stockMinimo) > 0 && num(a.stock) <= num(a.stockMinimo))) &&
      (!q || [a.descripcion, a.codigo, a.ubicacion].join(' ').toLowerCase().includes(q))
    ).sort((a, b) => a.descripcion.localeCompare(b.descripcion));
    $('#tabla-art', c).innerHTML = tabla(lista, [
      ['Código', a => esc(a.codigo)],
      ['Material', a => esc(a.descripcion) + (a.activo === 'NO' ? ' ' + etiqueta('Inactivo', 'gris') : '')],
      ['Categoría', a => esc(a.categoria)],
      ['Stock', a => `<b class="${num(a.stockMinimo) > 0 && num(a.stock) <= num(a.stockMinimo) ? 'rojo' : ''}">${fmt(a.stock)}</b> ${esc(a.unidad)}`],
      ['Mín.', a => fmt(a.stockMinimo)],
      ['Ubicación', a => esc(a.ubicacion)],
      ['', a => `<div class="botonera">
        <button class="btn peq" onclick="dialogoConsumo('${a.id}')">Consumir</button>
        <button class="btn sec peq" onclick="dialogoSolicitud('${a.id}')">Pedir</button>
        ${esGestion() ? `<button class="btn sec peq" onclick="dialogoMovimiento('${a.id}','ENTRADA')">Entrada</button>
        <button class="btn sec peq" onclick="dialogoMovimiento('${a.id}','AJUSTE')">Recuento</button>
        <button class="btn sec peq" onclick="formArticulo('${a.id}')">Editar</button>` : ''}</div>`]
    ], articulos.length ? 'Ningún artículo coincide con el filtro.' : 'El almacén está vacío. Da de alta artículos con "+ Nuevo artículo".');
  };
  ['buscar-art', 'cat-art', 'bajo-art', 'inact-art'].forEach(idEl => { const el = $('#' + idEl, c); if (el) el.oninput = pintar; });
  pintar();
}

async function pintarMovimientos(c, mes) {
  const d = await api('listarMovimientos', { mes });
  const TIPO = { ENTRADA: ['Entrada', 'ok'], SALIDA: ['Consumo', 'aviso'], AJUSTE: ['Recuento', 'gris'] };
  c.innerHTML = `
    <div class="filtros"><label>Mes <input type="month" id="mes-mov" value="${d.mes}"></label></div>
    <div class="rejilla">
      <div class="tarjeta"><h3>Consumo de ${esc(nombreMes(d.mes))}</h3>
        ${tabla(d.consumo, [['Material', x => esc(x.descripcion)], ['Consumido', x => `<b>${fmt(x.cantidad)}</b> ${esc(x.unidad)}`]], 'Sin consumos este mes.')}</div>
    </div>
    <div class="tarjeta"><h3>Todos los movimientos</h3>
      ${tabla(d.movimientos, [
        ['Fecha', m => esc(m.fecha)],
        ['Tipo', m => etiqueta(...(TIPO[m.tipo] || [m.tipo]))],
        ['Material', m => esc(m.descripcion)],
        ['Cantidad', m => `${num(m.cantidad) > 0 && m.tipo === 'AJUSTE' ? '+' : ''}${fmt(m.cantidad)} ${esc(m.unidad)}`],
        ['Vehículo', m => esc(m.matricula)],
        ['Quién', m => esc(nombreDe(m.usuario))],
        ['Motivo', m => esc(m.motivo)]
      ], 'Sin movimientos este mes.')}</div>`;
  $('#mes-mov', c).onchange = e => pintarMovimientos(c, e.target.value || mesActual());
}

async function dialogoConsumo(articuloId) {
  const [articulos, vehiculos] = await Promise.all([cargarArticulos(), cargarVehiculos()]);
  const disponibles = articulos.filter(a => a.activo !== 'NO').sort((a, b) => a.descripcion.localeCompare(b.descripcion));
  if (!disponibles.length) return toast('El almacén está vacío.', 'error');
  formulario('Registrar consumo', [
    { nombre: 'articuloId', etiqueta: 'Material', tipo: 'select', valor: articuloId,
      opciones: disponibles.map(a => ({ v: a.id, t: `${a.descripcion} (quedan ${fmt(a.stock)} ${a.unidad})` })) },
    { nombre: 'cantidad', etiqueta: 'Cantidad usada', tipo: 'number', requerido: true, extra: 'min="0" step="any" inputmode="decimal"' },
    { nombre: 'vehiculoId', etiqueta: 'Vehículo (opcional)', tipo: 'select',
      opciones: [{ v: '', t: '— Ninguno —' }].concat(vehiculos.filter(x => x.estado !== 'BAJA').map(x => ({ v: x.id, t: x.matricula }))) },
    { nombre: 'motivo', etiqueta: 'Para qué (obra, avería…)' }
  ], async d => {
    d.tipo = 'SALIDA';
    await api('registrarMovimiento', d);
    toast('Consumo registrado ✔');
    estado.articulos = null;
    refrescar();
  }, 'Registrar');
}

function dialogoMovimiento(articuloId, tipo) {
  const a = estado.articulos.find(x => x.id === articuloId);
  const entrada = tipo === 'ENTRADA';
  formulario(`${entrada ? 'Entrada' : 'Recuento'}: ${a.descripcion}`, [
    { nombre: 'cantidad', etiqueta: entrada ? 'Cantidad que entra' : `Cantidad real contada (ahora pone ${fmt(a.stock)})`,
      tipo: 'number', requerido: true, extra: 'min="0" step="any" inputmode="decimal"' },
    { nombre: 'motivo', etiqueta: 'Motivo / nº albarán' }
  ], async d => {
    Object.assign(d, { articuloId, tipo });
    await api('registrarMovimiento', d);
    toast('Movimiento guardado ✔');
    refrescar();
  });
}

function formArticulo(id) {
  const a = id ? estado.articulos.find(x => x.id === id) : {};
  formulario(id ? 'Editar artículo' : 'Nuevo artículo', [
    { nombre: 'descripcion', etiqueta: 'Descripción', valor: a.descripcion, requerido: true },
    { nombre: 'codigo', etiqueta: 'Código / referencia', valor: a.codigo },
    { nombre: 'categoria', etiqueta: 'Categoría', valor: a.categoria, ayuda: 'Ej.: Tornillería, EPIs, Eléctrico…',
      extra: 'list="categorias-art"' },
    { nombre: 'unidad', etiqueta: 'Unidad', valor: a.unidad || 'ud', ayuda: 'ud, m, kg, caja, rollo…' },
    ...(id ? [] : [{ nombre: 'stockInicial', etiqueta: 'Stock inicial', tipo: 'number', extra: 'min="0" step="any"' }]),
    { nombre: 'stockMinimo', etiqueta: 'Stock mínimo (aviso)', tipo: 'number', valor: a.stockMinimo, extra: 'min="0" step="any"',
      ayuda: 'Cuando el stock baje hasta aquí, se avisará.' },
    { nombre: 'ubicacion', etiqueta: 'Ubicación', valor: a.ubicacion, ayuda: 'Ej.: Estantería 3, balda 2' },
    ...(id ? [{ nombre: 'activo', etiqueta: 'Activo', tipo: 'select', valor: a.activo || 'SI',
      opciones: [{ v: 'SI', t: 'Sí' }, { v: 'NO', t: 'No (ya no se usa)' }] }] : [])
  ], async d => {
    if (id) d.id = id;
    await api('guardarArticulo', d);
    toast('Artículo guardado ✔');
    refrescar();
  });
  const categorias = [...new Set((estado.articulos || []).map(x => x.categoria).filter(Boolean))];
  $('#form-modal').insertAdjacentHTML('beforeend', `<datalist id="categorias-art">${categorias.map(k => `<option value="${esc(k)}">`).join('')}</datalist>`);
}

// ---------- SOLICITUDES ----------
async function vistaSolicitudes(v) {
  v.innerHTML = `
    <div class="titulo-seccion">
      <h2>Solicitudes de material</h2>
      <button class="btn" onclick="dialogoSolicitud()">🛒 Solicitar material</button>
    </div>
    <div class="filtros">
      <label>Mes <input type="month" id="mes-sol" value="${mesActual()}"></label>
      <label class="check"><input type="checkbox" id="abiertas-sol"> Ver todas las abiertas (cualquier mes)</label>
      <label class="check"><input type="checkbox" id="mias-sol"> Solo las mías</label>
    </div>
    <div id="tabla-sol"></div>`;
  // Guardamos los elementos de ESTA pantalla (buscando dentro de v, no en toda la página)
  const mesEl = $('#mes-sol', v), abiertasEl = $('#abiertas-sol', v), miasEl = $('#mias-sol', v), tablaEl = $('#tabla-sol', v);
  const pintar = async () => {
    const abiertas = abiertasEl.checked;
    const solo_mias = miasEl.checked;
    mesEl.disabled = abiertas;
    let lista = await api('listarSolicitudes', abiertas ? { abiertas: true } : { mes: mesEl.value || mesActual() });
    if (solo_mias) lista = lista.filter(s => s.usuario === Sesion.usuario().usuario);
    tablaEl.innerHTML = tabla(lista, [
      ['Fecha', s => esc(s.fecha.slice(0, 10))],
      ['Quién', s => esc(s.nombre)],
      ['Material', s => esc(s.descripcion) + (s.articuloId ? '' : ' ' + etiqueta('Nuevo', 'nuevo')) + (s.motivo ? `<br><small class="gris">${esc(s.motivo)}</small>` : '')],
      ['Pedido', s => fmt(s.cantidad)],
      ['Recibido', s => fmt(s.recibido)],
      ['Estado', s => etiqueta(s.estado) + (s.notas ? `<br><small class="gris">${esc(s.notas)}</small>` : '')],
      ['', s => esGestion() ? `<button class="btn sec peq" onclick="dialogoEstado(${esc(JSON.stringify(s))})">Gestionar</button>` : '']
    ], 'No hay solicitudes.');
  };
  [mesEl, abiertasEl, miasEl].forEach(el => { el.onchange = () => pintar().catch(e => toast(e.message, 'error')); });
  await pintar();
}

async function dialogoSolicitud(articuloId) {
  const articulos = (await cargarArticulos()).filter(a => a.activo !== 'NO').sort((a, b) => a.descripcion.localeCompare(b.descripcion));
  const f = formulario('Solicitar material', [
    { nombre: 'articuloId', etiqueta: 'Material', tipo: 'select', valor: articuloId || '',
      opciones: [{ v: '', t: '➕ Material nuevo (no está en el almacén)' }]
        .concat(articulos.map(a => ({ v: a.id, t: `${a.descripcion} (hay ${fmt(a.stock)} ${a.unidad})` }))) },
    { nombre: 'descripcion', etiqueta: 'Describe el material', requerido: true, ayuda: 'Marca, medida, referencia… cuanto más claro, mejor.' },
    { nombre: 'cantidad', etiqueta: 'Cantidad', tipo: 'number', requerido: true, extra: 'min="0" step="any" inputmode="decimal"' },
    { nombre: 'motivo', etiqueta: 'Para qué lo necesitas', tipo: 'textarea' }
  ], async d => {
    if (d.articuloId) delete d.descripcion;
    await api('crearSolicitud', d);
    toast('Solicitud enviada ✔ Se ha avisado al almacén.');
    if (location.hash.startsWith('#solicitudes') || location.hash === '' || location.hash === '#inicio') refrescar();
  }, 'Enviar solicitud');
  const cambiar = () => mostrarCampo(f, 'descripcion', !f.elements.articuloId.value);
  f.elements.articuloId.onchange = cambiar;
  cambiar();
}

function dialogoEstado(s) {
  const opciones = [
    { v: 'PENDIENTE', t: 'Pendiente' },
    { v: 'PEDIDA', t: 'Pedida al proveedor' },
    ...(s.articuloId ? [{ v: 'ENTREGADA', t: 'Entregada desde almacén (descuenta stock)' }] : []),
    { v: 'RECHAZADA', t: 'Rechazada' }
  ];
  abrirModal('Gestionar solicitud', `
    <p><b>${esc(s.cantidad)} × ${esc(s.descripcion)}</b><br><small class="gris">Pedido por ${esc(s.nombre)} el ${esc(s.fecha)}</small></p>
    <div id="hueco-form"></div>`);
  const hueco = $('#hueco-form');
  hueco.innerHTML = `<form id="form-estado">
    ${campoHTML({ nombre: 'estado', etiqueta: 'Nuevo estado', tipo: 'select', valor: s.estado, opciones })}
    ${campoHTML({ nombre: 'notas', etiqueta: 'Nota para el solicitante', valor: s.notas })}
    <div class="acciones">
      <button type="button" class="btn sec" onclick="cerrarModal(); dialogoRecepcion(${esc(JSON.stringify(s))})">📬 Ha llegado</button>
      <button class="btn">Guardar</button>
    </div></form>`;
  $('#form-estado').onsubmit = async e => {
    e.preventDefault();
    const el = e.target.elements;
    try {
      await api('cambiarEstadoSolicitud', { id: s.id, estado: el.estado.value, notas: el.notas.value });
      cerrarModal(); toast('Solicitud actualizada ✔'); estado.articulos = null; refrescar();
    } catch (err) { toast(err.message, 'error'); }
  };
}

// ---------- RECEPCIÓN DE MERCANCÍA ----------
async function vistaRecepcion(v, mesParam) {
  const mes = /^\d{4}-\d{2}$/.test(mesParam || '') ? mesParam : mesActual();
  const d = await api('resumenRecepcion', { mes });
  const t = d.totales;
  const pendiente = s => Math.max(0, num(s.cantidad) - num(s.recibido));
  v.innerHTML = `
    <div class="titulo-seccion">
      <h2>Recepción de mercancía</h2>
      ${esGestion() ? '<button class="btn" onclick="dialogoRecepcion()">📬 Recepción sin solicitud</button>' : ''}
    </div>
    <div class="filtros"><label>Mes <input type="month" id="mes-rec" value="${d.mes}"></label></div>
    <div class="cifras">
      <div class="cifra"><b>${t.solicitadas}</b><span>Solicitado</span></div>
      <div class="cifra ok"><b>${t.completas}</b><span>Completo</span></div>
      <div class="cifra aviso"><b>${t.parciales}</b><span>Llegó a medias</span></div>
      <div class="cifra mal"><b>${t.sinRecibir}</b><span>Sin llegar</span></div>
    </div>
    <div class="tarjeta"><h3>Solicitado en ${esc(nombreMes(d.mes))} frente a lo que ha llegado</h3>
      ${tabla(d.solicitudes, [
        ['Fecha', s => esc(s.fecha.slice(0, 10))],
        ['Quién', s => esc(s.nombre)],
        ['Material', s => esc(s.descripcion) + (s.articuloId ? '' : ' ' + etiqueta('Nuevo', 'nuevo'))],
        ['Pedido', s => fmt(s.cantidad)],
        ['Llegado', s => fmt(s.recibido)],
        ['Diferencia', s => s.estado === 'ENTREGADA' ? '<span class="gris">desde stock</span>'
          : s.diferencia < 0 ? `<b class="rojo">${fmt(s.diferencia)}</b>` : s.diferencia > 0 ? `<b>+${fmt(s.diferencia)}</b>` : '✔'],
        ['Estado', s => etiqueta(s.estado)],
        ['', s => esGestion() && pendiente(s) > 0 && !['RECHAZADA', 'ENTREGADA'].includes(s.estado)
          ? `<button class="btn peq" onclick="dialogoRecepcion(${esc(JSON.stringify(s))})">Recepcionar</button>` : '']
      ], 'No se solicitó nada este mes.')}
    </div>
    <div class="tarjeta"><h3>Todo lo que ha llegado en ${esc(nombreMes(d.mes))}</h3>
      ${tabla(d.recepciones, [
        ['Fecha', r => esc(r.fecha)],
        ['Material', r => esc(r.descripcion)],
        ['Cantidad', r => fmt(r.cantidad)],
        ['Albarán', r => esc(r.albaran)],
        ['Origen', r => r.solicitudId ? 'Solicitud' : '<span class="gris">Sin solicitud</span>'],
        ['Recibió', r => esc(r.nombre)],
        ['Notas', r => esc(r.notas)]
      ], 'No ha llegado nada este mes.')}
    </div>`;
  $('#mes-rec', v).onchange = e => { location.hash = 'recepcion/' + (e.target.value || mesActual()); };
}

async function dialogoRecepcion(s) {
  if (s) {
    const falta = Math.max(0, num(s.cantidad) - num(s.recibido));
    const f = formulario(`Recepcionar: ${s.descripcion}`, [
      { nombre: 'cantidad', etiqueta: `Cantidad que ha llegado (pedido ${fmt(s.cantidad)}, ya llegado ${fmt(s.recibido)})`, tipo: 'number',
        valor: falta || '', requerido: true, extra: 'min="0" step="any" inputmode="decimal"' },
      { nombre: 'albaran', etiqueta: 'Nº de albarán' },
      ...(s.articuloId ? [] : [
        { nombre: 'crearArticulo', etiqueta: 'Dar de alta este material en el almacén', tipo: 'checkbox', valor: true },
        { nombre: 'categoria', etiqueta: 'Categoría' },
        { nombre: 'unidad', etiqueta: 'Unidad', valor: 'ud' }
      ]),
      { nombre: 'notas', etiqueta: 'Notas (roto, distinto a lo pedido…)', tipo: 'textarea' }
    ], async d => {
      d.solicitudId = s.id;
      await api('registrarRecepcion', d);
      toast('Recepción registrada ✔ El stock se ha actualizado.');
      estado.articulos = null;
      refrescar();
    }, 'Registrar recepción');
    if (!s.articuloId) {
      const c = () => ['categoria', 'unidad'].forEach(n => mostrarCampo(f, n, f.elements.crearArticulo.checked));
      f.elements.crearArticulo.onchange = c; c();
    }
    return;
  }
  // Recepción sin solicitud previa
  const articulos = (await cargarArticulos()).filter(a => a.activo !== 'NO').sort((a, b) => a.descripcion.localeCompare(b.descripcion));
  const f = formulario('Recepción sin solicitud', [
    { nombre: 'articuloId', etiqueta: 'Material', tipo: 'select',
      opciones: [{ v: '', t: '➕ Material nuevo / no está en el almacén' }].concat(articulos.map(a => ({ v: a.id, t: a.descripcion }))) },
    { nombre: 'descripcion', etiqueta: 'Descripción del material', requerido: true },
    { nombre: 'crearArticulo', etiqueta: 'Dar de alta en el almacén', tipo: 'checkbox', valor: true },
    { nombre: 'categoria', etiqueta: 'Categoría' },
    { nombre: 'unidad', etiqueta: 'Unidad', valor: 'ud' },
    { nombre: 'cantidad', etiqueta: 'Cantidad que ha llegado', tipo: 'number', requerido: true, extra: 'min="0" step="any" inputmode="decimal"' },
    { nombre: 'albaran', etiqueta: 'Nº de albarán' },
    { nombre: 'notas', etiqueta: 'Notas', tipo: 'textarea' }
  ], async d => {
    if (d.articuloId) { delete d.descripcion; d.crearArticulo = false; }
    await api('registrarRecepcion', d);
    toast('Recepción registrada ✔');
    estado.articulos = null;
    refrescar();
  }, 'Registrar recepción');
  const c = () => {
    const nuevo = !f.elements.articuloId.value;
    mostrarCampo(f, 'descripcion', nuevo);
    mostrarCampo(f, 'crearArticulo', nuevo);
    ['categoria', 'unidad'].forEach(n => mostrarCampo(f, n, nuevo && f.elements.crearArticulo.checked));
  };
  f.elements.articuloId.onchange = c;
  f.elements.crearArticulo.onchange = c;
  c();
}

// ---------- USUARIOS (solo administrador) ----------
async function vistaUsuarios(v) {
  if (!esAdmin()) throw new Error('Solo el administrador puede ver esta sección.');
  const lista = await api('listarUsuarios');
  v.innerHTML = `
    <div class="titulo-seccion"><h2>Usuarios</h2><button class="btn" onclick="formUsuario()">+ Nuevo usuario</button></div>
    <div class="tarjeta">
      ${tabla(lista, [
        ['Usuario', u => `<b>${esc(u.usuario)}</b>`],
        ['Nombre', u => esc(u.nombre)],
        ['Correo', u => esc(u.email)],
        ['Rol', u => esc(ROLES[u.rol] || u.rol)],
        ['Estado', u => u.activo === 'SI' ? etiqueta('Activo', 'ok') : etiqueta('Inactivo', 'gris')],
        ['', u => `<div class="botonera">
          <button class="btn sec peq" onclick="formUsuario(${esc(JSON.stringify(u))})">Editar</button>
          <button class="btn sec peq" onclick="restablecerClave('${esc(u.usuario)}')">🔑 Restablecer clave</button></div>`]
      ])}
    </div>
    <div class="tarjeta ayuda">
      <b>Roles:</b> <b>Administrador</b> puede hacer todo. <b>Almacén</b> gestiona stock, solicitudes, recepciones, inventario y revisiones hechas.
      <b>Usuario</b> consulta, apunta km, registra consumos y solicita material.
    </div>`;
}

function formUsuario(u) {
  const nuevo = !u;
  u = u || {};
  formulario(nuevo ? 'Nuevo usuario' : 'Editar usuario', [
    { nombre: 'usuario', etiqueta: 'Usuario (para entrar)', valor: u.usuario, requerido: true,
      extra: nuevo ? 'autocapitalize="none"' : 'readonly', ayuda: nuevo ? 'Sin espacios ni tildes. Ej.: jgarcia' : '' },
    { nombre: 'nombre', etiqueta: 'Nombre y apellidos', valor: u.nombre, requerido: true },
    { nombre: 'email', etiqueta: 'Correo', tipo: 'email', valor: u.email, ayuda: 'Para avisos y para recuperar la contraseña.' },
    { nombre: 'rol', etiqueta: 'Rol', tipo: 'select', valor: u.rol || 'usuario',
      opciones: Object.keys(ROLES).map(r => ({ v: r, t: ROLES[r] })) },
    { nombre: 'activo', etiqueta: 'Estado', tipo: 'select', valor: u.activo || 'SI', opciones: [{ v: 'SI', t: 'Activo' }, { v: 'NO', t: 'Inactivo (no puede entrar)' }] }
  ], async d => {
    const r = await api('guardarUsuario', d);
    estado.nombres[r.usuario] = d.nombre;
    localStorage.setItem('nombres', JSON.stringify(estado.nombres));
    refrescar();
    if (r.claveTemporal) setTimeout(() => mostrarClaveTemporal(r.usuario, r.claveTemporal, d.email), 50);
    else toast('Usuario guardado ✔');
  });
}

async function restablecerClave(usuario) {
  if (!confirm(`¿Poner una contraseña temporal nueva a "${usuario}"? Su contraseña actual dejará de funcionar.`)) return;
  try {
    const r = await api('restablecerClaveUsuario', { usuario });
    mostrarClaveTemporal(r.usuario, r.claveTemporal, true);
  } catch (e) { toast(e.message, 'error'); }
}

function mostrarClaveTemporal(usuario, clave, conCorreo) {
  abrirModal('Contraseña temporal', `
    <p>Pásale estos datos a la persona. Al entrar, la web le pedirá que cree su propia contraseña.</p>
    <div class="clave-temporal">Usuario: <b>${esc(usuario)}</b><br>Contraseña: <b>${esc(clave)}</b></div>
    ${conCorreo ? '<p class="gris">Si tiene correo configurado, también se la hemos enviado.</p>' : ''}
    <div class="acciones"><button class="btn" onclick="cerrarModal()">Entendido</button></div>`);
}

// ---------- ARRANQUE ----------
arrancar();
