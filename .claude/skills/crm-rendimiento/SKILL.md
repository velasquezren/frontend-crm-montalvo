---
name: crm-rendimiento
description: Método obligatorio para cualquier trabajo de rendimiento en este CRM — cómo medir sin navegador, qué mueve la aguja según las mediciones reales del proyecto y qué decisiones ya tomadas no se deshacen. Úsalo SIEMPRE que el pedido mencione velocidad, lentitud, optimizar, "que vaya más rápido", fluidez, animaciones, caché, bundle, lazy loading, polling o tiempo de carga; antes de escribir un commit con prefijo `perf`; y antes de tocar el interceptor de caché, `provideAppInitializer` o cualquier `setInterval`.
---

# Rendimiento

Este skill no lista técnicas de optimización: lista **el método**. Las técnicas se
eligen después de medir, y en este proyecto casi todas las que suenan bien no
aplican.

## Regla de oro

**Un cambio de rendimiento sin una medición antes y otra después no se commitea.**

No "se siente más rápido". No "esto debería ser más fluido". Un número antes, un
número después, y el número en el cuerpo del commit. Si no se puede medir, el
cambio no es de rendimiento — es de estilo, y va con otro prefijo.

### La cicatriz que hace falta esta regla

El 2026-08-10, entre las 20:50 y las 20:57, se commitearon tres cambios seguidos
sobre el componente de acciones rápidas flotantes (FAB):

| Commit | Título | Diff |
|---|---|---|
| `83e2c1e` | `perf(fab)`: aceleración GPU, aislamiento de layout, 60fps | +60 −55 |
| `033a5c6` | `perf(fab)`: eliminar retardos y animaciones para despliegue a 0ms | +17 −147 |
| `27e0636` | `perf(pwa)`: banner PWA y renderizado instantáneo | +157 −27 |

El archivo terminó con **el mismo hash de blob** con el que empezó
(`602457c9bb0a47fefd311a9aebcf8af32bcc3fb9` antes y después). Diff neto de los tres
commits sobre ese archivo: **cero**. Siete minutos de trabajo, tres commits en el
historial, y el código exactamente donde estaba.

Ninguno de los tres llevaba un número. "0ms", "60fps" e "instantáneo" son
afirmaciones, no mediciones: nadie podía saber si el segundo commit mejoraba o
empeoraba lo que hizo el primero, así que el tercero deshizo el segundo sin querer.
**Sin medición no hay dirección**, y sin dirección optimizar es caminar en círculos
mientras el historial se llena de ruido.

## Los números de este proyecto

Medidos contra producción desde Bolivia el 2026-08-05:

| | |
|---|---|
| Consulta resuelta en el servidor | **6-27 ms** |
| Ida y vuelta con la conexión ya abierta | **~190 ms** |
| Handshake TLS (primera petición) | **~385 ms** |

**El 97% del tiempo de una navegación es red.** Esta sola cifra decide casi todo lo
que sigue: si un cambio no reduce el número de peticiones, su tamaño o el momento en
que se hacen, no va a notarse aunque el perfilador diga que algo mejoró.

> **Revisada el 2026-09-14 y sigue en pie.** Los modelos nuevos desde entonces
> nacieron indexados: `Conversacion` tiene `[lineaId, updatedAt]`, `Actividad`
> los cinco suyos, `VentaImportada` nueve. Tampoco hay `await` dentro de bucles
> nuevos ni ningún `effect` realimentado (se revisaron los 9 que escriben
> signals sin `untracked`: los tres que leen lo que escriben convergen en una
> iteración). No hay nada que arreglar en la base; el cuello sigue siendo la red.

### Auditoría de base de datos del 2026-08-11

Se midió con `EXPLAIN ANALYZE` contra producción para descartar N+1 y consultas sin
índice. **No se encontró nada que arreglar**, y conviene no repetir el trabajo:

| Consulta | Plan | Tiempo |
|---|---|---|
| Búsqueda de paciente, término común | Index Scan en `updatedAt` | 2,2 ms |
| Búsqueda de paciente, **sin coincidencias** (peor caso) | BitmapOr sobre los 3 GIN trgm | 4,6 ms |
| Listado de leads filtrado por estado | Index Scan en `createdAt` | 0,2 ms |
| Agregado `GROUP BY origen, estado` sobre 15.398 leads | Index **Only** Scan | 5,8 ms |

