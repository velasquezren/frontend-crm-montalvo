import { LineasWhatsappService } from '../lineas-whatsapp/lineas-whatsapp.service';
import { LineaWhatsapp, silencioParaGuardar } from '../lineas-whatsapp/linea-whatsapp.model';
import { SelectorLineasComponent } from '../lineas-whatsapp/selector-lineas.component';
import { paginaVacia, RespuestaPaginada } from '../../core/api/pagination.model';
import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { mensajeDeError } from '../../core/api/http-error';
import { AuthService } from '../../core/auth/auth.service';
import { generarIniciales } from '../../core/auth/user.model';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { DrawerComponent } from '../../shared/components/drawer/drawer.component';
import { FilterChipComponent } from '../../shared/components/filter-chip/filter-chip.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ErrorCargaComponent } from '../../shared/components/error-carga/error-carga.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { InputComponent } from '../../shared/components/input/input.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ToastService } from '../../core/toast/toast.service';
import { IconName } from '../../shared/components/icon/icon.component';
import { cubreRol, esRolOperativo, RANGO_ROL, ROL_LABEL } from '../../core/auth/roles';
import { RolUsuario } from '../../core/auth/user.model';
import { Agente, CreateAgentePayload } from './agente.model';
import { AgentesService } from './agentes.service';

import { DialogService } from '../../shared/components/dialog/dialog.service';
import { OverlayRef } from '@angular/cdk/overlay';
import { TemplateRef, ViewContainerRef } from '@angular/core';
import { AyudaDirective } from '../../shared/directives/ayuda.directive';

/**
 * Los tres roles, no dos: filtrar sin SUPER_ADMIN dejaba invisible justo al rol
 * que administra el sistema, y era imposible ver cuántos hay.
 */
export type FiltroRolAgentes = 'TODOS' | RolUsuario;

/**
 * Gestión de Agentes y Usuarios — Solo administradores
 * Ref: CRM_MANIFESTO.md §1.2, §3, §2.11 (CDK Overlay Portals)
 */
