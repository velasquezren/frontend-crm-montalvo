import { EstadoMensaje } from '../../core/api/db-enums';
import { RespuestaPaginada } from '../../core/api/pagination.model';
import { BadgeVariant } from '../../shared/components/badge/badge.component';
import { IconName } from '../../shared/components/icon/icon.component';
import { explicacionErrorWhatsapp } from '../conversaciones/error-whatsapp';

/**
 * Espejo de `FilaEntrega` (backend: modules/resultados/resultados.service.ts).
 *
 * El portal de resultados es otro sistema: el CRM solo recibe lo justo para
 * decidir a quién avisar. Nunca llega el código de acceso del paciente, ni el
 * PDF, ni nada clínico.
 */
export const TIPOS_INFORME = ['ECOGRAFIA', 'PAPANICOLAU', 'LABORATORIO', 'OTRO'] as const;
export type TipoInforme = (typeof TIPOS_INFORME)[number];
export const NOMBRES_TIPO: Readonly<Record<TipoInforme, string>> = {
  ECOGRAFIA: 'Ecografías', PAPANICOLAU: 'Papanicolau', LABORATORIO: 'Laboratorio', OTRO: 'Otros estudios',
};
export function tipoDeUrl(valor: string | null): TipoInforme | undefined {
  return TIPOS_INFORME.find(tipo => tipo === valor);
}

export interface EntregaResultado {
  readonly tipo?: TipoInforme;
  readonly informeId: string;
  readonly estudio: string;
  /** Fecha del estudio, ISO 8601. */
  readonly fechaEstudio: string;
  readonly publicadoEn: string | null;
  /** Si el acceso del paciente venció o fue revocado, no se puede avisar. */
  readonly accesoVigente: boolean;
  /** La ficha del CRM a la que se enviaría. `null` = no se reconoció. */
  readonly paciente: { readonly id: string; readonly nombre: string; readonly telefono: string | null } | null;
  /** Por qué clave se reconoció. Con CI, la asistente compara el nombre. */
  readonly vinculo: 'PAC' | 'CI' | null;
  /** Por qué no se reconoció. */
  readonly sinFicha: 'SIN_COINCIDENCIA' | 'CI_REPETIDO' | null;
  /** Cómo figura el paciente en el portal de resultados. */
  readonly pacientePortal: { readonly nombre: string; readonly pac: string | null; readonly ci: string | null };
  /** `null` = todavía no se le avisó. */
  readonly aviso: {
    readonly enviadoEn: string;
    readonly estadoMensaje: EstadoMensaje | null;
    /** Opcional para convivir con el backend anterior durante la publicación. */
    readonly codigoErrorEnvio?: number | null;
    /** La cuenta del CRM que lo envió («FileMaker» si salió de allí). Opcional: backend anterior. */
    readonly enviadoPor?: string | null;
    /** Quién pulsó el botón en FileMaker; `null` = se envió desde esta pantalla. */
    readonly usuarioFilemaker?: string | null;
    /** A quién le llegó cuando no es la ficha del paciente (FileMaker eligió otro WhatsApp). */
    readonly otroDestinatario?: { readonly nombre: string; readonly telefono: string | null } | null;
  } | null;
  /** Primera vez que el paciente abrió su informe. Entregado no es visto: esto sí. */
  readonly abiertoEn: string | null;
  /** El chat de la línea de resultados donde está el aviso (el de quien lo recibió), si ya existe. */
  readonly conversacionId: string | null;
}

/**
 * Las pestañas de la cola, por lo que hay que HACER. Espejo de `ESTADOS_COLA`
 * (backend: modules/resultados/dto/query-resultados.dto.ts).
 */
export const ESTADOS_COLA = ['POR_AVISAR', 'ESPERANDO', 'VENCIDOS', 'ABIERTOS', 'TODOS'] as const;
export type EstadoCola = (typeof ESTADOS_COLA)[number];

/**
 * Cómo se presenta cada pestaña. Aquí y no en la plantilla: el chip, el título
 * del vacío y la prueba leen lo mismo, y tres copias de un texto divergen.
 */
export const PESTANAS_COLA: Readonly<Record<EstadoCola, { etiqueta: string; vacio: string; vacioDetalle: string }>> = {
  POR_AVISAR: {
    etiqueta: 'Por avisar',
    vacio: 'Todo al día',
    vacioDetalle: 'No queda ningún informe publicado sin avisar. Los nuevos aparecerán aquí en cuanto el médico los publique.',
  },
  ESPERANDO: {
    etiqueta: 'Esperando lectura',
    vacio: 'Nadie pendiente de leer',
    vacioDetalle: 'Aquí aparecen los pacientes ya avisados que todavía no abrieron su informe.',
  },
  VENCIDOS: {
    etiqueta: 'Enlace vencido',
    vacio: 'Ningún enlace vencido',
    vacioDetalle: 'Si un paciente no abre su informe en 30 días, aparecerá aquí para renovarlo y volver a avisarle.',
  },
  ABIERTOS: {
    etiqueta: 'Abiertos',
    vacio: 'Todavía nadie abrió su informe',
    vacioDetalle: 'Cuando un paciente abra el suyo, aparecerá aquí.',
  },
  TODOS: {
    etiqueta: 'Todos',
    vacio: 'No hay informes publicados',
    vacioDetalle: 'Cuando un médico publique un informe en el portal de resultados, aparecerá aquí.',
  },
};

