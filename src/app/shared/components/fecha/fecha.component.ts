import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  signal,
  TemplateRef,
  viewChild,
  ViewContainerRef,
} from '@angular/core';

import { fechaCivilClinica } from '../../../core/fechas/zona-clinica';
import { IconComponent } from '../icon/icon.component';
import { acotar, aTexto, dentroDe, deTexto, DIAS_SEMANA, enmascarar, fechaLarga, mesDe, MESES, moverFoco, rejillaDelMes, sumarMeses } from './calendario';

let siguienteId = 0;
/** Sin límites, el selector de año ofrece de aquí hacia atrás (una fecha de nacimiento) y hacia delante. */
const ANIOS_ATRAS = 110;
const ANIOS_ADELANTE = 10;

/**
 * Campo de fecha del CRM: se **escribe** (`23/12/2026`, o `23122026` y las
 * barras se ponen solas) o se **elige** en un calendario propio.
 *
 * Sustituye a `<input type="date">` (2026-12), que cada navegador dibuja a su
 * manera —formato, idioma y calendario del sistema operativo, no los de la
 * clínica— y que en algunos ni deja escribir el año de una fecha de nacimiento
 * sin pasar mes a mes. Mismo contrato: `value` es `AAAA-MM-DD` o `''`, así que
 * cambiar uno por otro es cambiar la etiqueta.
 *
 * - Teclado en el campo: escribir y `Enter` (o salir) confirma; `↓` abre el calendario.
 * - Teclado en el calendario: flechas (día/semana), Inicio/Fin (lunes/domingo),
 *   Re Pág/Av Pág (mes; con Mayús, año), `Enter` elige, `Esc` cierra.
 * - `min`/`max` (`AAAA-MM-DD`) apagan los días de fuera y rechazan lo tecleado fuera;
 *   `tope="pasado"` / `tope="futuro"` hacen lo mismo respecto de hoy.
 * - «Hoy» es el día de la clínica (La Paz), no el del navegador.
 *
 * ```html
 * <app-fecha label="Fecha de nacimiento" [max]="hoy" [(value)]="nacimiento" />
 * ```
 */
