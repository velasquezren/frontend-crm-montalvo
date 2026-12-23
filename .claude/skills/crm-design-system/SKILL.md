---
name: crm-design-system
description: Sistema de diseño, paleta cerrada e inventario de componentes atómicos de este CRM Angular. Úsalo SIEMPRE antes de escribir HTML o CSS de una vista, elegir un color, maquetar un modal, o crear un botón, input, tabla, badge, gráfico o ícono — incluso si el pedido suena trivial ("agrega un botón", "ponle un borde rojo", "un chart de ventas"). Evita reinventar componentes que ya existen, hexadecimales fuera de la paleta y SVGs sueltos en las plantillas.
---

# Sistema de diseño del CRM

Tokens reales: `src/styles.css` (bloque `@theme` de Tailwind v4). Racional de marca: `CRM_MANIFESTO.md` §3.

> Las tablas de abajo son una copia de consulta rápida. **Si alguna vez discrepan con
> `styles.css` o con el `.component.ts` del átomo, gana el código** — y aprovecha para
> corregir este archivo en el mismo commit. Este skill ya se desincronizó una vez; las
> reglas envejecen bien, las tablas de datos no. Por eso `npm run check:skills` las
> compara con el código y falla si mienten (ver *Mantenimiento* al final).

## Consulta por tarea

Consultar Regla de oro y después la sección que modifica la tarea: tokens
→ Paleta/Geometría/Tipografía; control nuevo → Inventario de átomos antes de
crearlo; interacción → Animación; fechas → helper de zona clínica. No leer
todo el inventario para cambiar un texto o un contrato de API.

## Regla de oro

**No escribas a mano un `<button>`, `<input>`, `<table>` ni un badge.** Existe un átomo para
cada uno en `src/app/shared/components/`. Si necesitas una variante que no existe, agrégale un
`input()` al átomo — un componente duplicado con "casi lo mismo" es cómo se pierde la coherencia
visual, porque después solo uno de los dos recibe los arreglos.

## Paleta (cerrada — no inventar hexadecimales)

| Token Tailwind | Hex | Uso |
|---|---|---|
| `primary` | `#006156` | Botones primarios, estados activos, acentos |
| `secondary` | `#39ADA3` | Hover, barras secundarias, indicadores |
| `bg-light` | `#EAF7F5` | Fondos suaves, chips, estado activo |
| `bg-workspace` | `#F8F9FA` | Fondo del área de trabajo |
| `background` | `#FFFFFF` | Superficies (tarjetas, modales, tablas) |
| `text-dark` | `#1F2937` | Texto principal |
| `text-muted` | `#6B7280` | Texto secundario |
| `text-critical` | `#000000` | Texto de estado crítico |
| `border` | `#E5E7EB` | Bordes sutiles |
| `gold` | `#86671C` | **Solo** el sello de la paciente Gold (`<app-badge variant="gold">`) |

Cualquier tono adicional se **deriva** con `color-mix()` dentro de `styles.css`; nunca se escribe
un hex nuevo en un componente.

**`gold` es la única excepción a la paleta base, y tiene dueño.** La aprobó el propietario el
2026-09-30 para que una paciente Gold se distinga al instante en el inbox y en la ficha. Es latón
apagado, no amarillo: 5,29:1 sobre blanco y 4,52:1 sobre `gold-bg` (AA). No es un estado ni una
alerta, y no se usa para nada más: si otra cosa "necesita dorado", la respuesta es la de los
canales del dashboard —distinguir por etiqueta, no por color—.

### Estados semánticos

No hay rojo ni ámbar de alarma, y es deliberado: la línea es "premium médico" calmada. Los estados
reutilizan la paleta base, cada uno con su par `-bg`:

- `success` = primary · `info` = secondary · `neutral` = text-muted · **`critical` = negro, no rojo**
- `gold` no es un estado: es la variante del sello Gold (`CATEGORIA_BADGE`), el único uso del latón

Se consumen **solo** vía `<app-badge variant="…">`. Si una vista necesita un rojo de alerta,
eso es un cambio de identidad visual: consúltalo antes de introducirlo, no lo resuelvas con un
hex local.

## Geometría y superficie

- Botones: `rounded-full` (píldora) — siempre
- Inputs: `rounded-xl` (12px) · Tarjetas y modales: `rounded-2xl` (16px)
- Sombras: solo `shadow-subtle` y `shadow-lifted`
- **Glassmorphism (`backdrop-blur`): solo en capas que flotan *sobre* el contenido** — el toast y
  los backdrops de overlay. Nunca en tarjetas, tablas ni superficies de contenido, donde compite
  con la legibilidad de los datos clínicos.

## Filosofía de Diseño: Minimalismo y Densidad Fluida (Estilo Conversaciones)

- **Cero íconos gigantes ni cajas decorativas artificiales**: Los íconos en listados, barras de herramientas y estados vacíos miden entre 12px y 16px, integrados con el texto.
- **Layout fluido a pantalla completa**: Las secciones ocupan el 100% del ancho del layout sin tarjetas estrechas centradas que dejen márgenes vacíos a los lados.
- **Alta densidad de información**: Filas compactas (padding 10-12px), bordes sutiles `border-border`, badges sobrios y acciones en píldora compacta (`size="sm"`).
- **Consistencia en Informes y Gráficos**: Las tablas de datos y gráficos analíticos mantienen su diseño limpio y estructurado sin añadir elementos ornamentales de IA.

## Tipografía y números

Poppins. Jerarquía base del workspace: H1 24 / H2 20 / H3 16 / base 16 / small 14.
**Títulos y etiquetas en tipo oración** («Agente asignado», no «AGENTE ASIGNADO» ni
«Agente Asignado»): sin `uppercase` ni `tracking-*`, seminegrita (600) y 12 px.
Una mayúscula de 10 px ocupa lo mismo que una minúscula de 12 px, pero se lee peor
y endurece la pantalla (2026-11-24: 90 etiquetas pasadas a este estilo). Solo la
constancia imprimible conserva mayúsculas; `verificar-ui` rechaza el resto.

Los cuerpos diminutos tienen nombre: `text-2xs` (11px) y `text-3xs` (10px), en
`@theme`. `text-[10px]`/`text-[11px]` escritos a mano los rechaza `verificar-ui`.
Las cabeceras de sección usan `.crm-titulo-seccion` (15px); las utilidades de
cada contexto conservan la densidad de tablas y cajones. Los radios `xl` y
`2xl` se definen en `@theme` para CSS y Tailwind.

Informes, Servicios y configuración comparten `.crm-panel`, `.crm-barra-periodo`,
`.crm-icono-periodo` y `.crm-grid-dos`. Son utilidades de presentación en
`styles.css`; no copiar sus reglas en hojas locales. Los porcentajes son
`.crm-porcentaje` y los datos de contexto siguen siendo `.crm-meta`.

