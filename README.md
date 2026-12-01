# 📦 Web Almacén ATHISA

Web interna para gestionar **vehículos de renting**, **almacén**, **solicitudes de material** y **recepción de mercancía**.
Funciona con **GitHub Pages** (la web) y **Google Sheets** (la base de datos), unidos por un pequeño programa de **Google Apps Script**.

```
Navegador  ──►  Web en GitHub Pages  ──►  Google Apps Script  ──►  Google Sheets
(móvil/PC)      (index.html, js, css)     (Codigo.gs: login,       (una pestaña
                                           permisos, avisos)        por tabla)
```

---

## 📁 Qué hay en cada archivo

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página. Casi vacía: el contenido lo dibuja `app.js`. |
| `css/estilos.css` | Colores y aspecto. Los colores principales están arriba del todo (`:root`). |
| `js/config.js` | **El único archivo que tienes que tocar**: la dirección de tu Apps Script. |
| `js/api.js` | Envía las peticiones al Apps Script y recibe las respuestas. |
| `js/app.js` | Todas las pantallas: inicio, vehículos, almacén, solicitudes, recepción y usuarios. |
| `apps-script/Codigo.gs` | El "servidor". **No funciona desde GitHub**: se pega en tu hoja de Google (paso 2). Lo guardamos aquí como copia. |

---

## 🚀 Puesta en marcha (unos 20 minutos)

### Paso 1 · Crear la hoja de Google
1. Entra en <https://sheets.new> con tu cuenta de Gmail.
2. Ponle un nombre arriba a la izquierda, por ejemplo **BD Almacén ATHISA**.

> No hace falta crear pestañas ni columnas: lo hace el script automáticamente.

### Paso 2 · Pegar el script
1. En la hoja: menú **Extensiones → Apps Script**.
2. Borra lo que aparece (`function myFunction() {}`).
3. Abre `apps-script/Codigo.gs` de este proyecto, copia **todo** y pégalo.
4. Pulsa el icono 💾 **Guardar**.
5. Arriba, en el desplegable de funciones, elige **`instalar`** y pulsa **▶ Ejecutar**.
6. Google te pedirá permisos (es normal: es tu propio script):
   - **Revisar permisos** → elige tu cuenta.
   - Aparece *"Google no ha verificado esta aplicación"* → **Configuración avanzada** → **Ir a … (no seguro)** → **Permitir**.
7. Abajo, en el **Registro de ejecución**, verás:
   ```
   Usuario: admin
   Contraseña temporal: XXXXXXXXXX
   ```
   **📝 Apúntala.** La necesitarás para entrar la primera vez.
8. Vuelve a la hoja y recárgala (F5): verás las pestañas creadas y un menú nuevo **🔧 Gestión web**.

### Paso 3 · Publicar el script como "aplicación web"
1. En Apps Script, arriba a la derecha: **Implementar → Nueva implementación**.
2. Pulsa la ⚙️ junto a *Seleccionar tipo* → **Aplicación web**.
3. Rellena:
   - **Descripción:** `v1`
   - **Ejecutar como:** **Yo** (tu cuenta)
   - **Quién tiene acceso:** **Cualquier usuario**
4. **Implementar** → copia la **URL de la aplicación web** (termina en `/exec`).
5. Compruébalo: pega esa URL en el navegador. Debe aparecer: `✅ API de Almacén ATHISA funcionando.`

> **¿"Cualquier usuario" es peligroso?** No: cualquiera puede *llamar* a la dirección, pero sin usuario y contraseña el script no devuelve ningún dato. La hoja sigue siendo privada.

### Paso 4 · Activar los avisos diarios
En la hoja: **🔧 Gestión web → 2. Activar aviso diario (7:00)**.
Cada mañana revisará revisiones, km del renting, fin de contrato, stock bajo y recordará a los conductores que apunten los km.