Tamaños reales: `Cliente` 15.394 · `Lead` 15.398 · `VentaImportada` 1.287 ·
**`Mensaje` 401 · `Conversacion` 102**.

Dos conclusiones que ahorran tiempo:

1. **Solo `Cliente` y `Lead` son grandes.** Optimizar consultas de conversaciones o
   mensajes es optimizar sobre cientos de filas: no hay nada que ganar ahí por mucho
   que el módulo sea el más complejo del proyecto.

   > **Matiz — la distinción que hace útil esta conclusión (2026-08-27).**
   > Es cierto para las *consultas*: con 325 conversaciones y 2.186 mensajes no
   > hay nada que ganar con índices ni reescribiendo SQL. Lo que NO se sigue de
   > ahí es que el inbox no tuviera un problema de escala, porque tenía uno
   > grave y de otra naturaleza: `LIMITE_INBOX = 500` cortaba el listado y el
   > frontend filtraba **y buscaba** en memoria sobre ese corte, así que al
   > cruzarlo los chats viejos desaparecían del buscador en silencio. Medido el
   > 26-ago: +13,3 conversaciones/día sobre 325, tope el ~8 de septiembre.
   >
   > **El inbox no necesitaba optimización: necesitaba paginación real.** Son
   > cosas distintas y solo una aparece en un perfilador — un `take` fijo es
   > rapidísimo justamente porque no trae lo que falta. Arreglado el 27-ago
   > moviendo orden, pestañas, filtro por agente y búsqueda a Postgres; de paso
   > la carga inicial bajó de 277,7 kB a 27,8 kB y un mensaje nuevo pasó de
   > recargar 500 filas a pedir una (0,6 kB). Detalle en
   > `crm-backend-arquitectura` §7.
   >
   > La lección para la próxima vez que este archivo diga "no hay nada que
   > ganar": eso responde "¿es lento?", no "¿está todo lo que debería estar?".
2. **El `ILIKE '%texto%'` de la búsqueda de pacientes NO es un problema**, aunque lo
   parezca: los índices GIN trigram (`Cliente_nombre_trgm_idx` y sus dos hermanos) lo
   resuelven en 4,6 ms en el peor caso. Si alguna vez desaparece `pg_trgm` o esos
   índices, esa consulta pasa a Seq Scan sobre 15.000 filas — son ellos los que la
   sostienen, no la forma de la query.

También se verificó y está correcto: `Promise.all` en los 8 agregados del dashboard,
los nombres de agentes resueltos con un `findMany({ id: { in: [...] } })` + `Map` en
memoria (el patrón anti-N+1), cero `await` dentro de bucles en todo `src/`, y las
firmas de R2 son HMAC local (`aws4fetch`), no viajes de red.

## Cómo se mide aquí (sin navegador)

Este proyecto **prohíbe usar el navegador** (ver `crm-feature-page` y
`crm-design-system`). No es un obstáculo: las dos métricas que importan se miden
mejor desde la terminal, y además son deterministas —dos personas obtienen el mismo
número, cosa que un Lighthouse manual no garantiza—.

### Frontend: el reporte de `ng build` es la medición

```bash
npm run build 2>&1 | grep -A2 "Initial total"
```

Anota el **Initial total** (bruto y transferido) antes de tocar nada y después. Esa
cifra es lo que un agente descarga antes de ver la primera pantalla, y en una red de
190 ms de latencia es lo que más pesa.

Referencia del 2026-08-11: **436.79 kB brutos / 113.26 kB transferidos**.
Referencia del 2026-08-20: **442.43 kB brutos / 115.69 kB transferidos** (+5.6 kB
en nueve días de funcionalidad nueva; se anota para que la deriva se vea, no
porque haya que arreglarla).
Referencia del 2026-08-26: **441.96 kB brutos / 115.72 kB transferidos** — seis
días más de trabajo con el bundle inicial plano. La deriva no es monótona: lo
que se agrega dentro de una ruta *lazy* no toca esta cifra.

Referencia del 2026-09-05: **424.37 kB brutos / 108.56 kB transferidos**.
Referencia del 2026-09-14: **401.11 kB brutos / 105.69 kB transferidos**, tras
sacar el tema de Schedule-X de los `styles` globales (ver más abajo). El CSS
inicial pasó de 100.98 kB / 14.25 kB a **72.56 kB / 9.99 kB**.

