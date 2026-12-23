import '@angular/compiler';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '../../../core/toast/toast.service';
import { CopiarComponent } from './copiar.component';

@Component({
  imports: [CopiarComponent],
  template: `<div (click)="filaAbierta()"><app-copiar [texto]="texto" que="código PAC" /></div>`,
})
class Anfitrion {
  texto: string | null = 'PAC-PRUEBA';
  readonly filaAbierta = vi.fn();
}

/** Copiar confirma en el sitio; solo avisa aparte cuando NO pudo. */
describe('app-copiar', () => {
  const toast = { success: vi.fn(), error: vi.fn() };
  const escribir = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escribir } });
    TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: toast }] });
  });
  afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); TestBed.resetTestingModule(); });

  function montar(texto: string | null = 'PAC-PRUEBA') {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.texto = texto;
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const pulsar = async () => {
      el.querySelector('button')!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    return { fixture, el, boton: () => el.querySelector('button')!, pulsar };
  }

  it('copia el dato, lo confirma en el botón y no abre la fila que lo contiene', async () => {
    escribir.mockResolvedValue(undefined);
    const v = montar();
    expect(v.boton().getAttribute('aria-label')).toBe('Copiar código PAC');
    await v.pulsar();
    expect(escribir).toHaveBeenCalledWith('PAC-PRUEBA');
    expect(v.boton().getAttribute('aria-label')).toBe('Copiado');
    expect(v.el.querySelector('[role="status"]')!.textContent).toBe('Copiado: código PAC');
    expect(v.fixture.componentInstance.filaAbierta).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1700);
    v.fixture.detectChanges();
    expect(v.boton().getAttribute('aria-label')).toBe('Copiar código PAC');
  });

  it('si el navegador no deja copiar, lo dice y no finge que copió', async () => {
    escribir.mockRejectedValue(new Error('denegado'));
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false });
    const v = montar();
    await v.pulsar();
    expect(toast.error).toHaveBeenCalledWith('No se pudo copiar código PAC; selecciónalo y cópialo a mano.');
    expect(v.boton().getAttribute('aria-label')).toBe('Copiar código PAC');
  });

  it('sin dato no copia nada', async () => {
    const v = montar(null);
    await v.pulsar();
    expect(escribir).not.toHaveBeenCalled();
  });
});
