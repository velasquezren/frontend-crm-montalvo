import { describe, expect, it } from 'vitest';

import { acotar, aTexto, dentroDe, deTexto, diaDeSemana, enmascarar, esFecha, fechaLarga, moverFoco, rejillaDelMes, sumarDias, sumarMeses } from './calendario';

/** La aritmética del selector de fecha: días civiles, sin zona que los corra. */
describe('calendario', () => {
  it('lee y escribe la fecha como se escribe aquí, y rechaza las que no existen', () => {
    expect(aTexto('2026-12-23')).toBe('23/12/2026');
    expect(aTexto('')).toBe('');
    expect(aTexto('2026-02-31')).toBe('');
    expect(deTexto('23/12/2026')).toBe('2026-12-23');
    expect(deTexto(' 3-1-2026 ')).toBe('2026-01-03');
    expect(deTexto('23.12.2026')).toBe('2026-12-23');
    expect(deTexto('23122026')).toBe('2026-12-23');
    expect(deTexto('31/02/2026')).toBeNull();
    expect(deTexto('23/12/26')).toBeNull();
    expect(deTexto('mañana')).toBeNull();
    expect(esFecha('2024-02-29')).toBe(true);
    expect(esFecha('2026-02-29')).toBe(false);
  });

  it('pone las barras al teclear cifras seguidas y deja en paz a quien pone las suyas', () => {
    expect(enmascarar('2')).toBe('2');
    expect(enmascarar('2312')).toBe('23/12');
    expect(enmascarar('23122')).toBe('23/12/2');
    expect(enmascarar('231220261')).toBe('23/12/2026');
    expect(enmascarar('3/1/2026')).toBe('3/1/2026');
  });

  it('pulsación a pulsación, como en un teclado numérico sin «/», también al borrar y corregir', () => {
    const teclear = (inicio: string, cifras: string) => [...cifras].reduce((texto, c) => enmascarar(texto + c), inicio);
    expect(teclear('', '23122026')).toBe('23/12/2026');
    expect(deTexto(teclear('', '05011987'))).toBe('1987-01-05');
    /* Borró hasta «23/1» y siguió escribiendo. */
    expect(teclear('23/1', '12026')).toBe('23/11/2026');
    expect(teclear('23/12/', '2027')).toBe('23/12/2027');
    /* Corregir un tramo anterior no empuja los siguientes. */
    expect(enmascarar('3/12/2026')).toBe('3/12/2026');
  });

  it('suma días y meses sobre el calendario: cruza año y no se sale del mes', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2024-01-31', 1)).toBe('2024-02-29');
    expect(sumarMeses('2026-12-15', 1)).toBe('2027-01-15');
    expect(sumarMeses('2026-03-31', -12)).toBe('2025-03-31');
  });

  it('la semana empieza en lunes y la rejilla siempre tiene seis semanas', () => {
    expect(diaDeSemana('2026-12-21')).toBe(0);
    expect(diaDeSemana('2026-12-27')).toBe(6);
    const diciembre = rejillaDelMes(2026, 12);
    expect(diciembre).toHaveLength(6);
    expect(diciembre.every(semana => semana.length === 7)).toBe(true);
    expect(diciembre[0][0]).toEqual({ iso: '2026-11-30', dia: 30, delMes: false });
    expect(diciembre[0][1]).toEqual({ iso: '2026-12-01', dia: 1, delMes: true });
    expect(diciembre[4][3]).toEqual({ iso: '2026-12-31', dia: 31, delMes: true });
    expect(diciembre[5][6].iso).toBe('2027-01-10');
    /* Febrero de 2027 empieza en lunes: la primera fila ya es del mes. */
    expect(rejillaDelMes(2027, 2)[0][0]).toEqual({ iso: '2027-02-01', dia: 1, delMes: true });
  });

  it('los límites vacíos no limitan', () => {
    expect(dentroDe('2026-12-23', '', '')).toBe(true);
    expect(dentroDe('2026-12-23', '2026-12-24', '')).toBe(false);
    expect(dentroDe('2026-12-23', '', '2026-12-23')).toBe(true);
    expect(acotar('2026-12-01', '2026-12-10', '2026-12-20')).toBe('2026-12-10');
    expect(acotar('2026-12-25', '2026-12-10', '2026-12-20')).toBe('2026-12-20');
    expect(acotar('2026-12-15', '', '')).toBe('2026-12-15');
  });

  it('el teclado recorre días, semanas, meses y años', () => {
    expect(moverFoco('2026-12-23', 'ArrowLeft')).toBe('2026-12-22');
    expect(moverFoco('2026-12-23', 'ArrowDown')).toBe('2026-12-30');
    expect(moverFoco('2026-12-23', 'Home')).toBe('2026-12-21');
    expect(moverFoco('2026-12-23', 'End')).toBe('2026-12-27');
    expect(moverFoco('2026-12-31', 'PageDown')).toBe('2027-01-31');
    expect(moverFoco('2026-12-23', 'PageUp', true)).toBe('2025-12-23');
    expect(moverFoco('2026-12-23', 'a')).toBeNull();
    expect(fechaLarga('2026-12-23')).toBe('miércoles 23 de diciembre de 2026');
  });
});