**Esa cifra ya no se vigila a mano.** `angular.json` lleva presupuestos en la
configuración `production`, así que el `ng build` —y por tanto `npm run build`—
avisa y luego falla solo si el paquete inicial se infla:

| Presupuesto | Aviso | Error |
| --- | --- | --- |
| `initial` | 438 kB | 440 kB |
| `anyComponentStyle` | 33 kB | 40 kB |

Estaban en 500 kB / 1 MB, que con un inicial de 401 kB dejaba **99 kB de
deriva silenciosa**: exactamente lo que un número anotado a mano en un markdown
no atrapa. El de `anyComponentStyle` vigila sobre todo el tema vendorizado de
Schedule-X; el CSS propio más grande del proyecto es de 10 kB.

Los avisos se suben poco y con motivo, nunca se dejan sonando: un aviso
permanente enseña a ignorarlos. El ERROR (440 kB / 40 kB) es el guardia y no se
mueve. Historial: 415 → 420 kB el 2026-10-09 (locale es-BO, 1,9 kB); 420 → 425
kB y 30 → 33 kB el 2026-10-19 (parche de seguridad de Angular 21.2.25, +0,6 kB;
zoom de iOS y variables del shell, +0,7 kB de CSS; el tema de Schedule-X 4.9
pasó de 28,43 a 31,45 kB). Inicial ese día: 420,33 kB / 110,89 kB.
425 → 435 kB al pasar a Angular 22 (rama `angular-22`): el framework y su nuevo
empaquetador suman ~10 kB; inicial 430,46 kB / 113,47 kB (+2,6 kB transferidos).
Con `withXhr()` eran 3,4 kB más: se quitó porque la guía oficial lo reserva para
el progreso de subida, que el CRM no usa (contrato en `core/api/transporte-http.spec.ts`).
El margen hasta el ERROR queda en ~9,5 kB: el próximo crecimiento pide recortar
algo, no subir el 440.
435 → 438 kB el 2026-11-23 (Angular 22.2.3 → 22.3.0): +3,5 kB brutos del
framework, pero **−5,6 kB transferidos**; inicial 435,16 kB / 108,30 kB. Quedan
~4,8 kB hasta el ERROR: **lo próximo que crezca obliga a recortar** (candidatos:
lo que el shell importa de forma ansiosa), no a tocar el aviso otra vez.
2026-12-23: el inicial llegó a 438,05 kB (aviso) tras sumar componentes
compartidos y dos vistas de administración. El JS inicial es casi todo framework
(el propio son ~18 kB, 5 de ellos las rutas): lo que había crecido era
`styles.css`, 81,34 kB. Se recortó ahí —una clase sin uso (`.crm-medalla`), el
globo de `appAyuda` a los estilos de su componente y una regla compartida— y
quedó en **437,51 kB / 108,94 kB**. Regla que sale de esto: **un estilo que solo
usa un componente va en ese componente**; `styles.css` es para lo que comparten
varias plantillas. Cargar en diferido el diálogo de confirmación se probó y no
ahorra nada (sus dependencias ya están en el inicial).

Para un cambio que afecta a una vista concreta, compara además el tamaño de su
*lazy chunk* en la misma tabla. **Esa cifra puede importar más que el total
inicial**, y el caso que lo demuestra es Actividades:

| | Bruto | Transferido |
|---|---|---|
| `actividades-page` antes (2026-09-05) | 324.07 kB | **74.91 kB** |
| `actividades-page` después | 59.69 kB | **12.21 kB** |
| `actividades-calendario-component` (bajo demanda) | 265.01 kB | 63.22 kB |

**Esa cifra ya no es la de hoy: el `@defer` de Actividades se revirtió el
2026-09-08 porque la vista no se pintaba. El epílogo de abajo explica qué queda
en pie de esta regla y qué no.** El razonamiento del ejemplo sigue siendo válido
para cualquier otra vista.

Schedule-X y `temporal-polyfill` estaban importados en `actividades.page.ts`, así
que la librería del calendario viajaba en el chunk de la ruta — la agente la
pagaba al abrir Actividades **aunque la vista por defecto sea Lista**. Extraer el
calendario a su propio componente y cargarlo con `@defer (when vista() ===
'CALENDARIO')` dejó la entrada en 12.21 kB: **−84 %**, sin tocar el bundle
inicial (que ni se enteró, y por eso mirar solo el *Initial total* lo habría dado
por invisible).

