# Diagramas del sistema

Diagramas del análisis del sistema Smart Depot: reposición automática y tienda de packs.

| # | Diagrama | Qué muestra |
|---|---|---|
| 1 | [Casos de uso (CU)](#1-diagrama-de-casos-de-uso-cu) | Quién usa el sistema y para qué |
| 2 | [Descripción de los casos de uso principales](#2-descripción-de-los-casos-de-uso-principales) | El paso a paso de los casos clave |
| 3 | [Diagramas de secuencia del sistema (SSD)](#3-diagramas-de-secuencia-del-sistema-ssd) | Qué le pide cada actor al sistema y qué responde (el sistema como caja negra) |
| 4 | [Modelo conceptual (MC)](#4-modelo-conceptual-mc) | Los conceptos del negocio y cómo se relacionan |
| 5 | [Estados del aviso](#5-diagrama-de-estados-del-aviso) | El ciclo de vida de un aviso de reposición |

> Los diagramas están en [Mermaid](https://mermaid.js.org): GitHub y VS Code (con la extensión *Markdown Preview Mermaid Support*) los muestran dibujados.

---

## 1. Diagrama de casos de uso (CU)

**Actores**

| Actor | Tipo | Quién es |
|---|---|---|
| Visitante | Principal | Cualquiera que entra a la tienda sin cuenta |
| Cliente | Principal | Un negocio con cuenta. Es un Visitante que además puede comprar |
| Administrador | Principal | El dueño de Smart Depot (usuario del panel) |
| Reloj | Principal (tiempo) | El temporizador interno y cron-job.org, que disparan la revisión cada hora |
| Gmail | Secundario | Manda los mails de aviso (a través del Apps Script) |
| WhatsApp | Secundario | Abre el chat con el mensaje escrito; el envío es manual |

```mermaid
flowchart LR
    V(["👤 Visitante"])
    C(["👤 Cliente"])
    A(["👤 Administrador"])
    R(["⏰ Reloj"])
    G(["✉️ Gmail"])
    W(["💬 WhatsApp"])

    subgraph SD["Sistema Smart Depot"]
        direction TB
        subgraph TI["Tienda"]
            CU01(["CU01 Ver ofertas"])
            CU02(["CU02 Registrarse"])
            CU03(["CU03 Iniciar sesión"])
            CU04(["CU04 Hacer pedido"])
            CU05(["CU05 Cancelar o reactivar pedido"])
            CU06(["CU06 Consultar mi cuenta"])
            CU07(["CU07 Responder aviso"])
        end
        subgraph RE["Reposición"]
            CU16(["CU16 Revisar consumos y avisar"])
            CU17(["CU17 Enviar mail de aviso"])
            CU11(["CU11 Ver estado de reposición"])
            CU10(["CU10 Registrar compra"])
            CU12(["CU12 Gestionar avisos"])
        end
        subgraph PA["Panel"]
            CU08(["CU08 Gestionar clientes"])
            CU09(["CU09 Gestionar productos"])
            CU13(["CU13 Gestionar pedidos"])
            CU14(["CU14 Gestionar ofertas"])
            CU18(["CU18 Avisar por WhatsApp"])
        end
    end

    V --- CU01
    V --- CU02
    V --- CU03
    C -. "es un" .-> V
    C --- CU04
    C --- CU05
    C --- CU06
    C --- CU07

    A --- CU03
    A --- CU08
    A --- CU09
    A --- CU10
    A --- CU11
    A --- CU12
    A --- CU13
    A --- CU14
    A --- CU16

    R --- CU16
    CU16 -. "«include»" .-> CU17
    CU17 --- G
    CU12 -. "«extend»" .-> CU18
    CU18 --- W
    CU12 -. "«extend» (marcar entregado)" .-> CU10
    CU13 -. "«include» (al entregar)" .-> CU10
    CU04 -. "«include»" .-> CU03
```

**Lista de casos de uso**

| CU | Nombre | Actor | Resumen |
|---|---|---|---|
| CU01 | Ver ofertas | Visitante | Mira los packs con su descuento, sin cuenta |
| CU02 | Registrarse | Visitante | Crea su cuenta (nombre del negocio, email, WhatsApp, contraseña) |
| CU03 | Iniciar sesión | Visitante, Administrador | Entra con email y contraseña (o con el usuario del panel) |
| CU04 | Hacer pedido | Cliente | Pide un pack de la tienda |
| CU05 | Cancelar o reactivar pedido | Cliente | Cancela un pedido pendiente propio o lo vuelve a activar |
| CU06 | Consultar mi cuenta | Cliente | Ve sus pedidos, sus avisos abiertos y sus datos (solo lo suyo) |
| CU07 | Responder aviso | Cliente | Contesta "Sí, mandame" o "Todavía tengo" (desde el link o desde su cuenta) |
| CU08 | Gestionar clientes | Administrador | Alta, listado y baja de clientes |
| CU09 | Gestionar productos | Administrador | Alta, listado y baja de productos |
| CU10 | Registrar compra | Administrador | Carga una compra (fecha hoy o futura); recalcula el ciclo y cierra avisos abiertos. Se puede deshacer |
| CU11 | Ver estado de reposición | Administrador | Ve, por cliente y producto, cada cuánto compra y cuándo le toca |
| CU12 | Gestionar avisos | Administrador | Ve los avisos, registra respuestas, reintenta el mail, marca entregado |
| CU13 | Gestionar pedidos | Administrador | Entrega (genera la compra), cancela o reactiva pedidos de la tienda |
| CU14 | Gestionar ofertas | Administrador | Crea, edita, oculta y borra packs |
| CU16 | Revisar consumos y avisar | Reloj, Administrador | Calcula los ciclos y genera avisos nuevos y recordatorios |
| CU17 | Enviar mail de aviso | (incluido) | Manda el mail por Gmail y guarda si salió |
| CU18 | Avisar por WhatsApp | Administrador | Abre WhatsApp con el mensaje ya escrito, para mandarlo con un toque |

---

## 2. Descripción de los casos de uso principales

### CU16 · Revisar consumos y avisar

| | |
|---|---|
| **Actor principal** | Reloj (cada hora). También el Administrador con "Revisar ahora" |
| **Actor secundario** | Gmail |
| **Precondición** | Hay clientes con al menos 2 compras de un mismo producto |
| **Postcondición** | Cada cliente al que le toca tiene un aviso abierto, y su mail quedó enviado o con el error registrado |

**Flujo principal**
1. El Reloj pide revisar los consumos.
2. Para cada par cliente-producto, el sistema calcula el promedio de días entre compras (últimos 6 intervalos) y la fecha de aviso: última compra + 75 % del promedio.
3. Si la fecha de aviso llegó y no hay aviso para ese ciclo, el sistema crea el aviso con un link personal y el mensaje armado.
4. El sistema manda el mail de aviso (CU17) y guarda el resultado.
5. El sistema informa cuántos avisos mandó.

**Flujos alternativos**
- 2a. El cliente tiene una sola compra de ese producto: todavía no hay ritmo, se saltea.
- 3a. Hay un aviso pospuesto ("Todavía tengo") cuya fecha de reintento llegó y no superó los 3 intentos: se reenvía como recordatorio.
- 3b. Otra revisión simultánea ya creó el aviso: no se duplica (índice único por cliente, producto y ciclo).
- 4a. El cliente no tiene email: el aviso queda "sin email" y se avisa por WhatsApp desde el panel.
- 4b. Gmail falla: el aviso queda igual, con el error guardado. El Administrador puede reintentar desde el panel.

### CU07 · Responder aviso

| | |
|---|---|
| **Actor principal** | Cliente |
| **Precondición** | Existe un aviso abierto. El cliente tiene el link (mail o WhatsApp) o una sesión iniciada |
| **Postcondición** | El aviso queda en "Pide envío" o "Pospuesto" |

**Flujo principal**
1. El Cliente abre el link del aviso.
2. El sistema muestra el producto, la fecha de la última compra y dos opciones.
3. El Cliente elige "Sí, mandame".
4. El sistema marca el aviso como "Pide envío" y confirma: "¡Listo! Ya te lo preparamos".
5. El Administrador lo ve primero en su panel.

**Flujos alternativos**
- 3a. El Cliente elige "Todavía tengo": el aviso queda pospuesto y se vuelve a preguntar en 3 días.
- 3b. El Cliente se equivocó: toca "cambiar respuesta" y vuelve al paso 2.
- 1a. El link no existe o está incompleto: el sistema muestra "Este link no funciona".
- 1b. El aviso ya está cerrado (el cliente volvió a comprar): el sistema muestra "Este pedido ya está resuelto".

### CU04 · Hacer pedido

| | |
|---|---|
| **Actor principal** | Cliente |
| **Precondición** | La oferta está activa |
| **Postcondición** | Existe un pedido pendiente del cliente; el Administrador lo ve en su panel |

**Flujo principal**
1. El Cliente toca "Lo quiero" en un pack.
2. El sistema muestra el pack y pide la cantidad y una nota opcional.
3. El Cliente confirma.
4. El sistema registra el pedido como pendiente, a nombre del cliente de la sesión, y lo confirma.

**Flujos alternativos**
- 1a. No inició sesión: el sistema lo manda a registrarse o iniciar sesión (CU02 / CU03) y después vuelve al pack elegido.
- 1b. Es el Administrador: el sistema le indica que los pedidos se hacen con una cuenta de cliente.
- 4a. La oferta dejó de estar activa: el sistema avisa y no crea el pedido.

### CU10 · Registrar compra

| | |
|---|---|
| **Actor principal** | Administrador |
| **Precondición** | El cliente y el producto existen |
| **Postcondición** | La compra queda registrada, el ciclo se recalcula y los avisos abiertos de ese cliente y producto se cierran |

**Flujo principal**
1. El Administrador elige cliente, producto, cantidad y fecha.
2. El sistema valida los datos. La fecha no puede ser anterior a hoy.
3. El sistema registra la compra y cierra los avisos abiertos de ese par.
4. El sistema confirma y ofrece "Deshacer".

**Flujos alternativos**
- 2a. La fecha es anterior a hoy: el sistema muestra el error en el campo y no registra nada.
- 4a. El Administrador toca "Deshacer": la compra se borra (borrado lógico) y los avisos vuelven al estado que tenían.

---

## 3. Diagramas de secuencia del sistema (SSD)

El sistema se dibuja como **una caja negra** (`:Sistema`): solo se ven los eventos que manda el actor y las respuestas.

### SSD · CU16 Revisar consumos y avisar

```mermaid
sequenceDiagram
    autonumber
    actor R as Reloj
    participant S as :Sistema
    participant G as Gmail

    R->>S: revisar(hoy)
    loop por cada cliente y producto con 2 o más compras
        Note over S: promedio = media de días entre compras<br/>fechaAviso = última + 75 % del promedio
        alt llegó la fecha de aviso y no hay aviso del ciclo
            S->>S: crear aviso (token, mensaje)
            S->>G: enviarMail(email, asunto, mensaje, link)
            G-->>S: ok / error
        else aviso pospuesto, ya toca y menos de 3 intentos
            S->>S: reabrir aviso como recordatorio
            S->>G: enviarMail(recordatorio)
            G-->>S: ok / error
        end
    end
    S-->>R: {ok, enviados}
```

### SSD · CU07 Responder aviso

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant S as :Sistema

    C->>S: abrirAviso(token)
    S-->>C: producto, última compra, opciones
    C->>S: responder(token, respuesta)
    alt respuesta = "si"
        S-->>C: "¡Listo! Ya te lo preparamos"
    else respuesta = "no"
        S-->>C: "Te vuelvo a preguntar en unos días"
    end
```

### SSD · CU04 Hacer pedido (con registro)

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant S as :Sistema

    C->>S: verOfertas()
    S-->>C: lista de packs activos
    C->>S: elegirPack(ofertaId)
    alt no inició sesión
        S-->>C: pedir registro o ingreso
        C->>S: registrarse(nombre, email, whatsapp, clave)
        S-->>C: sesión iniciada, vuelve al pack
    end
    C->>S: crearPedido(ofertaId, cantidad, nota)
    S-->>C: pedido pendiente confirmado
```

### SSD · CU10 Registrar compra (con deshacer)

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant S as :Sistema

    A->>S: registrarCompra(cliente, producto, cantidad, fecha)
    alt fecha anterior a hoy
        S-->>A: error en el campo fecha
    else datos válidos
        S-->>A: compra registrada (+ opción Deshacer)
        opt toca Deshacer
            A->>S: deshacerCompra(compraId)
            S-->>A: compra borrada, avisos restaurados
        end
    end
```

### SSD · CU12 / CU13 Atender un pedido y entregarlo

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant S as :Sistema
    participant W as WhatsApp

    A->>S: verAvisosYPedidos()
    S-->>A: avisos ("Pide envío" primero) y pedidos pendientes
    opt coordinar con el cliente
        A->>S: avisarPorWhatsApp(id)
        S->>W: abrir chat con el mensaje escrito
    end
    alt es un aviso de reposición
        A->>S: entregarAviso(avisoId, cantidad)
    else es un pedido de la tienda
        A->>S: entregarPedido(pedidoId)
    end
    S-->>A: entregado, compra registrada, arranca el ciclo nuevo
```

---

## 4. Modelo conceptual (MC)

Los conceptos del negocio, sus atributos y sus asociaciones (sin métodos ni detalles de la base de datos). `CicloDeConsumo` no se guarda: se calcula a partir de las compras.

```mermaid
classDiagram
    direction LR

    class Cliente {
        nombre
        telefono
        email
    }
    class Cuenta {
        email
        claveCifrada
        fechaAlta
    }
    class Administrador {
        usuario
        clave
    }
    class Producto {
        nombre
    }
    class Compra {
        fecha
        cantidad
        borrada
    }
    class CicloDeConsumo {
        promedioDias
        ultimaCompra
        fechaAviso
        proximaEstimada
    }
    class Aviso {
        token
        mensaje
        fechaEnvio
        intentos
        estado
        reintentarEn
        estadoMail
    }
    class Oferta {
        nombre
        descuento
        para
        items
        destacada
        activa
    }
    class Pedido {
        cantidad
        nota
        estado
        fecha
    }

    Cliente "1" -- "0..1" Cuenta : accede con
    Cliente "1" -- "*" Compra : realiza
    Producto "1" -- "*" Compra : es comprado en
    Cliente "1" -- "*" CicloDeConsumo : tiene
    Producto "1" -- "*" CicloDeConsumo : de
    CicloDeConsumo "1" -- "2..*" Compra : se calcula con
    CicloDeConsumo "1" -- "0..1" Aviso : genera
    Compra "0..1" -- "*" Aviso : cierra
    Cliente "1" -- "*" Pedido : hace
    Oferta "0..1" -- "*" Pedido : se pide en
    Pedido "0..1" -- "0..1" Compra : al entregarse genera
    Administrador "1" -- "*" Oferta : publica
    Administrador "1" -- "*" Compra : registra
```

**Reglas del negocio que muestra el modelo**
- Un Cliente tiene **como mucho una** Cuenta. Los clientes cargados desde el panel pueden no tener cuenta.
- Hay un CicloDeConsumo **por cliente y producto**. Necesita al menos 2 compras en días distintos.
- Cada ciclo genera **como mucho un** Aviso. Una compra nueva del mismo producto lo cierra y arranca un ciclo nuevo.
- Un Pedido guarda el nombre de la oferta, así no cambia si después se edita o se borra la oferta. Al entregarse, genera una Compra del producto "Pack …".

---

## 5. Diagrama de estados del aviso

```mermaid
stateDiagram-v2
    [*] --> Enviado : la revisión detecta que llegó la fecha de aviso
    Enviado --> PideEnvio : el cliente responde "Sí, mandame"
    Enviado --> Pospuesto : el cliente responde "Todavía tengo"
    PideEnvio --> Pospuesto : cambia la respuesta
    Pospuesto --> PideEnvio : cambia la respuesta
    Pospuesto --> Enviado : pasaron 3 días y quedan intentos (máx. 3)
    Enviado --> Cerrado : entra una compra nueva
    PideEnvio --> Cerrado : el admin marca entregado
    Pospuesto --> Cerrado : entra una compra nueva
    Cerrado --> [*]

    PideEnvio : Pide envío
    note right of Cerrado
        Si se deshace la compra,
        el aviso vuelve al estado previo
    end note
```