### Paso 5 · Poner la URL en la web
1. Abre `js/config.js` y cambia:
   ```js
   API_URL: 'PEGA_AQUI_LA_URL_DE_TU_APPS_SCRIPT',
   ```
   por tu URL (entre comillas):
   ```js
   API_URL: 'https://script.google.com/macros/s/AKfy.../exec',
   ```

### Paso 6 · Subirlo a GitHub
1. Entra en <https://github.com> → botón **New** (nuevo repositorio).
2. Nombre: `web-almacen` · **Public** · **Create repository**.
3. En la página del repositorio vacío: **uploading an existing file**.
4. Arrastra **el contenido** de esta carpeta: `index.html`, `README.md` y las carpetas `css`, `js` y `apps-script`.
   *(Arrastra las carpetas enteras desde el explorador de archivos: GitHub mantiene la estructura).*
5. Abajo, en *Commit changes*, escribe `Primera versión` → **Commit changes**.

> Un **commit** es como una "foto" del proyecto en un momento. GitHub guarda todas las fotos, así que siempre puedes volver atrás.

### Paso 7 · Activar GitHub Pages
1. En el repositorio: **Settings → Pages**.
2. **Source:** *Deploy from a branch* · **Branch:** `main` y carpeta `/ (root)` → **Save**.
3. Espera 1-2 minutos y recarga. Arriba saldrá: *Your site is live at* `https://TU-USUARIO.github.io/web-almacen/`
4. (Opcional) Pega esa dirección en `URL_WEB` de `Codigo.gs` para que salga en los correos.

### Paso 8 · Primer acceso
1. Abre tu web → usuario `admin` y la contraseña temporal del paso 2.
2. Te pedirá crear tu propia contraseña (mínimo 8 caracteres).
3. Ve a **👥 Usuarios → + Nuevo usuario** y da de alta a tus compañeros (con correo, para avisos y para recuperar la contraseña).
   La web te mostrará su contraseña temporal; si tienen correo, también se la envía.
4. **🚐 Vehículos → + Nuevo vehículo**: matrícula, conductor, km, datos del renting.
5. Dentro de cada vehículo: **+ Añadir revisión** (lo que marca tu renting: cada cuántos km) e **inventario**.
6. **📦 Almacén → + Nuevo artículo** con su stock inicial y stock mínimo.

---

## 👥 Roles

| Puede… | Usuario | Almacén | Admin |
|---|:-:|:-:|:-:|
| Ver vehículos, almacén, solicitudes y recepción | ✅ | ✅ | ✅ |
| Apuntar km y registrar consumos | ✅ | ✅ | ✅ |
| Solicitar material | ✅ | ✅ | ✅ |
| Entradas, recuentos y alta de artículos | | ✅ | ✅ |
| Gestionar solicitudes y recepcionar mercancía | | ✅ | ✅ |
| Inventario de vehículos y marcar revisiones hechas | | ✅ | ✅ |
| Alta/edición de vehículos y revisiones | | | ✅ |
| Usuarios y restablecer contraseñas | | | ✅ |

---

## 🔄 Cómo funciona el día a día

- **Solicitar material:** botón *🛒 Solicitar material*. Se elige un artículo del almacén o *Material nuevo* si no existe. El almacén recibe un aviso (web + correo).
- **Gestionar solicitud** (almacén): *Pedida al proveedor*, *Entregada desde almacén* (descuenta stock) o *Rechazada*. El solicitante recibe aviso.
- **Recepción:** cuando llega algo, *Recepcionar*: se indica la cantidad que llegó y el albarán. El stock sube solo y, si era material nuevo, se da de alta en el almacén.
  La pantalla **📬 Recepción** muestra por mes *lo que se pidió frente a lo que llegó* (completo, a medias, sin llegar).
