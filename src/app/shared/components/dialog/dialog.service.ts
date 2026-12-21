import { Overlay, OverlayConfig, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal, TemplatePortal } from '@angular/cdk/portal';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, TemplateRef, ViewContainerRef } from '@angular/core';

import { ConfirmacionComponent, OpcionesConfirmacion } from './confirmacion.component';

export interface DialogOptions {
  panelClass?: string | string[];
  hasBackdrop?: boolean;
  backdropClass?: string | string[];
  disableClose?: boolean;
  onClose?: () => void;
  /**
   * Se pregunta antes de cerrar con Escape o con un clic fuera. `false` lo deja
   * abierto: un formulario con cambios sin guardar pide confirmación en vez de
   * perder lo escrito por un clic distraído.
   */
  puedeCerrar?: () => boolean | Promise<boolean>;
  /**
   * Cajón de alta o edición: si ya se escribió o eligió algo dentro, cerrar con
   * Escape o con un clic fuera pide confirmación. Guardar y Cancelar no
   * preguntan, porque cierran con `dispose()` y no pasan por aquí. No cuentan
   * los buscadores (`type="search"`): buscar no es un cambio que se pierda.
   *
   * Antes solo Líneas WhatsApp lo protegía (con `puedeCerrar`); en Nueva venta,
   * con el comprobante ya adjuntado, un clic fuera del cajón lo borraba todo.
   */
  confirmarDescarte?: boolean;
}

/** La pregunta al cerrar algo con cambios sin guardar. Una sola redacción para todo el CRM. */
export const CONFIRMAR_DESCARTE: OpcionesConfirmacion = {
  titulo: '¿Descartar los cambios?',
  mensaje: 'Hay cambios sin guardar. Si cierras ahora, se pierden.',
  accion: 'Descartar cambios',
  cancelar: 'Seguir editando',
  peligrosa: true,
};

const FONDO = ['fixed', 'inset-0', 'bg-black/50', 'z-(--z-dialogo-fondo)'];
const PANEL_CENTRADO = ['fixed', 'inset-0', 'z-(--z-dialogo)', 'flex', 'items-center', 'justify-center', 'p-4', 'sm:p-6', 'pointer-events-none'];

/**
 * Panel del cajón lateral: pega el contenido al borde derecho de la pantalla.
 *
 * Vive aquí y no en cada página porque estaba copiado literal en nueve sitios
 * —`['fixed','inset-0','z-(--z-dialogo)','flex','justify-end','pointer-events-none']`—
 * y una constante que se copia deja de ser una constante: basta que un sitio se
 * olvide de `pointer-events-none` para que un panel invisible se coma los clics
 * de toda la página.
 *
 * **`h-full` no es decorativo y no se quita.** El CDK deja el panel con
 * `max-height: 100%` pero SIN `height`, y además le pone `position: static` en
 * línea, que anula el `inset-0`. Con la altura del panel en `auto`, el `h-full`
 * del `<app-drawer>` se resuelve a `auto` —un porcentaje contra un padre sin
 * altura definida no es nada—, el cajón crece con su contenido y el
 * `overflow-y-auto` del cuerpo no llega a activarse nunca: no hay un techo
 * contra el que desbordar.
 *
 * En escritorio no se veía porque los formularios caben en la pantalla. En el
 * teléfono, el modal de Registrar Venta se salía por abajo y no se podía
 * deslizar hasta el botón de guardar.
 */
const PANEL_CAJON = ['crm-panel-cajon', 'fixed', 'inset-0', 'h-full', 'z-(--z-dialogo)', 'flex', 'justify-end', 'pointer-events-none'];

/**
 * DialogService — abre plantillas proyectadas en `document.body` con CDK
 * Overlay, fuera del árbol de la página.
 *
 * Ref: CRM_MANIFESTO.md §2.11
 */
@Injectable({
  providedIn: 'root',
})
export class DialogService {
  private readonly overlay = inject(Overlay);
  private readonly documento = inject(DOCUMENT);

  /**
   * Pregunta antes de una acción que no se deshace y devuelve la respuesta.
   * Escape, el clic fuera y «Cancelar» responden `false`. Al cerrar, el foco
   * vuelve al botón que la abrió. Nunca `window.confirm` (lo rechaza
   * `verificar-ui`).
   *
   * ```ts
   * if (!(await this.dialog.confirmar({ titulo: '¿Eliminar la respuesta?', accion: 'Eliminar', peligrosa: true }))) return;
   * ```
   */
  confirmar(opciones: OpcionesConfirmacion): Promise<boolean> {
    const activo = this.documento.activeElement;
    const foco = activo instanceof HTMLElement ? activo : null;
    const overlayRef = this.overlay.create(new OverlayConfig({
      hasBackdrop: true,
      backdropClass: FONDO,
      panelClass: PANEL_CENTRADO,
      scrollStrategy: this.overlay.scrollStrategies.block(),
      positionStrategy: this.overlay.position().global().centerHorizontally().centerVertically(),
    }));
    const componente = overlayRef.attach(new ComponentPortal(ConfirmacionComponent));
    componente.setInput('titulo', opciones.titulo);
    componente.setInput('mensaje', opciones.mensaje);
    componente.setInput('accion', opciones.accion);
    if (opciones.cancelar) componente.setInput('cancelar', opciones.cancelar);
    componente.setInput('peligrosa', opciones.peligrosa ?? false);
    componente.changeDetectorRef.detectChanges();

    return new Promise<boolean>(resolver => {
      let resuelta = false;
      const responder = (respuesta: boolean) => {
        if (resuelta) return;
        resuelta = true;
        overlayRef.dispose();
        foco?.focus();
        resolver(respuesta);
      };
      componente.instance.resuelta.subscribe(responder);
      overlayRef.backdropClick().subscribe(() => responder(false));
      /* El CDK entrega las teclas solo al overlay de más arriba: Escape cierra
         la pregunta y no el cajón que tiene debajo. */
      overlayRef.keydownEvents().subscribe(evento => {
        if (evento.key !== 'Escape') return;
        evento.preventDefault();
        responder(false);
      });
      /* Si la página que preguntó se va, la pregunta se va con ella y cuenta como «no». */
      overlayRef.detachments().subscribe(() => responder(false));
    });
  }

