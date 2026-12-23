import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';

import { ToastService } from '../../../core/toast/toast.service';
import { copiarAlPortapapeles } from '../../../core/ui/portapapeles';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';

const CONFIRMACION_MS = 1600;

/**
 * El botón de copiar un dato corto: un PAC, un teléfono, un enlace.
 *
 * Había siete armados a mano (2026-12), cada uno con su método `copiarX()` en
 * la página, su tamaño de ícono y su aviso. Este copia, y **confirma en el
 * sitio**: el ícono pasa a ✓ un momento, sin un aviso flotante por cada copia
 * (quien copia cinco PAC seguidos no necesita cinco avisos). Si el navegador no
 * deja copiar, eso sí se dice con un aviso, porque hay que hacerlo a mano.
 *
 * - `variante="icono"` (por defecto): solo el ícono, para ir pegado al dato.
 * - `variante="boton"`: el círculo de `<app-button>`, para una fila de acciones.
 *
 * No propaga el clic: suele vivir dentro de una fila o tarjeta que se abre al tocarla.
 *
 * ```html
 * <span class="crm-meta-clave">{{ pac }}</span> <app-copiar [texto]="pac" que="código PAC" />
 * ```
 */
@Component({
  selector: 'app-copiar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  host: { class: 'inline-flex shrink-0' },
  template: `
    @if (variante() === 'boton') {
      <app-button
        variant="ghost"
        size="xs"
        [circle]="true"
        [icon]="copiado() ? 'check' : 'copy'"
        [title]="etiqueta()"
        [ariaLabel]="etiqueta()"
        (clicked)="copiar($event)" />
    } @else {
      <button
        type="button"
        class="copiar relative crm-tactil"
        [class.copiar-hecho]="copiado()"
        [title]="etiqueta()"
        [attr.aria-label]="etiqueta()"
        (click)="copiar($event)">
        <app-icon [name]="copiado() ? 'check' : 'copy'" [size]="tamano()" />
      </button>
    }
    <span class="sr-only" role="status">{{ copiado() ? 'Copiado: ' + que() : '' }}</span>
  `,
  styles: `
    .copiar {
      display: inline-flex;
      align-items: center;
      color: var(--color-text-muted);
      cursor: pointer;
      transition: color 150ms;
    }
    .copiar:hover,
    .copiar-hecho {
      color: var(--color-primary);
    }
  `,
})
export class CopiarComponent {
  private readonly toast = inject(ToastService);

  /** Lo que se copia. Vacío o nulo: el botón no hace nada. */
  readonly texto = input.required<string | null | undefined>();
  /** Qué es, en minúsculas y con su artículo si lo lleva: «teléfono», «código PAC», «el mensaje». */
  readonly que = input.required<string>();
  readonly variante = input<'icono' | 'boton'>('icono');
  /** Tamaño del ícono en la variante `icono`. */
  readonly tamano = input(12);

  protected readonly copiado = signal(false);
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => { if (this.temporizador) clearTimeout(this.temporizador); });
  }

  protected etiqueta(): string {
    return this.copiado() ? 'Copiado' : `Copiar ${this.que()}`;
  }

  protected async copiar(evento: Event): Promise<void> {
    evento.stopPropagation();
    const texto = this.texto();
    if (!texto) return;
    if (!(await copiarAlPortapapeles(texto))) {
      this.toast.error(`No se pudo copiar ${this.que()}; selecciónalo y cópialo a mano.`);
      return;
    }
    this.copiado.set(true);
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.copiado.set(false), CONFIRMACION_MS);
  }
}
