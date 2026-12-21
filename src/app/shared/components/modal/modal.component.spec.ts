import '@angular/compiler';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalComponent } from './modal.component';

@Component({
  imports: [ModalComponent],
  template: `
    <app-modal titulo="Marcar venta como perdida" subtitulo="Ana · Consulta" icono="x-circle" [critico]="true" ancho="sm" (cerrar)="cerrado()">
      <p class="cuerpo">Motivo</p>
      @if (conPie) { <div pie><button class="accion">Guardar</button></div> }
    </app-modal>`,
})
class Anfitrion {
  conPie = true;
  cerrado = vi.fn();
}

/** Un solo marco para todas las ventanas emergentes: título con nombre accesible, «x», cuerpo y pie. */
describe('<app-modal>', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar(conPie = true) {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.conPie = conPie;
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('es un diálogo con nombre: el título lo etiqueta y el subtítulo lo acompaña', () => {
    const { el } = montar();
    const dialogo = el.querySelector('[role="dialog"]')!;
    const titulo = el.querySelector('h2')!;
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(dialogo.getAttribute('aria-labelledby')).toBe(titulo.id);
    expect(titulo.textContent).toContain('Marcar venta como perdida');
    expect(el.textContent).toContain('Ana · Consulta');
    expect(dialogo.className).toContain('max-w-sm');
  });

  it('la «x» avisa para cerrar; cuerpo y pie se proyectan cada uno en su sitio', () => {
    const { fixture, el } = montar();
    const cerrar = el.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')!;
    /* La última del documento: el primer foco es del contenido, no de cerrar. */
    const botones = [...el.querySelectorAll('button')];
    expect(botones[botones.length - 1]).toBe(cerrar);
    cerrar.click();
    expect(fixture.componentInstance.cerrado).toHaveBeenCalledOnce();
    expect(el.querySelector('footer .accion')).not.toBeNull();
    expect(el.querySelector('footer .cuerpo')).toBeNull();
    expect(el.querySelector('.cuerpo')).not.toBeNull();
  });

  it('sin botones, el pie queda vacío y no ocupa', () => {
    const { el } = montar(false);
    /* Solo puede quedar el comentario ancla de un @if: para `:empty` no cuenta. */
    const pie = el.querySelector('footer')!;
    expect(pie.children).toHaveLength(0);
    expect(pie.textContent).toBe('');
  });
});
