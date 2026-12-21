import { DrawerComponent } from '../../../../shared/components/drawer/drawer.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  TemplateRef,
  viewChild,
  ElementRef,
  untracked,
  ViewContainerRef,
} from '@angular/core';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { OverlayRef } from '@angular/cdk/overlay';

import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { InputComponent } from '../../../../shared/components/input/input.component';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';
import { ToastService } from '../../../../core/toast/toast.service';
import { mensajeDeError } from '../../../../core/api/http-error';
import { paginaVacia, RespuestaPaginada } from '../../../../core/api/pagination.model';
import { ConversacionesStateService } from '../../services/conversaciones-state.service';
import { envioSeReintentaSinRiesgo } from '../../clasificar-error-envio';
import { ConversacionesService } from '../../conversaciones.service';
import { MemoriaAgenteService } from '../../../memoria-agente/memoria-agente.service';
import { RecursoMemoria } from '../../../memoria-agente/memoria-agente.model';
import { MensajeApi, PlantillaResumen } from '../../conversacion.model';
import { GestionRespuestasComponent } from '../gestion-respuestas/gestion-respuestas.component';
import { CuposMedicoComponent } from '../cupos-medico/cupos-medico.component';
import { EnvioPlantillaComponent } from '../envio-plantilla/envio-plantilla.component';
import { faltaParaEnviar } from '../../plantillas';
import { NombreClientePipe } from '../../../../shared/pipes/nombre-cliente.pipe';
import { buscarAtajos, insertarEnCursor, rellenarNombre } from '../../atajos';
import { reducirFoto, seReduce } from '../../../../shared/models/reducir-foto';
import { AyudaDirective } from '../../../../shared/directives/ayuda.directive';

/**
 * Un archivo del envío, en el orden en que la agente lo eligió. Mientras sube
 * ya ocupa su lugar (con la miniatura local del navegador), así el orden de
 * la bandeja es el de la selección y no el de qué subida terminó antes.
 */
export type AdjuntoLocal =
  | { readonly id: string; readonly subiendo: true; readonly mediaNombre: string; readonly mediaMime: string; readonly miniatura: string | null }
  | {
    readonly id: string;
    readonly subiendo: false;
    readonly mediaKey: string;
    readonly mediaMime?: string | null;
    readonly mediaNombre?: string | null;
    readonly vistaPrevia?: string | null;
  };
export type AdjuntoListo = Extract<AdjuntoLocal, { subiendo: false }>;

/** Por envío: cada archivo es un WhatsApp, y diez seguidos ya es una tanda larga para la paciente. */
export const MAXIMO_ADJUNTOS = 10;
/** Subidas a la vez: más no acelera (el ancho de banda es el mismo) y llena el límite de peticiones. */
const SUBIDAS_SIMULTANEAS = 3;

/**
 * Lo que sale al confirmar: un mensaje por archivo, en orden, y el texto como
 * pie del PRIMERO (como al compartir varias fotos en WhatsApp con un solo
 * texto). Sin archivos, un mensaje de texto.
 */
export function planDeEnvio(texto: string, adjuntos: readonly AdjuntoListo[]): Array<{ texto: string; adjunto: AdjuntoListo | null }> {
  if (!adjuntos.length) return [{ texto, adjunto: null }];
  return adjuntos.map((adjunto, i) => ({ texto: i === 0 ? texto : '', adjunto }));
}

/** «3 imágenes», «1 PDF», «4 archivos» (si mezcla imágenes y PDF). */
export function describirAdjuntos(adjuntos: ReadonlyArray<{ mediaMime?: string | null }>): string {
  const n = adjuntos.length;
  const imagenes = adjuntos.filter(a => a.mediaMime?.startsWith('image/')).length;
  if (imagenes === n) return n === 1 ? '1 imagen' : `${n} imágenes`;
  if (imagenes === 0) return n === 1 ? '1 PDF' : `${n} PDF`;
  return `${n} archivos`;
}

const TAMANO_MAXIMO_ADJUNTO = 5 * 1024 * 1024;
/** Los informes de ecografía pasan de 10 MB. Mismo tope que el backend (`BYTES_MAXIMOS_PDF`). */
const TAMANO_MAXIMO_PDF = 15 * 1024 * 1024;
const TIPOS_ADJUNTO_ACEPTADOS = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
];

