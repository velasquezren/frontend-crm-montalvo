import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarDeuda, componentesDe, revisarCss, revisarPlantilla, revisarRaizDesplazable } from './verificar-ui.mjs';

test('nombres: Angular control flow, comparaciones, inline y comentarios', () => {
  const html = `<!-- <app-input /> -->
    @if (total() > 0) { <app-input [label]="nombre()" /> }
    @for (fila of filas(); track fila.id) { <app-select placeholder="No es un nombre" /> }
    <app-button icon="x" ariaLabel="Cerrar" />
    <app-button icon="save">Guardar</app-button>
    <app-button icon="x" />
    <app-switch ariaLabel="Habilitar" />`;
  const problemas = revisarPlantilla(html);
  assert.equal(problemas.length, 2);
  assert.deepEqual(problemas.map(p => p.regla), ['nombre-control', 'nombre-control']);
});

test('no acepta un label vacío, title o placeholder como nombre', () => {
  for (const html of ['<app-input label="" />', '<app-select title="Periodo" />', '<app-switch />']) {
    assert.equal(revisarPlantilla(html)[0]?.regla, 'nombre-control');
  }
});

test('cubre ramas defer, placeholder, loading, error, switch y for empty', () => {
  const html = `@defer { <app-input /> } @placeholder { <app-input /> }
    @loading { <app-input /> } @error { <app-input /> }
    @switch (tipo()) { @case ('a') { <app-input /> } @default { <app-input /> } }
    @for (n of filas(); track n) { <app-input /> } @empty { <app-input /> }`;
  assert.equal(revisarPlantilla(html).filter(p => p.regla === 'nombre-control').length, 8);
});

test('detecta regresiones de teclado, imágenes y semántica de tabla', () => {
  const html = `<input type="file" class="hidden" /><img src="foto.png" />
    <div role="dialog"></div><nav role="tablist"><button role="tab">Datos</button></nav>
    <table><tr><th role="button">Nombre</th><th (click)="ordenar()">Total</th></tr></table>`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), [
    'archivo-teclado', 'imagen-alt', 'dialogo-foco', 'pestanas-teclado', 'pestanas-tab', 'cabecera-tabla', 'ordenacion-teclado',
  ]);
  assert.deepEqual(revisarPlantilla(`<input type="file" class="sr-only" /><img alt="" />
    <div role="dialog" cdkTrapFocus></div><nav role="tablist" appTablist>
    <button role="tab" [attr.tabindex]="activa() ? 0 : -1">Datos</button></nav>`), []);
});

test('extrae template y styles de Component, sin confundir comentarios', () => {
  const source = "/* template: '<app-input />' */\n@Component({ changeDetection: ChangeDetectionStrategy.OnPush, template: `<app-input ariaLabel=\"Buscar\" />`, styles: ['.dato { color: inherit; }'], styleUrl: './dato.css', encapsulation: ViewEncapsulation.None }) class Dato {}";
  const [c] = componentesDe(source, 'dato.ts');
  assert.equal(c.onPush, true);
  assert.equal(c.sinEncapsulacion, true);
  assert.equal(c.styleUrls[0].texto, './dato.css');
  assert.equal(c.styles.length, 1);
  assert.deepEqual(revisarPlantilla(c.template.texto), []);
});

test('CSS con nesting y @theme: rechaza duplicados exactos pero conserva fallbacks', () => {
  assert.deepEqual(revisarCss('@theme { --color-primary: #006156; } .a { display: block; display: grid; &:hover { color: inherit; } }'), []);
  assert.equal(revisarCss('.a { color: inherit; color: inherit; }')[0]?.regla, 'css-duplicado');
  assert.equal(revisarCss(':host { display: block; }', 'tabla.ts', true)[0]?.regla, 'css-host');
  assert.deepEqual(revisarCss(':host { display: block; }'), []);
  assert.equal(revisarCss('.a {')[0]?.regla, 'css-sintaxis');
});

