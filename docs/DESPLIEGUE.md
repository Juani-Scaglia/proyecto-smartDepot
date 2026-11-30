# Publicar en la nube gratis

Se usan tres servicios con plan gratis:

| Servicio | Para qué | Límite gratis |
|---|---|---|
| **TiDB Cloud** (Starter) | Base de datos compatible con MySQL | 25 GB y 250 millones de "Request Units" por mes |
| **Render** (Free) | Corre la web | 750 h/mes; **se duerme a los 15 min sin visitas** y tarda ~1 min en despertar |
| **cron-job.org** | Despierta la web cada hora para mandar los avisos | Gratis |

Además, el código tiene que estar en **GitHub** (repositorio privado), porque Render lo toma de ahí.

---

## 1. Base de datos: TiDB Cloud

1. Entrá a <https://tidbcloud.com> y creá una cuenta (podés entrar con Google o GitHub).
2. Creá un **cluster Starter** (el gratuito). Elegí la región más cercana disponible (por ejemplo AWS `us-east-1`).
3. En el cluster tocá **Connect**:
   - *Connect With*: **General**.
   - Tocá **Generate Password** y **guardala**, porque no se vuelve a mostrar.
   - Copiá **host**, **port** (4000) y **user** (tiene la forma `xxxxxxx.root`).
4. Armá la cadena de conexión con esos datos:
   ```
   mysql://USER:PASSWORD@HOST:4000/reposicion
   ```
   Si la contraseña tiene símbolos (`@`, `#`, `/`…), codificalos: `@` se escribe `%40`, `#` se escribe `%23` y `/` se escribe `%2F`.

> No hace falta crear tablas: la app crea la base `reposicion` y las tablas sola la primera vez que arranca.

## 2. Código en GitHub

Si el repositorio ya está subido, saltá este paso.

1. En <https://github.com/new> creá un repositorio **Private**, por ejemplo `smart-depot-reposicion`, sin README.
2. Subí el código. El archivo `.env` **no se sube** porque está en `.gitignore`.

## 3. Web: Render

1. Entrá a <https://render.com> y creá una cuenta **con GitHub**.
2. Tocá **New → Blueprint** y elegí el repositorio. Render lee `render.yaml` y arma el servicio.
3. Te va a pedir las variables secretas:
   - `MYSQL_URL`: la cadena del paso 1.
   - `PANEL_USUARIO` y `PANEL_CLAVE`: el usuario y la clave para entrar al panel. **Son obligatorias**, porque la web va a ser pública.
4. **Apply**. En unos minutos queda en `https://smart-depot-reposicion.onrender.com` (o un nombre parecido).
5. Abrí esa URL. Te pide el usuario y la clave del panel, y ya podés usarlo.

`CRON_CLAVE` la genera Render solo. La ves en el servicio, en **Environment**; copiala para el paso 4.

## 4. Avisos automáticos: cron-job.org

Render gratis se duerme a los 15 minutos sin visitas. Mientras duerme no puede revisar ni mandar avisos, así que un servicio externo la despierta cada hora.

1. Entrá a <https://cron-job.org> y creá una cuenta.
2. **Create cronjob**:
   - URL: `https://TU-APP.onrender.com/cron/revisar?clave=TU_CRON_CLAVE`
   - Schedule: **every hour** (o cada 30 minutos).
   - En opciones avanzadas, poné el timeout en **el máximo**, porque la primera llamada tiene que esperar a que la app despierte.
3. Guardalo y tocá **Test run**. Tiene que responder `{"ok":true,"enviados":…}`.

## 5. Mails automáticos: Brevo (gratis)

Cada aviso le llega al cliente **por mail automáticamente**, si tiene email cargado. El WhatsApp se sigue mandando con un toque desde el panel, gratis.

Render gratis **bloquea el envío por SMTP**, así que Gmail no sirve. Brevo manda por API web y es gratis hasta 300 mails por día.

1. Creá una cuenta en <https://www.brevo.com> (plan **Free**, sin tarjeta).
2. **Verificá el remitente:** en *Senders, Domains & Dedicated IPs → Senders* agregá el email desde el que querés mandar (por ejemplo, tu Gmail). Brevo te manda un mail con un link para confirmarlo.
3. **Creá la clave:** en *SMTP & API → API Keys*, tocá **Generate a new API key** y copiala (empieza con `xkeysib-`).
4. En Render, en **Environment**, completá:
   - `BREVO_API_KEY`: la clave.
   - `EMAIL_REMITENTE`: el email que verificaste.
5. **Save Changes**. En el pie del panel tiene que decir "Mail automático: activado".

En el panel, cada aviso muestra si el mail salió, si falló (con "Reintentar mail") o si el cliente no tiene email.

> Si mandás desde un Gmail, algunos mails pueden caer en spam. Para que lleguen mejor, a futuro conviene un dominio propio (ej. `avisos@smartdepot.com.ar`) verificado en Brevo.

## Probar

- Panel: `https://TU-APP.onrender.com`
- Salud: `https://TU-APP.onrender.com/salud` responde `{"ok":true}`.
- Los links que reciben los clientes usan la URL de Render automáticamente.

## Actualizar

Cada vez que se sube un cambio a la rama `main` de GitHub, Render vuelve a publicar solo.

## Límites a tener en cuenta

- La **primera visita después de 15 minutos** tarda alrededor de un minuto, porque la app se está despertando.
- Render gratis tiene **5 GB de tráfico por mes**, de sobra para este panel.
- Para que nunca se duerma, el plan pago de Render arranca en ~7 USD/mes.
