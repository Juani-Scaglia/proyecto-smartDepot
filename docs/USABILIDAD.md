# Usabilidad: cómo cumple el sistema cada regla

Este documento muestra, regla por regla, **qué se hizo y dónde se ve** en el panel (`/`) y en la página que recibe el cliente (`/r/…`).

- **12 heurísticas**: las 10 de Jakob Nielsen + Accesibilidad + Diseño adaptable (responsive).
- **8 reglas de oro** de Ben Shneiderman.

---

## Las 12 heurísticas

### 1. Visibilidad del estado del sistema
- El **título principal cambia según la situación**: "Tenés 1 pedido para preparar", "2 clientes están por quedarse sin", "Tus clientes tienen stock".
- **Contadores** en las 4 tarjetas del resumen, en las pestañas de avisos, en los filtros y en el menú (badge violeta en "Avisos").
- Cada cliente tiene una **barra de ciclo** con la leyenda "Día 9 de ~14" y "faltan ~3 días" o "2 días de atraso". La rayita marca cuándo sale el aviso.
- **Línea de carga** lima bajo la barra superior mientras se piden datos; los botones muestran un spinner (`aria-busy`) mientras trabajan.
- El pie dice **cuándo fue la última revisión** automática y cuántos avisos mandó.
- La **sección activa** del menú se resalta en lima al scrollear.
- Si se simula otra fecha, aparece un **cartel permanente** ("Estás viendo el panel como si hoy fuera…").
- El panel se **refresca solo cada minuto**, así las respuestas de los clientes aparecen sin recargar.

### 2. Coincidencia entre el sistema y el mundo real
- Lenguaje del negocio y en rioplatense: "Quiere reponer", "Todavía tiene", "Se acaba", "Registrar compra", "Marcar entregado".
- Fechas cortas y naturales ("19 nov"); la fecha completa aparece al pasar el mouse.
- El cliente ve dos opciones humanas: **"Sí, envíenme" / "Todavía tengo"**.
- El orden de las pestañas sigue el flujo real: preparar → esperando → pospuestos → resueltos.

### 3. Control y libertad del usuario
- **Deshacer** en cada acción importante (mensaje con botón "Deshacer" durante 8 s): registrar compra, entregar, borrar compra, marcar respuesta, agregar o quitar cliente/producto.
- Borrar una compra es un **borrado lógico** en la base de datos: deshacerlo restaura la compra y **reabre el aviso** que había cerrado.
- "Quitar respuesta" devuelve un aviso a "Esperando respuesta".
- Los diálogos se cierran con **Esc**, con el botón ✕, con "Cancelar" o tocando el fondo.
- El cliente puede **cambiar su respuesta** desde el mismo link ("Me equivoqué, cambiar respuesta").
- "Volver a hoy" sale del modo simulación con un toque.

### 4. Consistencia y estándares
- Un único archivo de **tokens** (`public/css/tokens.css`) define colores, tipografía, radios y espacios. Todos los componentes salen de ahí.
- **Cada color significa siempre lo mismo**: lima = acción principal o "quiere reponer"; violeta = avisado; ámbar = toca avisar o pospuesto; rojo = atrasado o borrar; verde = con stock.
- Los mismos estados usan los mismos nombres y chips en el resumen, los avisos, el ritmo y el filtro.
- Los patrones son estándar: pestañas ARIA, `<dialog>` nativo, botones píldora y formularios con etiqueta arriba.
- La página del cliente usa los mismos tokens visuales que el panel.

### 5. Prevención de errores
- Antes de registrar una compra se valida que haya cliente y producto elegidos, una cantidad mayor a 0 y una fecha que **no sea pasada**: el calendario no deja elegir días anteriores a hoy (`min` en el input), el panel lo valida y el servidor también. Las fechas futuras se aceptan como compra programada y cuentan desde ese día.
- Si no hay clientes o productos, el botón de registrar se **deshabilita** y se explica qué falta, con un link para cargarlos.
- **No se puede quitar** un cliente o producto con compras: el botón directamente no aparece. El servidor también lo impide.
- Al entregar un pedido, cliente y producto vienen **bloqueados** desde el aviso.
- No se permiten **nombres duplicados**. El WhatsApp se valida (8 a 15 dígitos) y tiene un ejemplo de formato.
- Los botones se bloquean mientras trabajan, para **evitar el doble clic**.
- La página del cliente responde con **POST**: la vista previa de WhatsApp no puede "contestar" sola.

### 6. Reconocer antes que recordar
- En el diálogo de compra se muestra **lo que ya se sabe** de ese cliente y producto: "Compra cada ~14 días. La última fue el 19 nov (hace 11 días)".
- Desde cada tarjeta, "Registrar compra" **precarga** cliente y producto. El diálogo también recuerda la última selección.
- Cada aviso deja ver **el mensaje exacto** que se mandó.
- La configuración (75 %, días de espera, máximo de avisos) está **siempre visible** en el pie, y los atajos también.