La regla que sale de ahí: **una librería pesada detrás de una pestaña que no es la
por defecto va en un componente aparte con `@defer`**. Importarla en el `.ts` de la
página la mete en el chunk de la ruta aunque su plantilla esté dentro de un `@if`
— el `@if` decide qué se pinta, no qué se descarga.

#### Y el epílogo: en Actividades hubo que revertirlo

**El `@defer` se quitó el 2026-09-08.** Con él, la pestaña Calendario no llegaba
a pintarse en producción: la agente pulsaba y se quedaba el `@placeholder`
puesto, y el calendario solo aparecía al tocar otro chip de filtro — que no entra
en la petición del calendario y por tanto **solo fuerza un repintado**. Se probó
primero `prefetch on idle` + `@error`, que descarta la descarga como causa
(el chunk ya estaba bajado al pulsar) y aun así siguió sin verse.

Ni `ng build` ni las pruebas lo reproducen: un repro en TestBed con la estructura
exacta de la plantilla pasa, porque ahí el chunk se carga al instante. También se
descartaron por lectura del código de Angular 21.2.22 el planificador zoneless
(`markViewDirty` sí programa un tick) y el `cacheInterceptor` (no toca
`/actividades`).

| | Bruto | Transferido |
|---|---|---|
| `actividades-page` con `@defer` | 60.02 kB | 12.51 kB |
| `actividades-page` tras revertir | 323.96 kB | **75.11 kB** |

Se paga porque una vista que no se ve vale cero, y porque el fallo llevaba dos
reportes desde producción. **Las lecciones que sí quedan en pie:**

- **Un `@defer` sin `@error` es la misma mentira que una vista sin estado de
  error.** Verificado en el código de Angular: si la carga falla y no hay
  `@error`, `applyDeferBlockState` no encuentra plantilla para ese estado y **no
  hace nada** — el `@placeholder` se queda puesto para siempre, sin mensaje ni en
  consola. Una descarga lenta y un fallo de red se ven idénticos.
- **Un `@defer` que falló no se reintenta solo.** `triggerResourceLoading` sale de
  inmediato mientras el estado no sea `NOT_STARTED`: queda FAILED toda la sesión
  aunque el bloque se destruya y se recree. Solo lo reintenta recargar la página.
- **Diferir sin `prefetch` cambia "lento al abrir la página" por "lento al abrir
  la pestaña"**, que se percibe peor porque llega después de un clic.
- **No anides el contenido bajo tres condicionales del recurso.** En Actividades
  el calendario colgaba de `isLoading` → `error` → `vacío` → `@defer`, con dos
  esqueletos idénticos de 32rem en ramas distintas: indistinguibles en pantalla
  pese a ser causas opuestas, y fue lo que impidió diagnosticar el bug a
  distancia. Hoy solo el estado de error se interpone.

**Antes de volver a diferir esa vista, hay que reproducir el fallo.** Repetir el
intento a ciegas es cómo se llegó al segundo despliegue sin arreglo.

**Lo que sí se pudo recuperar sin tocar el `@defer` (2026-09-14):** el *CSS* del
calendario. El tema de Schedule-X estaba en los `styles` de `angular.json`, o
sea en el paquete **inicial** de todo el mundo, login incluido. Ahora es un
`styleUrl` de `ActividadesCalendarioComponent` —que obliga a
`ViewEncapsulation.None`, porque Schedule-X pinta su propio DOM y esos nodos no
llevan el atributo de la encapsulación emulada— y viaja en el chunk de
Actividades. Mismos bytes, los paga quien usa el calendario:

| | Bruto | Transferido |
| --- | --- | --- |
| `styles` inicial antes | 100.98 kB | 14.25 kB |
| `styles` inicial después | **72.56 kB** | **9.99 kB** |
| `actividades-page` antes | 323.96 kB | 74.95 kB |
| `actividades-page` después | 352.23 kB | 79.33 kB |

Comprobado en `dist/`: cero `.css` huérfanos y cero `sx__` en el CSS global.
El mecanismo está en `crm-design-system`; **un `import '….css'` desde el `.ts`
NO es lo mismo que un `styleUrl`** y es lo que sí deja el archivo huérfano.

