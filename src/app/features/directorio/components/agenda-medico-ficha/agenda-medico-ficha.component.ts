import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { esConflicto, mensajeDeError } from '../../../../core/api/http-error';
import { AuthService } from '../../../../core/auth/auth.service';
import { cubreRol, puedeEditarAgendaClinica } from '../../../../core/auth/roles';
import { generarIniciales } from '../../../../core/auth/user.model';
import { ToastService } from '../../../../core/toast/toast.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { AvatarComponent } from '../../../../shared/components/avatar/avatar.component';
import { BadgeComponent } from '../../../../shared/components/badge/badge.component';
import { BarraGuardadoComponent } from '../../../../shared/components/barra-guardado/barra-guardado.component';
import { DrawerComponent } from '../../../../shared/components/drawer/drawer.component';
import { ErrorCargaComponent } from '../../../../shared/components/error-carga/error-carga.component';
import { IconComponent, IconName } from '../../../../shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '../../../../shared/components/loading-skeleton/loading-skeleton.component';
import {
  AusenciaAgenda,
  BancoAgenda,
  casillasEncendidas,
  datosDeFormulario,
  EspecialidadAgenda,
  FichaMedicoAgenda,
  formularioDe,
  FormularioMedicoAgenda,
  nombreConTitulo,
  resumenDeCasillas,
} from '../../agenda-medicos.model';
import { AgendaMedicosService } from '../../agenda-medicos.service';
import { AgendaHorarioGrillaComponent } from '../agenda-horario-grilla/agenda-horario-grilla.component';
import { AgendaMedicoAusenciasComponent } from '../agenda-medico-ausencias/agenda-medico-ausencias.component';
import { AgendaMedicoDatosComponent } from '../agenda-medico-datos/agenda-medico-datos.component';
import { AgendaMedicoServiciosComponent } from '../agenda-medico-servicios/agenda-medico-servicios.component';
import { AgendaMedicoWhatsappComponent } from '../agenda-medico-whatsapp/agenda-medico-whatsapp.component';
import { AgendaPresentacionWebComponent } from '../agenda-presentacion-web/agenda-presentacion-web.component';
import { Pestana, PestanasComponent } from '../../../../shared/components/pestanas/pestanas.component';

type Tarea = 'datos' | 'horario';
export type PestanaFicha = 'datos' | 'horario' | 'web' | 'servicios' | 'whatsapp';

const PESTANAS: readonly { readonly id: PestanaFicha; readonly etiqueta: string; readonly icono: IconName }[] = [
  { id: 'datos', etiqueta: 'Datos', icono: 'user' },
  { id: 'horario', etiqueta: 'Horario', icono: 'calendar' },
  { id: 'web', etiqueta: 'Web', icono: 'external-link' },
];
/**
 * Solo para administración, como el Historial de servicios del que sale: lo
 * que el médico hizo según el Excel de FileMaker, unido por su código.
 */
const PESTANA_SERVICIOS = { id: 'servicios', etiqueta: 'Servicios', icono: 'activity' } as const satisfies { id: PestanaFicha; etiqueta: string; icono: IconName };
/** Solo para administración: el número de WhatsApp es un dato privado y abre los pacientes del día. */
const PESTANA_WHATSAPP = { id: 'whatsapp', etiqueta: 'WhatsApp', icono: 'phone' } as const satisfies { id: PestanaFicha; etiqueta: string; icono: IconName };

/**
 * La ficha de un médico de la agenda, en tres pestañas —sus datos, la grilla de
 * horario (casillas de 30 minutos) y su ficha web (foto, biografía,
 * publicación)— y dos más para administración: sus servicios (el historial de
 * FileMaker, por su código) y el número de WhatsApp con el que el médico
 * consulta su agenda por el asistente. Cada parte se guarda aparte con la versión que se leyó: si otra
 * persona guardó antes —en el CRM o en ScriptCase—, 409 y se ofrece lo último.
 * Las tres quedan montadas: cambiar de pestaña no pierde lo que se escribió, y
 * un punto en la pestaña avisa de lo que falta guardar.
 */