**Montos, teléfonos, fechas y cualquier número en columna van con `tabular-nums`** (ya viene en
`<app-table>` y en los charts). Sin ancho fijo por dígito, las cifras bailan al cambiar de fila y
una tabla de comisiones se vuelve incómoda de escanear.

## Verde secundario: acento, no texto

`--color-secondary` (#39ADA3) mide 2,73:1 sobre blanco: vale para íconos,
fondos tenues y bordes, no para leer. El texto en ese verde va con
`text-secondary-texto` / `var(--color-secondary-texto)` (mezcla 35 % secundario +
65 % primario, ≥ 4,6:1 en los tres fondos). Lo mismo vale para `info`, que es
el mismo verde: `<app-badge variant="info">` ya pinta su texto así. El gris
`text-muted` va entero: con opacidad (`/90` = 3,96:1, `/50` = 1,98:1) no llega,
tampoco en un *placeholder*. `verificar-ui` rechaza `text-secondary`, `text-info`
y `text-text-muted/N` en etiquetas de texto.

## Ayudas: `appAyuda`, no `title`

Lo que explica algo —qué significa una insignia, por qué un botón está apagado,
qué hace un filtro— va con la directiva `appAyuda`
(`shared/directives/ayuda.directive.ts`): un globo oscuro que sale con el ratón,
con el foco del teclado y, en el teléfono, al tocar un dato o al mantener
pulsado un control. El `title` del navegador no existe en táctil. Se conserva
`title` solo para el nombre corto de un botón de ícono o el texto completo de
algo recortado; `verificar-ui` rechaza un `title` de más de 60 caracteres. Una
explicación larga con título es `<app-info-hint>`.

## Notas en caja y filas que se deslizan

- **Nota en caja**: `class="crm-aviso"` (neutra) o `crm-aviso crm-aviso-critico`
  (lo que impide seguir o no se deshace). Fija fondo, radio y relleno; el tamaño
  del texto (`text-xs`/`text-sm`) y el `role` los pone la plantilla.
  `verificar-ui` rechaza la caja armada a mano (`aviso-a-mano`).
- **Fila de chips o pestañas** que no cabe en el teléfono: `class="crm-chips"`.
  Se desliza en horizontal sin barra visible.
- **Barras de desplazamiento**: finas y del color del borde en todos los
  navegadores (`styles.css`). El área de trabajo reserva su sitio
  (`scrollbar-gutter: stable`) para que el contenido no se corra al cambiar de vista.
- **Texto largo en un formulario**: `<app-input [multiline]="true">`, no un
  `<textarea>` con clases propias.

## Guardar siempre a la vista

En un cajón o un modal, la acción que guarda vive en un **pie fijo**: el cuerpo
se desplaza (`flex-1 overflow-y-auto`) y el pie no (`shrink-0`, o el slot
`[pie]` de `<app-modal>`). El botón principal va a la derecha, con su verbo y
objeto («Guardar horario»), y «Cancelar»/«Deshacer» a su izquierda en `ghost`.

- **Formulario que crea algo** (nuevo médico, nueva venta): pie con «Cancelar» y
  la acción, apagada hasta que el formulario sea válido.
- **Ficha que se edita en el sitio** (pestañas del médico): `<app-barra-guardado>`,
  presente desde que se abre. No se pinta «solo si hay cambios»: quien busca
  dónde se guarda tiene que encontrarlo antes de tocar nada.
- **Algo que se guarda solo, fila a fila** (una ausencia, un acceso): un botón
  junto al título abre un formulario corto con su propio «Guardar» principal,
  que se cierra al guardar. No comparte la barra de la pestaña.

## Confirmar antes de lo que no se deshace

Borrar, anular o descartar cambios se pregunta con `DialogService.confirmar()`
(`shared/components/dialog/confirmacion.component.ts`), nunca con
`window.confirm`: el cuadro del navegador enseña la URL y «Aceptar/Cancelar» y
no dice qué va a pasar. El título es la pregunta corta («¿Anular el pago?»), el
mensaje dice la consecuencia y el botón nombra la acción («Anular pago»);
`peligrosa: true` lo pinta en tono crítico. El foco entra en «Cancelar»;
Escape y el clic fuera cancelan. Cerrar con cambios sin guardar usa la misma
pregunta para todos (`CONFIRMAR_DESCARTE`). `verificar-ui` rechaza
`confirm()`/`alert()`.

## Capas (z-index)

Una sola escala en `styles.css` (`--z-topbar`, `--z-sidebar`, `--z-panel-movil`,
`--z-barra-inferior`, `--z-dialogo`, `--z-aviso`…). Las superficies globales la
leen con `z-index: var(--z-…)` en CSS o `z-(--z-…)` en clases; `verificar-ui`
rechaza cualquier capa ≥ 100 escrita a mano. Los números pequeños dentro de un
componente siguen siendo locales. Los diálogos y cajones viven en
`.cdk-overlay-container` (1000): lo que deba verse con un cajón abierto —los
avisos— va en `--z-aviso` (1100). Hasta 2026-11 los avisos estaban en `z-50` y
un error al guardar dentro de un cajón quedaba tapado por su fondo.

## Animación

Clases utilitarias definidas en `styles.css` — úsalas en vez de escribir `@keyframes` nuevos:

| Clase | Para |
|---|---|
| `animate-modal-pop` | Apertura de modales y popovers |
| `animate-fade-scale` | Aparición suave de paneles |
| `animate-toast-slide` | Entrada del toast |
| `animate-drawer-in` | Entrada de un cajón lateral — **la pone `<app-drawer>`, no la escribas a mano** |

Un cajón entra **desde su borde**, no desde el centro: `animate-fade-scale` lo hacía
brotar del medio de la pantalla, que no dice de dónde viene ni hacia dónde se cierra.

### El cajón lateral es un átomo, no un patrón que se copia

Todo panel que entra por la derecha —formulario, ficha, detalle— es `<app-drawer>`
abierto con `DialogService.abrirCajon()`. **Ninguna vista escribe su propio `<aside>`
de cajón ni el `panelClass` del overlay**, y `check:skills` lo rechaza.

La regla nació de un caso concreto: la conversión de modales a cajones
(2026-09-05) dejó diez `<aside class="h-full w-full sm:w-[…] … animate-drawer-in">`
en seis plantillas, con **cinco anchos distintos** inventados al copiar, seis copias
de la misma cabecera y nueve del mismo `panelClass`. Ninguna traía trampa de foco
pese a declarar `aria-modal="true"`, y solo dos páginas cerraban con Escape —las dos
que se habían escrito su propio `@HostListener`—. Es el modo típico de fallo aquí:
no se rompe nada visible, se rompe la consistencia y la accesibilidad en silencio.

| Necesitas | Usa |
|---|---|
| Cabecera normal (icono + título + subtítulo) | `titulo` / `subtitulo` / `icono` |
| Cabecera propia (avatar, badges, degradado) | slot `[cabecera]` + `etiqueta` para el nombre accesible |
| Una barra de pestañas bajo el título | slot `[subcabecera]` |
| Un pie de acciones fijo | un hijo con `shrink-0` al final; si hay `<form>`, que el form sea la columna (`flex-1 min-h-0 flex flex-col`) y el pie su último hijo |

**Un cajón de alta o edición se abre con `confirmarDescarte: true`.** Si ya se escribió o
eligió algo dentro, Escape o un clic fuera preguntan antes de descartarlo; Guardar y Cancelar
cierran con `dispose()` y no preguntan. Los buscadores (`type="search"`) no cuentan. **Límite:** se
entera por los eventos `input` y `change`, así que un cambio hecho solo con clics (chips de rol,
elegir un paciente de una lista) no lo activa; un formulario donde eso pese usa `puedeCerrar`
con su propio estado, como Líneas. Una ficha
de consulta no lo lleva: preguntaría sin motivo. Un editor con su propio estado de «sin guardar»
(Líneas → Menú, Cobro, Asistente) usa `puedeCerrar` y el mismo `AVISO_DESCARTE`. Hasta el
2026-10-19 solo Líneas lo hacía: en Nueva venta, con el comprobante ya adjunto, un clic fuera
lo borraba todo.

Los cuatro anchos (`sm` 500/540 · `md` 520/580 · `lg` 560/640 · `xl` 600/720) son la
escala completa. Si uno nuevo no cabe en ella, la pregunta es por qué esa vista es
distinta, no qué número poner.

`ancho="ancho"` reserva dos columnas para las fichas extensas de Servicios.
`alto="contenido"` ajusta los formularios breves en escritorio (con techo de
viewport y scroll); en móvil conserva pantalla completa. El valor por defecto
`pantalla` mantiene las fichas de consulta a toda altura. La geometría, zonas
seguras y scroll del contenido proyectado viven en `styles.css`, bajo
`.crm-drawer`; no se duplican estilos por vista.

Curvas: `--ease-spring-smooth`, `--ease-spring-bounce`, `--ease-press`. Para hover y transiciones
simples, `transition duration-200` (colores, sombra, opacidad y transform); `transition-colors`
si solo cambia el color, y una barra de progreso `transition-[width]`. **Nunca
`transition-all` ni `transition: all`**: animan también ancho, alto y padding, así que
cualquier cambio de layout se vuelve animación. Lo rechaza el build desde el 2026-10-19
(45 usos; este párrafo lo recomendaba). **Desde una plantilla, una curva se escribe
`ease-(--ease-spring-smooth)`**, nunca `cubic-bezier(…)` suelto: como clase eso son cuatro
clases que Tailwind no conoce, y así estuvo `<app-button>` —todos los botones del CRM con el
`ease` por defecto— hasta el 2026-09-23.

`loader` gira solo (lo hace el átomo del ícono): no le añadas el giro de Tailwind por fuera —gira el doble— ni
lo uses como ícono de «Reintentar», que parecería estar cargando. Reintentar es `rotate-cw`.

**Gráficos y bloques pesados bajo el pliegue van en `@defer (on viewport)`**, con un
`<app-loading-skeleton>` de **altura exacta** en el `@placeholder`. Si el esqueleto mide distinto
que el contenido real, la página salta al cargar (CLS) y se siente barata. Ver
`analitica.page.html` y `ventas.page.html`.

## Inventario de átomos (`src/app/shared/components/`)

| Componente | Selector | API |
|---|---|---|
| Button | `<app-button>` | `variant` (primary/secondary/ghost/**critical** — destructiva; negro de paleta, no rojo), `size` (**xs** = acción de solo ícono en filas densas, círculo de 28 px con `[circle]` · sm = cabeceras y barras, como el cerrar del cajón · md), `type`, `icon`, `loading`, `disabled`, `fullWidth`, `circle`, **`ariaLabel`** (obligatorio en los solo-ícono: sin texto proyectado el lector de pantalla solo dice "botón") · `(clicked)` |
| Switch | `<app-switch>` | `disabled`, `ariaLabel` · `[(value)]` — enciende/apaga una capacidad. `role="switch"`, no un checkbox: un checkbox marca una opción de un conjunto, un switch activa algo |
| Select | `<app-select>` | `label`, `size` (sm=filtro de barra / md=campo de formulario), `icono`, `disabled`, `fullWidth`, `ariaLabel`, `activo` (filtro con valor puesto: se tiñe de primario) · `[(value)]` · proyecta sus `<option>` — **el único desplegable**; no escribas un `<select>` a mano |
| Input | `<app-input>` | `label`, `type` (incl. password con toggle), `icon` (decorativo, solo en una línea), `placeholder`, `autocomplete`, `error`, `disabled`, `multiline` (renderiza `<textarea>` en vez de `<input>`, mismo wrapper/label/error), `rows` (solo con `multiline`), **`ariaLabel`** (nombre accesible si no hay `label`: un buscador en una barra) · `[(value)]` |
| Badge | `<app-badge>` | `variant` (success/info/neutral/critical/gold — gold solo para la categoría Gold), `icon` |
| Card | `<app-card>` | `padding` (sm/md/lg), `hoverable` |
| Drawer | `<app-drawer>` | `ancho` (sm/md/lg/xl/ancho), `alto` (pantalla/contenido), `titulo`, `subtitulo`, `icono`, `etiqueta` · `(cerrar)` · slots `[cabecera]` (fila del título) y `[subcabecera]` (bloque a todo el ancho) — **el único cajón lateral**; se abre con `DialogService.abrirCajon()` |
| Modal | `<app-modal>` | `titulo` (requerido), `subtitulo`, `icono`, `critico`, `ancho` (sm/md/lg) · `(cerrar)` · slot `[pie]` para los botones (derecha). El marco único de toda ventana emergente centrada; se abre con `DialogService.openTemplate()`. **Ninguna vista arma el marco a mano** (`animate-modal-pop` + relleno propio): había trece distintos |
| Barra de guardado | `<app-barra-guardado>` | `cambios` (requerido), `error`, `guardando`, `ocupado`, `accion`, `icono`, `sinCambios` · `(guardar)`, `(deshacer)` · proyecta el texto de «hay cambios». El pie de una pestaña o ficha que se edita en el sitio: **siempre visible**, apagado sin cambios. Va como último hijo de la columna, tras el bloque `flex-1 overflow-y-auto`. Nunca una barra que solo aparece al haber cambios. |
| Copiar | `<app-copiar>` | `texto` (requerido), `que` (requerido: «teléfono», «código PAC»), `variante` (icono/boton), `tamano`. Copia un dato corto y lo confirma en el propio botón (✓ un momento); solo avisa aparte si el navegador no deja copiar. No propaga el clic. Ningún `copiarX()` nuevo en una página. |
| Pestañas | `<app-pestanas>` | `pestanas` (requerido: `{ id, label, icon?, pendiente? }`), `activa` (requerido), `etiqueta` (requerido), `prefijo`, `compactas` · `(elegir)`, `(asomar)`. La barra de pestañas de una página o ficha: ARIA, foco itinerante y teclado en un solo sitio. La página decide la activa, la URL y el montaje de cada panel (id «prefijo + panel- + id»). Ninguna barra de pestañas armada a mano. |
| Fecha | `<app-fecha>` | `label`, `ariaLabel`, `disabled`, `error`, `min`, `max`, `tope` (pasado/futuro), `value` (modelo, AAAA-MM-DD o vacío). Se escribe (23/12/2026; las barras se ponen solas) o se elige en un calendario propio con teclado completo; «hoy» es el día de la clínica. Sustituye al calendario del navegador: `verificar-ui` rechaza un campo de fecha nativo (`fecha-nativa`). Fecha con hora sigue con el campo de fecha y hora del navegador. |
| Rango de fechas | `<app-rango-fechas>` | `desde`, `hasta` (modelos), `etiquetaDesde`, `etiquetaHasta`, `tope`, `atajos`, `disabled` · `(cambio)` una vez por gesto. Dos campos de fecha enlazados que no se pueden cruzar; con `atajos`, hoy / últimos 7 y 30 días / este mes. |
| Confirmación | `<app-confirmacion>` | `titulo`, `mensaje`, `accion`, `cancelar`, `peligrosa` · `(resuelta)`. No se escribe en una plantilla: se abre con `DialogService.confirmar()`, que recibe esos mismos campos y devuelve `Promise<boolean>`. Sustituye a `window.confirm` |
| KpiCard | `<app-kpi-card>` | `label`, `valor` (requeridos; número → lo formatea el átomo), `icon`, `tono` (primary/secondary/neutral/critical), `tonoValor`, `destacado`, `compacto`, `pie`, `pieIcono` + contenido proyectado |
| Avatar | `<app-avatar>` | `initials` (requerido), `size`, `variant` (light/solid), `imageUrl`, `nombre` |
| Icon | `<app-icon>` | `name` (catálogo cerrado), `size`, `strokeWidth` |
| EmptyState | `<app-empty-state>` | `icon`, `title` (requerido), `description` + contenido proyectado |
| ErrorCarga | `<app-error-carga>` | `que` ("los clientes"), `titulo`, `descripcion` · `(reintentar)` — estado de error de una vista con datos remotos |
| LoadingSkeleton | `<app-loading-skeleton>` | `shape`, `width`, `height` |
| PageHeader | `<app-page-header>` | `title` (requerido), **`subtitle`** + acciones proyectadas |
| FilterChip | `<app-filter-chip>` | `active`, `count`, `size`, `transitions` (true por defecto; false en los filtros del inbox para pintar y cambiar de estado sin fundidos) · `(clicked)` |
| Table | `<app-table>` | `dense`, `maxHeight`, `etiqueta` (nombre de la región desplazable por teclado), `plana` (sin marco, radio ni sombra: tabla dentro de un documento, como la constancia de Resultados; nunca enmarcar una tabla dentro de otra superficie) — proyecta `<thead>`/`<tbody>` nativos |
| ThOrdenable | `th[appOrdenable]` | `appOrdenable` (columna, requerido), `orden`, `direccion`, `direccionInicial` · `(ordenar)` — conserva el orden de la vista (servidor en listas paginadas); proyecta `app-info-hint` fuera del botón |
| Paginator | `<app-paginator>` | `pagina`, `totalPaginas`, `total` (requeridos), `limite` · `(cambiar)` |
| BarChart | `<app-bar-chart>` | `items`, `mode` (BAR/COLUMN), `title`, `subtitle`, `height`, `formatType`, `origenMoneda` · `(segmentClick)` |
| DonutChart | `<app-donut-chart>` | `items`, `title`, `subtitle`, `etiquetaTotal`, `formatType`, `origenMoneda` · `(segmentClick)` — un ítem sin color propio toma el de la rampa por índice (ver «Tonos de un gráfico») |
| Sparkline | `<app-sparkline>` | `valores` (requerido; un valor nulo es un tramo sin dato y se salta en vez de pintarse en cero), `area` (rellena suave bajo el trazo, del mismo tono), `grosor` — línea de tendencia sin ejes para el pie de una tarjeta; el color lo pone la clase del contenedor, p. ej. text-primary. **Siempre con datos reales**: el dashboard tuvo trazos fijos escritos a mano que dibujaban la misma curva hubiera o no ventas |
| InfoHint | `<app-info-hint>` | `titulo` (requerido), `size` + contenido proyectado — el "!" que explica una regla |
| SelectorPeriodoEmpty | `<app-selector-periodo-empty>` | `periodos`, `cargando`, `titulo`, `descripcion`, `icono`, `puedeImportar` · `(periodoSeleccionado)`, `(importarClic)`, `(archivoSeleccionado)` |
| Timeline | `<app-timeline>` | `gap` — eje vertical con punto; proyecta un `<article class="crm-timeline-evento">` por hito (clases `crm-timeline-fecha` / `crm-timeline-valor`) |
| ImageViewer | `<app-image-viewer>` | `imageUrl`, `title` · `(closed)` — visor a pantalla completa de un adjunto |
| MonedaToggle | `<app-moneda-toggle>` | *(sin API)* — cambia Bs/USD en toda la app. Es un `.crm-segmento` de dos opciones; el tamaño lo fija la clase |
| NotificacionesBell | `<app-notificaciones-bell>` | *(sin API — vive en el topbar del layout)* — campana de recordatorios: contador de Actividades vencidas/de hoy, panel desplegable con tiempo real y acción rápida de completar |
| Layout | `<app-layout>` | *(sin API)* — el armazón de la app: header, sidebar y `<router-outlet>` |
| DialogService | *(servicio)* | `openTemplate(tpl, vcr)` — modales por CDK Overlay, ver `crm-feature-page` |

### Uso típico

```html
<app-page-header title="Clientes y Pacientes" subtitle="Gestión integral de contactos.">
  <app-button icon="plus" (clicked)="abrirCreacion()">Nuevo</app-button>
</app-page-header>

<app-filter-chip [active]="filtro() === 'GOLD'" [count]="totalGold()" (clicked)="cambiarFiltro('GOLD')">
  Gold (VIP)
</app-filter-chip>

<app-table [dense]="true" maxHeight="calc(100dvh - 220px)">
  <thead>
    <tr><th class="text-left">Paciente</th><th class="text-right">Monto</th></tr>
  </thead>
  <tbody>
    @for (venta of ventas(); track venta.id) {
      <tr>
        <td class="text-left">{{ venta.cliente.nombre }}</td>
        <td class="text-right">{{ venta.monto | moneda }}</td>
      </tr>
    }
  </tbody>
</app-table>

<app-button variant="primary" icon="user-plus" [loading]="guardando()" (clicked)="guardar()">
  Guardar Registro
</app-button>
```

## `<app-donut-chart>` y `<app-bar-chart>` con clic: `ChartItem.id`

`ChartItem` acepta un `id` opcional — la clave de negocio para navegar (ej. el
`origen` de un lead), separada de `label` (lo que se lee) y de `sublabel` (un
dato secundario que ahora también se pinta en la leyenda de la dona). `(segmentClick)`
de `<app-donut-chart>` emite `item.id ?? item.label`.

Existe porque el Dashboard traía su propia dona en SVG a mano —duplicando
`stroke-dasharray`/leyenda/hover que el átomo ya resolvía— con un gris fuera de
la paleta (`#F1F5F9`) que ningún validador veía por estar en un atributo SVG
del `.html`, no en una clase Tailwind ni en un `.css`. Si necesitas clic en una
dona o en unas barras, usa `id`/`(segmentClick)` en vez de reescribir el SVG.

## Tonos de un gráfico: `RAMPA_GRAFICOS`, nunca un hex (2026-10-12)

`src/app/shared/components/charts/rampa-graficos.ts` tiene los ocho tonos de las porciones
(`colorDeRampa(i)`) y el gris de «lo que falta» (`COLOR_NEUTRO_GRAFICO`, para «sin respuesta» u
«otros»): todos son `var(--color-…)` o `color-mix()` sobre la paleta, ordenados para que dos
vecinos no se confundan. Hasta esa fecha `<app-donut-chart>` pintaba con `primary` toda porción
sin color, y las donas de Servicios y Ventas eran **un solo verde**: la proporción solo se leía en
la leyenda.

- **Un color con `var()` o `color-mix()` en SVG va por `[style.stroke]`/`[style.fill]`, no por
  `[attr.stroke]`**: un atributo de presentación no garantiza resolver funciones de CSS.
- Más de ocho porciones ya no se leen en una dona: agrupa el resto en «Otros» con el neutro.
- Una escala de intensidad (un mapa de calor) se deriva igual:
  `color-mix(in srgb, var(--color-primary) N%, var(--color-bg-light))`, y la celda vacía es
  `--color-bg-workspace` (superficie, no gris de texto).
- **Los radios del build valen también aquí** (12 px, 16 px, píldora, 50 % o 0). Un mapa de
  calor con celdas de 3–5 px rompe `check:skills`: el del Dashboard es una **matriz de
  puntos** (`border-radius: 50%`, `aspect-ratio: 1`, `max-width`), que además no se deforma al
  cambiar el ancho de la tarjeta. Ejemplo vivo: `dash-analisis.component.css`.

## Íconos: catálogo cerrado, cero emojis

`IconName` en `icon.component.ts` es un catálogo cerrado (estilo Lucide, outline, stroke 2).
Para usar uno nuevo: añade el `@case` con el path del SVG y su nombre al tipo `IconName`.

- **Nunca pegues un `<svg>` suelto** en una vista — se escapa del catálogo y del tamaño/stroke coherentes.
- **Nunca uses emojis** en etiquetas, botones, títulos ni modales. Renderizan distinto en cada
  sistema operativo y rompen el tono clínico; el ícono vectorial es la única fuente de simbología.
  *(Esta regla aplica a la interfaz. Los emojis en documentación como este archivo están bien.)*

## Al partir una página en subcomponentes, el CSS viaja con su HTML

Los componentes usan encapsulación `Emulated`: Angular marca los elementos de
*cada* plantilla con un atributo propio y acota su CSS a ese atributo. Por eso,
al mover un bloque de HTML a un subcomponente, **el CSS del padre deja de
aplicarle** — y la página se queda sin estilos sin que nada avise.

Ninguna compuerta lo detecta: `check:tipos`, `check:skills` y `npm run build`
pasan en verde sobre una vista rota, porque el problema no es de tipos ni de
sintaxis, es de a qué elemento le llega la regla.

**Al terminar un refactor así, comprueba que ningún selector quede definido en un
archivo y usado solo en otro.** Es lo único que atrapa el fallo.

### El tema de una librería de terceros: `ViewEncapsulation.None`, y va en el componente

La misma regla al revés. Schedule-X pinta su propio DOM dentro de
`<sx-calendar>`, así que esos nodos **nunca** llevan el atributo
`_ngcontent-…`: con encapsulación `Emulated` su tema compila a
`.sx__…[_ngcontent-xyz]`, no casa con nada y el calendario sale desnudo. Por
eso `ActividadesCalendarioComponent` declara `ViewEncapsulation.None`.

Y el tema **viaja como `styleUrl` de ese componente**, no en los `styles` de
`angular.json`. Estuvo global hasta el 2026-09-14 y eso metía sus 33,7 kB
(5,4 kB gzip) en el paquete inicial de todo el mundo —también en el login, y
también de quien nunca abre la pestaña Calendario—. Sacarlo bajó el CSS inicial
de 100,98 kB a 72,56 kB brutos (14,25 → 9,99 kB transferidos).

Las dos formas de meter CSS de terceros **no son la misma**, y confundirlas
costó un despliegue:

| Cómo | Qué hace esbuild | Resultado |
| --- | --- | --- |
| `import '…/index.css'` en el `.ts` | emite un `.css` suelto en `dist/` | **huérfano**: nadie lo enlaza al cargar la ruta, vista sin estilos |
| `styleUrls: ['…/index.css']` | lo compila **dentro** del JS del componente | se inyecta al instanciarlo; cero peticiones extra |

Con `None`, el `.css` propio del componente también se vuelve global: sus
clases van prefijadas `crm-` y tienen que ser únicas en el proyecto.

### Si la misma clase la necesitan dos o tres plantillas, es un átomo

Copiar el bloque de CSS a cada subcomponente *funciona* — es el precio de la
encapsulación — pero es la señal de que ese pedazo de interfaz ya no pertenece a
una vista. Al partir `features/servicios` quedaron tres plantillas maquetando a
mano la misma tarjeta de KPI, cada una con su copia de `.kpi-card`, `.kpi-icono`
y sus variantes.

Cuando eso pase, extrae un átomo a `shared/components/` en vez de repartir
copias: una sola definición, un solo lugar donde cambiarla, y el resto de las
vistas lo hereda gratis.

**No siempre hace falta un átomo — a veces alcanza una clase utilitaria
global.** Cuando lo que se repite es *solo estilo* (una celda pegajosa, una
fila clicable, un badge) sin marcado propio que estructurar ni lógica que
envolver, una clase en `styles.css` (`.celda-sticky`, `.fila-clicable`,
`.badge-servicios`) resuelve lo mismo con menos ceremonia que un componente.
La pregunta que decide: si además se repite *marcado* (la misma estructura de
tags, un `input()`, un evento), es un átomo; si se repite nada más que una
regla CSS, es una utilidad. Las tres de `servicios` empezaron copiadas byte a
byte en `servicios.page.css` y dos tablas de subcomponentes — subirlas a
`styles.css` bastó, y de paso quedaron disponibles para cualquier tabla nueva.

### Los datos de apoyo NO son píldoras — `.crm-meta`

Una píldora dice *estado*: es lo que hace `<app-badge>` y por eso lleva color.
Teléfono, código PAC, agente asignada, canal de origen **no son estados**: son
datos de apoyo. Escritos como píldoras —cada uno con su borde, su fondo y su
`text-[10px]`— una cabecera termina con cinco cápsulas de colores distintos que
no se leen, se miran; y el nombre, que es lo único importante, pierde contra
ellas.

La cabecera de la ficha del paciente llegó a tener el estado, el PAC, la agente
y **tres acciones** en la misma fila envuelta, todo con la misma forma. El
usuario lo describió como "tanta información, tantos botones", que es
exactamente el síntoma.

```html
<h2 class="text-base font-bold text-text-dark truncate">{{ cli | nombreCliente }}</h2>
<app-badge class="shrink-0" [variant]="…">{{ … }}</app-badge>   <!-- el estado, y solo el estado -->

<div class="crm-meta mt-1">
  <span class="crm-meta-clave">{{ cli.telefono }}</span>
  @if (cli.pac; as codigo) { <span class="crm-meta-clave">{{ codigo }}</span> }
  @if (cli.agente; as ag) { <span>Agente: {{ ag.nombre }}</span> }
</div>
```

`.crm-meta` pone los separadores `·` desde el CSS (`> * + *::before`), no desde
el HTML: así una plantilla puede ocultar un dato con `@if` sin quedarse un punto
suelto al principio. `.crm-meta-clave` es para lo que se lee en cifras —teléfono,
PAC—, en monoespaciada y con `tabular-nums`.

**Y las acciones no van mezcladas con los datos.** En la ficha del paciente
viven a la derecha de la fila de pestañas, solo-ícono (`<app-button [circle]>`
con `ariaLabel`), porque son los mismos tres iconos del menú lateral y ya se
leen sin etiqueta.

### La cápsula diminuta tiene cinco nombres, y ninguno es "a mano"

`rounded-full` + `text-[10px]` es la forma que toma acá un dato que alguien
quiso destacar. Se escriben de a una y no rompen nada, así que se acumulan:
llegaron a ser **dieciocho repartidas por nueve vistas**. El problema no era el
número, era que la misma forma decía tres cosas incompatibles. Elegí cuál es:

| Qué es | Con qué se escribe |
|---|---|
| Un **estado** (categoría, etapa, "Sin asignar") | `<app-badge>` |
| Un **contador de pestaña** ("Todas · 325") | `.crm-contador`, con `.crm-contador-activo` o `.crm-contador-inverso` (sobre superficie primaria rellena) |
| Un **dato de apoyo** (teléfono, PAC, canal, agente) | `.crm-meta` / `.crm-meta-clave`, y `.crm-meta-sm` en tarjetas |
| Algo que la agente **teclea** (atajo de Mi Memoria) | `.crm-atajo` |
| La **medalla** #1/#2/#3 sobre un avatar | `.crm-medalla` (el color sigue viniendo del `.ts`) |
| La **categoría** de una fila (tipo de actividad) | `.crm-tipo` — ícono + palabra, **sin cápsula**: la cápsula es del estado |
| Una **acción de contacto** (`<a>` a WhatsApp o `tel:`) | `.crm-accion-enlace` (+ `-whatsapp`). Son enlaces, no botones: abren otra app y se copian |
| Una fila o tarjeta **vencida** | `.crm-vencida` — filo izquierdo, no fondo teñido |
| Un **control segmentado** (Lista/Calendario, Bs/USD) | `.crm-segmento` + `.crm-segmento-opcion` (+ `-activo`). En una barra densa —la topbar— se le suma `.crm-segmento-compacto`, que solo reduce cuerpo y sube la opción activa a `--color-primary` para que se lea a 11px |
| La **barra de pestañas** de una página (Finanzas, Servicios, Campañas) | `.crm-segmento .crm-segmento-pestanas` — mide lo que sus etiquetas y scrollea; eran dos copias idénticas con sombra y tokens propios |
| El **cuerpo** de esas pestañas, que se quedan montadas | `.crm-pestanas-cuerpo` > `.crm-pestana-panel` (+ `.crm-pestana-panel-oculta` y `[attr.inert]` en la que no se mira). Aparta sin `display: none`: no rehace el layout al volver |
| Una **acción en línea de texto** («Limpiar todos», «Ver adjunto», «Quitar») | `.crm-enlace` (+ `-critico`). El tamaño lo pone el contexto. No dentro de una burbuja de chat, que hereda su color |
| La **línea de WhatsApp** de un chat | `.crm-linea` — punto en `secondary` (el token declarado para *indicadores*, no `primary`, que es de botones y estados activos) + nombre en voz baja. **No es cápsula:** la píldora es del estado y una línea es un canal |

`check:skills` rechaza cualquier `class` que junte `rounded-full` con un tamaño
de texto de 11px o menos, fuera de `shared/components/`. Los átomos arman sus
clases en el `.ts`, así que no caen en la red.

> **El hueco de `rounded` a secas está cerrado (2026-09-23).** La misma cápsula
> escrita con `rounded` o `rounded-md` esquivaba esta red: así vivieron la
> píldora de PAC —escrita de cinco formas en Clientes, Leads, Ventas y dos
> buscadores— y las etiquetas del cliente. Ahora `verificarRadiosEnPlantillas`
> rechaza esos radios en cualquier plantilla, y el PAC va en `.crm-meta-clave`.

**Ojo con `.crm-meta` y la cascada**: vive fuera de toda `@layer` y Tailwind pone
sus utilidades en `@layer utilities`, así que su `font-size` **le gana** a un
`text-[10px]` puesto en la plantilla. Por eso la variante compacta es una clase
propia (`.crm-meta-sm`) y no un ajuste desde el HTML. Y `.crm-meta` pone un `·`
entre cada hijo: si el contenido es un solo dato con su icono, no es una lista y
no lleva esa clase.

## Un contenedor que scrollea NO puede ser el que redondea

`position: sticky` no queda recortado por el `border-radius` del contenedor que
hace su scroll. Si el mismo elemento lleva `border-radius`, `overflow: auto` y
dentro una cabecera sticky, en cuanto la tabla scrollea el fondo de la cabecera
pinta **cuadrado sobre las esquinas redondeadas** y el contenido parece salirse
de la caja. Lo mismo abajo con un `tfoot` sticky.

Por eso `<app-table>` tiene dos divs y no uno:

```
.crm-table-marco    borde + radio + sombra + overflow:hidden   ← recorta, NO scrollea
  └ .crm-table-scroll   overflow:auto + max-height             ← scrollea, sin radio
      └ table.crm-table
```

Si maquetas otra superficie con cabecera o pie pegajoso, sepáralos igual. Y si
añades una clase de afinado desde fuera (lo hace `resumen-anual.page.css` para
apretar las filas), cuélgala de `.crm-table-dense`, que vive en el marco y por
tanto es ancestro de todo lo demás.

## El gris de la paleta es color de TEXTO, no de superficie

`--color-text-muted` (#6B7280) está para texto secundario. Usado como fondo de
un bloque grande —un segmento de barra, un carril de progreso, una tarjeta— se
lee como un hueco apagado y compite con el texto en vez de acompañarlo, sobre
todo dentro de una interfaz que por lo demás es verde.

Para superficies suaves hay dos tokens hechos para eso:

| Quiero | Token |
|---|---|
| Fondo del área de trabajo, `<select>`, cajas neutras | `--color-bg-workspace` |
| Carril de progreso, pista de una barra, chip suave | `--color-bg-light` |

Y para una **rampa** de varios tonos (una barra apilada, una serie), deriva con
`color-mix()` sobre `--color-primary` y `--color-secondary`, ordenando los pasos
para que dos vecinos no queden a una distancia mínima:

```css
color-mix(in srgb, var(--color-secondary) 28%, white)   /* el más claro */
var(--color-primary)
var(--color-secondary)
color-mix(in srgb, var(--color-primary) 45%, white)
color-mix(in srgb, var(--color-primary) 72%, white)
```

Ejemplo vivo: `composicion-pago.component.css`.

## Filtros: el chip ya sabe contar, y el grupo necesita nombre

`<app-filter-chip>` acepta `count`. Úsalo siempre que el número se pueda sacar de
datos que YA están en memoria: un chip en cero avisa de que pulsarlo vacía la
tabla **antes** de pulsarlo, y eso ahorra el "no encuentro nada".

El contador cuenta el total de esa categoría, **no** lo que quedaría tras
combinarlo con el buscador. Un selector que cambia sus propios números mientras
escribes no se puede usar para decidir.

Varios chips que son opciones de lo mismo van envueltos en
`<div role="group" aria-label="…">`: sueltos, un lector de pantalla los anuncia
como botones sin relación. El `aria-pressed` de cada uno ya lo pone el átomo.

## Fotos de perfil: `<app-avatar>` ya cae solo a las iniciales

Pásale `imageUrl` y `nombre`; si la foto es `null` pinta las iniciales sin que
haya que ramificar en la plantilla. `nombre` es solo para el texto alternativo —
sin él la imagen se anuncia como "Foto de perfil", que no dice de quién es.

En este CRM `Usuario.foto` es un **data URL en base64** guardado en la columna,
no una clave de R2: no caduca, no hay que firmarlo y se pinta sin tocar la red.
Medido en producción: ~10 KB por persona.

Para ponerle cara a una vendedora de la planilla, crúzala por **`codigo`**, que
es la clave que el schema declara como puente (`Usuario.codigo` ES el
`vendedora_pk` del Excel). Cruzar por nombre es cómo una ficha acaba con la cara
de otra persona. Las fotos llegan por `/planilla-comisiones/vendedoras`, que el
interceptor cachea 60 s: se descargan una vez por sesión.

## Fechas: una operación de la clínica se muestra en hora de la clínica

`{{ x | date: '…' }}` usa la zona del **dispositivo**. Para una fecha de
operación —cita, reserva, actividad, pago, campaña programada, vigencia de
promoción— eso es un día que depende de dónde esté sentada quien mira.

| Qué es el valor | Cómo se muestra |
|---|---|
| Un **instante** de la operación (`fechaProgramada`, `reservaFecha`, `pagadoEn`, `fecha` de una venta) | `\| fechaClinica: 'dd/MM/yyyy'` |
| Un **día de calendario** sin hora (`'2026-09-20'`, un `@db.Date`) | `\| fechaCivil` |
| Una marca **técnica** (`createdAt`, `updatedAt`, `calculadoEn`) | `\| date: '…'` — se queda en la zona del dispositivo a propósito |

Las dos primeras salen de `core/fechas/`, que es el gemelo de `common/fechas/`
del backend y la única fuente de la zona.

**Y el idioma es `es-BO`**, puesto en `app.config.ts` (`LOCALE_ID` +
`registerLocaleData`). Sin eso Angular usa `en-US` y los quince formatos con mes
de texto salían en INGLÉS —«9 Oct 2026», «14 Aug 2026»— en una clínica
boliviana, mientras los helpers de TS lo escribían en español: el mismo mes de
dos maneras según la pantalla. El dinero ya iba en `es-BO` explícito, así que las
fechas eran lo único que faltaba. Lo fijan dos pruebas con agosto y enero, que
son los meses que delatan el idioma.

### Las dos cicatrices

**1. El desfase tecleado.** `DatePipe` no acepta nombres IANA, solo desfases, así
que no había forma de pasarle `ZONA_CLINICA` y seis plantillas acabaron con
`'-0400'` a mano. Ahora lo deriva `offsetClinica()` de la zona. Las fechas de
venta del Excel están guardadas a medianoche de La Paz (04:00 UTC): desde
Bolivia se leían bien por coincidencia, y desde Lima o Bogotá —UTC-5— caían a
las 23:00 del día **anterior**.

**2. `'UTC'` no salva un date-only.** Parece que sí y en Bolivia funciona, pero
`DatePipe` parsea `'2026-09-20'` como medianoche **local** y solo después aplica
la zona pedida. Medido con la suite bajo seis `TZ`:

```
TZ=America/La_Paz → 20 sep     TZ=Europe/Madrid → 19 sep
TZ=America/Lima   → 20 sep     TZ=Asia/Tokyo    → 19 sep
```

La fecha de estudio de Resultados acertaba porque sus usuarios están al oeste de
UTC, no porque el código lo garantizara. `fechaCivil` construye medianoche UTC
desde los componentes de la cadena y no mira la zona del proceso.

> `check:skills` rechaza un `'-0400'` escrito a mano y cualquier import de estos
> helpers que no venga de `core/fechas/` —comparando la ruta **resuelta**, porque
> el caso real era `'../actividades/zona-clinica'`, que no lleva «features»
> escrito—. Las pruebas de `core/fechas/` se corren bajo varias `TZ`: una sola
> zona no distingue un pipe correcto de uno que se ejecuta en la máquina
> afortunada.

## Helpers compartidos

- `moneda.pipe.ts` → `{{ monto | moneda }}` o `formatearBs(n)`. **Moneda del sistema: Bs (es-BO).**
  Nunca formatees montos a mano.
- `generarIniciales(nombre)` en `core/auth/user.model.ts` → iniciales para avatares.
  **Sirve para agentes y médicos, NO para clientes** — ver la línea siguiente.
- `shared/pipes/nombre-cliente.pipe.ts` → `{{ x.cliente | nombreCliente }}` y
  `[initials]="x.cliente | inicialesCliente"`. **Obligatorio en todo cliente**, y el
  build lo exige. Un contacto que escribe por WhatsApp sin dar su nombre se guarda
  como `WhatsApp +59171836560`: interpolado en crudo deja la ficha diciendo el
  mismo teléfono dos veces y `generarIniciales` sobre eso da `W+`. Los pipes son
  **puros** a propósito — estas expresiones viven en tablas de 25 filas y en el
  inbox, donde un método del componente se reevaluaría en cada ciclo.
- `shared/models/meses.ts` → `nombreMes` / `nombreMesCorto` (ejes de gráficos, columnas
  estrechas) · **`nombreMesCortoMinuscula`** y **`nombreDiaCorto`** (una fecha escrita en
  línea: «13 oct 2026», «mar 13 oct»). **Ningún archivo escribe su propio array de meses.**
  El de minúscula estaba copiado en cuatro —uno dentro de `shared/models/` mismo— y ya daban
  tres respuestas al mismo mes inválido: `undefined`, `'—'` y `M13`. Es la cicatriz de
  `nombreMes` regenerada por faltar la variante en minúscula.
- `shared/models/estados.model.ts` → etiquetas y variantes de badge de Lead/Venta/Comisión.
- `shared/models/cliente-categoria.model.ts` → Gold/Silver/Bronze/Prospecto.
- `core/api/db-enums.ts` → enums espejo de Prisma, **generados** por `tools/generar-db-enums.mjs`.
  No los edites a mano: se regeneran desde `schema.prisma`.

## Marca

La clínica es **Clínica Montalvo** — nombre y logo (`public/favicon.svg`) ya son definitivos
(2026-08-21). Úsalo con naturalidad en topbar, login, título de pestaña y notificaciones; no
hace falta genericizarlo ni tratarlo como placeholder.

## Mantenimiento

```bash
npm run check:skills
```

Contrasta este archivo con el código: hexadecimales contra los tokens de `styles.css`, cada
`input`/`output` de la tabla de inventario contra el `.component.ts` del átomo, los selectores
`<app-…>`, las clases `animate-…` y las rutas citadas. Va encadenado a `npm run build`.

### Tres reglas dejaron de ser recomendación: el build falla si las rompes

Desde el 2026-08-04 el validador mira también en la dirección contraria — **que el código no
rompa lo que este archivo declara ley**:

| Regla | Qué rechaza |
|---|---|
| Paleta cerrada | cualquier utilidad `bg-/text-/border-…-{amber,red,slate,emerald,…}-NNN` en un `.html` |
| Sombras | cualquier `shadow-{xs,sm,md,lg,xl,2xl,inner}`; solo valen `subtle` y `lifted` |
| Radios | cualquier `border-radius` que no sea 12px (inputs), 16px (tarjetas) o píldora |
| Hexadecimales | cualquier `#rrggbb` ajeno a los nueve de la paleta, en `.css` **y en `.ts`** |
| Un solo cajón | `animate-drawer-in` o el `panelClass` del cajón fuera de su dueño — se usa `<app-drawer>` y `DialogService.abrirCajon()` |
| Nombre de cliente | `{{ …cliente.nombre }}` o `iniciales(…cliente.nombre)` en crudo — va por `nombreCliente` / `inicialesCliente` |
| Píldoras a mano | `rounded-full` + `text-2xs`/`text-3xs`/`text-[≤11px]` en un `class` fuera de `shared/components/` — usa el nombre que le corresponda |
| Radios en plantillas | `rounded` / `rounded-sm` / `rounded-md` en cualquier `class`, y `rounded-lg` en un `<button>` — la regla de radios solo miraba `.css`, y por ahí entraron 81 (2026-09-23) |
| Transiciones | `transition-all` en `.html`/`.ts` y `transition: all` en `.css`/`.ts` — se nombra la propiedad (2026-10-19) |
| Puntos suspensivos | `...` tras una palabra en un `.html` — el texto visible usa `…` (2026-10-19) |

Existe porque el inbox había acumulado **17 desviaciones** —una escala ámbar completa donde la
paleta excluye ámbares a propósito, cinco sombras ajenas, ocho radios distintos— sin que nada
avisara. Una vista no se sale del sistema de golpe: se sale de una clase en una clase.

La deuda de utilidades, sombras y radios está pagada: toda la app respeta la paleta, las dos
sombras y los tres radios. El mecanismo de `DEUDA` en `tools/verificar-skills.mjs` congela lo
que aún no se puede arreglar: se anota el número por archivo y a partir de ahí **solo puede
bajar** —arreglar obliga a actualizar la cifra, empeorar rompe el build—.

**Abiertas desde el 2026-10-19:** los `transition-all` de `analitica.page.html` (5) y
`resumen-anual.page.html` (1). Finanzas y comisiones no se toca salvo pedido explícito, así
que se congelaron en vez de corregirse. Antes estuvo vacía desde el 2026-09-22; la última fue `ORIGEN_COLOR` en el
dashboard: once hexadecimales de marca ajena (azul Facebook, violeta Instagram, ámbar) para
distinguir nueve canales en una dona. Se resolvió como proponía esta sección — **distinguir por
etiqueta, no por color**: los canales son filas de una tabla con su nombre y una barra de
proporción en `primary`. Si alguna vez nueve categorías "necesitan" nueve colores, la respuesta
es la misma.

Lo que se arregló, por si sirve de guía: los estados de lead estaban pintados a mano con
escalas inventadas (sky/amber/emerald) mientras la tabla de la misma pantalla usaba
`ESTADO_LEAD_BADGE`, así que un lead "Convertido" era de dos verdes distintos a la vez. La
regla práctica: **si estás eligiendo un color para un estado, ya existe su variante** en
`shared/models/estados.model.ts`.

Verifica **datos, no criterio**: si añades una regla o cambias un patrón, este archivo se
actualiza a mano. Cuando el validador te contradiga, corrige el skill — el código es la verdad.