/** Una página de la cola, con el total de cada pestaña (sin la búsqueda). */
export interface ColaEntrega extends RespuestaPaginada<EntregaResultado> {
  readonly contadores: Readonly<Record<EstadoCola, number>>;
  /** El conjunto de trabajo superó el tope del portal: se avisa, no se calla. */
  readonly truncado: boolean;
}

/** Valor inicial de la cola: página vacía y contadores en cero. */
export function colaVacia(): ColaEntrega {
  return {
    datos: [], total: 0, pagina: 1, limite: 25, totalPaginas: 1, truncado: false,
    contadores: { POR_AVISAR: 0, ESPERANDO: 0, VENCIDOS: 0, ABIERTOS: 0, TODOS: 0 },
  };
}

/**
 * La pestaña que pide la URL, o «por avisar» si no pide ninguna válida. Una
 * URL guardada o tecleada a mano no puede dejar la cola en un estado que el
 * backend rechazaría con 400.
 */
export function estadoDeUrl(valor: string | null): EstadoCola {
  return (ESTADOS_COLA as readonly string[]).includes(valor ?? '') ? (valor as EstadoCola) : 'POR_AVISAR';
}

/**
 * Lo que se manda como búsqueda: recortado, y nada si tiene menos de dos
 * caracteres —el backend exige dos, y una letra suelta casa con media cola—.
 */
export function busquedaParaEnviar(tecleado: string): string | undefined {
  const limpio = tecleado.trim();
  return limpio.length >= 2 ? limpio : undefined;
}

/**
 * ¿Se le puede avisar a este paciente? Vive aquí y no en la página porque la
 * prueba la fija y la plantilla la consulta: escrita dos veces, divergen.
 *
 * El backend vuelve a comprobarlo todo antes de enviar — esto solo evita
 * ofrecer un botón que iba a fallar.
 */
export function sePuedeEntregar(fila: EntregaResultado): boolean {
  return fila.paciente !== null && fila.abiertoEn === null && fila.accesoVigente && (fila.aviso === null || avisoFallido(fila));
}

/**
 * Meta rechazó el aviso DESPUÉS de que el CRM lo diera por enviado —el envío
 * va en segundo plano—, así que consta que el paciente no recibió nada y el
 * backend libera la reserva. INCIERTO no cuenta: pudo llegar.
 */
function avisoFallido(fila: EntregaResultado): boolean {
  return fila.aviso?.estadoMensaje === 'FALLIDO';
}

/** Diagnóstico del intento anterior, no una certificación del teléfono actual. */
export function problemaDeEntrega(fila: EntregaResultado): string | null {
  return avisoFallido(fila) && !fila.abiertoEn
    ? explicacionErrorWhatsapp(fila.aviso?.codigoErrorEnvio)
    : null;
}

/** Qué significa el estado para la asistente; enviado no equivale a entregado. */
export function orientacionEntrega(fila: EntregaResultado): string | null {
  if (fila.abiertoEn) return 'El paciente ya abrió el informe. No hace falta otro aviso.';
  if (!fila.aviso || fila.aviso.estadoMensaje === 'FALLIDO') return null;
  if (fila.aviso.estadoMensaje === 'INCIERTO') return 'No se sabe si llegó. Revisa el chat; otro envío podría duplicarlo.';
  if (fila.aviso.estadoMensaje === null) return 'El aviso se está procesando. Espera la confirmación.';
  if (fila.aviso.estadoMensaje === 'ENVIADO') return 'WhatsApp aún no confirmó la entrega. No vuelvas a enviarlo.';
  return 'El aviso llegó por WhatsApp; el paciente todavía no abrió el informe.';
}

/**
 * De dónde salió el aviso y quién lo mandó. El mismo informe se puede avisar
 * desde FileMaker (al imprimirlo) o desde esta cola, y antes la fila no lo
 * decía: ante un «no me llegó» había que ir a la constancia del mes.
 */
export function procedenciaAviso(fila: EntregaResultado): string | null {
  const aviso = fila.aviso;
  if (!aviso) return null;
  if (aviso.usuarioFilemaker) return `Desde FileMaker · ${aviso.usuarioFilemaker}`;
  return aviso.enviadoPor ? `Desde el CRM · ${aviso.enviadoPor}` : null;
}