@Component({
  selector: 'app-agenda-medico-ficha',
  imports: [
    PestanasComponent,
    BarraGuardadoComponent,

    AgendaHorarioGrillaComponent,
    AgendaMedicoAusenciasComponent,
    AgendaMedicoDatosComponent,
    AgendaMedicoServiciosComponent,
    AgendaMedicoWhatsappComponent,
    AgendaPresentacionWebComponent,
    AvatarComponent,
    BadgeComponent,

    DrawerComponent,
    ErrorCargaComponent,
    IconComponent,
    LoadingSkeletonComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda-medico-ficha.component.html',
})
export class AgendaMedicoFichaComponent {
  private readonly servicio = inject(AgendaMedicosService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly web = viewChild(AgendaPresentacionWebComponent);

  readonly id = input.required<number>();
  readonly especialidades = input<readonly EspecialidadAgenda[]>([]);
  readonly bancos = input<readonly BancoAgenda[]>([]);
  /** La pestaña con que abre: un médico recién creado abre en «Horario». */
  readonly pestanaInicial = input<PestanaFicha>('datos');
  readonly cambio = output<void>();
  readonly cerrar = output<void>();

  protected readonly esAdmin = computed(() => cubreRol(this.auth.user()?.rol, 'ADMIN'));
  protected readonly pestanas = computed<readonly { readonly id: PestanaFicha; readonly etiqueta: string; readonly icono: IconName }[]>(() => {
    if (!this.esAdmin()) return PESTANAS;
    /* Sin código de FileMaker no hay con qué buscarlo en el historial. */
    return this.ficha()?.medico.codigo ? [...PESTANAS, PESTANA_SERVICIOS, PESTANA_WHATSAPP] : [...PESTANAS, PESTANA_WHATSAPP];
  });
  /** La barra: las mismas pestañas, con el punto de «sin guardar» en la que lo tenga. */
  protected readonly pestanasBarra = computed<readonly Pestana<PestanaFicha>[]>(() =>
    this.pestanas().map(p => ({ id: p.id, label: p.etiqueta, icon: p.icono, pendiente: this.pendiente(p.id) })));
  protected readonly pestana = linkedSignal(() => this.pestanaInicial());
  /** «WhatsApp» se monta al visitarla (y se queda): abrir una ficha no pide el teléfono si nadie lo mira. */
  private readonly whatsappVisitado = signal(false);
  protected readonly montarWhatsapp = computed(() => this.esAdmin() && (this.whatsappVisitado() || this.pestana() === 'whatsapp'));
  /** «Servicios», igual: se pide al visitarla. */
  private readonly serviciosVisitado = signal(false);
  protected readonly montarServicios = computed(() => this.esAdmin() && (this.serviciosVisitado() || this.pestana() === 'servicios'));
  protected readonly puedeEditar = computed(() => puedeEditarAgendaClinica(this.auth.user()?.rol));
  protected readonly iniciales = generarIniciales;
  protected readonly nombreConTitulo = nombreConTitulo;

  protected readonly detalle = httpResource<FichaMedicoAgenda>(() => this.servicio.fichaRequest(this.id()));
  /** La última ficha conocida: la del servidor, o la que devolvió el último guardado. */
  private readonly guardada = signal<FichaMedicoAgenda | null>(null);
  protected readonly ficha = computed(() => this.guardada() ?? (this.detalle.hasValue() ? this.detalle.value() : null));
  protected readonly puedeEditarHorario = computed(() => this.puedeEditar() && this.ficha()?.sincronizacionHorario?.origen !== 'FILEMAKER');

  protected readonly ocupado = signal<Tarea | null>(null);
  protected readonly conflicto = signal(false);

  /* ── Datos ── */
  protected readonly formulario = linkedSignal<FichaMedicoAgenda | null, FormularioMedicoAgenda>({
    source: this.ficha,
    computation: f => formularioDe(f?.medico ?? null),
  });
  private readonly validacion = computed(() => datosDeFormulario(this.formulario()));
  protected readonly errorDatos = computed(() => {
    const v = this.validacion();
    return 'error' in v ? v.error : null;
  });
  protected readonly hayCambiosDatos = computed(() => {
    const f = this.ficha();
    return !!f && JSON.stringify(formularioDe(f.medico)) !== JSON.stringify(this.formulario());
  });

  /* ── Horario ── */
  protected readonly encendidas = linkedSignal<FichaMedicoAgenda | null, ReadonlySet<string>>({
    source: this.ficha,
    computation: f => (f ? casillasEncendidas(f) : new Set<string>()),
  });
  protected readonly hayCambiosHorario = computed(() => {
    const f = this.ficha();
    if (!f) return false;
    const antes = casillasEncendidas(f);
    const ahora = this.encendidas();
    return antes.size !== ahora.size || [...ahora].some(c => !antes.has(c));
  });
  protected readonly resumen = computed(() => {
    const f = this.ficha();
    return f ? resumenDeCasillas(f.grilla.dias, f.grilla.horas, this.encendidas()) : '';
  });
  protected readonly sinCodigo = computed(() => !this.ficha()?.medico.codigo);
  protected readonly horarioDesactualizado = signal(false);

  constructor() {
    this.realtime.conectar(inject(DestroyRef));
    effect(() => {
      const aviso = this.realtime.cambioHorario();
      const reconexion = this.realtime.reconectado();
      if (aviso?.medicoAgendaId === this.id() || reconexion > 0) this.horarioDesactualizado.set(true);
    });
    effect(() => {
      if (!this.horarioDesactualizado() || this.ficha()?.sincronizacionHorario?.origen !== 'FILEMAKER' ||
          this.hayCambiosDatos() || this.web()?.hayCambios() || this.ocupado()) return;
      untracked(() => {
        this.horarioDesactualizado.set(false);
        this.guardada.set(null);
        this.detalle.reload();
      });
    });
  }

  protected elegirPestana(id: PestanaFicha): void {
    if (id === 'whatsapp') this.whatsappVisitado.set(true);
    if (id === 'servicios') this.serviciosVisitado.set(true);
    this.pestana.set(id);
  }

  /** El punto de «sin guardar» de cada pestaña. */
  protected pendiente(p: PestanaFicha): boolean {
    if (p === 'datos') return this.hayCambiosDatos();
    if (p === 'horario') return this.hayCambiosHorario();
    if (p === 'whatsapp' || p === 'servicios') return false;
    return this.web()?.hayCambios() ?? false;
  }

  protected deshacerHorario(): void {
    const f = this.ficha();
    if (f) this.encendidas.set(casillasEncendidas(f));
  }

  protected deshacerDatos(): void {
    const f = this.ficha();
    if (f) this.formulario.set(formularioDe(f.medico));
  }

  protected async guardarDatos(): Promise<void> {
    const f = this.ficha();
    const v = this.validacion();
    if (!f || 'error' in v) return;
    await this.guardar('datos', () => this.servicio.actualizar(f.medico.id, f.version, v.datos), 'Datos guardados en la agenda.');
  }

  protected async guardarHorario(): Promise<void> {
    const f = this.ficha();
    if (!f || !this.puedeEditarHorario()) return;
    const activas = [...this.encendidas()].map(c => {
      const [dia, hora] = c.split(' ');
      return { dia, hora };
    });
    await this.guardar('horario', () => this.servicio.guardarHorario(f.medico.id, f.version, activas), 'Horario guardado: la web ya ofrece estas horas.');
  }

  private async guardar(tarea: Tarea, accion: () => Promise<FichaMedicoAgenda>, exito: string): Promise<void> {
    this.ocupado.set(tarea);
    try {
      this.aplicar(await accion());
      this.conflicto.set(false);
      this.toast.success(exito, 'Listo');
    } catch (err) {
      if (esConflicto(err)) this.conflicto.set(true);
      this.toast.error(mensajeDeError(err, 'No se pudo guardar en la agenda.'), 'Error');
    } finally {
      this.ocupado.set(null);
    }
  }

  /**
   * Una ficha nueva del servidor reinicia los borradores de datos y horario: lo
   * que no se estaba guardando se conserva. La ficha web se cuida sola.
   */
  protected aplicar(ficha: FichaMedicoAgenda, avisarListado = true): void {
    const formularioPendiente = this.hayCambiosDatos() ? this.formulario() : null;
    const horarioPendiente = this.hayCambiosHorario() ? this.encendidas() : null;
    const antes = this.ficha();
    this.guardada.set(ficha);
    if (formularioPendiente && JSON.stringify(formularioDe(antes?.medico ?? null)) === JSON.stringify(formularioDe(ficha.medico))) {
      this.formulario.set(formularioPendiente);
    }
    if (horarioPendiente && antes && JSON.stringify([...casillasEncendidas(antes)].sort()) === JSON.stringify([...casillasEncendidas(ficha)].sort())) {
      this.encendidas.set(horarioPendiente);
    }
    if (avisarListado) this.cambio.emit();
  }

  /**
   * Las ausencias se guardan solas: la ficha conserva la lista nueva sin perder
   * lo que se estaba editando en Datos u Horario. El listado no cambia por esto.
   */
  protected ausenciasGuardadas(ausencias: AusenciaAgenda[]): void {
    const f = this.ficha();
    if (f) this.aplicar({ ...f, ausencias }, false);
  }

  /** Trae lo último de la agenda y descarta lo que no se guardó. */
  protected recargar(): void {
    this.guardada.set(null);
    this.conflicto.set(false);
    this.web()?.descartar();
    this.detalle.reload();
  }

}