**Y lo que se descartó, para no repetir el trabajo:** quitar
`temporal-polyfill`. Se usa en una sola línea, pero no se puede sacar — es
`peerDependency` de `@schedule-x/calendar` **0.3.0** y `CalendarEventExternal.start`
está tipado `Temporal.ZonedDateTime`. Mientras Schedule-X v4 sea el calendario,
Temporal viaja con él.

### Backend: `curl -w`, no impresiones

```bash
curl -s -o /dev/null -w 'conexión %{time_connect}s · TTFB %{time_starttransfer}s · total %{time_total}s\n' \
  -H "Authorization: Bearer $TOKEN" 'http://localhost:3000/kpis/resumen'
```

Córrelo tres veces y quédate con la mediana. Si sospechas de una consulta concreta,
`log: ['query']` en el `PrismaClient` te da el SQL con su tiempo — pero recuerda el
6-27 ms de arriba antes de convencerte de que la lenta es ella.

## Qué mueve la aguja, en orden

1. **No hacer la petición.** Cachear datos de referencia, derivar en memoria lo que
   ya tienes cargado, no pedir el detalle de algo que ya está en el listado. Ahorra
   190 ms de golpe.
2. **No bloquear el primer pintado.** Nada espera a la red antes de que la app
   aparezca.
3. **Bajar el bundle inicial.** Lazy loading por ruta, `@defer (on viewport)` para
   lo que está bajo el pliegue.
4. **Bajar el tamaño de la respuesta.** `select` en Prisma en vez de traer la fila
   entera; paginar siempre.
5. **Todo lo demás.** Incluye animaciones, `will-change`, `contain`, memoización de
   `computed()` y micro-optimización de SQL. En este proyecto, ruido.

Si estás en el punto 5 sin haber comprobado los cuatro anteriores, estás
optimizando lo que es fácil de tocar, no lo que es lento.

## La tipografía es propia, y eso también arregla el build (2026-10-09)

Poppins se sirve desde `public/fuentes/` con `src/fuentes-poppins.css`. **No se
vuelve a Google Fonts**, y hay dos números detrás.

**1. El inlineado solo resolvía la mitad.** `optimization.fonts.inline` mete el
CSS de Google en el `index.html`, lo que ahorra un viaje… al CSS. Los `.woff2`
seguían bajando de `fonts.gstatic.com`: **16 referencias a ese host** en el
HTML desplegado, o sea un handshake TLS a un dominio ajeno —los ~385 ms de la
tabla de arriba— antes de que se vea una letra. Autoalojada, cero conexiones a
terceros.

**2. Rompía la única compuerta del repo.** El inliner tiene que alcanzar
fonts.googleapis.com *al compilar*. Desde Bolivia esa petición tarda ~3 s
(medido con `curl`: HTTP 200 en 2,9 s) y agota su espera, así que `npm run
build` dejó de completarse — de forma determinista, dos intentos seguidos.
Un build que depende de la latencia a un tercero no es una compuerta.
Comprobado después: **el build completa sin salida a internet**.

| | Antes | Después |
|---|---|---|
| `index.html` | 19,9 kB | **16,6 kB** |
| `@font-face` en el HTML | 15 (5 **devanagari**) | 10 |
| Referencias a `fonts.gstatic.com` | 16 | **0** |
| Build sin internet | falla | **completa** |
| Initial total | 410,91 / 109,15 kB | 414,14 / 109,41 kB |

El Initial total sube 3,2 kB brutos (0,26 kB transferidos): son los 10
`@font-face` locales, que antes vivían en el HTML. Los 84 kB de `.woff2` son
estáticos versionados y los cachea el service worker: el grupo `assets` de
`ngsw-config.json` ya cubre `woff2`, y los diez salen en el manifiesto generado.

Se cayeron los cinco `@font-face` de **devanagari** que Google manda siempre:
aquí se escribe en español.

> Y una regla que salió de esto: **los comentarios de `index.html` se
> despliegan**, los de un `.css` o un `.ts` no (el minificador los quita). Ese
> archivo tenía 1,8 kB de prosa viajando en cada carga; la explicación larga vive
> ahora en `fuentes-poppins.css` y en el HTML queda un puntero. Si hace falta
> documentar algo de `index.html`, se documenta donde no pese.

