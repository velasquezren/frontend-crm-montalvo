import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, output, signal, TemplateRef, viewChild, ViewContainerRef } from '@angular/core';
import { OverlayRef } from '@angular/cdk/overlay';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../../../core/auth/auth.service';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';
import { NuevaCampanaComponent } from '../nueva-campana/nueva-campana.component';

import { BadgeComponent } from '../../../../shared/components/badge/badge.component';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorCargaComponent } from '../../../../shared/components/error-carga/error-carga.component';
import { FilterChipComponent } from '../../../../shared/components/filter-chip/filter-chip.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { InfoHintComponent } from '../../../../shared/components/info-hint/info-hint.component';
import { InputComponent } from '../../../../shared/components/input/input.component';
import { KpiCardComponent } from '../../../../shared/components/kpi-card/kpi-card.component';
import { LoadingSkeletonComponent } from '../../../../shared/components/loading-skeleton/loading-skeleton.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { SelectComponent } from '../../../../shared/components/select/select.component';
import { SwitchComponent } from '../../../../shared/components/switch/switch.component';
import { TableComponent } from '../../../../shared/components/table/table.component';
import {
  CATEGORIA_BADGE,
  CATEGORIA_ICONO,
  CATEGORIA_LABEL,
  CategoriaCliente,
} from '../../../../shared/models/cliente-categoria.model';
import { MonedaPipe } from '../../../../shared/pipes/moneda.pipe';
import { NombreClientePipe } from '../../../../shared/pipes/nombre-cliente.pipe';
import {
  costoMaximoUsd,
  FiltroAudiencia,
  MOTIVOS_EXCLUSION,
  PaginaAudiencia,
  paginaAudienciaVacia,
  PLAZOS_SIN_CAMPANA,
  TARIFA_MARKETING_REFERENCIA_USD,
} from '../../audiencia.model';
import { Campana, MAX_DESTINATARIOS_CAMPANA } from '../../campana.model';
import { CampanasService } from '../../campanas.service';
import { FechaClinicaPipe } from '../../../../core/fechas/fecha-clinica.pipe';
import { AyudaDirective } from '../../../../shared/directives/ayuda.directive';

/** De más a menos valor: el orden en que se eligen. */
const CATEGORIAS: readonly CategoriaCliente[] = ['GOLD', 'SILVER', 'BRONZE', 'PROSPECTO'];

/**
 * La pestaña «Audiencia» de Campañas: a quién vale la pena mandarle una
 * campaña HOY, y desde aquí se lanza.
 *
 * Cruza cuánto vale cada paciente (su categoría por valor) con si conviene
 * escribirle ahora, y dice cuántas son, por qué quedó fuera el resto y cuánto
 * costaría. Todo lo decide el servidor (`GET /campanas/audiencia`); aquí solo
 * se elige, se pinta y se estima el costo. Mirar no envía nada: lanzar abre
 * `<app-nueva-campana>` con esta audiencia, y la página lleva a su ficha.
 */
