import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ButtonComponent } from '../button/button.component';
import { IconComponent, IconName } from '../icon/icon.component';

export type AnchoModal = 'sm' | 'md' | 'lg';

/**
 * El marco de una ventana emergente centrada: una pregunta con campos, un
 * motivo, una confirmación con detalle. Para un formulario largo o una ficha va
 * `<app-drawer>`; para un sí/no, `DialogService.confirmar()`.
 *
 * Nace de trece modales armados a mano (2026-12): tres anchos, cuatro rellenos
 * de 14 a 32 px, dos fondos, y cabecera y botón de cerrar distintos en cada
 * pantalla. Aquí el marco es uno: título arriba con su «x», el cuerpo desplaza
 * si no cabe en la pantalla y los botones van en el pie, a la derecha.
 *
 * Se abre con `DialogService.openTemplate()`, que lo centra, pone el fondo y
 * cierra con Escape o con un clic fuera.
 *
 * ```html
 * <ng-template #motivo>
 *   <app-modal titulo="Marcar venta como perdida" [subtitulo]="venta.producto" (cerrar)="cerrar()">
 *     <app-input label="Motivo" [(value)]="texto" />
 *     <div pie>
 *       <app-button variant="ghost" (clicked)="cerrar()">Volver</app-button>
 *       <app-button (clicked)="guardar()">Marcar perdida</app-button>
 *     </div>
 *   </app-modal>
 * </ng-template>
 * ```
 */
@Component({
  selector: 'app-modal',
  imports: [ButtonComponent, IconComponent, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  /* La etiqueta no pinta caja: el panel centrado mide y coloca al <section>. */
  host: { class: 'contents' },
  template: `
    <section
      [class]="clases()"
      role="dialog"
      aria-modal="true"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      [attr.aria-labelledby]="tituloId">
      <header class="pl-5 pr-14 pt-5 pb-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          @if (icono(); as ic) {
            <div
              class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              [class]="critico() ? 'bg-critical-bg text-critical' : 'bg-primary/10 text-primary'">
              <app-icon [name]="ic" [size]="18" />
            </div>
          }
          <div class="min-w-0">
            <h2 [id]="tituloId" class="text-base font-semibold text-text-dark leading-snug break-words">{{ titulo() }}</h2>
            @if (subtitulo(); as s) {
              <p class="text-xs text-text-muted leading-relaxed mt-0.5 break-words">{{ s }}</p>
            }
          </div>
        </div>
      </header>

      <div class="px-5 pb-5 min-h-0 overflow-y-auto">
        <ng-content />
      </div>

      <!-- Sin botones proyectados no ocupa nada. Los del pie van a la derecha. -->
      <footer class="px-5 pb-5 shrink-0 empty:hidden [&>[pie]]:flex [&>[pie]]:flex-wrap [&>[pie]]:justify-end [&>[pie]]:gap-2">
        <ng-content select="[pie]" />
      </footer>

      <!-- La «x» va la ÚLTIMA en el documento y arriba a la derecha a la vista:
           al abrir, el foco entra en el primer campo —o en «Cancelar»— y no en
           cerrar; con Tab se llega a ella después de los botones. -->
      <app-button class="absolute top-3.5 right-3.5" variant="ghost" size="sm" icon="x" [circle]="true" ariaLabel="Cerrar" (clicked)="cerrar.emit()" />
    </section>
  `,
})
export class ModalComponent {
  private static siguienteId = 0;
  protected readonly tituloId = `crm-modal-${ModalComponent.siguienteId++}`;

  readonly titulo = input.required<string>();
  readonly subtitulo = input<string | undefined>(undefined);
  readonly icono = input<IconName | undefined>(undefined);
  /** El ícono en tono crítico: la acción borra, anula o no se deshace. */
  readonly critico = input(false);
  /** `sm` 24rem (una pregunta) · `md` 28rem (por defecto) · `lg` 32rem (una lista o varios campos). */
  readonly ancho = input<AnchoModal>('md');

  readonly cerrar = output<void>();

  protected readonly clases = computed(() => {
    const anchos: Record<AnchoModal, string> = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg' };
    return `relative pointer-events-auto w-full ${anchos[this.ancho()]} max-h-[calc(100dvh-2rem)] flex flex-col bg-background rounded-2xl shadow-lifted border border-border overflow-hidden animate-modal-pop`;
  });
}
