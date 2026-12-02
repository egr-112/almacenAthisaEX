// ============================================================
//  CONEXIÓN CON GOOGLE APPS SCRIPT
//  Todas las peticiones pasan por la función api(accion, datos).
//  Ejemplo: const vehiculos = await api('listarVehiculos');
// ============================================================

// La sesión se guarda en el navegador para no tener que entrar cada vez
const Sesion = {
  get token() { return localStorage.getItem('token'); },
  usuario() { return JSON.parse(localStorage.getItem('usuario') || 'null'); },
  guardar(token, usuario) {
    if (token) localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
  },
  borrar() {
    ['token', 'usuario', 'nombres'].forEach(k => localStorage.removeItem(k));
    try { sessionStorage.clear(); } catch (e) { /* nada */ }
  }
};

async function api(accion, datos = {}, opciones = {}) {
  if (!CONFIG.API_URL || CONFIG.API_URL.startsWith('PEGA')) {
    throw new Error('Falta poner la dirección de Apps Script en js/config.js (API_URL).');
  }
  if (!opciones.silencioso) cargando(true);
  try {
    // "text/plain" evita un paso extra del navegador (CORS) que Apps Script no admite
    const respuesta = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(accion === '__lote__' ? { lote: datos, token: Sesion.token } : { accion, datos, token: Sesion.token })
    });
    const json = await respuesta.json();
    if (!json.ok) {
      if (json.error === 'SESION_CADUCADA') {
        Sesion.borrar();
        mostrarLogin();
        throw new Error('Tu sesión ha caducado. Vuelve a entrar.');
      }
      throw new Error(json.error);
    }
    return json.datos;
  } catch (err) {
    if (err instanceof TypeError) throw new Error('No se puede conectar con el servidor. Revisa tu conexión o la API_URL.');
    throw err;
  } finally {
    if (!opciones.silencioso) cargando(false);
  }
}

// Varias peticiones en UNA sola llamada (mucho más rápido que hacerlas una a una).
// Devuelve una lista con { ok, datos } o { ok:false, error } para cada una.
async function apiLote(lista, opciones = {}) {
  return api('__lote__', lista, opciones);
}