function tipoBase(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

/** Por qué no se puede adjuntar un archivo, o `null` si se puede. */
export function motivoParaRechazarAdjunto(file: Pick<File, 'size' | 'type'>): string | null {
  const tipo = tipoBase(file.type);
  if (!TIPOS_ADJUNTO_ACEPTADOS.includes(tipo)) {
    return 'Ese tipo de archivo no se puede enviar por el chat: solo fotos JPG, PNG o WEBP y documentos PDF.';
  }
  if (tipo === 'application/pdf') return file.size > TAMANO_MAXIMO_PDF ? 'El PDF supera el límite de 15 MB.' : null;
  if (file.size > TAMANO_MAXIMO_ADJUNTO) return 'La foto supera el límite de 5 MB.';
  return null;
}

/**
 * Un enlace de la API del portal de resultados (`/api/v1/portal/...`).
 *
 * Solo abre con la sesión del portal de quien lo copió: a la paciente le
 * contesta «Tu sesión terminó». Pasó el 15/10 con una ecografía: la paciente
 * pidió el PDF, le llegó ese enlace y «no abre al descargarlo».
 */
export function esEnlaceInternoDelPortal(texto: string): boolean {
  return /\/api\/v1\/portal\//i.test(texto);
}

/**
 * Compositor de WhatsApp — Caja de texto con:
 * - Autoresize multilínea
 * - Barra de chips de respuestas rápidas (`Mis respuestas:`)
 * - Popover inteligente de Memoria Personal del Agente
 * - Envío de plantillas oficiales aprobadas por Meta fuera de la ventana de 24h
 * - Drag & Drop de imágenes y documentos
 */
@Component({
  selector: 'app-conversacion-composer',
  imports: [
    AyudaDirective,
    ModalComponent,
    CuposMedicoComponent,
    DrawerComponent,
    EnvioPlantillaComponent,
    GestionRespuestasComponent,
    RouterLink,
    ButtonComponent,
    IconComponent,
    InputComponent,
    NombreClientePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './conversacion-composer.component.html',
  styleUrl: './conversacion-composer.component.css',
})
export class ConversacionComposerComponent {
  protected readonly state = inject(ConversacionesStateService);
  private readonly conversacionesService = inject(ConversacionesService);
  /** Textos con un POST en vuelo: frena el doble submit sin frenar el uso rápido. */
  private readonly enviosEnVuelo = new Set<string>();
  private readonly memoriaService = inject(MemoriaAgenteService);
  private readonly toast = inject(ToastService);
  private readonly dialogService = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);

  /* ── Template Refs ─────────────────────────────────────────────── */
  private readonly modalPlantillas = viewChild<TemplateRef<unknown>>('modalPlantillas');
  private readonly modalGestionPlantillas = viewChild<TemplateRef<unknown>>('modalGestionPlantillas');
  private readonly modalCupos = viewChild<TemplateRef<unknown>>('modalCupos');
  private readonly modalConfirmarMedia = viewChild<TemplateRef<unknown>>('modalConfirmarMedia');
  private readonly txtComposer = viewChild<ElementRef<HTMLTextAreaElement>>('txtComposer');

  /* ── Atajos con «/» ───────────────────────────────────────────────
     El marcador de la caja los prometía y no existían: escribir /horarios no
     hacía nada. Ahora «/» abre las respuestas rápidas que coinciden y se elige
     con flechas y Enter o Tab, o con un toque. */
  protected readonly misRespuestas = computed(() =>
    this.state.plantillasAgente.hasValue() ? this.state.plantillasAgente.value() : [],
  );
  protected readonly atajosCerrados = signal(false);
  protected readonly sugerenciasAtajo = computed(() =>
    this.atajosCerrados() ? [] : buscarAtajos(this.state.mensajeNuevo(), this.misRespuestas()),
  );
  protected readonly indiceAtajo = signal(0);

  /**
   * En el teléfono Enter hace un salto de línea y se envía con el botón, como
   * en WhatsApp: si no, el primer salto de línea mandaba el mensaje a medias.
   */
  private readonly esTactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  private overlayRef?: OverlayRef;

  /* ── Adjuntos & Drag and Drop ──────────────────────────────────── */
  /**
   * Los archivos del próximo envío, en orden (hasta `MAXIMO_ADJUNTOS`).
   *
   * El estado de subida vive AQUÍ y no en `envioLocal` del mensaje, aunque
   * `envioLocal` sea donde están ENVIANDO/ERROR/AMBIGUO. La razón es que el
   * upload ocurre antes de que exista mensaje: la agente adjunta, revisa los
   * archivos en el modal de confirmación y solo entonces decide enviar. Pintar
   * una burbuja en el hilo durante la subida diría "esto ya salió" de algo que
   * todavía puede descartar — y habría que borrarla si quita el adjunto.
   *
   * Sin porcentaje a propósito: `HttpClient` aquí no reporta progreso, y una
   * barra inventada miente sobre cuánto falta.
   */
  protected readonly adjuntos = signal<readonly AdjuntoLocal[]>([]);
  protected readonly adjuntosListos = computed(() => this.adjuntos().filter((a): a is AdjuntoListo => !a.subiendo));
  /** Hay al menos un archivo viajando a R2: enviar ahora lo dejaría fuera. */
  protected readonly subiendoArchivo = computed(() => this.adjuntos().some(a => a.subiendo));
  protected readonly cuantosAdjuntos = computed(() => describirAdjuntos(this.adjuntos()));
  protected readonly soloImagenesListas = computed(() => {
    const lista = this.adjuntosListos();
    return lista.length > 0 && lista.every(a => !!a.mediaMime?.startsWith('image/'));
  });
  protected readonly maximoAdjuntos = MAXIMO_ADJUNTOS;
  protected readonly arrastrandoSobre = signal(false);

  /* ── Mi Memoria Personal (Biblioteca Privada del Agente) ───────── */
  protected readonly mostrarPopoverMemoria = signal(false);
  protected readonly busquedaMemoria = signal('');

  private readonly recursosMemoriaRecurso = httpResource<RespuestaPaginada<RecursoMemoria>>(
    () =>
      this.mostrarPopoverMemoria()
        ? this.memoriaService.listarRequest({ busqueda: this.busquedaMemoria() })
        : undefined,
    { defaultValue: paginaVacia<RecursoMemoria>() },
  );

  protected readonly recursosMemoria = computed(() => this.recursosMemoriaRecurso.value().datos);

  /* ── Plantillas de WhatsApp (Ventana 24h) ───────────────────────── */
  protected readonly plantillaSeleccionada = signal<PlantillaResumen | null>(null);
  protected readonly variablesPlantilla = signal<readonly string[]>([]);
  protected readonly enviandoPlantilla = signal(false);
  protected readonly plantillaLista = computed(() => {
    const p = this.plantillaSeleccionada();
    return !!p && faltaParaEnviar(p, this.variablesPlantilla()) === null;
  });
  /** Una intención de envío por apertura del cajón: el doble clic reusa la clave y el servidor no manda dos. */
  private claveEnvioPlantilla = crypto.randomUUID();

  /* ── Ubicación de la clínica ───────────────────────────────────── */
  protected readonly enviandoUbicacion = signal(false);
  /** Una clave por chat: un reintento tras un error reusa la del mismo chat y
      el servidor no manda dos pines; otro chat nunca hereda la clave de este. */
  private claveUbicacion: { chat: string; clave: string } | null = null;

  /**
   * "Escribiendo…" del lado del paciente mientras la agente redacta.
   *
   * El backend ya lo tenía completo (`marcarLeido(id, typing)` → Meta apaga
   * el indicador solo a los 25s o al llegar el mensaje) pero nada en el
   * frontend lo llamaba con `typing: true` — el paciente nunca veía nada
   * hasta que el mensaje aparecía de golpe, aunque la agente llevara un
   * minuto escribiendo una respuesta larga. Es justo la señal que WhatsApp
   * nativo da gratis y que hace que escribir desde el CRM se sienta más
   * "en vivo" que el silencio de antes.
   *
   * Un `throttle` de 20s (Meta lo mantiene 25s) evita mandar la señal en
   * cada tecla — solo se reenvía si pasó el umbral desde la última vez, **por
   * conversación**: cambiar de chat no debe heredar el enfriamiento del
   * anterior.
   */
  private readonly ultimoTypingPorChat = new Map<string, number>();
  private static readonly TYPING_THROTTLE_MS = 20_000;

  constructor() {
    /* Enviar, cambiar de chat o insertar vacían o cambian el texto sin pasar
       por el teclado: la altura se recalcula igual. */
    effect(() => {
      this.state.mensajeNuevo();
      untracked(() => queueMicrotask(() => this.ajustarAltura()));
    });
    effect(() => {
      this.state.contextoChat();
      untracked(() => this.vaciarAdjuntos());
      /* El texto no se vacía aquí: lo guarda y lo devuelve el servicio por chat (`borradores`). */
      this.mostrarPopoverMemoria.set(false);
      this.plantillaSeleccionada.set(null);
      this.variablesPlantilla.set([]);
      this.overlayRef?.dispose();
      this.overlayRef = undefined;
    });
    effect(() => {
      const texto = this.state.mensajeNuevo();
      const id = this.state.seleccionadaId();
      if (!texto.trim() || !id || this.state.fueraDeVentana24h()) return;

      const ahora = Date.now();
      const ultimo = this.ultimoTypingPorChat.get(id) ?? 0;
      if (ahora - ultimo < ConversacionComposerComponent.TYPING_THROTTLE_MS) return;
      this.ultimoTypingPorChat.set(id, ahora);
      void this.conversacionesService.marcarLeido(id, true).catch(() => {});
    });
  }

  /* ── Drag & Drop de Archivos ───────────────────────────────────── */
  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoSobre.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoSobre.set(false);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoSobre.set(false);

    const files = event.dataTransfer?.files;
    if (!files || files.length === 0) return;

    await this.agregarArchivos(Array.from(files));
  }

  /* ── Mi Memoria Personal Popover ───────────────────────────────── */
  protected togglePopoverMemoria(): void {
    this.mostrarPopoverMemoria.update(v => !v);
  }

  protected insertarRecursoEnChat(recurso: RecursoMemoria): void {
    this.mostrarPopoverMemoria.set(false);

    if (recurso.mediaKey) {
      if (this.adjuntos().length >= MAXIMO_ADJUNTOS) {
        this.toast.warning(`Puedes enviar hasta ${MAXIMO_ADJUNTOS} archivos a la vez.`);
        return;
      }
      this.adjuntos.update(lista => [...lista, {
        id: crypto.randomUUID(),
        subiendo: false,
        mediaKey: recurso.mediaKey!,
        mediaMime: recurso.mediaMime,
        mediaNombre: recurso.mediaNombre ?? recurso.titulo,
        vistaPrevia: recurso.mediaUrl,
      }]);
      this.toast.success('Archivo adjuntado al mensaje.');
      return;
    }

    const texto = recurso.contenido || recurso.titulo;
    const previo = this.state.mensajeNuevo();
    this.state.mensajeNuevo.set(previo ? `${previo}\n${texto}` : texto);
    this.toast.success('Recurso insertado en el chat.');
  }

  /* ── Adjuntos desde Input / Clipboard ──────────────────────────── */
  protected async adjuntarMediaChat(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    /* Se vacía antes de subir: elegir otra vez los mismos archivos vuelve a disparar `change`. */
    input.value = '';
    if (!files.length) return;
    await this.agregarArchivos(files);
  }

  protected async pegarEnComposer(event: ClipboardEvent): Promise<void> {
    const items = event.clipboardData?.items;
    if (!items) return;

    const imagenes: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const file = item.type.startsWith('image/') ? item.getAsFile() : null;
      if (!file) continue;
      const extension = file.type.split('/')[1] || 'png';
      imagenes.push(new File([file], `captura-${Date.now()}-${i + 1}.${extension}`, { type: file.type }));
    }
    if (!imagenes.length) return;
    /* Solo si hay imágenes: pegar texto sigue siendo pegar texto. */
    event.preventDefault();
    await this.agregarArchivos(imagenes);
  }

  /**
   * Varios archivos de una vez (elegir, arrastrar o pegar). Todos ocupan su
   * lugar AL INSTANTE, en el orden en que llegaron —así el tope cuenta también
   * lo que todavía no subió— y suben de a `SUBIDAS_SIMULTANEAS`. Lo que pase
   * del máximo no entra, y se dice.
   */
  protected async agregarArchivos(files: readonly File[]): Promise<void> {
    const espacio = MAXIMO_ADJUNTOS - this.adjuntos().length;
    if (espacio <= 0) {
      this.toast.warning(`Puedes enviar hasta ${MAXIMO_ADJUNTOS} archivos a la vez. Envía estos primero.`);
      return;
    }
    const tomados = files.slice(0, espacio);
    if (files.length > espacio) {
      this.toast.warning(`Se agregaron ${tomados.length} de ${files.length}: el máximo es ${MAXIMO_ADJUNTOS} archivos por envío.`);
    }
    const contexto = this.state.contextoChat();
    const lugares = tomados.map(file => ({
      file,
      id: crypto.randomUUID(),
      miniatura: file.type.startsWith('image/') && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
    }));
    this.adjuntos.update(lista => [
      ...lista,
      ...lugares.map(l => ({ id: l.id, subiendo: true as const, mediaNombre: l.file.name, mediaMime: l.file.type, miniatura: l.miniatura })),
    ]);
    const cola = [...lugares];
    const trabajador = async () => {
      for (let l = cola.shift(); l; l = cola.shift()) await this.subirEnSuLugar(l.file, l.id, l.miniatura, contexto);
    };
    await Promise.all(Array.from({ length: Math.min(SUBIDAS_SIMULTANEAS, cola.length) }, trabajador));
  }

  /** Un archivo suelto: el mismo camino que varios. */
  protected subirAdjunto(file: File): Promise<void> {
    return this.agregarArchivos([file]);
  }

  /** Sube un archivo que ya tiene su lugar en la bandeja y lo deja listo, o lo saca si no se puede. */
  private async subirEnSuLugar(original: File, id: string, miniatura: string | null, contexto: unknown): Promise<void> {
    const sacar = () => this.adjuntos.update(lista => lista.filter(a => a.id !== id));
    try {
      /* La agente quitó el archivo o cambió de chat antes de que le tocara subir: no se sube. */
      if (contexto !== this.state.contextoChat() || !this.adjuntos().some(a => a.id === id)) return;
      /* La foto de cámara se achica ANTES de validar: una de 6 MB ya no se
         rechaza por pesar más de 5, y sube varias veces más rápido. */
      const file = seReduce(original) ? await reducirFoto(original) : original;
      /* Lo comprueban los tres caminos (arrastrar, elegir y pegar). Antes solo
         arrastrar: elegir un HEIC del iPhone o un PDF de 12 MB lo subía igual y
         el envío rebotaba después, con el archivo ya en Mi Memoria. */
      const motivo = motivoParaRechazarAdjunto(file);
      if (motivo) {
        if (contexto === this.state.contextoChat()) this.toast.warning(`${original.name}: ${motivo}`);
        sacar();
        return;
      }
      const recurso = await this.memoriaService.subirBinario(file, { titulo: file.name });
      /* La agente ya está en otra conversación: el archivo queda en Mi Memoria
         —visible y borrable— pero NO se adjunta aquí. Mandarle a la paciente
         equivocada la foto de otra es mucho peor que perder el adjunto. (Al
         cambiar de chat la bandeja ya se vació, así que su lugar no existe.) */
      if (contexto !== this.state.contextoChat()) return;
      if (!recurso.mediaKey) { sacar(); return; }
      /* Si la agente lo quitó mientras subía, su lugar ya no está y no vuelve. */
      this.adjuntos.update(lista => lista.map(a => a.id !== id ? a : {
        id, subiendo: false as const, mediaKey: recurso.mediaKey!, mediaMime: recurso.mediaMime,
        mediaNombre: original.name, vistaPrevia: recurso.mediaUrl,
      }));
    } catch (err) {
      if (contexto === this.state.contextoChat()) {
        sacar();
        this.toast.error(mensajeDeError(err, `No se pudo adjuntar ${original.name}.`));
      }
    } finally {
      if (miniatura) URL.revokeObjectURL(miniatura);
    }
  }

  protected quitarAdjunto(id: string): void {
    this.adjuntos.update(lista => lista.filter(a => a.id !== id));
  }

  /** Vacía la bandeja (cambio de chat, «Quitar todo»). Las subidas en vuelo pierden su lugar y no vuelven. */
  protected vaciarAdjuntos(): void {
    this.adjuntos.set([]);
  }

  /* ── Envío de Mensajes con Rollback Optimista & Confirmación de Media ── */
  protected async enviar(event?: Event): Promise<void> {
    event?.preventDefault();
    const texto = this.state.mensajeNuevo().trim();
    const id = this.state.seleccionadaId();
    const hayAdjuntos = this.adjuntos().length > 0;

    if ((!texto && !hayAdjuntos) || !id || this.state.enviando()) return;
    /* Con una subida en vuelo ese adjunto todavía no tiene clave: enviar ahora
       lo dejaría fuera y llegaría a ninguna parte. */
    if (this.subiendoArchivo()) return;

    if (esEnlaceInternoDelPortal(texto)) {
      this.toast.warning('Ese enlace solo abre con tu sesión del portal: a la paciente no le va a abrir. Descarga el PDF y adjúntalo con el clip (hasta 15 MB).');
      return;
    }

    if (this.state.fueraDeVentana24h()) {
      const horas = this.state.horasVentanaMeta();
      this.toast.warning(`Han pasado >${horas}h desde el último mensaje del paciente. Usa una Plantilla de WhatsApp.`);
      return;
    }

    // Con archivos (imágenes o documentos), confirmación explícita para evitar envíos accidentales
    if (hayAdjuntos) {
      this.abrirConfirmarMedia();
      return;
    }

    await this.ejecutarEnvio();
  }

  protected abrirConfirmarMedia(): void {
    const tmpl = this.modalConfirmarMedia();
    if (!tmpl) return;
    this.overlayRef?.dispose();
    this.overlayRef = this.dialogService.openTemplate(tmpl, this.vcr, {
      onClose: () => {
        this.overlayRef = undefined;
      },
    });
  }

  protected cerrarConfirmarMedia(): void {
    this.overlayRef?.dispose();
    this.overlayRef = undefined;
  }

  /** Quitar desde la confirmación: si era el último, ya no hay nada que confirmar. */
  protected quitarAdjuntoDesdeModal(id: string): void {
    this.quitarAdjunto(id);
    if (!this.adjuntos().length) this.cerrarConfirmarMedia();
  }

  protected async confirmarYEnviarMedia(): Promise<void> {
    this.cerrarConfirmarMedia();
    await this.ejecutarEnvio();
  }

  private async ejecutarEnvio(): Promise<void> {
    marcarEnvio('message-send-click');
    const texto = this.state.mensajeNuevo().trim();
    const id = this.state.seleccionadaId();
    /* Solo los ya subidos: `enviar` no deja llegar aquí con una subida en vuelo. */
    const adjuntos = this.adjuntosListos();

    if ((!texto && !adjuntos.length) || !id) return;

    /* Antes aquí había `|| this.state.enviando()`, y con el input limpiándose
       al instante eso descartaba EN SILENCIO un segundo mensaje legítimo
       escrito dentro de los ~226 ms del primero. Dos textos distintos son dos
       envíos distintos, cada uno con su globo y su id temporal: no hay razón
       para serializarlos.
       Lo que sí hay que impedir es que el MISMO submit se procese dos veces
       —doble Enter, doble clic sobre el botón—, y para eso basta con el texto
       en vuelo: el input ya se vació, así que un segundo evento del mismo
       envío trae exactamente el mismo contenido. Los adjuntos no se comparan:
       exigen confirmación explícita en su modal. */
    const soloTexto = !adjuntos.length;
    if (soloTexto && this.enviosEnVuelo.has(texto)) return;

    const contexto = this.state.contextoChat();
    if (soloTexto) this.enviosEnVuelo.add(texto);
    this.state.enviando.set(true);
    const chatPrevio = this.state.detalleActual();
    /* Una intención de envío por mensaje, un `clientMessageId` cada uno. Se
       generan aquí —no al reintentar— porque identifican lo que la agente quiso
       mandar, no el intento técnico. El reintento reutiliza el del globo. */
    const envios = planDeEnvio(texto, adjuntos).map(e => ({ ...e, idOptimista: idTemporal(), clientMessageId: idDeEnvio() }));

    // Actualización optimista de la UI: todos los globos a la vez, en orden.
    if (chatPrevio) {
      const optimistas = envios.map(({ texto: contenido, adjunto: adj, idOptimista, clientMessageId }): MensajeApi => ({
        id: idOptimista,
        /* EXACTAMENTE lo que va en el POST, ni más ni menos.
           Antes caía a `adj.mediaNombre` cuando no había texto, y eso tenía dos
           problemas: la burbuja mostraba como pie de foto un nombre de archivo
           que la paciente nunca recibió, y —desde que el reintento reenvía el
           adjunto— ese nombre se habría convertido en el pie real al reintentar.
           Un reintento tiene que repetir la intención, no inventarle un texto.
           La plantilla ya enseña el nombre del documento por su cuenta. */
        contenido,
        direccion: 'SALIENTE',
        tipo: adj ? (adj.mediaMime?.startsWith('image/') ? 'IMAGEN' : 'DOCUMENTO') : 'TEXTO',
        mediaKey: adj?.mediaKey ?? null,
        mediaUrl: adj?.vistaPrevia ?? null,
        mediaMime: adj?.mediaMime ?? null,
        mediaNombre: adj?.mediaNombre ?? null,
        /* Sin `estadoEnvio`: ese campo es el del servidor y todavía no hay
           servidor que lo haya puesto. El estado de espera va aparte. */
        estadoEnvio: null,
        envioLocal: 'ENVIANDO',
        clientMessageId,
        automatico: false,
        autor: this.state.autorPropio(),
        createdAt: new Date().toISOString(),
      }));

      this.state.detalle.set({
        ...chatPrevio,
        mensajes: [...chatPrevio.mensajes, ...optimistas],
      });
      marcarEnvio('message-optimistic-painted');
    }

    this.state.mensajeNuevo.set('');
    this.vaciarAdjuntos();

    try {
      /* Uno tras otro, no en paralelo: el backend despacha a Meta antes de
         responder, así que esperar cada POST es lo que hace que la paciente
         reciba las fotos en el orden en que se eligieron. */
      for (let i = 0; i < envios.length; i++) {
        const { texto: contenido, adjunto: adj, idOptimista, clientMessageId } = envios[i];
        try {
          const real = await this.conversacionesService.enviarMensaje(id, contenido, adj ? {
            mediaKey: adj.mediaKey,
            mediaMime: adj.mediaMime ?? null,
            mediaNombre: adj.mediaNombre ?? null,
          } : undefined, clientMessageId);

          // Sin reload: reemplaza el mensaje optimista con el real, en memoria.
          // Ver el porqué en `reconciliarEnvioLocal`.
          if (contexto === this.state.contextoChat()) {
            this.state.reconciliarEnvioLocal(id, idOptimista, real);
            if (i === 0) medirEnvio('message-server-confirmed', 'message-send-click');
          }
        } catch (err) {
          /* Una respuesta tardía no toca la conversación que ya no se está
             mirando, pero sí se avisa: lo que faltaba de la tanda no salió. */
          if (contexto !== this.state.contextoChat()) {
            this.toast.error(`No se enviaron ${envios.length - i} de ${envios.length} mensajes al chat anterior: al volver, revisa cuáles faltan.`);
            return;
          }

          /* Antes esto restauraba `chatPrevio`: el globo desaparecía y el texto
             volvía al input con un toast. Un mensaje que se ve salir y luego se
             esfuma se lee como enviado-y-perdido, que es peor que un error
             visible. Ahora el globo se queda donde está, marcado, y ofrece
             reintentar sin volver a escribirlo. */
          if (chatPrevio) {
            /* Un error NO es permiso para reintentar. El backend persiste y
               dispara el envío a Meta antes de responder, así que solo los
               códigos que corta antes de la transacción son seguros. */
            this.state.marcarEnvioFallido(id, idOptimista, envioSeReintentaSinRiesgo(err) ? 'ERROR' : 'AMBIGUO');
            /* Los que faltan NO se mandan: llegarían desordenados. No salieron
               —ni siquiera se pidieron—, así que reintentarlos es seguro. */
            for (const resto of envios.slice(i + 1)) this.state.marcarEnvioFallido(id, resto.idOptimista, 'ERROR');
          } else {
            /* Sin detalle cargado no hay globo donde poner el error: ahí sí toca
               devolver al compositor lo que no salió. */
            if (i === 0) this.state.mensajeNuevo.set(texto);
            this.adjuntos.set(envios.slice(i).flatMap(e => (e.adjunto ? [e.adjunto] : [])));
          }
          const pendientes = envios.length - i;
          this.toast.error(mensajeDeError(err, envios.length > 1
            ? `No se pudieron enviar ${pendientes} de ${envios.length}: quedan marcados en el chat para reintentar.`
            : 'No se pudo enviar el mensaje.'));
          return;
        }
      }
    } finally {
      if (soloTexto) this.enviosEnVuelo.delete(texto);
      this.state.enviando.set(false);
    }
  }

  /* ── Inserción de Respuestas Rápidas ───────────────────────────── */
  /**
   * Inserta la respuesta donde está el cursor. Si lo escrito era un atajo
   * («/hor»), lo sustituye; si era un borrador, lo conserva.
   */
  protected insertarPlantillaAgente(contenido: string): void {
    const texto = rellenarNombre(contenido, this.state.detalleActual()?.cliente);
    const caja = this.txtComposer()?.nativeElement;
    const actual = this.state.mensajeNuevo();
    const esAtajo = buscarAtajos(actual, this.misRespuestas()).length > 0 || /^\/\S*$/.test(actual);
    const { texto: nuevo, cursor } = esAtajo || !caja
      ? { texto, cursor: texto.length }
      : insertarEnCursor(actual, texto, caja.selectionStart, caja.selectionEnd);
    this.state.mensajeNuevo.set(nuevo);
    this.indiceAtajo.set(0);
    queueMicrotask(() => {
      if (!caja) return;
      caja.focus();
      caja.setSelectionRange(cursor, cursor);
      this.ajustarAltura();
    });
  }

  /** Teclado de la caja: navegar los atajos, o enviar con Enter (no en el teléfono). */
  protected alTeclear(evento: KeyboardEvent): void {
    const sugerencias = this.sugerenciasAtajo();
    if (sugerencias.length) {
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
        evento.preventDefault();
        const paso = evento.key === 'ArrowDown' ? 1 : -1;
        this.indiceAtajo.update(i => (i + paso + sugerencias.length) % sugerencias.length);
        return;
      }
      if (evento.key === 'Enter' || evento.key === 'Tab') {
        evento.preventDefault();
        const elegida = sugerencias[Math.min(this.indiceAtajo(), sugerencias.length - 1)];
        this.insertarPlantillaAgente(elegida.contenido);
        return;
      }
      if (evento.key === 'Escape') {
        evento.preventDefault();
        this.atajosCerrados.set(true);
        return;
      }
    }
    if (evento.key === 'Enter' && !evento.shiftKey && !this.esTactil && !evento.isComposing) {
      void this.enviar(evento);
    }
  }

  /** Al escribir: guarda el texto, reabre los atajos y ajusta la altura. */
  protected alEscribir(valor: string): void {
    this.state.mensajeNuevo.set(valor);
    this.atajosCerrados.set(false);
    this.indiceAtajo.set(0);
    this.ajustarAltura();
  }

  /**
   * La caja crece con el texto hasta su tope (CSS `max-height`) y a partir de
   * ahí hace scroll, como la de WhatsApp. Antes se quedaba en una línea.
   */
  private ajustarAltura(): void {
    const caja = this.txtComposer()?.nativeElement;
    if (!caja) return;
    caja.style.height = 'auto';
    caja.style.height = `${caja.scrollHeight}px`;
  }

  /**
   * Manda el pin de ubicación de la clínica —el mismo que sale solo cuando la
   * paciente pregunta dónde queda—. Un clic, sin cajón: el contenido es fijo.
   * Igual que la plantilla, se agrega al hilo con la respuesta real del servidor.
   */
  protected async enviarUbicacion(): Promise<void> {
    const id = this.state.seleccionadaId();
    if (!id || this.enviandoUbicacion() || this.state.fueraDeVentana24h()) return;

    if (this.claveUbicacion?.chat !== id) this.claveUbicacion = { chat: id, clave: crypto.randomUUID() };
    const contexto = this.state.contextoChat();
    this.enviandoUbicacion.set(true);
    try {
      const real = await this.conversacionesService.enviarUbicacion(id, this.claveUbicacion.clave);
      this.claveUbicacion = null;
      if (contexto !== this.state.contextoChat()) return;
      this.state.reconciliarEnvioLocal(id, null, real);
      this.toast.success('Ubicación enviada.');
    } catch (err) {
      this.toast.error(mensajeDeError(err, 'No se pudo enviar la ubicación.'));
    } finally {
      this.enviandoUbicacion.set(false);
    }
  }

  /* ── Modales de Plantillas Oficiales de WhatsApp ─────────────────── */
  protected abrirPlantillas(): void {
    const tmpl = this.modalPlantillas();
    if (!tmpl) return;
    this.claveEnvioPlantilla = crypto.randomUUID();
    this.overlayRef?.dispose();
    this.overlayRef = this.dialogService.abrirCajon(tmpl, this.vcr, {
      onClose: () => {
        this.plantillaSeleccionada.set(null);
        this.variablesPlantilla.set([]);
        this.overlayRef = undefined;
      },
    });
  }

  protected async enviarPlantillaWhatsApp(): Promise<void> {
    const p = this.plantillaSeleccionada();
    const id = this.state.seleccionadaId();
    if (!p || !id || !this.plantillaLista() || this.enviandoPlantilla()) return;

    const contexto = this.state.contextoChat();
    this.enviandoPlantilla.set(true);
    try {
      const real = await this.conversacionesService.enviarPlantilla(id, {
        plantilla: p.nombre,
        idioma: p.idioma,
        parametros: this.variablesPlantilla(),
        clientMessageId: this.claveEnvioPlantilla,
      });
      this.claveEnvioPlantilla = crypto.randomUUID();
      if (contexto !== this.state.contextoChat()) return;
      this.state.reconciliarEnvioLocal(id, null, real);
      this.toast.success('Plantilla de WhatsApp enviada.');
      this.cerrarModalPlantillas();
    } catch (err) {
      this.toast.error(mensajeDeError(err, 'No se pudo enviar la plantilla.'));
    } finally {
      this.enviandoPlantilla.set(false);
    }
  }

  protected cerrarModalPlantillas(): void {
    this.plantillaSeleccionada.set(null);
    this.variablesPlantilla.set([]);
    this.overlayRef?.dispose();
    this.overlayRef = undefined;
  }

  /* ── Gestión de Respuestas Rápidas ──────────────────────────────── */
  protected abrirGestionPlantillas(): void {
    const tmpl = this.modalGestionPlantillas();
    if (!tmpl) return;
    this.overlayRef?.dispose();
    /* El formulario vive en `<app-gestion-respuestas>` y nace vacío con cada
       apertura: no hay nada que limpiar al abrir ni al cerrar. */
    this.overlayRef = this.dialogService.abrirCajon(tmpl, this.vcr, {
      onClose: () => {
        this.overlayRef = undefined;
      },
    });
  }

  protected cerrarGestionPlantillas(): void {
    this.overlayRef?.dispose();
    this.overlayRef = undefined;
  }

  /* ── Cupos de un médico ─────────────────────────────────────────── */
  protected abrirCupos(): void {
    const tmpl = this.modalCupos();
    if (!tmpl || this.state.fueraDeVentana24h()) return;
    this.overlayRef?.dispose();
    /* `<app-cupos-medico>` nace con la búsqueda vacía en cada apertura. */
    this.overlayRef = this.dialogService.abrirCajon(tmpl, this.vcr, {
      onClose: () => {
        this.overlayRef = undefined;
      },
    });
  }

  protected cerrarCupos(): void {
    this.overlayRef?.dispose();
    this.overlayRef = undefined;
  }

  /**
   * Debajo de lo ya escrito, nunca encima, como «Usar y revisar» del asistente:
   * la agente puede haber empezado el saludo. No se envía: lo revisa y lo manda.
   */
  protected insertarCupos(texto: string): void {
    const actual = this.state.mensajeNuevo().trimEnd();
    const nuevo = actual ? `${actual}\n\n${texto}` : texto;
    this.state.mensajeNuevo.set(nuevo);
    this.cerrarCupos();
    /* Después del cierre: el cajón devuelve el foco al botón al destruirse. */
    queueMicrotask(() => {
      const caja = this.txtComposer()?.nativeElement;
      if (!caja) return;
      caja.focus();
      caja.setSelectionRange(nuevo.length, nuevo.length);
      this.ajustarAltura();
    });
  }
}