test('teléfono y correo piden su teclado: type tel / email', () => {
  const html = `<app-input label="Teléfono / WhatsApp *" [(value)]="t" />
    <app-input ariaLabel="Correo Electrónico" />
    <app-input label="Celular" type="tel" /><app-input label="Email" type="email" />
    <app-input type="search" ariaLabel="Buscar por nombre, teléfono o PAC" />
    <app-input label="Nombre de la línea WhatsApp" type="text" />
    <app-input label="Nombre" />`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), ['tipo-campo', 'tipo-campo']);
});

test('dentro de un @for el nombre accesible lleva el dato de la fila', () => {
  const html = `@for (a of filas(); track a.id) {
      <app-button icon="edit" ariaLabel="Editar" />
      <app-button icon="edit" [ariaLabel]="'Editar ' + a.titulo" />
      <button aria-label="Borrar"></button>
    } @empty { <app-button icon="plus" ariaLabel="Crear la primera" /> }
    <app-button icon="x" ariaLabel="Cerrar" />`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), ['nombre-repetido', 'nombre-repetido']);
});

test('la deuda tolera hasta su cifra y exige bajarla si mejora', () => {
  const p = (archivo, regla) => ({ archivo, regla, linea: 1, mensaje: '' });
  assert.deepEqual(aplicarDeuda([p('a.html', 'x')], { 'a.html': { x: 1 } }), []);
  assert.equal(aplicarDeuda([p('a.html', 'x'), p('a.html', 'x')], { 'a.html': { x: 1 } }).length, 2);
  assert.equal(aplicarDeuda([], { 'a.html': { x: 1 } })[0]?.regla, 'deuda');
});

test('una raíz que desplaza exige que la etiqueta del componente sea una columna que encoge', () => {
  const panel = '<div class="flex-1 overflow-y-auto p-5">…</div>';
  assert.equal(revisarRaizDesplazable(panel, undefined)[0]?.regla, 'raiz-desplazable');
  assert.match(revisarRaizDesplazable(panel, 'flex-1 flex flex-col')[0].mensaje, /min-h-0/);
  assert.deepEqual(revisarRaizDesplazable(panel, 'flex-1 min-h-0 flex flex-col'), []);
  // También detrás de un @if, que es como empieza la pestaña Web.
  assert.equal(revisarRaizDesplazable('@if (p) {\n  <div class="flex-1 overflow-y-auto">x</div>\n}', undefined)[0]?.regla, 'raiz-desplazable');
  // Una raíz que no desplaza no pide nada.
  assert.deepEqual(revisarRaizDesplazable('<div class="flex-1 p-5">x</div><div class="overflow-y-auto">y</div>', undefined), []);
});

test('lee la clase del host y la plantilla externa del decorador', () => {
  const [c] = componentesDe("@Component({ templateUrl: './a.html', host: { class: 'flex-1 min-h-0 flex flex-col' } }) class A {}", 'a.ts');
  assert.equal(c.templateUrl.texto, './a.html');
  assert.equal(c.claseHost, 'flex-1 min-h-0 flex flex-col');
  assert.equal(componentesDe("@Component({ host: { '(keydown)': 'x()' } }) class B {}", 'b.ts')[0].claseHost, undefined);
});

test('capas globales y cuerpos diminutos solo por su nombre', () => {
  const html = `<div class="fixed z-[101]"></div><div class="sm:z-100"></div>
    <p class="text-[11px] font-bold"></p><span class="md:text-[10px]"></span>
    <div class="fixed z-(--z-aviso)"></div><div class="relative z-10"></div><p class="text-2xs"></p>`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), ['capa-suelta', 'capa-suelta', 'tipo-suelto', 'tipo-suelto']);
  assert.deepEqual(revisarCss('.a { z-index: 120; } .b { z-index: 40; } .c { z-index: var(--z-topbar); }', 'x.component.css').map(p => p.regla), ['capa-suelta']);
  assert.deepEqual(revisarCss('.cdk { z-index: 1000; }', 'src/styles.css'), []);
});