## Decisiones ya tomadas: no las deshagas

Las tres están medidas y documentadas en el código. Si vas a cambiarlas, trae un
número que las contradiga.

**1. `provideAppInitializer` no espera a la red** (`app.config.ts`). Devolver la
promesa de `sincronizarRol()` dejaba la pantalla en blanco ~575 ms en cada carga y
en cada F5. Se dispara con `void` a propósito. El medio segundo de menú de más no
es un agujero: el backend responde 403 igualmente.

**2. Solo los datos de REFERENCIA se cachean** (`core/api/cache.interceptor.ts`),
60 s. Entran los que cambian al importar o configurar algo. **Nunca** clientes,
leads, ventas, conversaciones ni KPIs: una respuesta vieja de esos es un dato
equivocado en pantalla, y eso vale más que 190 ms.

Los siete que entran hoy, y la lista es exhaustiva:

```
/planilla-comisiones/periodos
/planilla-comisiones/configuracion
/planilla-comisiones/vendedoras
/lineas-whatsapp
/servicios/demografia
/servicios/dashboard
/servicios/pacientes
/servicios/medicos
```

> Antes de añadir un endpoint a esa lista, pregúntate qué se ve si llega un minuto
> tarde. Si la respuesta incomoda, no va. El validador exige que la lista del código
> y la de este archivo coincidan, justamente para que nadie amplíe la caché sin
> pasar por esa pregunta. Los endpoints de `/servicios/*` se alimentan del Excel
> importado y no cambian en vivo; cualquier mutación invalida la caché completa.
>
> `/lineas-whatsapp` entró el 14-09-2026 con la misma prueba: lo piden tres
> sitios —el inbox en cada apertura, Usuarios y su propia pantalla— y solo
> cambia cuando un SUPER_ADMIN configura una línea. Un minuto tarde se ve el
> nombre anterior de una línea recién renombrada; a quien la renombra no le
> afecta, porque su PATCH vacía la caché antes de que recargue.

**4. La precarga de rutas mira el rol** (`core/auth/preload-por-rol.strategy.ts`).
Antes era `PreloadAllModules`, que descarga la aplicación entera en cuanto
termina la primera navegación. Medido sobre el `ng build` del 2026-09-14
(cierre transitivo estático de los chunks de cada ruta, comprimidos):

| | Bruto | gzip |
| --- | --- | --- |
| Todo lo lazy que bajaba `PreloadAllModules` | 1.378,2 kB | **388,4 kB** |
| De eso, exclusivo de rutas ADMIN/SUPER_ADMIN | 391,8 kB | **109,6 kB** |

Una agente o recepción se bajaba esos 109,6 kB —Finanzas, Planilla, Analítica,
Resumen Anual, Desempeño, Servicios, Usuarios y Líneas— para nada: `exigeRol` le
cierra la ruta y el backend le devolvería 403. Es **casi el peso del paquete
inicial entero** (105,69 kB transferidos), bajado por segunda vez y compitiendo
por el ancho de banda con las peticiones que sí está haciendo, en móvil y con
conexión mediocre.

**El dato que hacía falta y no es obvio: el precargador de Angular NO consulta
`canActivate`.** Verificado en la fuente instalada (21.2.22,
`_router_module-chunk.mjs:730`): solo mira `canLoad`, y solo para
`loadChildren`. Todas las rutas de este CRM usan `loadComponent`, así que ningún
guard llegaba a estorbarle. No es un bug: precargar no es navegar.

El rol vive en UN solo sitio —`exigeRol('ADMIN')` en la ruta— y la estrategia lo
lee del propio guard (`rolExigidoPor`). La alternativa era repetirlo en un
`data: { rol }`, y un `canActivate` y un `data` que dicen cosas distintas es la
deriva que aquí se corrige con validadores, no con disciplina.
`preload-por-rol.strategy.spec.ts` recorre `app.routes.ts` **real**: una ruta
nueva con `exigeRol` queda cubierta el día que alguien la escriba.

No se pierde nada: `RouterPreloader` reintenta en cada `NavigationEnd` y salta
lo ya cargado, así que devolver `of(null)` no es definitivo — en el login aún no
hay usuario, no se precarga nada, y al entrar vuelve a pasar por aquí con el rol
resuelto. Un ADMIN sigue precargándolo todo.

