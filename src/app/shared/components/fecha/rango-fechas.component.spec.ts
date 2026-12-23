import '@angular/compiler';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fechaCivilClinica } from '../../../core/fechas/zona-clinica';
import { sumarDias } from './calendario';
import { RangoFechasComponent } from './rango-fechas.component';

@Component({
  imports: [RangoFechasComponent],
  template: `<app-rango-fechas [atajos]="true" [(desde)]="desde" [(hasta)]="hasta" (cambio)="cambio($event)" />`,
})
class Anfitrion {
  readonly desde = signal('2026-12-10');
  readonly hasta = signal('2026-12-20');
  readonly cambio = vi.fn();
}

/** Un rango que no se puede cruzar y que avisa una vez por gesto. */
describe('app-rango-fechas', () => {
  let fixture: ComponentFixture<Anfitrion>;
  async function asentar() {
    for (let i = 0; i < 3; i++) { await Promise.resolve(); TestBed.tick(); }
    fixture.detectChanges();
  }
  async function montar() {
    fixture = TestBed.createComponent(Anfitrion);
    await asentar();
  }
  const campos = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input'));
  async function teclear(campo: HTMLInputElement, texto: string) {
    campo.value = texto;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('blur'));
    await asentar();
  }
  afterEach(() => { fixture?.destroy(); TestBed.resetTestingModule(); });

  it('cada extremo limita al otro: el rango al revés se rechaza en el campo y no llega a la vista', async () => {
    await montar();
    await teclear(campos()[1], '05/12/2026');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!.textContent).toContain('No puede ser anterior al 10/12/2026');
    expect(fixture.componentInstance.hasta()).toBe('2026-12-20');
    expect(fixture.componentInstance.cambio).not.toHaveBeenCalled();

    await teclear(campos()[1], '15/12/2026');
    expect(fixture.componentInstance.hasta()).toBe('2026-12-15');
    expect(fixture.componentInstance.cambio).toHaveBeenCalledExactlyOnceWith({ desde: '2026-12-10', hasta: '2026-12-15' });
  });

  it('un atajo cambia los dos extremos y avisa una sola vez; queda marcado mientras coincida', async () => {
    await montar();
    const hoy = fechaCivilClinica(new Date());
    const atajo = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b => b.textContent?.trim() === 'Últimos 7 días')!;
    expect(atajo.getAttribute('aria-pressed')).toBe('false');
    atajo.click();
    await asentar();
    expect(fixture.componentInstance.desde()).toBe(sumarDias(hoy, -6));
    expect(fixture.componentInstance.hasta()).toBe(hoy);
    expect(fixture.componentInstance.cambio).toHaveBeenCalledTimes(1);
    expect(atajo.getAttribute('aria-pressed')).toBe('true');
  });

  it('vaciar un extremo deja el rango abierto por ese lado', async () => {
    await montar();
    await teclear(campos()[1], '');
    expect(fixture.componentInstance.hasta()).toBe('');
    expect(fixture.componentInstance.cambio).toHaveBeenCalledWith({ desde: '2026-12-10', hasta: '' });
  });
});
