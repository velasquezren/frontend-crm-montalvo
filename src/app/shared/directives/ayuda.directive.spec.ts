import '@angular/compiler';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AyudaDirective } from './ayuda.directive';

@Component({
  imports: [AyudaDirective],
  template: `
    <span class="dato" [appAyuda]="texto">Gold</span>
    <button class="boton" appAyuda="Cierra la conversación">Cerrar</button>`,
})
class Anfitrion { texto: string | null = 'Paciente Gold: gastó $3.500 o más'; }

/** La ayuda que sustituye al `title`: también con teclado y en el teléfono. */
describe('appAyuda', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); });

  function montar(texto: string | null = 'Paciente Gold: gastó $3.500 o más') {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.texto = texto;
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, dato: el.querySelector<HTMLElement>('.dato')!, boton: el.querySelector<HTMLElement>('.boton')! };
  }
  const globo = () => document.querySelector<HTMLElement>('[role="tooltip"]');
  const puntero = (el: HTMLElement, tipo: string, pointerType: string) => {
    const evento = new Event(tipo, { bubbles: true }) as Event & { pointerType: string };
    evento.pointerType = pointerType;
    el.dispatchEvent(evento);
  };

  it('con el ratón aparece tras una pausa, describe al elemento y se va al salir', () => {
    const { fixture, dato } = montar();
    puntero(dato, 'pointerenter', 'mouse');
    expect(globo()).toBeNull();
    vi.advanceTimersByTime(400);
    expect(globo()?.textContent).toBe('Paciente Gold: gastó $3.500 o más');
    expect(dato.getAttribute('aria-describedby')).toBe(globo()?.id);
    puntero(dato, 'pointerleave', 'mouse');
    expect(globo()).toBeNull();
    expect(dato.hasAttribute('aria-describedby')).toBe(false);
    fixture.destroy();
  });

  it('en táctil, un toque sobre un dato la muestra y se retira sola', () => {
    const { fixture, dato } = montar();
    puntero(dato, 'pointerdown', 'touch');
    puntero(dato, 'pointerup', 'touch');
    expect(globo()).not.toBeNull();
    vi.advanceTimersByTime(4100);
    expect(globo()).toBeNull();
    fixture.destroy();
  });

  it('en un botón el toque es su acción: la ayuda sale solo al mantener pulsado', () => {
    const { fixture, boton } = montar();
    puntero(boton, 'pointerdown', 'touch');
    puntero(boton, 'pointerup', 'touch');
    expect(globo()).toBeNull();
    puntero(boton, 'pointerdown', 'touch');
    vi.advanceTimersByTime(500);
    expect(globo()?.textContent).toBe('Cierra la conversación');
    fixture.destroy();
  });

  it('sin texto no muestra nada, y al destruirse no deja el globo huérfano', () => {
    const vacio = montar(null);
    puntero(vacio.dato, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(400);
    expect(globo()).toBeNull();
    puntero(vacio.boton, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(400);
    expect(globo()).not.toBeNull();
    vacio.fixture.destroy();
    expect(globo()).toBeNull();
  });
});
