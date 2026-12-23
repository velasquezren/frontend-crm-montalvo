import '@angular/compiler';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { FechaComponent } from './fecha.component';

@Component({
  imports: [FechaComponent],
  template: `<app-fecha label="Vence el" [min]="min()" [max]="max()" [(value)]="valor" />`,
})
class Anfitrion {
  readonly valor = signal('2026-12-23');
  readonly min = signal('');
  readonly max = signal('');
}

/** El campo de fecha: se escribe o se elige, y siempre entrega `AAAA-MM-DD`. */
describe('app-fecha', () => {
  let fixture: ComponentFixture<Anfitrion>;

  async function asentar() {
    for (let i = 0; i < 3; i++) { await Promise.resolve(); TestBed.tick(); }
    fixture.detectChanges();
  }
  async function montar(valor = '2026-12-23') {
    fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.valor.set(valor);
    await asentar();
  }
  const campo = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input')!;
  const error = () => (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent?.trim();
  const calendario = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const dia = (iso: string) => calendario()!.querySelector<HTMLButtonElement>(`[data-dia="${iso}"]`)!;
  async function teclear(texto: string, confirmar = true) {
    campo().value = texto;
    campo().dispatchEvent(new Event('input', { bubbles: true }));
    if (confirmar) campo().dispatchEvent(new Event('blur'));
    await asentar();
  }
  async function abrir() {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
    await asentar();
  }
  const tecla = async (key: string, shiftKey = false) => {
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
    await asentar();
  };

  afterEach(() => { fixture?.destroy(); TestBed.resetTestingModule(); });

  it('enseña la fecha como se escribe aquí y acepta lo tecleado, poniendo las barras', async () => {
    await montar();
    expect(campo().value).toBe('23/12/2026');
    /* Cifra a cifra, como en el teléfono: pegarla de golpe escondía que las barras fallaban a partir de la quinta. */
    campo().value = '';
    for (const cifra of '0501202') await teclear(campo().value + cifra, false);
    expect(campo().value).toBe('05/01/202');
    expect(fixture.componentInstance.valor()).toBe('2026-12-23');
    /* Completa, vale ya: el botón de guardar se enciende sin tener que salir del campo. */
    await teclear(campo().value + '7', false);
    expect(campo().value).toBe('05/01/2027');
    expect(fixture.componentInstance.valor()).toBe('2027-01-05');
    expect(error()).toBeUndefined();
  });

  it('con algo que no es fecha, el formulario no se envía: guardaría la fecha anterior sin decirlo', async () => {
    await montar();
    await teclear('31/02/2026');
    expect(campo().validity.customError).toBe(true);
    await teclear('28/02/2026');
    expect(campo().validity.customError).toBe(false);
    /* Si la vista cambia de ficha, el texto a medias y su error se van con la anterior. */
    await teclear('99');
    expect(error()).toBeDefined();
    fixture.componentInstance.valor.set('2026-05-01');
    await asentar();
    expect(campo().value).toBe('01/05/2026');
    expect(error()).toBeUndefined();
    expect(campo().validity.customError).toBe(false);
  });

  it('lo que no es una fecha se queda escrito, se explica y no cambia el valor; borrar el campo sí lo vacía', async () => {
    await montar();
    await teclear('31/02/2026');
    expect(error()).toBe('Escribe la fecha como 23/12/2026.');
    expect(campo().value).toBe('31/02/2026');
    expect(campo().getAttribute('aria-invalid')).toBe('true');
    expect(fixture.componentInstance.valor()).toBe('2026-12-23');
    await teclear('');
    expect(fixture.componentInstance.valor()).toBe('');
    expect(error()).toBeUndefined();
  });

  it('con límites, lo tecleado fuera se rechaza diciendo el límite y sus días salen apagados', async () => {
    await montar('2026-12-15');
    fixture.componentInstance.min.set('2026-12-10');
    fixture.componentInstance.max.set('2026-12-20');
    await asentar();
    await teclear('25/12/2026');
    expect(error()).toBe('Tiene que estar entre el 10/12/2026 y el 20/12/2026.');
    expect(fixture.componentInstance.valor()).toBe('2026-12-15');
    await teclear('15/12/2026');
    await abrir();
    expect(dia('2026-12-09').disabled).toBe(true);
    expect(dia('2026-12-10').disabled).toBe(false);
    expect(dia('2026-12-21').disabled).toBe(true);
  });

  it('el calendario abre en la fecha elegida, con ella marcada y el foco encima; elegir otra cierra y la entrega', async () => {
    await montar();
    await abrir();
    expect(calendario()!.getAttribute('aria-label')).toBe('Calendario: Vence el');
    expect(dia('2026-12-23').getAttribute('aria-pressed')).toBe('true');
    expect(dia('2026-12-23').getAttribute('tabindex')).toBe('0');
    expect(document.activeElement).toBe(dia('2026-12-23'));
    expect(dia('2026-12-23').getAttribute('aria-label')).toBe('miércoles 23 de diciembre de 2026');
    /* El cajón que lo contiene mira los `change` para preguntar antes de descartar. */
    const cambios: Event[] = [];
    (fixture.nativeElement as HTMLElement).addEventListener('change', e => cambios.push(e));
    dia('2026-12-30').click();
    await asentar();
    expect(cambios).toHaveLength(1);
    expect(calendario()).toBeNull();
    expect(fixture.componentInstance.valor()).toBe('2026-12-30');
    expect(campo().value).toBe('30/12/2026');
    expect(document.activeElement).toBe(campo());
  });

  it('con el teclado: flechas por días y semanas, Av Pág cambia de mes, Esc cierra sin elegir', async () => {
    await montar();
    await abrir();
    await tecla('ArrowRight');
    expect(document.activeElement).toBe(dia('2026-12-24'));
    await tecla('ArrowDown');
    expect(document.activeElement).toBe(dia('2026-12-31'));
    await tecla('PageDown');
    expect(document.activeElement).toBe(dia('2027-01-31'));
    expect(calendario()!.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Enero de 2027');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await asentar();
    expect(calendario()).toBeNull();
    expect(fixture.componentInstance.valor()).toBe('2026-12-23');
  });

  it('«Borrar» deja el campo sin fecha, y sin fecha el calendario abre en hoy', async () => {
    await montar();
    await abrir();
    Array.from(calendario()!.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Borrar')!.click();
    await asentar();
    expect(fixture.componentInstance.valor()).toBe('');
    expect(campo().value).toBe('');
    await abrir();
    expect(calendario()!.querySelector('[aria-current="date"]')!.getAttribute('tabindex')).toBe('0');
    expect(Array.from(calendario()!.querySelectorAll('button')).some(b => b.textContent?.trim() === 'Borrar')).toBe(false);
  });
});