/**
 * Id del globo optimista mientras no existe el real.
 *
 * `Date.now()` a secas colisiona: dos mensajes enviados en el mismo
 * milisegundo compartían id y la reconciliación del primero se llevaba por
 * delante al segundo. El contador lo hace único dentro de la pestaña, que es
 * todo el alcance que necesita — nunca sale de aquí.
 */
let secuenciaTemporal = 0;
function idTemporal(): string {
  secuenciaTemporal += 1;
  return `temp-${Date.now()}-${secuenciaTemporal}`;
}

/** Marcas estándar del navegador; sin telemetría ni envío. */
function marcarEnvio(nombre: string): void {
  try {
    performance.mark(nombre);
  } catch {
    /* Medir nunca puede romper un envío. */
  }
}

function medirEnvio(nombre: string, desde: string): void {
  try {
    if (!performance.getEntriesByName(desde, 'mark').length) return;
    performance.measure(nombre, desde);
  } catch {
    /* Ídem. */
  }
}

/**
 * Identidad de la intención de envío que viaja al backend.
 *
 * `crypto.randomUUID()` porque el backend la valida como UUID y porque un
 * `Date.now()` no sirve para esto: dos pestañas de la misma agente pueden
 * coincidir en el milisegundo, y aquí una colisión significaría que un mensaje
 * se traga a otro. El respaldo cubre navegadores sin `randomUUID` en contextos
 * no seguros; no entra en producción, que es HTTPS.
 */
function idDeEnvio(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
    (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16),
  );
}
