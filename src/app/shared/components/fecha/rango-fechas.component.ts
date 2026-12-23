import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { fechaCivilClinica } from '../../../core/fechas/zona-clinica';
import { sumarDias } from './calendario';
import { FechaComponent } from './fecha.component';

interface Atajo {
  readonly etiqueta: string;
  readonly rango: (hoy: string) => { desde: string; hasta: string };
}

const ATAJOS: readonly Atajo[] = [
  { etiqueta: 'Hoy', rango: hoy => ({ desde: hoy, hasta: hoy }) },
  { etiqueta: 'Últimos 7 días', rango: hoy => ({ desde: sumarDias(hoy, -6), hasta: hoy }) },
  { etiqueta: 'Últimos 30 días', rango: hoy => ({ desde: sumarDias(hoy, -29), hasta: hoy }) },
  { etiqueta: 'Este mes', rango: hoy => ({ desde: `${hoy.slice(0, 8)}01`, hasta: hoy }) },
];

/**
 * Un rango de fechas: «desde» y «hasta» que no se pueden cruzar.
 *
 * Son dos `<app-fecha>` enlazados —cada uno limita al otro, así que el rango
 * al revés no se puede elegir ni teclear— y, con `atajos`, los rangos que más
 * se piden a un clic. Cualquiera de los dos puede quedar vacío: «desde el 1»
 * sin fin es un rango válido.
 *
 * `(cambio)` avisa una vez por gesto, con los dos extremos: un atajo cambia
 * ambos y no debe disparar dos consultas.
 *
 * ```html
 * <app-rango-fechas [atajos]="true" [(desde)]="desde" [(hasta)]="hasta" (cambio)="filtrar()" />
 * ```
 */
@Component({
  selector: 'app-rango-fechas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  imports: [FechaComponent],
  template: `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <app-fecha
        [label]="etiquetaDesde()"
        [max]="hasta()"
        [tope]="tope()"
        [disabled]="disabled()"
        [value]="desde()"
        (valueChange)="poner($event, hasta())" />
      <app-fecha
        [label]="etiquetaHasta()"
        [min]="desde()"
        [tope]="tope()"
        [disabled]="disabled()"
        [value]="hasta()"
        (valueChange)="poner(desde(), $event)" />
    </div>
    @if (atajos()) {
      <div class="crm-chips mt-2" role="group" aria-label="Rangos frecuentes">
        @for (a of lista; track a.etiqueta) {
          <button
            type="button"
            class="rango-atajo"
            [class.rango-atajo-activo]="esActivo(a)"
            [attr.aria-pressed]="esActivo(a)"
            [disabled]="disabled()"
            (click)="aplicar(a)">
            {{ a.etiqueta }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    .rango-atajo {
      flex-shrink: 0;
      padding: 0.25rem 0.625rem;
      border-radius: 999px;
      border: 1px solid var(--color-border);
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--color-text-dark);
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 150ms, border-color 150ms;
    }
    .rango-atajo:hover:not(:disabled) {
      background: var(--color-bg-light);
    }
    .rango-atajo-activo {
      border-color: var(--color-primary);
      color: var(--color-primary);
      font-weight: 600;
    }
    .rango-atajo:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `,
})
export class RangoFechasComponent {
  readonly desde = model('');
  readonly hasta = model('');
  readonly etiquetaDesde = input('Desde');
  readonly etiquetaHasta = input('Hasta');
  /** Ver `<app-fecha>`: `pasado` para lo ya ocurrido (un registro), `futuro` para lo que viene (una ausencia). */
  readonly tope = input<'' | 'pasado' | 'futuro'>('');
  /** Muestra los rangos frecuentes (hoy, últimos 7 y 30 días, este mes). Son rangos hacia atrás. */
  readonly atajos = input(false);
  readonly disabled = input(false);

  /** Un gesto terminó de cambiar el rango. */
  readonly cambio = output<{ desde: string; hasta: string }>();

  protected readonly lista = ATAJOS;
  private readonly hoy = fechaCivilClinica(new Date());

  protected poner(desde: string, hasta: string): void {
    if (desde === this.desde() && hasta === this.hasta()) return;
    this.desde.set(desde);
    this.hasta.set(hasta);
    this.cambio.emit({ desde, hasta });
  }

  protected aplicar(atajo: Atajo): void {
    const { desde, hasta } = atajo.rango(this.hoy);
    this.poner(desde, hasta);
  }

  protected esActivo(atajo: Atajo): boolean {
    const { desde, hasta } = atajo.rango(this.hoy);
    /* Sin fin y sin futuro posible, el rango llega hasta hoy: es el mismo. */
    const fin = this.hasta() || (this.tope() === 'pasado' ? this.hoy : '');
    return desde === this.desde() && hasta === fin;
  }
}
