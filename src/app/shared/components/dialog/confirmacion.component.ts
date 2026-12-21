import { CdkTrapFocus } from '@angular/cdk/a11y';
import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';

import { ButtonComponent } from '../button/button.component';

export interface OpcionesConfirmacion {
  /** La pregunta, corta: «¿Eliminar la respuesta rápida?». */
  readonly titulo: string;
  /** Qué pasa si se acepta, sobre todo si no se puede deshacer. */
  readonly mensaje?: string;
  /** El botón dice la acción con sus palabras («Eliminar», «Anular pago»), nunca «Aceptar». */
  readonly accion: string;
  readonly cancelar?: string;
  /** Borra o no se puede deshacer: el botón de la acción va en tono crítico. */
  readonly peligrosa?: boolean;
}

/**
 * La pregunta antes de una acción que no se deshace. Sustituye a
 * `window.confirm` (2026-12): el cuadro gris del navegador, con la URL del
 * sitio y «Aceptar/Cancelar», desentonaba con el resto del CRM y no decía qué
 * iba a pasar.
 *
 * No se usa en una plantilla: se abre con `DialogService.confirmar()`, que
 * devuelve la respuesta. El foco entra en «Cancelar», así un Enter distraído
 * no borra nada; Escape y el clic fuera también cancelan.
 */
@Component({
  selector: 'app-confirmacion',
  imports: [ButtonComponent, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-auto w-full max-w-sm bg-background rounded-2xl shadow-lifted border border-border p-5 animate-modal-pop"
      role="alertdialog"
      aria-modal="true"
      cdkTrapFocus
      [attr.aria-labelledby]="id + '-titulo'"
      [attr.aria-describedby]="mensaje() ? id + '-mensaje' : null">
      <h2 [id]="id + '-titulo'" class="text-base font-semibold text-text-dark leading-snug">{{ titulo() }}</h2>
      @if (mensaje(); as texto) {
        <p [id]="id + '-mensaje'" class="mt-1.5 text-sm text-text-muted leading-relaxed whitespace-pre-line">{{ texto }}</p>
      }
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <app-button class="confirmacion-cancelar" variant="ghost" (clicked)="resuelta.emit(false)">{{ cancelar() }}</app-button>
        <app-button class="confirmacion-aceptar" [variant]="peligrosa() ? 'critical' : 'primary'" (clicked)="resuelta.emit(true)">{{ accion() }}</app-button>
      </div>
    </div>
  `,
})
export class ConfirmacionComponent {
  private static siguienteId = 0;
  protected readonly id = `crm-confirmacion-${ConfirmacionComponent.siguienteId++}`;

  readonly titulo = input.required<string>();
  readonly mensaje = input<string | undefined>(undefined);
  readonly accion = input.required<string>();
  readonly cancelar = input('Cancelar');
  readonly peligrosa = input(false);

  readonly resuelta = output<boolean>();

  constructor() {
    const raiz = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => raiz.querySelector<HTMLButtonElement>('.confirmacion-cancelar button')?.focus());
  }
}