**3. El polling de respaldo es de 60 s, no de 15.** El mecanismo principal es
`RealtimeService` por WebSocket; el intervalo es una red de seguridad por si el
socket se cae. Un `setInterval` corto recargando "por si acaso" es exactamente el
patrón que el socket vino a sustituir.

## Un solo Service Worker, y es el de Angular

El scope `/` admite **una** registración. Registrar un segundo script ahí no
convive con el primero: lo sustituye.

Aquí había dos —`provideServiceWorker('ngsw-worker.js')` en `app.config.ts` y un
`navigator.serviceWorker.register('/sw.js')` en el servicio de notificaciones—
y como el segundo se disparaba cada vez que una agente abría el inbox y el
primero en cada carga, se turnaban a diario. Cada turno rompía la mitad del
otro:

| Activo | Push | `SwUpdate` |
| --- | --- | --- |
| el propio | funcionaba | **muerto**: sin avisos de versión nueva |
| ngsw | **silencio**: `handlePush` hace `return` si el payload no trae `notification.title` | funcionaba |

Ninguna de las dos daba un error. Se ve como "a veces no me llegan las
notificaciones", que es lo que se ignora durante meses. F09.

**Reglas que quedan:**

- **Nunca `navigator.serviceWorker.register` desde el código de la app.** Para
  push, `SwPush` sobre la registración que ya existe. `check:skills` lo rechaza,
  ignorando comentarios — la propia explicación de arriba disparaba la regla.
- **No vuelve a haber un Service Worker propio dentro de `public/`.** Cualquier
  script ahí se sirve desde la raíz del sitio, y eso basta para que quede
  disponible y alguien lo registre en el mismo scope. `check:skills` lo vigila.
- **El payload del push lo decide el backend** (`common/push/cuerpo-push.ts`), y
  ngsw solo muestra lo que venga dentro de `notification`, filtrado contra su
  lista blanca `NOTIFICATION_OPTION_NAMES`. Una clave fuera de esa lista no da
  error: no llega.
- **Con la app cerrada, el clic lo maneja ngsw** y solo entiende
  `data.onActionClick`. Sin eso la notificación abre la raíz.
- Lo que se perdió a cambio: **`setAppBadge` con la app cerrada**. Solo un SW
  propio puede ejecutarlo en el evento `push`; con la app abierta se sigue
  actualizando desde `NotificacionNativaService`.

## El fallo más caro que ha tenido este CRM: un `effect` que se realimenta

Un `effect()` se suscribe a **todo signal que se lea de forma síncrona durante
su ejecución**, incluidos los que lee una función a la que llama. Si esa función
además ESCRIBE uno de ellos, el effect se dispara solo, para siempre.

Pasó en `planilla-comisiones.page.ts`:

```ts
effect(() => {
  const id = this.periodoId();
  if (!id) return;
  void this.refrescarPanelesDelPeriodo(id);   // lee consolidado() … y lo escribe
});
```

`refrescarPanelesDelPeriodo()` decide si pide el consolidado leyendo
`pestana()` y `consolidado()` — **antes de cualquier `await`, o sea dentro del
contexto de seguimiento** — y al terminar hace `consolidado.set()`. Cada
escritura vuelve a disparar el effect.

**Por qué nadie lo vio en meses**: no cuelga el navegador. La página funciona,
los datos son correctos, y el bucle se estabiliza a la velocidad de la red. Se
ve solo mirando el servidor.

Medido sobre tres días de uso real (`journalctl`, que registra una línea por
petición con su duración):

| Endpoint | Peticiones | |
|---|---|---|
| `/reporte/consolidado` | **1.079** | ← el bucle |
| `/alertas` | **1.069** | ← el bucle |
| `/ventas` | 214 | uso normal |
| `/periodos` | 105 | uso normal |

**240 peticiones por minuto sostenidas.** Los dos contadores casi idénticos son
la firma: solo se piden juntas en esa función. Arrancaba en cuanto `consolidado`
dejaba de ser `null` —después de visitar Reportes una vez— y seguía mientras la
pestaña estuviera abierta.

El arreglo es `untracked()` alrededor de la llamada: la intención del effect era
depender **solo** de `periodoId`.

```ts
effect(() => {
  const id = this.periodoId();
  if (!id) return;
  untracked(() => void this.refrescarPanelesDelPeriodo(id));
});
```

