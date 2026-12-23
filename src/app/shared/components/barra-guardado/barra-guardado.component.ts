import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { ButtonComponent } from '../button/button.component';
import { IconName } from '../icon/icon.component';

/**
 * El pie de guardado de una vista que se edita en el sitio (una pestaña de una
 * ficha): **siempre a la vista**, fijo bajo el contenido que se desplaza.
 *
 * Antes cada pestaña pintaba su barra solo cuando había cambios (2026-12). En
 * una laptop eso se leía como «no hay botón de guardar»: quien abría la ficha
 * del médico buscaba dónde se guardaba y no lo encontraba hasta tocar algo.
 * Ahora el botón está desde el principio, apagado y diciendo «Sin cambios por
 * guardar»; al editar se enciende, aparece «Deshacer» y el texto pasa a decir
 * qué hay pendiente (o por qué no se puede guardar todavía).
 *
 * Va como ÚLTIMO hijo de la columna flex (la pestaña o el `<aside>` del cajón),
 * después del bloque con `flex-1 overflow-y-auto`.
 *
 * ```html
 * <app-barra-guardado
 *   accion="Guardar horario" icono="calendar-check"
 *   [cambios]="hayCambios()" [error]="error()" [guardando]="guardando()"
 *   (guardar)="guardar()" (deshacer)="deshacer()">
 *   Apagar una casilla no anula citas ya agendadas.
 * </app-barra-guardado>
 * ```
 *
 * Lo proyectado es el texto que acompaña a los cambios pendientes; sin nada,
 * «Cambios sin guardar.».
 */
@Component({
  selector: 'app-barra-guardado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent],
  host: {
    class: 'shrink-0 border-t border-border bg-white px-5 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2',
  },
  template: `
    <span
      class="flex-1 min-w-0 basis-40 text-xs"
      [class.text-text-dark]="cambios()"
      [class.text-text-muted]="!cambios()"
      role="status">
      @if (cambios() && error(); as e) {
        {{ e }}
      } @else if (cambios()) {
        <ng-content>Cambios sin guardar.</ng-content>
      } @else {
        {{ sinCambios() }}
      }
    </span>
    <div class="flex gap-2 shrink-0">
      @if (cambios()) {
        <app-button class="barra-deshacer" variant="ghost" size="sm" [disabled]="ocupado() || guardando()" (clicked)="deshacer.emit()">
          Deshacer
        </app-button>
      }
      <app-button
        class="barra-guardar"
        size="sm"
        [icon]="icono()"
        [disabled]="!cambios() || !!error() || ocupado()"
        [loading]="guardando()"
        (clicked)="guardar.emit()">
        {{ accion() }}
      </app-button>
    </div>
  `,
})
export class BarraGuardadoComponent {
  /** ¿Hay algo distinto de lo guardado? Enciende el botón y muestra «Deshacer». */
  readonly cambios = input.required<boolean>();
  /** Por qué no se puede guardar lo que hay (validación). Sustituye al texto y apaga el botón. */
  readonly error = input<string | null>(null);
  /** Esta barra está guardando: el botón gira. */
  readonly guardando = input(false);
  /** Otra operación de la misma ficha está en curso: no se guarda ni se deshace. */
  readonly ocupado = input(false);
  /** El verbo con su objeto: «Guardar horario», no «Guardar» a secas si hay más pestañas. */
  readonly accion = input('Guardar');
  readonly icono = input<IconName>('check');
  /** Lo que se lee cuando no hay nada pendiente. */
  readonly sinCambios = input('Sin cambios por guardar.');

  readonly guardar = output<void>();
  readonly deshacer = output<void>();
}
