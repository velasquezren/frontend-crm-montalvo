import '@angular/compiler';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Pestana, PestanasComponent } from './pestanas.component';

type Tab = 'datos' | 'horario' | 'web';

@Component({
  imports: [PestanasComponent],
  template: `<app-pestanas etiqueta="Partes de la ficha" prefijo="ficha-" [pestanas]="tabs" [activa]="activa()"
    (elegir)="activa.set($event)" (asomar)="asomada($event)" />`,
})
class Anfitrion {
  readonly tabs: readonly Pestana<Tab>[] = [
    { id: 'datos', label: 'Datos', icon: 'user' },
    { id: 'horario', label: 'Horario', icon: 'calendar', pendiente: true },
    { id: 'web', label: 'Web' },
  ];
  readonly activa = signal<Tab>('datos');
  readonly asomada = vi.fn();
}

/** La barra de pestañas: una sola implementación del patrón de teclado y de ARIA. */
describe('app-pestanas', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar() {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const barra = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-pestanas')!;
    const tabs = () => Array.from(barra.querySelectorAll<HTMLButtonElement>('button[role="tab"]'));
    return { fixture, barra, tabs };
  }

  it('es la barra: tablist con nombre, una sola pestaña en el orden del tabulador y los ids enlazados al panel', () => {
    const { barra, tabs } = montar();
    expect(barra.getAttribute('role')).toBe('tablist');
    expect(barra.getAttribute('aria-label')).toBe('Partes de la ficha');
    expect(tabs().map(t => t.id)).toEqual(['ficha-tab-datos', 'ficha-tab-horario', 'ficha-tab-web']);
    expect(tabs().map(t => t.getAttribute('aria-controls'))).toEqual(['ficha-panel-datos', 'ficha-panel-horario', 'ficha-panel-web']);
    expect(tabs().map(t => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    expect(tabs().map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs()[1].textContent).toContain('(sin guardar)');
  });

  it('al elegir avisa a la página, que decide; la barra refleja lo que ella diga', () => {
    const { fixture, tabs } = montar();
    tabs()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.activa()).toBe('web');
    expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
    expect(tabs()[2].classList.contains('crm-segmento-opcion-activo')).toBe(true);
    expect(tabs()[0].getAttribute('tabindex')).toBe('-1');
  });

  it('las flechas recorren la barra y vuelven al principio; el foco y el puntero avisan para precargar', () => {
    const { fixture, tabs } = montar();
    tabs()[0].focus();
    tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.activa()).toBe('horario');
    tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.activa()).toBe('web');
    tabs()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.activa()).toBe('datos');
    tabs()[1].dispatchEvent(new Event('mouseenter'));
    expect(fixture.componentInstance.asomada).toHaveBeenCalledWith('horario');
  });
});