@Component({
  selector: 'app-fecha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  imports: [CdkTrapFocus, IconComponent],
  template: `
    <div class="flex flex-col gap-1.5">
      @if (label()) {
        <label [for]="id" class="text-sm font-medium text-text-dark">{{ label() }}</label>
      }
      <div class="relative" #origen>
        <input
          #campo
          [id]="id"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          placeholder="dd/mm/aaaa"
          maxlength="10"
          class="fecha-campo w-full pl-4 pr-11 py-3 rounded-xl border bg-white text-sm text-text-dark tabular-nums
                 transition duration-200 outline-none placeholder:text-text-muted
                 disabled:opacity-50 disabled:cursor-not-allowed"
          [class]="mensaje() ? 'border-critical/40 focus:border-critical focus:ring-4 focus:ring-critical/10' : 'border-border focus:border-primary focus:ring-4 focus:ring-primary/10'"
          [value]="texto()"
          [disabled]="disabled()"
          [attr.aria-label]="label() ? null : ariaLabel() || null"
          [attr.aria-invalid]="mensaje() ? 'true' : null"
          [attr.aria-describedby]="mensaje() ? id + '-error' : null"
          (input)="alTeclear(campo)"
          (blur)="confirmar()"
          (keydown.enter)="confirmar()"
          (keydown.arrowdown)="abrir($event)" />
        <button
          type="button"
          class="fecha-boton absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center
                 rounded-full text-text-muted hover:text-primary hover:bg-bg-light
                 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          [disabled]="disabled()"
          [attr.aria-label]="'Abrir el calendario: ' + nombre()"
          [attr.aria-expanded]="abierto()"
          aria-haspopup="dialog"
          (click)="alternar()">
          <app-icon name="calendar" [size]="16" />
        </button>
      </div>
      @if (mensaje(); as m) {
        <p [id]="id + '-error'" role="alert" class="text-xs text-critical">{{ m }}</p>
      }
    </div>

    <ng-template #panel>
      <div
        class="calendario bg-white rounded-2xl shadow-lifted border border-border p-3 animate-fade-scale pointer-events-auto"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="'Calendario: ' + nombre()"
        cdkTrapFocus
        (keydown)="alTeclado($event)">
        <div class="flex items-center gap-1 mb-2">
          <button type="button" class="calendario-flecha" aria-label="Mes anterior" (click)="irMeses(-1)">
            <app-icon name="chevron-left" [size]="16" />
          </button>
          <select class="calendario-select flex-1" aria-label="Mes" (change)="elegirMes($event)">
            @for (m of meses; track m; let i = $index) {
              <option [value]="i + 1" [selected]="i + 1 === mesVisible().mes">{{ m }}</option>
            }
          </select>
          <select class="calendario-select" aria-label="Año" (change)="elegirAnio($event)">
            @for (a of anios(); track a) {
              <option [value]="a" [selected]="a === mesVisible().anio">{{ a }}</option>
            }
          </select>
          <button type="button" class="calendario-flecha" aria-label="Mes siguiente" (click)="irMeses(1)">
            <app-icon name="chevron-right" [size]="16" />
          </button>
        </div>

        <div class="grid grid-cols-7" aria-hidden="true">
          @for (d of diasSemana; track d.largo) {
            <span class="py-1 text-center text-2xs font-semibold text-text-muted">{{ d.corto }}</span>
          }
        </div>
        <div class="grid grid-cols-7 gap-y-0.5" role="group" [attr.aria-label]="meses[mesVisible().mes - 1] + ' de ' + mesVisible().anio">
          @for (semana of semanas(); track $index) {
            @for (d of semana; track d.iso) {
              <button
                type="button"
                class="calendario-dia"
                [class.calendario-dia-fuera]="!d.delMes"
                [class.calendario-dia-hoy]="d.iso === hoy"
                [class.calendario-dia-elegido]="d.iso === value()"
                [attr.data-dia]="d.iso"
                [attr.tabindex]="d.iso === foco() ? 0 : -1"
                [attr.aria-label]="fechaLarga(d.iso)"
                [attr.aria-pressed]="d.iso === value()"
                [attr.aria-current]="d.iso === hoy ? 'date' : null"
                [disabled]="!permitido(d.iso)"
                (click)="elegir(d.iso)">
                {{ d.dia }}
              </button>
            }
          }
        </div>

        <div class="flex items-center justify-between mt-2 pt-2 border-t border-border">
          <button type="button" class="calendario-accion" [disabled]="!permitido(hoy)" (click)="elegir(hoy)">Hoy</button>
          @if (value()) {
            <button type="button" class="calendario-accion" (click)="elegir('')">Borrar</button>
          }
        </div>
      </div>
    </ng-template>
  `,
  styles: `
    .calendario {
      width: 18.5rem;
      max-width: calc(100vw - 16px);
    }
    .calendario-flecha {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      border-radius: 999px;
      color: var(--color-text-muted);
      cursor: pointer;
      transition: background-color 150ms, color 150ms;
    }
    .calendario-flecha:hover {
      background: var(--color-bg-light);
      color: var(--color-primary);
    }
    .calendario-select {
      min-width: 0;
      height: 2rem;
      padding: 0 0.375rem;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--color-text-dark);
      cursor: pointer;
    }
    .calendario-select:hover {
      border-color: var(--color-border);
    }
    .calendario-dia {
      height: 2.25rem;
      border-radius: 10px;
      border: 1px solid transparent;
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
      color: var(--color-text-dark);
      cursor: pointer;
      transition: background-color 120ms;
    }
    .calendario-dia:hover:not(:disabled) {
      background: var(--color-bg-light);
    }
    .calendario-dia-fuera {
      color: var(--color-text-muted);
    }
    .calendario-dia-hoy {
      border-color: var(--color-primary);
      font-weight: 600;
    }
    .calendario-dia-elegido,
    .calendario-dia-elegido:hover:not(:disabled) {
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: var(--color-background);
      font-weight: 600;
    }
    .calendario-dia:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .calendario-accion {
      padding: 0.25rem 0.5rem;
      border-radius: 8px;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--color-primary);
      cursor: pointer;
    }
    .calendario-accion:hover:not(:disabled) {
      background: var(--color-bg-light);
    }
    .calendario-accion:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  `,
})
export class FechaComponent {
  readonly id = `crm-fecha-${siguienteId++}`;
  private readonly overlay = inject(Overlay);
  private readonly vcr = inject(ViewContainerRef);
  private readonly injector = inject(Injector);

