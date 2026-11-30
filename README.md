# Smart Depot · Reposición automática

Aprende cada cuánto te compra cada cliente cada producto y le avisa **antes** de que se quede sin, preguntándole si quiere que le envíes más. Así se repone stock sin mandar a nadie a preguntar.

## Cómo funciona

1. Un cliente compra (ej. *Media hoja*) → arranca el contador.
2. Vuelve a comprar *Media hoja* → se calcula cuánto tardó. Con cada compra se actualiza el promedio (se usan los últimos 6 intervalos, así se adapta si cambia el ritmo).
3. Al **75 % del ciclo** (si compra cada 2 semanas, a la semana y media) se le manda un mensaje con un link.
4. El cliente abre el link y toca **"Sí, mandame"** (aparece en el panel como *pedido para preparar*) o **"Todavía tengo"** (se le vuelve a preguntar en 3 días, máximo 3 avisos por ciclo).
5. Al marcar **Entregado**, o si vuelve a comprar por su cuenta, se cierra el ciclo y arranca el siguiente.

## Páginas y permisos

| Página | Quién | Qué puede hacer |
|---|---|---|
| `/` Tienda | Cualquiera | Ver las ofertas (packs) y cómo funciona. Para pedir, tiene que tener cuenta. |
| `/ingresar` | Cualquiera | Iniciar sesión o crear una cuenta de cliente. |
| `/mi-cuenta` | Cliente | Ver **solo lo suyo**: sus pedidos (y cancelarlos), cada cuánto compra, y responder si quiere reponer. |
| `/panel` | Admin | Todo: pedidos de la tienda, avisos, clientes, compras y edición de ofertas. |
| `/r/…` | El cliente que recibió el link | Responder un aviso sin iniciar sesión. |

- El admin entra con `PANEL_USUARIO` / `PANEL_CLAVE`. Los clientes, con su email y la contraseña que eligieron.
- Contraseñas cifradas con scrypt; sesión en cookie firmada (`SESION_SECRETO`), `HttpOnly` y `SameSite=Lax`.
- Protección contra CSRF, límite de 8 intentos de login cada 15 minutos y mensajes de error que no revelan si un usuario existe.
- El servidor decide siempre qué cliente es por la sesión: un cliente nunca puede ver ni tocar datos de otro.

## Uso

Requiere Node.js 22.13 o más nuevo.

```bash
npm install         # instala el driver de MySQL (única dependencia)
npm run demo        # (opcional) carga clientes y compras de ejemplo
npm start           # panel en http://localhost:3000
npm test            # tests con SQLite en memoria
npm run test:mysql  # los mismos tests contra MySQL (base "reposicion_test", se borra en cada corrida)
```

## Base de datos

Funciona con **MySQL** o **SQLite**; se elige con `DB_CLIENTE` en el archivo `.env` (copiá `.env.example`).

- **MySQL**: completá `MYSQL_CLAVE` (y usuario/host si no son los de por defecto). Al arrancar, el sistema **crea la base `reposicion` y las tablas solo**, y aplica las migraciones pendientes.
- **SQLite**: `DB_CLIENTE=sqlite`. No necesita instalar nada; guarda todo en `data/reposicion.db`. Útil para probar.

Si la conexión falla, el servidor no arranca y dice por qué (MySQL apagado, usuario o clave incorrectos).

## Ver la web

| Desde dónde | Cómo |
|---|---|
| Tu PC | `npm start` y abrí **http://localhost:3000** |
| Tu celular (misma red Wi-Fi) | Abrí `http://IP-DE-TU-PC:3000` (la IP sale con `ipconfig`, ej. `192.168.0.15`). Si Windows pregunta por el firewall, permitilo en redes privadas. |
| Cualquier lugar, para probar | Un túnel gratis: `cloudflared tunnel --url http://localhost:3000` te da una URL `https://….trycloudflare.com`. Poné esa URL en `BASE_URL` para que los links de los clientes funcionen. Dura mientras la PC esté prendida. |
| En la nube, gratis | Render + TiDB Cloud (MySQL) + cron-job.org. Guía paso a paso en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). |

Atajos del panel: `N` nueva compra · `R` revisar avisos · `/` buscar · `A` avisos · `T` tema · `?` ayuda.

## Configuración (variables de entorno)