**Cómo evitarlo**: si un `effect` llama a un método que escribe signals, o lo
envuelves en `untracked()`, o te aseguras de que ese método no lea ninguno de
los que escribe. Y si no estás seguro, la comprobación que no falla es contar
peticiones en el servidor con la página abierta y sin tocar nada:

```bash
journalctl -u crm_backend.service --since '5 min ago' --no-pager \
  | grep -oE 'GET [^ ]+ [0-9]+ [0-9]+ms' | awk '{print $2}' | sort | uniq -c | sort -rn
```

Con la página quieta, ese contador tiene que quedarse quieto.

## El respaldo por temporizador es UNA regla (2026-10-12)

`core/realtime/respaldo.ts` (`debeRefrescar`): pestaña oculta → nunca; socket sano → cada 5
latidos de 60 s; socket caído → cada latido. La usan el inbox y la campana de actividades. La
campana preguntaba cada minuto pasara lo que pasara, y como `ActividadesService.refrescar()`
recarga todo lo que pinta actividades, `/actividades/resumen` llegó a ser el endpoint más pedido
del CRM (9.023 en tres días). **Una vista que se queda abierta todo el día y pregunta por
temporizador usa esta regla**, no un `setInterval` propio.

Cómo se midió: el log de `LoggingInterceptor` en el servidor (`journalctl -u crm_backend`),
agrupando por ruta con p50/p95/máx. Es la medición de referencia del backend: hazla antes de
optimizar.

## Un tablero: lo de arriba no espera a lo de abajo (2026-10-12)

El Dashboard pide **dos** endpoints: `/kpis/resumen` (lo que pide acción y las cuatro tarjetas,
caché de 15 s) y `/kpis/detalle` (tortas, mapa de horas, líneas, asistente; caché de 60 s). El
segundo lo pide `<app-dash-analisis>`, montado con `@defer (on viewport; prefetch on idle)`: su
JS (13,9 KB, 4,9 KB comprimido) y su consulta salen recién al llegar a esa zona, y el resumen
no carga con cinco consultas que nadie está mirando todavía. Medido en el build del 12/10: chunk
del Dashboard 29,5 KB (9,4 KB comprimido) + el del análisis aparte. Si añades un gráfico pesado
al Dashboard, va en el análisis, no en el resumen.

## Rendimiento de mentira

Cosas que parecen optimización y no lo son. Todas aparecieron ya en este repo:

- **Poner `will-change`, `translateZ(0)` o `contain` "para que vaya a 60fps"** sin
  haber observado una caída de frames. Suele empeorar: cada capa promovida es
  memoria de GPU.
- **Quitar animaciones para llegar a "0 ms".** Una transición de 200 ms no es
  latencia, es la señal de que algo respondió. Quitarla no hace la app más rápida,
  la hace más brusca. Si el objetivo real es que *responda antes*, mide qué la
  retrasa.
- **Micro-optimizar una consulta de Prisma** antes de comprobar que es la lenta.
  Con 6-27 ms de servidor, casi nunca lo es.
- **Cachear algo que cambia.** Ganar 190 ms mostrando un dato falso no es una
  mejora, es un bug con buena prensa.
- **`OnPush` y `track` como "optimización".** No lo son: son obligatorios en este
  proyecto (ver `crm-feature-page`). Añadirlos donde faltaban es corregir una
  omisión, y el commit va como `fix`, no como `perf`.

## Antes de dar por terminado

- Tienes el número de antes y el de después, y están en el cuerpo del commit.
- `npm run build` pasa (y su `Initial total` no subió sin que lo justifiques).
- No añadiste a la caché ningún endpoint que refleje la operación del día.
- No metiste un `setInterval` por debajo de 60 s.
- El prefijo del commit dice la verdad: `perf` solo si hay medición; si no, `fix`,
  `refactor` o `style`.

## Mantenimiento

`npm run check:skills` contrasta este archivo con el código: que la lista de
endpoints cacheados coincida con `cache.interceptor.ts`, que
`provideAppInitializer` siga sin devolver la promesa, y que ningún `setInterval`
baje de 60 s. Va encadenado a `npm run build`.

Verifica **datos, no criterio**: las cifras medidas y el porqué de cada decisión se
actualizan a mano. Cuando el validador te contradiga, corrige el skill — el código
es la verdad.
