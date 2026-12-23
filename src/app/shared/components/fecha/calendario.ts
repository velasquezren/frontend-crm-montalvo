/**
 * La aritmética del selector de fecha, sin Angular ni DOM.
 *
 * Todo trabaja con **fechas civiles** como texto `AAAA-MM-DD` —lo que guarda el
 * backend y lo que ya daba `<input type="date">`— y hace las cuentas en UTC:
 * un día civil no tiene zona, así que ninguna operación de aquí puede correrse
 * un día por la hora del navegador.
 */

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const;
/** La semana empieza en lunes, como en la clínica. */
export const DIAS_SEMANA = [
  { corto: 'L', largo: 'lunes' }, { corto: 'M', largo: 'martes' }, { corto: 'X', largo: 'miércoles' }, { corto: 'J', largo: 'jueves' },
  { corto: 'V', largo: 'viernes' }, { corto: 'S', largo: 'sábado' }, { corto: 'D', largo: 'domingo' },
] as const;

export interface DiaCalendario {
  readonly iso: string;
  readonly dia: number;
  /** `false` = relleno del mes anterior o siguiente. */
  readonly delMes: boolean;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function partes(iso: string): { anio: number; mes: number; dia: number } | null {
  const m = ISO.exec(iso);
  if (!m) return null;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia ? { anio, mes, dia } : null;
}

function aIso(anio: number, mes: number, dia: number): string {
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function deUtc(fecha: Date): string {
  return aIso(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1, fecha.getUTCDate());
}

/** ¿Es una fecha civil que existe? (`2026-02-31` no). */
export function esFecha(iso: string): boolean {
  return partes(iso) !== null;
}

/** `2026-12-23` → `23/12/2026`, como se escribe en Bolivia. Lo que no es fecha, vacío. */
export function aTexto(iso: string): string {
  const p = partes(iso);
  return p ? `${String(p.dia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}/${p.anio}` : '';
}

/**
 * Lo que alguien teclea → fecha civil, o `null` si no es una fecha.
 * Acepta `23/12/2026`, `23-12-2026`, `23.12.2026`, `3/1/2026` y `23122026`.
 * El año va entero: `26` podría ser 1926 (una fecha de nacimiento) o 2026.
 */
export function deTexto(texto: string): string | null {
  const limpio = texto.trim();
  const m = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/.exec(limpio) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(limpio);
  if (!m) return null;
  const iso = aIso(Number(m[3]), Number(m[2]), Number(m[1]));
  return esFecha(iso) ? iso : null;
}

/**
 * Pone las barras mientras se teclea: `231` → `23/1`, `23/122` → `23/12/2`.
 *
 * Se llama en cada pulsación, así que casi siempre recibe un texto que ya tiene
 * barras: solo el ÚLTIMO tramo, el que se está escribiendo, se parte cuando
 * se pasa de dos cifras (día o mes). Los anteriores no se tocan, para poder
 * corregir en medio y para quien pone sus propias barras (`3/1/2026`). Importa
 * en el teléfono: el teclado numérico no tiene «/».
 */
export function enmascarar(tecleado: string): string {
  if (!/^[\d/]+$/.test(tecleado)) return tecleado;
  const tramos = tecleado.split('/');
  while (tramos.length < 3 && tramos[tramos.length - 1].length > 2) {
    const ultimo = tramos[tramos.length - 1];
    tramos.splice(-1, 1, ultimo.slice(0, 2), ultimo.slice(2));
  }
  if (tramos.length === 3) tramos[2] = tramos[2].slice(0, 4);
  return tramos.join('/');
}

export function sumarDias(iso: string, dias: number): string {
  const p = partes(iso);
  return p ? deUtc(new Date(Date.UTC(p.anio, p.mes - 1, p.dia + dias))) : iso;
}

/** Suma meses conservando el día cuando existe: del 31 de enero se va al 28 (o 29) de febrero, no a marzo. */
export function sumarMeses(iso: string, meses: number): string {
  const p = partes(iso);
  if (!p) return iso;
  const primero = new Date(Date.UTC(p.anio, p.mes - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(primero.getUTCFullYear(), primero.getUTCMonth() + 1, 0)).getUTCDate();
  return aIso(primero.getUTCFullYear(), primero.getUTCMonth() + 1, Math.min(p.dia, ultimo));
}

/** Lunes = 0 … domingo = 6. */
export function diaDeSemana(iso: string): number {
  const p = partes(iso);
  return p ? (new Date(Date.UTC(p.anio, p.mes - 1, p.dia)).getUTCDay() + 6) % 7 : 0;
}

export function mesDe(iso: string): { anio: number; mes: number } {
  const p = partes(iso);
  return p ? { anio: p.anio, mes: p.mes } : { anio: 1970, mes: 1 };
}

/**
 * Las seis semanas que muestra el calendario para un mes (`mes` 1–12): siempre
 * seis, para que el panel no cambie de alto al pasar de un mes a otro.
 */
export function rejillaDelMes(anio: number, mes: number): DiaCalendario[][] {
  const primero = aIso(anio, mes, 1);
  const inicio = sumarDias(primero, -diaDeSemana(primero));
  return Array.from({ length: 6 }, (_, semana) =>
    Array.from({ length: 7 }, (_, dia) => {
      const iso = sumarDias(inicio, semana * 7 + dia);
      const p = mesDe(iso);
      return { iso, dia: Number(iso.slice(8)), delMes: p.anio === anio && p.mes === mes };
    }),
  );
}

/** ¿`iso` cae dentro de `[min, max]`? Un límite vacío no limita. */
export function dentroDe(iso: string, min: string, max: string): boolean {
  return (!min || iso >= min) && (!max || iso <= max);
}

/** Lleva `iso` al rango: lo que queda antes va al mínimo, lo que queda después al máximo. */
export function acotar(iso: string, min: string, max: string): string {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

/** «miércoles 23 de diciembre de 2026», para el nombre accesible de cada día. */
export function fechaLarga(iso: string): string {
  const p = partes(iso);
  return p ? `${DIAS_SEMANA[diaDeSemana(iso)].largo} ${p.dia} de ${MESES[p.mes - 1].toLowerCase()} de ${p.anio}` : '';
}

/**
 * La tecla del calendario → a qué día va el foco. `null` = la tecla no es de
 * navegación. Flechas: un día o una semana; Inicio/Fin: lunes o domingo de esa
 * semana; Re Pág/Av Pág: un mes (con Mayús, un año).
 */
export function moverFoco(iso: string, tecla: string, mayus = false): string | null {
  switch (tecla) {
    case 'ArrowLeft': return sumarDias(iso, -1);
    case 'ArrowRight': return sumarDias(iso, 1);
    case 'ArrowUp': return sumarDias(iso, -7);
    case 'ArrowDown': return sumarDias(iso, 7);
    case 'Home': return sumarDias(iso, -diaDeSemana(iso));
    case 'End': return sumarDias(iso, 6 - diaDeSemana(iso));
    case 'PageUp': return sumarMeses(iso, mayus ? -12 : -1);
    case 'PageDown': return sumarMeses(iso, mayus ? 12 : 1);
    default: return null;
  }
}
