import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TablistDirective } from '../../directives/tablist.directive';
import { IconComponent, IconName } from '../icon/icon.component';

/** Una pestaña de la barra. `pendiente` pinta el punto de «sin guardar». */
export interface Pestana<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly icon?: IconName;
  readonly pendiente?: boolean;
}

/**
 * La barra de pestañas de una página o de una ficha.
 *
 * Seis plantillas repetían las mismas veinte líneas —`role="tab"`, `tabindex`
 * itinerante, `aria-selected`, `aria-controls`, la clase del activo— y bastaba
 * olvidar una para que el teclado o el lector de pantalla dejaran de entender
 * la barra (2026-12). Aquí vive una vez; el teclado (flechas, Inicio, Fin) lo
 * pone `TablistDirective`.
 *
 * El componente **es** la barra (`role="tablist"`): la página sigue siendo la
 * dueña de qué pestaña está activa, de la URL (`?tab=`) y de montar cada panel.
 * Cada panel se enlaza por id: `<prefijo>panel-<id>` con
 * `aria-labelledby="<prefijo>tab-<id>"`.
 *
 * ```html
 * <app-pestanas etiqueta="Secciones de campañas" [pestanas]="tabs" [activa]="tabActiva()" (elegir)="cambiarTab($event)" />
 * <section id="panel-campanas" role="tabpanel" aria-labelledby="tab-campanas">…</section>
 * ```
 */
@Component({
  selector: 'app-pestanas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  hostDirectives: [TablistDirective],
  host: {
    class: 'crm-segmento crm-segmento-pestanas',
    role: 'tablist',
    '[attr.aria-label]': 'etiqueta()',
    '[class.crm-segmento-pestanas-compactas]': 'compactas()',
  },
  template: `
    @for (t of pestanas(); track t.id) {
      <button
        type="button"
        role="tab"
        class="crm-segmento-opcion"
        [class.crm-segmento-opcion-activo]="activa() === t.id"
        [id]="prefijo() + 'tab-' + t.id"
        [attr.tabindex]="activa() === t.id ? 0 : -1"
        [attr.aria-selected]="activa() === t.id"
        [attr.aria-controls]="prefijo() + 'panel-' + t.id"
        (click)="elegir.emit(t.id)"
        (mouseenter)="asomar.emit(t.id)"
        (focus)="asomar.emit(t.id)">
        @if (t.icon; as icono) {
          <app-icon [name]="icono" [size]="14" />
        }
        <span>{{ t.label }}</span>
        @if (t.pendiente) {
          <span class="w-1.5 h-1.5 rounded-full bg-secondary" aria-hidden="true"></span><span class="sr-only">(sin guardar)</span>
        }
      </button>
    }
  `,
})
export class PestanasComponent<T extends string = string> {
  readonly pestanas = input.required<readonly Pestana<T>[]>();
  readonly activa = input.required<T>();
  /** Nombre accesible de la barra: «Secciones de finanzas». */
  readonly etiqueta = input.required<string>();
  /** Antepuesto a los ids (`ficha-` → `ficha-tab-datos`), para dos barras en la misma pantalla. */
  readonly prefijo = input('');
  /** La variante estrecha de una ficha dentro de un cajón. */
  readonly compactas = input(false);

  readonly elegir = output<T>();
  /** El puntero o el foco llegan a una pestaña: para precargar lo que mostrará. */
  readonly asomar = output<T>();
}