- **Revisiones:** cada revisión se calcula como *km de la última + intervalo*. 🟡 *Próxima* cuando faltan menos de 1.000 km (configurable en `MARGEN_KM_AVISO`), 🔴 *Vencida* si se pasó.
- **Avisos:** la 🔔 de la web muestra los avisos; además llegan por correo desde tu Gmail.

---

## 🔑 Recuperar contraseñas

Hay **tres formas**:

1. **El propio usuario** (si tiene correo): en la pantalla de acceso, *He olvidado mi contraseña* → recibe un código de 6 cifras (válido 15 min) → crea una nueva.
2. **El admin desde la web:** *👥 Usuarios → 🔑 Restablecer clave* → le da una contraseña temporal.
3. **Script de restauración** (por si el admin se queda fuera):
   - En la hoja: **🔧 Gestión web → 🔑 Restaurar contraseña de un usuario** → escribe el usuario → te muestra la contraseña temporal.
   - O en el editor de Apps Script: cambia `USUARIO_A_RESTAURAR` (arriba del todo), elige `restaurarClave` y pulsa ▶ **Ejecutar**. La clave sale en el *Registro de ejecución*.
   - Si el usuario `admin` se hubiera borrado, el script lo vuelve a crear.

Tras 5 intentos fallidos, un usuario queda bloqueado 15 minutos (restaurar su contraseña lo desbloquea).

---

## ✏️ Cómo hacer cambios (y aprender)

**Cambios en la web** (`index.html`, `css`, `js`):
1. En GitHub abre el archivo → ✏️ (lápiz) → edita → **Commit changes**.
2. En 1-2 minutos está publicado. Si no ves el cambio, recarga con **Ctrl + F5**.

**Cambios en el script** (`Codigo.gs`):
1. Edita en Apps Script y guarda 💾.
2. ⚠️ **Muy importante:** **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar.**
   Si no lo haces, la web sigue usando la versión antigua. (La URL no cambia.)
3. Copia el código también en `apps-script/Codigo.gs` de GitHub para tenerlo guardado.

**Ideas para practicar:**
- Cambiar los colores en `css/estilos.css` (`--primario`, `--acento`).
- Cambiar `MARGEN_KM_AVISO` o `DIAS_RECORDAR_KM` en `Codigo.gs`.
- Añadir una columna nueva: añádela en `TABLAS` (Codigo.gs), ejecuta `instalar` y muéstrala en `app.js`.
- Más adelante: instalar **GitHub Desktop** para trabajar con los archivos en tu ordenador y subirlos con un clic.

---

## 🛠️ Problemas frecuentes

| Problema | Solución |
|---|---|
| *Falta poner la dirección de Apps Script en js/config.js* | No has cambiado `API_URL` (paso 5). |
| *No se puede conectar con el servidor* | La URL debe terminar en `/exec` y el acceso debe ser **Cualquier usuario** (paso 3). |
| He cambiado el script y no se nota | Falta **Nueva versión** en *Gestionar implementaciones*. |
| *Falta la pestaña "…"* | Menú **🔧 Gestión web → 1. Instalar / reparar pestañas**. |
| No llegan los correos | Mira en spam. Gmail permite unos 100 correos al día desde scripts (de sobra para 6 personas). |
| La web sale en blanco | Pulsa F12 → pestaña *Console* y mira el error en rojo. Suele ser un fallo al editar `config.js` (falta una comilla o coma). |

---

## 🔒 Seguridad (resumen)

- Las contraseñas **nunca se guardan**: se guarda una huella cifrada (SHA-256 con sal), por eso en la hoja verás columnas `hash` y `sal` ilegibles.
- El repositorio es público: **cualquiera puede ver el código, pero no los datos**, que están en tu hoja privada.
- **No compartas la hoja de Google** con nadie: los compañeros entran solo por la web.
- No toques a mano las pestañas `Sesiones` y `Codigos` (están ocultas).
- Puedes editar datos directamente en la hoja si lo necesitas (por ejemplo, corregir un error), pero mejor desde la web para que quede registro.