/**
 * La etiqueta de estado de la fila. Un aviso guardado no es un aviso
 * entregado: pintarlo "Avisado" en verde cuando Meta lo rechazó le dice al
 * asistente que el paciente ya sabe, y nadie vuelve a mirar.
 */
export function estadoEntrega(fila: EntregaResultado): { texto: string; variant: BadgeVariant; icon: IconName } {
  const estado = fila.aviso?.estadoMensaje;
  /* Lo que de verdad importa va primero: si lo abrió, lo demás ya da igual. */
  if (fila.abiertoEn) return { texto: 'Abierto por el paciente', variant: 'success', icon: 'eye' };
  if (!fila.accesoVigente) return { texto: 'Enlace vencido', variant: 'neutral', icon: 'clock' };
  if (fila.aviso) {
    /* Gris y no negro de alerta: en una lista con varios fallidos, el tono
       crítico en cada fila pesaba más que el propio informe. El ícono y el
       botón «Reintentar aviso» ya dicen que hay algo pendiente. */
    if (estado === 'FALLIDO') return { texto: 'No se entregó', variant: 'neutral', icon: 'alert-circle' };
    if (estado === 'INCIERTO') return { texto: 'Sin confirmar', variant: 'neutral', icon: 'clock' };
    if (estado === 'ENTREGADO' || estado === 'LEIDO') return { texto: 'Entregado', variant: 'success', icon: 'check-check' };
    if (estado === null) return { texto: 'En proceso de envío', variant: 'neutral', icon: 'clock' };
    return { texto: 'Enviado', variant: 'info', icon: 'check' };
  }
  if (fila.sinFicha === 'CI_REPETIDO') return { texto: 'CI repetido', variant: 'critical', icon: 'alert-circle' };
  if (!fila.paciente) return { texto: 'Sin vincular', variant: 'neutral', icon: 'user-plus' };
  return { texto: 'Pendiente de avisar', variant: 'info', icon: 'clock' };
}

/**
 * El enlace venció y el paciente está reconocido: se puede extender y volver
 * a avisar en un paso. El enlace es el mismo, así que el mensaje anterior
 * también vuelve a abrir.
 */
export function sePuedeRenovar(fila: EntregaResultado): boolean {
  return fila.paciente !== null && !fila.accesoVigente && !fila.abiertoEn
    && fila.aviso?.estadoMensaje !== 'INCIERTO'
    && (fila.aviso === null || fila.aviso.estadoMensaje !== null);
}

/** Por qué no se puede, en las palabras que ve el asistente. */
export function motivoBloqueo(fila: EntregaResultado): string {
  if (fila.abiertoEn) return 'Informe ya abierto';
  if (fila.aviso?.estadoMensaje === 'INCIERTO') return 'Esperando confirmación de WhatsApp';
  if (fila.aviso?.estadoMensaje === null) return 'En proceso de envío';
  if (fila.aviso?.estadoMensaje === 'ENVIADO') return 'Esperando entrega';
  if (fila.aviso?.estadoMensaje === 'ENTREGADO' || fila.aviso?.estadoMensaje === 'LEIDO') return 'Aviso entregado';
  if (fila.sinFicha === 'CI_REPETIDO') return 'Su CI está en dos fichas: corrígelas';
  if (!fila.paciente) return 'Sin ficha con ese PAC o CI';
  if (!fila.accesoVigente) return 'Enlace vencido';
  return '';
}

/**
 * ¿El nombre del portal y el de la ficha parecen de personas distintas?
 *
 * Ignora mayúsculas, tildes y el orden de las palabras: «Andrea Avendaño» y
 * «AVENDANO ANDREA» son la misma persona escrita por dos manos. Solo avisa;
 * quien decide si enviar es la asistente.
 */
export function nombresDistintos(uno: string, otro: string): boolean {
  const palabras = (nombre: string) =>
    nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(' ');
  return palabras(uno) !== palabras(otro);
}

/**
 * La ficha que ya tiene el número tecleado en «Crear ficha», cuando puede ser la
 * misma paciente: no tiene PAC y nada la contradice. El backend la manda en el
 * 409 (`vinculable`); `nombre` es `null` si la ficha solo tenía el nombre
 * provisional de un contacto de WhatsApp.
 *
 * Existe porque la paciente que escribió por WhatsApp antes de ir a la clínica
 * tiene ficha sin PAC, y crearle otra con su número rebotaba. Se vincula, no se
 * duplica — pero lo decide una persona: madre e hija comparten WhatsApp.
 */
export interface FichaVinculable {
  readonly nombre: string | null;
}

/** Lee `vinculable` del 409, o `null` si no viene o no tiene la forma esperada. */
export function fichaVinculable(dato: unknown): FichaVinculable | null {
  if (!dato || typeof dato !== 'object' || !('nombre' in dato)) return null;
  const nombre = (dato).nombre;
  return typeof nombre === 'string' || nombre === null ? { nombre } : null;
}