### 7. Flexibilidad y eficiencia de uso
- **Atajos de teclado**: `N` nueva compra, `R` revisar, `/` buscar, `A` avisos, `T` tema, `?` ayuda, `Esc` cerrar.
- **Buscador** instantáneo y **filtros** rápidos ("Necesitan atención", "Avisados"…).
- Las tarjetas del resumen son **atajos**: llevan a la pestaña o al filtro correspondiente.
- **Botón flotante** "Nueva compra" siempre a mano, más el botón de WhatsApp con el mensaje ya escrito.
- El panel **elige solo la pestaña más urgente** al abrir.

### 8. Estética y diseño minimalista
- Sigue el lenguaje visual de Smart Depot: bento de tarjetas, titulares grandes, una sola acción principal (lima) por bloque.
- La información secundaria (el mensaje enviado) queda **plegada** en "Ver el mensaje".
- Las tarjetas de ritmo ordenan la información en tres niveles: quién/qué → frecuencia → fechas.

### 9. Ayudar a reconocer, diagnosticar y recuperarse de errores
- Los errores aparecen **junto al campo**, en rojo, con ícono, `aria-invalid`, y el foco va directo ahí.
- Los mensajes dicen **qué pasó y cómo arreglarlo**: "El WhatsApp va con código de país y área, solo números. Ej: 5491122334455"; "Escuela N° 12 tiene 6 compras registradas; borralas primero para no perder su historial".
- Si se corta la conexión: "No hay conexión con el servidor. Revisá que esté encendido…", con un botón **Reintentar**.
- Una búsqueda sin resultados explica por qué y ofrece "Ver todos".

### 10. Ayuda y documentación
- Botón **?** (o tecla `?`): explica cómo funciona en **3 pasos** (con las tarjetas 01/02/03 del diseño) y lista los atajos.
- Los **estados vacíos** enseñan qué hacer: "Registrá la primera compra… con la segunda calculamos su ritmo".
- Hay textos de ayuda en los campos (formato del WhatsApp, fecha no futura) y tooltips en las fechas y los botones.

### 11. Accesibilidad
- Link **"Saltar al contenido"**, landmarks (`header`, `nav`, `main`, `footer`) y títulos jerárquicos.
- **Contraste**: el texto supera 4.5:1 en ambos temas. En el tema claro, los elementos lima se reemplazan por violeta donde no llegaban a 3:1.
- Se puede usar **completo con teclado**: foco visible (anillo lima o violeta), pestañas con flechas, `<dialog>` que atrapa el foco.
- **Lectores de pantalla**: `aria-live` para los mensajes, `role="alert"` para los errores, `progressbar` con `aria-valuetext` ("Día 9 de aproximadamente 14") y botones con nombre completo ("Borrar compra de Escuela, Media hoja, del 19/11/2026").
- Respeta `prefers-reduced-motion`.
- Los botones del cliente tienen 52 px de alto (blanco táctil grande).

### 12. Diseño adaptable (responsive)
- Probado a 390 px (celular) y a 1440 px (escritorio).
- El bento pasa a una columna, el menú se acomoda en una fila completa, las tablas scrollean dentro de su caja y el botón flotante ocupa todo el ancho.
- **Tema claro y oscuro**: se recuerda la elección y no hay parpadeo al cargar.

---

## Las 8 reglas de oro de Shneiderman

| # | Regla | Cómo se cumple |
|---|-------|----------------|
| 1 | **Buscar la consistencia** | Tokens únicos de diseño. Los mismos chips, colores y nombres para cada estado en todo el sistema. La acción principal siempre es la píldora lima. La página del cliente usa el mismo estilo. |
| 2 | **Atajos para usuarios frecuentes** | Teclas `N R / A T ?`, botón flotante, tarjetas del resumen como accesos directos, "Registrar compra" precargado desde cada cliente y WhatsApp con el mensaje armado. |
| 3 | **Feedback informativo** | Cada acción confirma con un mensaje concreto ("Compra registrada: Escuela N° 12, Media hoja (19 nov)"). Spinners en los botones, barra de carga, contadores y barras de ciclo. |
| 4 | **Diálogos que cierran** | Cada flujo termina en un estado claro. Registrar → mensaje + el diálogo se cierra. Entregar → "Arranca un nuevo ciclo". El cliente responde → "¡Listo! Lo preparamos." |
| 5 | **Prevenir errores y manejarlos simple** | Validación antes de enviar, campos bloqueados cuando no corresponde, sin borrados que pierdan historial. Si algo falla, se marca solo el campo con error y se conserva todo lo demás. |
| 6 | **Permitir deshacer fácilmente** | "Deshacer" en todas las acciones que modifican datos. Borrado lógico de compras con restauración de avisos. "Quitar respuesta". El cliente puede cambiar la suya. |
| 7 | **El usuario tiene el control** | Nada se manda sin que se vea: la revisión automática se informa y también puede dispararse a mano. Las respuestas se pueden marcar a mano. Simulación de fecha. El usuario elige el tema, la pestaña y los filtros. |
| 8 | **Reducir la carga de memoria** | Contexto del cliente dentro del diálogo, configuración visible en el pie, recordatorio de la última selección, el mensaje enviado a la vista, fechas relativas ("hace 11 días") y la leyenda de las barras. |