test('el verde secundario no se usa como color de texto', () => {
  const html = `<p class="text-xs text-secondary">Ana</p><td class="font-bold text-secondary">12</td>
    <app-icon class="text-secondary" /><div class="bg-secondary/15 text-secondary"></div>
    <span class="text-secondary-texto">ok</span><a class="hover:text-secondary">ok</a>
    <p class="text-info">x</p><span class="text-text-muted/70">—</span><span class="text-text-muted">ok</span><span class="text-text-muted/40" aria-hidden="true">·</span>`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), Array(4).fill('contraste-secundario'));
});

test('un control cuyo texto desaparece en el teléfono necesita aria-label', () => {
  const html = `<button><app-icon name="x" /><span class="hidden sm:inline">Compartir</span></button>
    <a routerLink="/p"><app-avatar /><div class="hidden lg:block"><p>Ana</p></div></a>
    <button aria-label="Compartir"><span class="hidden sm:inline">Compartir</span></button>
    <button [attr.aria-label]="nombre"><span class="hidden sm:inline">x</span></button>
    <button><span class="hidden sm:inline">Guardar</span> cambios</button>`;
  assert.deepEqual(revisarPlantilla(html).map(p => p.regla), ['nombre-oculto', 'nombre-oculto']);
});

test('títulos y etiquetas en tipo oración, sin mayúsculas forzadas', () => {
  assert.deepEqual(revisarPlantilla('<p class="text-xs uppercase tracking-wider">Hola</p><span class="md:uppercase">x</span><p class="text-xs">ok</p>').map(p => p.regla), ['mayusculas', 'mayusculas']);
  assert.deepEqual(revisarCss('.t { text-transform: uppercase; }', 'x.component.css').map(p => p.regla), ['mayusculas']);
  assert.deepEqual(revisarCss('.t { text-transform: uppercase; }', 'constancia-resultados.page.css'), []);
});

test('una ventana emergente no se arma a mano', () => {
  const marco = '<div class="pointer-events-auto w-full max-w-md bg-white rounded-2xl p-5 animate-modal-pop"></div>';
  assert.deepEqual(revisarPlantilla(marco, 'src/app/features/x/x.page.html').map(p => p.regla), ['modal-a-mano']);
  assert.deepEqual(revisarPlantilla(marco, 'src/app/shared/components/modal/modal.component.ts'), []);
  assert.deepEqual(revisarPlantilla('<div class="absolute animate-modal-pop"></div>', 'src/app/features/x/x.page.html'), []);
});

test('una explicación no va en title: no llega al teléfono', () => {
  const larga = 'Chats resueltos o sin mensajes en 30 días. Se reabren solos si la paciente escribe.';
  assert.deepEqual(revisarPlantilla(`<span title="${larga}">Cerradas</span>`).map(p => p.regla), ['ayuda-solo-raton']);
  assert.deepEqual(revisarPlantilla(`<span appAyuda="${larga}">Cerradas</span><button title="Copiar PAC" aria-label="Copiar PAC"></button>
    <app-empty-state title="${larga}" />`), []);
});

test('la nota en caja usa crm-aviso, no fondo y relleno a mano', () => {
  assert.deepEqual(revisarPlantilla('<p class="mt-3 text-sm rounded-xl bg-bg-light px-3 py-2.5">Nota</p>').map(p => p.regla), ['aviso-a-mano']);
  assert.deepEqual(revisarPlantilla('<p class="rounded-xl bg-critical-bg px-3.5 py-2.5 text-xs">Nota</p>').map(p => p.regla), ['aviso-a-mano']);
  assert.deepEqual(revisarPlantilla('<p class="crm-aviso crm-aviso-critico mt-3 text-sm">Nota</p><li class="rounded-xl border border-border bg-bg-light px-3 py-2.5">Fila</li>'), []);
});

test('una fecha usa app-fecha, no el calendario del navegador', () => {
  assert.deepEqual(revisarPlantilla('<app-input type="date" label="Desde" />').map(p => p.regla), ['fecha-nativa']);
  assert.deepEqual(revisarPlantilla('<input type="date" aria-label="Desde">').map(p => p.regla), ['fecha-nativa']);
  assert.deepEqual(revisarPlantilla('<app-fecha label="Desde" /><app-input type="datetime-local" label="Empieza" />'), []);
});