@Component({
  selector: 'app-campana-audiencia',
  imports: [
    AyudaDirective,
    BadgeComponent,
    ButtonComponent,
    EmptyStateComponent,
    ErrorCargaComponent,
    FilterChipComponent,
    IconComponent,
    InfoHintComponent,
    InputComponent,
    KpiCardComponent,
    LoadingSkeletonComponent,
    MonedaPipe,
    NuevaCampanaComponent,
    NombreClientePipe,
    PaginatorComponent,
    RouterLink,
    SelectComponent,
    SwitchComponent,
    TableComponent, FechaClinicaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campana-audiencia.component.html',
})
export class CampanaAudienciaComponent {
  private readonly campanas = inject(CampanasService);
  private readonly dialog = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);
  private readonly nuevaCampanaTpl = viewChild.required<TemplateRef<unknown>>('nuevaCampanaTpl');
  private cajon?: OverlayRef;

  /** La campaña recién creada: la página la abre en «Campañas». */
  readonly creada = output<Campana>();

  /** Lanzar una campaña es del propietario: el backend lo exige (403). */
  protected readonly puedeLanzar = inject(AuthService).isSuperAdmin;

  protected readonly categoriasDisponibles = CATEGORIAS;
  protected readonly categoriaLabel = CATEGORIA_LABEL;
  protected readonly categoriaBadge = CATEGORIA_BADGE;
  protected readonly categoriaIcono = CATEGORIA_ICONO;
  protected readonly plazos = PLAZOS_SIN_CAMPANA;

  /* ── Filtros ───────────────────────────────────────────────────── */
  /** Por defecto, quien vale la pena: Gold y Silver (igual que el backend). */
  protected readonly categorias = signal<readonly CategoriaCliente[]>(['GOLD', 'SILVER']);
  protected readonly diasSinCampana = signal(30);
  protected readonly soloConversaron = signal(false);
  /** Vuelve a 1 con cada filtro: una página 4 de otra audiencia no significa nada. */
  protected readonly pagina = linkedSignal({
    source: () => [this.categorias(), this.diasSinCampana(), this.soloConversaron()],
    computation: () => 1,
  });
  /** Dólares por plantilla entregada; editable porque Meta cambia la tarifa. */
  protected readonly tarifa = signal(String(TARIFA_MARKETING_REFERENCIA_USD));

  private readonly filtro = computed<FiltroAudiencia>(() => ({
    categorias: this.categorias(),
    diasSinCampana: this.diasSinCampana(),
    soloConversaron: this.soloConversaron(),
    pagina: this.pagina(),
  }));

  protected readonly audiencia = httpResource<PaginaAudiencia>(
    () => this.campanas.audienciaRequest(this.filtro()),
    { defaultValue: paginaAudienciaVacia() },
  );

  /* ── Derivados ─────────────────────────────────────────────────── */
  protected readonly resumen = computed(() => this.audiencia.hasValue() ? this.audiencia.value().resumen : paginaAudienciaVacia().resumen);
  /** Los pasos del embudo que aplican: «nunca escribió» solo si se pidió. */
  protected readonly motivos = computed(() =>
    MOTIVOS_EXCLUSION.filter(m => m.motivo !== 'SIN_CONVERSAR' || this.soloConversaron()),
  );
  protected readonly tarifaUsd = computed(() => Number(this.tarifa().replace(',', '.')));
  protected readonly tarifaInvalida = computed(() => !/^\d+(?:[.,]\d{1,4})?$/.test(this.tarifa().trim()) || this.tarifaUsd() < 0 || this.tarifaUsd() > 1);
  protected readonly costo = computed(() => costoMaximoUsd(this.resumen().elegibles, this.tarifaUsd()));
  /** «12 Gold · 35 Silver»: de las categorías ELEGIDAS, no siempre de las dos primeras. */
  protected readonly elegiblesPorCategoria = computed(() =>
    this.categorias()
      .map(c => `${this.resumen().elegiblesPorCategoria[c]} ${c === 'GOLD' ? 'Gold' : CATEGORIA_LABEL[c]}`)
      .join(' · '),
  );
  protected readonly totalExcluidas = computed(() => this.resumen().enCategorias - this.resumen().elegibles);
  /** Por qué no se puede lanzar todavía, para el `title` del botón; null si se puede. */
  protected readonly motivoSinCampana = computed(() => {
    if (this.audiencia.isLoading()) return 'Esperando la audiencia…';
    if (this.audiencia.error()) return 'No se pudo calcular la audiencia.';
    if (this.resumen().elegibles === 0) return 'Con estos filtros no queda nadie.';
    if (this.resumen().elegibles > MAX_DESTINATARIOS_CAMPANA) return 'Acota la audiencia: cada campaña admite hasta 2000 pacientes.';
    if (this.tarifaInvalida()) return 'Corrige la tarifa de Meta.';
    return null;
  });

  /* ── Acciones ──────────────────────────────────────────────────── */
  protected estaElegida(categoria: CategoriaCliente): boolean {
    return this.categorias().includes(categoria);
  }

  /** Alterna una categoría; la última no se puede quitar: una audiencia sin categorías no es nada. */
  protected alternarCategoria(categoria: CategoriaCliente): void {
    const actuales = this.categorias();
    if (actuales.includes(categoria)) {
      if (actuales.length > 1) this.categorias.set(actuales.filter(c => c !== categoria));
      return;
    }
    this.categorias.set(CATEGORIAS.filter(c => c === categoria || actuales.includes(c)));
  }

  protected cambiarPlazo(valor: string): void {
    this.diasSinCampana.set(Number(valor));
  }

  /** El filtro que se está viendo, tal como viaja con la campaña. */
  protected readonly filtroCampana = computed(() => ({
    categorias: this.categorias(),
    diasSinCampana: this.diasSinCampana(),
    soloConversaron: this.soloConversaron(),
  }));

  protected abrirNuevaCampana(): void {
    if (!this.puedeLanzar() || this.motivoSinCampana()) return;
    this.cajon?.dispose();
    this.cajon = this.dialog.abrirCajon(this.nuevaCampanaTpl(), this.vcr, {
      onClose: () => (this.cajon = undefined),
      confirmarDescarte: true,
    });
  }

  protected cerrarNuevaCampana(): void {
    this.cajon?.dispose();
    this.cajon = undefined;
  }

  /** Creada: la página la abre en «Campañas», donde se sigue cómo sale. */
  protected alCrearCampana(campana: Campana): void {
    this.cerrarNuevaCampana();
    this.creada.emit(campana);
  }
}