| Variable           | Default                 | Qué hace                                                   |
|--------------------|-------------------------|------------------------------------------------------------|
| `UMBRAL`           | `0.75`                  | En qué porcentaje del ciclo se avisa                       |
| `VENTANA`          | `6`                     | Cuántos intervalos recientes se promedian                  |
| `POSPONER_DIAS`    | `3`                     | Si responde "todavía tengo", cuándo reintentar             |
| `MAX_INTENTOS`     | `3`                     | Avisos máximos por ciclo                                   |
| `REVISAR_CADA_MIN` | `60`                    | Cada cuánto corre la revisión automática                   |
| `GMAIL_SCRIPT_URL` / `GMAIL_CLAVE` | *(vacío)* | Mails automáticos desde tu Gmail (gratis). Sin esto, los mails solo se ven en la consola |
| `BASE_URL`         | `http://localhost:3000` | URL pública que va en el link que recibe el cliente        |
| `PANEL_USUARIO` / `PANEL_CLAVE` | *(vacío)*  | Usuario y clave del admin. Sin esto nadie puede entrar al panel |
| `SESION_SECRETO`   | *(aleatorio)*           | Firma las sesiones. Si falta, se inventa uno y las sesiones se cierran al reiniciar |
| `PORT`             | `3000`                  |                                                            |
| `DB_CLIENTE`       | `sqlite`                | `mysql` o `sqlite`                                         |
| `MYSQL_HOST` / `MYSQL_PORT` | `127.0.0.1` / `3306` |                                                    |
| `MYSQL_USUARIO` / `MYSQL_CLAVE` | `root` / *(vacío)* |                                                  |
| `MYSQL_BASE`       | `reposicion`            | Se crea sola si el usuario tiene permiso                   |
| `DB_PATH`          | `data/reposicion.db`    | Archivo de SQLite                                          |

Todas se pueden poner en el archivo `.env`.

> Antes de publicarlo en internet, definí `PANEL_USUARIO` y `PANEL_CLAVE`, y poné `BASE_URL` con tu dominio.

## Envío de mensajes

- **Email: automático.** Cada aviso le llega al cliente por mail, desde tu Gmail (gratis, unos 100 por día). Configuración en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md#5-mails-automáticos-desde-gmail).
- **WhatsApp: con un toque.** En el panel, el botón **Mandar por WhatsApp** abre el chat con el mensaje ya escrito (gratis). La API oficial de WhatsApp cobra por mensaje; si algún día se quiere automatizar, se conecta en [src/notificador.js](src/notificador.js).

## Estructura

```
src/
  config.js            configuración centralizada (lee .env)
  db/index.js          elige el motor y expone una interfaz común (todos/uno/ejecutar/transaccion)
  db/mysql.js          adaptador MySQL (pool de conexiones)
  db/sqlite.js         adaptador SQLite
  db/migraciones.js    esquema versionado, una lista por motor
  logica.js            cálculo del ritmo y fechas (funciones puras)
  servicio.js          reglas de negocio: compras, avisos, respuestas, deshacer
  notificador.js       canal de envío (punto para conectar WhatsApp/email)
  http/router.js       router mínimo con parámetros (/api/compras/:id)
  http/rutas.js        endpoints de la API
  http/pagina-cliente.js   página que abre el cliente desde el link
  server.js            servidor, auth opcional, estáticos, revisión periódica
public/
  css/tokens.css       sistema de diseño (colores, tipografía, radios) ← la marca se cambia acá
  css/base.css · componentes.css · panel.css
  js/api.js · ui.js · vistas.js · main.js
docs/USABILIDAD.md     cómo se cumplen las 12 heurísticas y las 8 reglas de Shneiderman
docs/DIAGRAMAS.md      casos de uso (CU), secuencia del sistema (SSD), modelo conceptual (MC) y estados del aviso
test/                  tests (node --test)
```

### Cómo crecer

- **Cambios de base de datos**: agregá una entrada al final de **ambas** listas en [src/db/migraciones.js](src/db/migraciones.js). Se aplica sola al arrancar, sin romper los datos existentes.
- **Endpoint nuevo**: una línea en [src/http/rutas.js](src/http/rutas.js) + la función en el servicio.
- **Otro motor (PostgreSQL)**: un archivo nuevo en `src/db/` con la misma interfaz. El servicio, la API y el frontend no cambian.
- **Más de un negocio**: agregar `negocio_id` a las tablas con una migración y filtrar en el servicio.