  readonly label = input<string | undefined>(undefined);
  /** Nombre accesible cuando no hay `label` visible. */
  readonly ariaLabel = input('');
  readonly disabled = input(false);
  /** Error de la vista (un rango al revés). El de «no es una fecha» lo pone el propio campo. */
  readonly error = input<string | undefined>(undefined);
  /** Primer y último día elegibles, `AAAA-MM-DD`. Vacío = sin límite. */
  readonly min = input('');
  readonly max = input('');
  /**
   * El límite más común sin calcular «hoy» en cada vista: `pasado` no deja
   * elegir días futuros (una fecha de nacimiento) y `futuro` no deja pasados
   * (una ausencia, un vencimiento). Se combina con `min`/`max`: gana el más estricto.
   */
  readonly tope = input<'' | 'pasado' | 'futuro'>('');
  /** La fecha, `AAAA-MM-DD`, o `''` sin fecha. */
  readonly value = model('');

  protected readonly meses = MESES;
  protected readonly diasSemana = DIAS_SEMANA;
  protected readonly fechaLarga = fechaLarga;
  /** El día de la clínica al abrir la vista: «hoy» no depende del reloj ni la zona del navegador. */
  protected readonly hoy = fechaCivilClinica(new Date());

  /* Si la vista cambia la fecha (abre otra ficha, quita los filtros), lo que
     estuviera a medio escribir y su error se van con la anterior. */
  /** Lo que se está tecleando y aún no es la fecha. `null` = el campo enseña `value`. */
  private readonly borrador = linkedSignal<string, string | null>({ source: this.value, computation: () => null });
  private readonly problema = linkedSignal<string, string | null>({ source: this.value, computation: () => null });
  /**
   * Hay algo escrito que no es una fecha válida. `value` conserva la anterior
   * —vaciarla haría que una promoción quedara sin fecha de fin—, así que quien
   * guarda tiene que mirarlo: en un `<form>` lo impide el propio navegador
   * (`setCustomValidity`); fuera, `[disabled]="fecha.invalida()"` en el botón.
   */
  readonly invalida = computed(() => this.problema() !== null);
  protected readonly texto = computed(() => this.borrador() ?? aTexto(this.value()));
  protected readonly mensaje = computed(() => this.problema() ?? this.error());
  protected readonly nombre = computed(() => this.label() || this.ariaLabel() || 'fecha');

  private readonly desde = computed(() => (this.tope() === 'futuro' && this.hoy > this.min() ? this.hoy : this.min()));
  private readonly hasta = computed(() => (this.tope() === 'pasado' && (!this.max() || this.hoy < this.max()) ? this.hoy : this.max()));

  protected readonly abierto = signal(false);
  protected readonly foco = signal(this.hoy);
  protected readonly mesVisible = signal(mesDe(this.hoy));
  protected readonly semanas = computed(() => rejillaDelMes(this.mesVisible().anio, this.mesVisible().mes));
  protected readonly anios = computed(() => {
    const actual = Number(this.hoy.slice(0, 4));
    const desde = this.desde() ? Number(this.desde().slice(0, 4)) : actual - ANIOS_ATRAS;
    const hasta = this.hasta() ? Number(this.hasta().slice(0, 4)) : actual + ANIOS_ADELANTE;
    /* El año visible siempre está en la lista, aunque se haya llegado a él con el teclado. */
    const visible = this.mesVisible().anio;
    const [primero, ultimo] = [Math.min(desde, visible), Math.max(hasta, visible)];
    return Array.from({ length: ultimo - primero + 1 }, (_, i) => primero + i);
  });