@Component({
  selector: 'app-agentes-page',
  imports: [
    AyudaDirective,
    ModalComponent,
    LoadingSkeletonComponent,
    KpiCardComponent,
    PageHeaderComponent,
    SelectorLineasComponent,
    AvatarComponent,
    BadgeComponent,
    ButtonComponent,
    FilterChipComponent,
    DrawerComponent,
    EmptyStateComponent,
    ErrorCargaComponent,
    IconComponent,
    InputComponent,
    DatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agentes.page.html',
  styleUrl: './agentes.page.css',
})
export class AgentesPage {
  private readonly lineasService = inject(LineasWhatsappService);
  protected readonly lineas = httpResource<RespuestaPaginada<LineaWhatsapp>>(() => this.lineasService.listarRequest(), { defaultValue: paginaVacia<LineaWhatsapp>() });
  protected readonly formLineas = signal<string[]>([]);
  protected readonly editLineas = signal<string[]>([]);
  protected readonly formSilenciadas = signal<string[]>([]);
  protected readonly editSilenciadas = signal<string[]>([]);
  /* Un rol operativo no puede tener la línea comercial: el backend lo rechaza,
     así que no se ofrece. */
  protected readonly lineasCreacion = computed(() => this.lineas.value().datos.filter(l => !esRolOperativo(this.formRol()) || !l.comercial));
  protected readonly lineasEdicion = computed(() => this.lineas.value().datos.filter(l => !esRolOperativo(this.editRol()) || !l.comercial));
  private readonly agentesService = inject(AgentesService);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly dialogService = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);

  private activeOverlayRef?: OverlayRef;

  /** Usuario autenticado — para no dejar que se bloquee a sí mismo. */
  protected readonly usuarioActual = this.authService.user;

  protected readonly iniciales = generarIniciales;

  /* ── Estado de UI ──────────────────────────────────────────────── */
  protected readonly busqueda = signal('');
  protected readonly filtroRol = signal<FiltroRolAgentes>('TODOS');
  protected readonly modalCrearAbierto = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorMensaje = signal<string | null>(null);

  /* Formulario de creación */
  protected readonly formNombre = signal('');
  protected readonly formEmail = signal('');
  protected readonly formPassword = signal('');
  protected readonly formRol = signal<RolUsuario>('AGENTE');

  /** Etiquetas de rol — vienen de core/auth/roles.ts, no se redefinen aquí. */

  /** Los roles que ofrece cada formulario. Estaban escritos como un `<button>`
   *  por rol —tres en crear, tres en editar— y por eso "Recepción" se quedó
   *  sin estado activo al copiar: era el único que no siguió el patrón. */
  protected readonly rolesCreacion = ['RECEPCION', 'ASISTENTE', 'AGENTE', 'ADMIN'] as const satisfies readonly RolUsuario[];
  protected readonly rolesEdicion = ['RECEPCION', 'ASISTENTE', 'AGENTE', 'ADMIN', 'SUPER_ADMIN'] as const satisfies readonly RolUsuario[];

  protected readonly rolLabel = ROL_LABEL;

  /**
   * Qué hace cada rol, dicho para quien crea la cuenta. `Record` y no una lista
   * suelta: un rol nuevo no compila hasta tener su descripción, que es como
   * ASISTENTE se había quedado fuera de esta pantalla.
   */
  protected readonly rolDescripcion: Readonly<Record<RolUsuario, string>> = {
    RECEPCION: 'Atiende los chats de sus líneas y agenda sus recordatorios. Sin acceso comercial.',
    ASISTENTE: 'Como recepción, y además entrega resultados médicos: necesita la línea de Recepción.',
    AGENTE: 'Ventas: sus leads, clientes y chats de la línea comercial.',
    ADMIN: 'Ve a todo el equipo, las finanzas y el historial clínico.',
    SUPER_ADMIN: 'Además gestiona usuarios, líneas y la planilla de comisiones.',
  };
  /** Para la plantilla: nunca comparar `rol === 'ADMIN'` a mano (deja fuera a SUPER_ADMIN). */
  protected readonly cubreRol = cubreRol;

  /* ── Datos del Servidor ────────────────────────────────────────── */
  protected readonly agentes = httpResource<Agente[]>(
    () => this.agentesService.listarRequest(),
    { defaultValue: [] },
  );

  /* ── Datos Derivados ───────────────────────────────────────────── */
  protected readonly stats = computed(() => {
    const lista: Agente[] = this.agentes.value() ?? [];
    /* Desde la jerarquía, no escrito a mano: con la lista literal, ASISTENTE
       no tenía clave y su contador acababa en NaN. */
    const porRol = Object.fromEntries(Object.keys(RANGO_ROL).map(rol => [rol, 0])) as Record<RolUsuario, number>;
    for (const usuario of lista) porRol[usuario.rol] += 1;

    return {
      total: lista.length,
      activos: lista.filter((usuario: Agente) => usuario.activo).length,
      porRol,
    };
  });

  /**
   * Las pestañas de rol, derivadas de la lista real.
   *
   * Se generan en vez de escribirse a mano porque antes eran tres bloques de
   * HTML casi idénticos y añadir un rol significaba copiar veinte líneas — que
   * es exactamente por lo que SUPER_ADMIN nunca se agregó y los super admins
   * quedaban invisibles al filtrar.
   */
  protected readonly filtrosRol = computed(() => {
    const { total, porRol } = this.stats();

    return [
      { valor: 'TODOS' as const, etiqueta: 'Todos', icono: 'users' as IconName, total },
      { valor: 'SUPER_ADMIN' as const, etiqueta: 'Super administradores', icono: 'shield' as IconName, total: porRol.SUPER_ADMIN },
      { valor: 'ADMIN' as const, etiqueta: 'Administradores', icono: 'shield' as IconName, total: porRol.ADMIN },
      { valor: 'RECEPCION' as const, etiqueta: 'Recepción', icono: 'message-circle' as IconName, total: porRol.RECEPCION },
      { valor: 'ASISTENTE' as const, etiqueta: 'Asistentes', icono: 'file-text' as IconName, total: porRol.ASISTENTE },
      { valor: 'AGENTE' as const, etiqueta: 'Agentes comerciales', icono: 'message-circle' as IconName, total: porRol.AGENTE },
    ];
  });

  protected readonly filtrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const rol = this.filtroRol();
    const lista: Agente[] = this.agentes.value() ?? [];

    let res = lista;
    if (rol !== 'TODOS') {
      res = res.filter((a: Agente) => a.rol === rol);
    }
    if (q) {
      /* También por código: es la clave con la que FileMaker identifica a la
         persona y con la que se enlaza su ficha de vendedora o de médico, así
         que buscar «Pe2455» tiene que encontrarla igual que buscar su nombre. */
      res = res.filter(
        (usuario: Agente) =>
          usuario.nombre.toLowerCase().includes(q) ||
          usuario.email.toLowerCase().includes(q) ||
          (usuario.codigo ?? '').toLowerCase().includes(q),
      );
    }
    return res;
  });

  abrirModal(template?: TemplateRef<unknown>): void {
    this.formLineas.set([]);
    this.formSilenciadas.set([]);
    this.formNombre.set('');
    this.formEmail.set('');
    this.formPassword.set('');
    this.formRol.set('AGENTE');
    this.errorMensaje.set(null);
    this.modalCrearAbierto.set(true);
    if (template) {
      this.activeOverlayRef?.dispose();
      this.activeOverlayRef = this.dialogService.abrirCajon(template, this.vcr, {
        onClose: () => this.cerrarModal(),
        confirmarDescarte: true,
      });
    }
  }

  cerrarModal(): void {
    this.modalCrearAbierto.set(false);
    this.activeOverlayRef?.dispose();
    this.activeOverlayRef = undefined;
  }

  crearAgente(event: Event): void {
    event.preventDefault();
    if (this.lineas.isLoading() || this.lineas.error()) { this.errorMensaje.set('Espera a que se carguen las líneas autorizadas.'); return; }
    if (!this.formNombre().trim() || !this.formEmail().trim() || !this.formPassword().trim()) {
      this.errorMensaje.set('Completa todos los campos requeridos.');
      return;
    }

    if (this.formPassword().length < 8) {
      this.errorMensaje.set('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    this.guardando.set(true);
    this.errorMensaje.set(null);

    const lineaIds = this.formLineas().filter(id => this.lineasCreacion().some(l => l.id === id));
    const payload: CreateAgentePayload = {
      nombre: this.formNombre().trim(),
      email: this.formEmail().trim().toLowerCase(),
      password: this.formPassword(),
      rol: this.formRol(),
      lineaIds,
      ...this.silencioDelFormulario(this.formRol(), this.formSilenciadas(), lineaIds),
    };

    this.agentesService
      .crear(payload)
      .then(res => {
        this.guardando.set(false);
        this.cerrarModal();
        this.toastService.success(`Agente ${res.nombre} registrado correctamente`, 'Cuenta Creada');
        this.agentes.reload();
      })
      .catch((err: unknown) => {
        this.guardando.set(false);
        const mensaje = mensajeDeError(err, 'Ocurrió un error al crear la cuenta del agente.');
        this.errorMensaje.set(mensaje);
        this.toastService.error(mensaje, 'Error al Registrar');
      });
  }

  toggleEstado(agente: Agente): void {
    const nuevoEstado = !agente.activo;
    this.agentesService
      .cambiarActivo(agente.id, nuevoEstado)
      .then(() => {
        this.toastService.info(
          `Cuenta de ${agente.nombre} ${nuevoEstado ? 'activada' : 'desactivada'}`,
          'Estado de Cuenta',
        );
        this.agentes.reload();
      })
      .catch((err: unknown) => {
        this.toastService.error(
          mensajeDeError(err, 'No se pudo actualizar el estado del agente'),
          'Error de Red',
        );
      });
  }

  /* ══════════════════════════════════════════════════════════════════
     Edición de agente
     ══════════════════════════════════════════════════════════════════ */

  protected readonly agenteEditando = signal<Agente | null>(null);
  protected readonly modalEditarAbierto = signal(false);
  protected readonly editNombre = signal('');
  protected readonly editEmail = signal('');
  protected readonly editRol = signal<RolUsuario>('AGENTE');
  protected readonly editPassword = signal('');
  protected readonly editCodigo = signal('');

  /** True si el admin se está editando a sí mismo: no puede degradarse ni desactivarse. */
  protected readonly editandoseASiMismo = computed(
    () => this.agenteEditando()?.id === this.usuarioActual()?.id,
  );

  abrirEdicion(agente: Agente, template?: TemplateRef<unknown>): void {
    this.agenteEditando.set(agente);
    this.editNombre.set(agente.nombre);
    this.editEmail.set(agente.email);
    this.editCodigo.set(agente.codigo ?? '');
    this.editRol.set(agente.rol);
    this.editLineas.set(agente.lineasWhatsapp.map(l => l.lineaId));
    this.editSilenciadas.set(agente.lineasSilenciadas);
    this.editPassword.set('');
    this.errorMensaje.set(null);
    this.modalEditarAbierto.set(true);
    if (template) {
      this.activeOverlayRef?.dispose();
      this.activeOverlayRef = this.dialogService.abrirCajon(template, this.vcr, {
        onClose: () => this.cerrarEdicion(),
        confirmarDescarte: true,
      });
    }
  }

  /**
   * Lo que el formulario manda sobre los avisos.
   *
   * Para un rol global, NADA: el formulario no muestra sus líneas —las ve todas
   * por su rol— ni, por tanto, sus avisos, y mandar `[]` borraría lo que esa
   * persona eligió en su perfil sin que nadie lo viera. Sin el campo, el
   * backend lo conserva. Para el resto, siempre explícito: lo que se guarda es
   * lo que la admin está viendo.
   */
  private silencioDelFormulario(rol: RolUsuario, silenciadas: string[], lineaIds: string[]): { lineasSilenciadas?: string[] } {
    return cubreRol(rol, 'ADMIN') ? {} : { lineasSilenciadas: silencioParaGuardar(silenciadas, lineaIds) };
  }

  cerrarEdicion(): void {
    this.modalEditarAbierto.set(false);
    this.agenteEditando.set(null);
    this.activeOverlayRef?.dispose();
    this.activeOverlayRef = undefined;
  }

  guardarEdicion(event: Event): void {
    event.preventDefault();
    if (this.lineas.isLoading() || this.lineas.error()) { this.errorMensaje.set('Espera a que se carguen las líneas autorizadas.'); return; }
    const agente = this.agenteEditando();
    if (!agente || this.guardando()) return;

    const nombre = this.editNombre().trim();
    const email = this.editEmail().trim().toLowerCase();
    const password = this.editPassword();

    if (!nombre || !email) {
      this.errorMensaje.set('Nombre y correo son requeridos.');
      return;
    }
    if (password && password.length < 8) {
      this.errorMensaje.set('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    this.guardando.set(true);
    this.errorMensaje.set(null);
    const lineaIds = this.editLineas().filter(id => this.lineasEdicion().some(l => l.id === id));

    this.agentesService
      .actualizar(agente.id, {
        nombre,
        email,
        rol: this.editRol(),
        lineaIds,
        ...this.silencioDelFormulario(this.editRol(), this.editSilenciadas(), lineaIds),
        /* Vacío = se limpia el código (el backend lo guarda como NULL). */
        codigo: this.editCodigo().trim(),
        /* La contraseña solo se envía si el admin escribió una nueva. */
        ...(password ? { password } : {}),
      })
      .then(res => {
        this.guardando.set(false);
        this.cerrarEdicion();
        this.toastService.success(`Datos de ${res.nombre} actualizados`, 'Agente Actualizado');
        this.agentes.reload();
      })
      .catch((err: unknown) => {
        this.guardando.set(false);
        const mensaje = mensajeDeError(err, 'No se pudo guardar los cambios del agente.');
        this.errorMensaje.set(mensaje);
        this.toastService.error(mensaje, 'Error al Guardar');
      });
  }

  /* ══════════════════════════════════════════════════════════════════
     Baja de agente (desactivación, nunca borrado)
     ══════════════════════════════════════════════════════════════════ */

  protected readonly agenteABaja = signal<Agente | null>(null);
  protected readonly dandoDeBaja = signal(false);

  /* La confirmación de baja NO es un cajón a propósito: es un `alertdialog`
     destructivo y tiene que interrumpir en el centro, no deslizarse por el
     lateral como un formulario más. */
  confirmarBaja(agente: Agente, template?: TemplateRef<unknown>): void {
    this.agenteABaja.set(agente);
    if (template) {
      this.activeOverlayRef?.dispose();
      this.activeOverlayRef = this.dialogService.openTemplate(template, this.vcr, {
        onClose: () => this.cancelarBaja(),
      });
    }
  }

  cancelarBaja(): void {
    this.agenteABaja.set(null);
    this.activeOverlayRef?.dispose();
    this.activeOverlayRef = undefined;
  }

  ejecutarBaja(): void {
    const agente = this.agenteABaja();
    if (!agente || this.dandoDeBaja()) return;

    this.dandoDeBaja.set(true);
    this.agentesService
      .desactivar(agente.id)
      .then(() => {
        this.dandoDeBaja.set(false);
        this.cancelarBaja();
        this.toastService.info(
          `${agente.nombre} ya no puede iniciar sesión. Su historial se conserva.`,
          'Cuenta Desactivada',
        );
        this.agentes.reload();
      })
      .catch((err: unknown) => {
        this.dandoDeBaja.set(false);
        this.cancelarBaja();
        this.toastService.error(
          mensajeDeError(err, 'No se pudo desactivar la cuenta.'),
          'Error',
        );
      });
  }
}
