import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { ChangeDetectionStrategy, Component, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const ESPERA_RATON_MS = 350;
const PULSACION_LARGA_MS = 450;
const VISIBLE_TACTIL_MS = 4000;

/** El globo. Solo texto: lo crea y lo destruye la directiva. */
@Component({
  selector: 'app-ayuda-globo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'tooltip', '[id]': 'id()' },
  template: '{{ texto() }}',
  /* Oscuro y pequeño, para no confundirse con un panel ni con un aviso. No
     recibe el puntero: es una etiqueta, no algo que se pueda tocar. Vive aquí
     y no en `styles.css`: solo lo necesita quien muestra una ayuda, no el arranque. */
  styles: `
    :host {
      display: block;
      max-width: min(18rem, calc(100vw - 16px));
      padding: 6px 10px;
      border-radius: 10px;
      background: var(--color-text-dark);
      color: var(--color-background);
      font-size: 0.75rem;
      font-weight: 500;
      line-height: 1.4;
      box-shadow: var(--shadow-subtle);
      pointer-events: none;
      overflow-wrap: anywhere;
    }
  `,
})
export class AyudaGloboComponent {
  readonly texto = input('');
  readonly id = input('');
}

/**
 * Una ayuda corta sobre un elemento: qué significa una insignia, por qué un
 * botón está deshabilitado, qué hace un filtro.
 *
 * Sustituye al atributo `title` en las ayudas que llevan información
 * (2026-12). El `title` del navegador tarda, tiene otro aspecto y **no existe
 * en el teléfono**: ahí la agente veía «Gold» o un botón apagado sin saber por
 * qué. Esta se muestra:
 *
 * - con el ratón encima (tras una pausa breve) y al enfocar con el teclado;
 * - en táctil, al **tocar** un elemento que no hace nada por sí mismo (una
 *   insignia, un dato) o al **mantener pulsado** uno que sí (un botón, un
 *   enlace), y se retira sola a los pocos segundos.
 *
 * Mientras se ve, describe al elemento (`aria-describedby`). Para una
 * explicación larga con título va `<app-info-hint>`; para repetir el nombre de
 * un botón de solo ícono basta su `ariaLabel`.
 *
 * ```html
 * <app-badge variant="gold" appAyuda="Paciente Gold: gastó $3.500 o más en 12 meses">Gold</app-badge>
 * ```
 */
@Directive({
  selector: '[appAyuda]',
  host: {
    '(pointerenter)': 'alEntrar($event)',
    '(pointerleave)': 'alSalir($event)',
    '(pointerdown)': 'alPulsar($event)',
    '(pointerup)': 'alSoltar($event)',
    '(pointercancel)': 'cancelarEspera()',
    '(focusin)': 'alEnfocar()',
    '(focusout)': 'ocultar()',
    '(keydown.escape)': 'ocultar()',
  },
})
export class AyudaDirective {
  private static siguienteId = 0;
  private readonly id = `crm-ayuda-texto-${AyudaDirective.siguienteId++}`;
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly overlay = inject(Overlay);

  /** El texto de la ayuda. Vacío o `null` = sin ayuda. */
  readonly appAyuda = input<string | null | undefined>('');

  private panel: OverlayRef | null = null;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private retiro: ReturnType<typeof setTimeout> | null = null;
  private pulsadoEn = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.ocultar());
  }

  protected alEntrar(evento: PointerEvent): void {
    if (evento.pointerType !== 'mouse') return;
    this.programar(() => this.mostrar(), ESPERA_RATON_MS);
  }

  protected alSalir(evento: PointerEvent): void {
    if (evento.pointerType === 'mouse') this.ocultar();
  }

  protected alEnfocar(): void {
    /* Solo con teclado: un clic también enfoca, y ahí la ayuda estorbaría. */
    const activo = this.anfitrion.ownerDocument.activeElement;
    if (activo?.matches(':focus-visible')) this.mostrar();
  }

  protected alPulsar(evento: PointerEvent): void {
    if (evento.pointerType === 'mouse') return;
    this.pulsadoEn = Date.now();
    this.programar(() => this.mostrar(VISIBLE_TACTIL_MS), PULSACION_LARGA_MS);
  }

  protected alSoltar(evento: PointerEvent): void {
    if (evento.pointerType === 'mouse') return;
    this.cancelarEspera();
    /* Un toque corto sobre algo que no es un control muestra la ayuda: no hay
       otra acción que estorbar. En un botón o enlace, el toque es su acción. */
    const corto = Date.now() - this.pulsadoEn < PULSACION_LARGA_MS;
    if (corto && !this.panel && !this.esControl(evento.target)) this.mostrar(VISIBLE_TACTIL_MS);
  }

  protected cancelarEspera(): void {
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
  }

  protected ocultar(): void {
    this.cancelarEspera();
    if (this.retiro) clearTimeout(this.retiro);
    this.retiro = null;
    if (!this.panel) return;
    this.panel.dispose();
    this.panel = null;
    this.anfitrion.removeAttribute('aria-describedby');
  }

  private programar(accion: () => void, ms: number): void {
    this.cancelarEspera();
    this.espera = setTimeout(accion, ms);
  }

  private mostrar(retirarEn?: number): void {
    const texto = this.appAyuda()?.trim();
    if (!texto || this.panel) return;
    const posicion = this.overlay
      .position()
      .flexibleConnectedTo(this.anfitrion)
      .withPositions([
        { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -6 },
        { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 6 },
      ])
      .withViewportMargin(8)
      .withPush(true);
    this.panel = this.overlay.create({ positionStrategy: posicion, scrollStrategy: this.overlay.scrollStrategies.close() });
    const globo = this.panel.attach(new ComponentPortal(AyudaGloboComponent));
    globo.setInput('texto', texto);
    globo.setInput('id', this.id);
    globo.changeDetectorRef.detectChanges();
    this.panel.updatePosition();
    /* Al desplazar la página el CDK la suelta: se recoge igual que al salir. */
    this.panel.detachments().subscribe(() => this.ocultar());
    this.anfitrion.setAttribute('aria-describedby', this.id);
    if (retirarEn) this.retiro = setTimeout(() => this.ocultar(), retirarEn);
  }

  /** ¿El toque cayó en un control (o dentro de uno)? Entonces el toque es suyo. */
  private esControl(destino: EventTarget | null): boolean {
    return destino instanceof Element && !!destino.closest('button, a, input, select, textarea, [role="button"]');
  }
}