  private readonly origen = viewChild.required<ElementRef<HTMLElement>>('origen');
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  private readonly panel = viewChild.required<TemplateRef<unknown>>('panel');
  private overlayRef: OverlayRef | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.overlayRef?.dispose());
    effect(() => { if (!this.invalida()) this.campo().nativeElement.setCustomValidity(''); });
  }

  protected permitido(iso: string): boolean {
    return dentroDe(iso, this.desde(), this.hasta());
  }

  // ── Campo de texto ─────────────────────────────────────────────────────

  protected alTeclear(campo: HTMLInputElement): void {
    const enmascarado = enmascarar(campo.value);
    if (enmascarado !== campo.value) campo.value = enmascarado;
    /* Una fecha completa y permitida vale ya, sin esperar a salir del campo: si
       no, el botón de guardar seguía apagado y el primer clic se perdía. */
    const iso = enmascarado.length === 10 ? deTexto(enmascarado) : null;
    if (iso && this.permitido(iso)) return this.aceptar(iso);
    this.borrador.set(enmascarado);
    this.marcar(null);
  }

  /** Lo tecleado pasa a ser la fecha, si lo es. Si no, se queda escrito y se dice por qué no vale. */
  protected confirmar(): void {
    const tecleado = this.borrador();
    if (tecleado === null) return;
    if (!tecleado.trim()) return this.aceptar('');
    const iso = deTexto(tecleado);
    if (!iso) return this.marcar('Escribe la fecha como 23/12/2026.');
    if (!this.permitido(iso)) return this.marcar(this.fueraDeRango());
    this.aceptar(iso);
  }

  private aceptar(iso: string): void {
    this.borrador.set(null);
    this.marcar(null);
    if (iso !== this.value()) this.value.set(iso);
  }

  /** El error y la validez nativa a la vez y en el acto: Enter envía el formulario sin esperar al repintado. */
  private marcar(problema: string | null): void {
    this.problema.set(problema);
    this.campo().nativeElement.setCustomValidity(problema ?? '');
  }

  private fueraDeRango(): string {
    if (this.desde() && this.hasta()) return `Tiene que estar entre el ${aTexto(this.desde())} y el ${aTexto(this.hasta())}.`;
    return this.desde() ? `No puede ser anterior al ${aTexto(this.desde())}.` : `No puede ser posterior al ${aTexto(this.hasta())}.`;
  }

  // ── Calendario ─────────────────────────────────────────────────────────

  protected alternar(): void {
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  protected abrir(evento?: Event): void {
    evento?.preventDefault();
    if (this.abierto() || this.disabled()) return;
    this.confirmar();
    this.mostrar(acotar(this.value() || this.hoy, this.desde(), this.hasta()));

    this.overlayRef = this.overlay.create({
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      positionStrategy: this.overlay
        .position()
        .flexibleConnectedTo(this.origen())
        .withPush(true)
        .withViewportMargin(8)
        .withPositions([
          { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
          { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
          { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
        ]),
    });
    this.overlayRef.attach(new TemplatePortal(this.panel(), this.vcr));
    this.overlayRef.backdropClick().subscribe(() => this.cerrar());
    this.overlayRef.keydownEvents().subscribe(e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.cerrar(true);
      }
    });
    this.abierto.set(true);
    this.enfocarDia();
  }

  /** Cierra el calendario. Con el teclado, el foco vuelve al campo: no se pierde en la página. */
  protected cerrar(devolverFoco = false): void {
    this.overlayRef?.dispose();
    this.overlayRef = null;
    this.abierto.set(false);
    if (devolverFoco) this.campo().nativeElement.focus();
  }

  protected elegir(iso: string): void {
    this.aceptar(iso);
    /* El calendario vive fuera del cajón: sin este `change`, elegir un día no
       contaba como cambio y el cajón se cerraba sin preguntar. */
    this.campo().nativeElement.dispatchEvent(new Event('change', { bubbles: true }));
    this.cerrar(true);
  }

  protected irMeses(meses: number): void {
    this.mostrar(acotar(sumarMeses(this.foco(), meses), this.desde(), this.hasta()));
  }

  protected elegirMes(evento: Event): void {
    this.irA(this.mesVisible().anio, Number((evento.target as HTMLSelectElement).value));
  }

  protected elegirAnio(evento: Event): void {
    this.irA(Number((evento.target as HTMLSelectElement).value), this.mesVisible().mes);
  }

  private irA(anio: number, mes: number): void {
    const actual = mesDe(this.foco());
    const destino = sumarMeses(this.foco(), (anio - actual.anio) * 12 + (mes - actual.mes));
    this.mostrar(acotar(destino, this.desde(), this.hasta()));
  }

  protected alTeclado(evento: KeyboardEvent): void {
    /* En los desplegables de mes y año las flechas son suyas. */
    if (evento.target instanceof HTMLSelectElement || evento.altKey || evento.ctrlKey || evento.metaKey) return;
    const destino = moverFoco(this.foco(), evento.key, evento.shiftKey);
    if (!destino) return;
    evento.preventDefault();
    this.mostrar(acotar(destino, this.desde(), this.hasta()));
    this.enfocarDia();
  }

  /**
   * Pone el foco itinerante en `iso` y enseña su mes. Siempre el del día con
   * foco: si un límite lo dejó en otro mes que el pedido, se enseña ese, y así
   * nunca queda el calendario sin un día al que llegar con el tabulador.
   */
  private mostrar(iso: string): void {
    const mes = mesDe(iso);
    this.foco.set(iso);
    const visible = this.mesVisible();
    if (visible.anio !== mes.anio || visible.mes !== mes.mes) this.mesVisible.set(mes);
  }

  private enfocarDia(): void {
    afterNextRender(
      () => this.overlayRef?.overlayElement.querySelector<HTMLElement>(`[data-dia="${this.foco()}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