  /**
   * Cajón lateral (`<app-drawer>`). Es `openTemplate` con el panel pegado a la
   * derecha; se expone aparte para que ninguna vista vuelva a escribir a mano
   * las clases del panel.
   */
  abrirCajon(
    templateRef: TemplateRef<unknown>,
    vcr: ViewContainerRef,
    options: Omit<DialogOptions, 'panelClass'> = {},
  ): OverlayRef {
    return this.openTemplate(templateRef, vcr, { ...options, panelClass: PANEL_CAJON });
  }

  openTemplate(
    templateRef: TemplateRef<unknown>,
    vcr: ViewContainerRef,
    options: DialogOptions = {},
  ): OverlayRef {
    const config = new OverlayConfig({
      hasBackdrop: options.hasBackdrop ?? true,
      backdropClass: options.backdropClass ?? FONDO,
      panelClass: options.panelClass ?? PANEL_CENTRADO,
      scrollStrategy: this.overlay.scrollStrategies.block(),
      positionStrategy: this.overlay.position().global().centerHorizontally().centerVertically(),
    });

    const overlayRef = this.overlay.create(config);
    const portal = new TemplatePortal(templateRef, vcr);

    overlayRef.attach(portal);

    let hayCambios = false;
    if (options.confirmarDescarte) {
      const marcar = (evento: Event) => {
        if (!(evento.target instanceof HTMLInputElement && evento.target.type === 'search')) hayCambios = true;
      };
      overlayRef.overlayElement.addEventListener('input', marcar);
      overlayRef.overlayElement.addEventListener('change', marcar);
    }

    if (!options.disableClose) {
      const finalizar = () => {
        options.onClose?.();
        overlayRef.dispose();
      };
      /* Una sola pregunta a la vez: un segundo Escape con ella abierta la
         cancela (lo recibe ella), no abre otra. */
      let preguntando = false;
      const preguntar = (pregunta: Promise<boolean>, alAceptar: () => void) => {
        preguntando = true;
        void pregunta.then(si => {
          preguntando = false;
          if (si) alAceptar();
        });
      };
      const descartar = () => {
        if (hayCambios) preguntar(this.confirmar(CONFIRMAR_DESCARTE), finalizar);
        else finalizar();
      };
      /* Sin nada que preguntar cierra en el acto, sin esperar un turno. */
      const cerrar = () => {
        if (preguntando) return;
        const permiso = options.puedeCerrar ? options.puedeCerrar() : true;
        if (permiso instanceof Promise) preguntar(permiso, descartar);
        else if (permiso) descartar();
      };

      overlayRef.backdropClick().subscribe(cerrar);

      /**
       * Escape cierra, y lo hace aquí para todos.
       *
       * Antes solo cerraban con Escape los modales de Pacientes y Usuarios,
       * porque esas dos páginas se habían escrito su propio
       * `@HostListener('document:keydown.escape')`. Las otras nueve no, así que
       * la misma tecla funcionaba o no según en qué pantalla estuvieras — y un
       * cajón a pantalla completa sin salida por teclado deja atrapado a quien
       * no usa el ratón. El overlay ya recibe los eventos de teclado mientras
       * está abierto (`keydownEvents`), así que no hace falta escuchar en
       * `document` ni acordarse de desuscribirse: el `dispose()` se lo lleva.
       */
      overlayRef.keydownEvents().subscribe(evento => {
        if (evento.key !== 'Escape') return;
        evento.preventDefault();
        cerrar();
      });
    }

    /**
     * Red de seguridad: si el componente que abrió el modal se destruye
     * (el usuario navega a otra vista) sin haberlo cerrado explícitamente,
     * el overlay vive en document.body y no lo destruye el router — quedaba
     * un fondo oscuro huérfano bloqueando los clics de la siguiente página.
     * `vcr.injector` es el inyector del componente dueño del ViewContainerRef,
     * así que esto se autolimpia sin que cada página tenga que implementar
     * OnDestroy y acordarse de llamar dispose().
     */
    vcr.injector.get(DestroyRef).onDestroy(() => overlayRef.dispose());

    return overlayRef;
  }
}
