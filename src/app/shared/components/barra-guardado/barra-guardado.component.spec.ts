import '@angular/compiler';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BarraGuardadoComponent } from './barra-guardado.component';

@Component({
  imports: [BarraGuardadoComponent],
  template: `
    <app-barra-guardado accion="Guardar horario" [cambios]="cambios()" [error]="error()" [guardando]="guardando()"
      (guardar)="guardar()" (deshacer)="deshacer()">Apagar una casilla no anula citas.</app-barra-guardado>`,
})
class Anfitrion {
  readonly cambios = signal(false);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly guardar = vi.fn();
  readonly deshacer = vi.fn();
}

/** El pie de guardado siempre está: lo que cambia es si se puede pulsar. */
describe('app-barra-guardado', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar() {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture, anfitrion: fixture.componentInstance,
      guardar: () => el.querySelector<HTMLButtonElement>('.barra-guardar button')!,
      deshacer: () => el.querySelector<HTMLButtonElement>('.barra-deshacer button'),
      estado: () => el.querySelector('[role="status"]')!.textContent.trim(),
    };
  }

  it('sin cambios el botón ya está a la vista, apagado, y dice que no hay nada pendiente', () => {
    const v = montar();
    expect(v.guardar().textContent).toContain('Guardar horario');
    expect(v.guardar().disabled).toBe(true);
    expect(v.deshacer()).toBeNull();
    expect(v.estado()).toBe('Sin cambios por guardar.');
  });

  it('con cambios se enciende, ofrece deshacer y muestra el texto de la vista', () => {
    const v = montar();
    v.anfitrion.cambios.set(true);
    v.fixture.detectChanges();
    expect(v.guardar().disabled).toBe(false);
    expect(v.estado()).toBe('Apagar una casilla no anula citas.');
    v.guardar().click();
    v.deshacer()!.click();
    expect(v.anfitrion.guardar).toHaveBeenCalledTimes(1);
    expect(v.anfitrion.deshacer).toHaveBeenCalledTimes(1);
  });

  it('un error de validación se lee en lugar del texto y no deja guardar, pero sí deshacer', () => {
    const v = montar();
    v.anfitrion.cambios.set(true);
    v.anfitrion.error.set('El precio no puede ser negativo.');
    v.fixture.detectChanges();
    expect(v.estado()).toBe('El precio no puede ser negativo.');
    expect(v.guardar().disabled).toBe(true);
    expect(v.deshacer()!.disabled).toBe(false);
  });

  it('mientras guarda no se puede deshacer ni volver a guardar', () => {
    const v = montar();
    v.anfitrion.cambios.set(true);
    v.anfitrion.guardando.set(true);
    v.fixture.detectChanges();
    expect(v.guardar().disabled).toBe(true);
    expect(v.deshacer()!.disabled).toBe(true);
  });
});
