// three.js com uma mudança: antes do primeiro desenho de cada cena, prepara os materiais em segundo plano.
// Sem isto, a página congela por vários segundos na primeira visita, principalmente em notebooks com Windows.
// O three.js sem mudanças está em three.original.js.
export * from './three.original.js';
import { WebGLRenderer as Original } from './three.original.js';

export class WebGLRenderer extends Original {
  constructor(opcoes) {
    super(opcoes);
    const desenhar = this.render, prontas = new WeakSet(), preparando = new WeakSet();
    this.render = (cena, camera) => {
      if (prontas.has(cena) || this.getRenderTarget() || !this.extensions.has('KHR_parallel_shader_compile')) return desenhar.call(this, cena, camera);
      if (preparando.has(cena)) return;
      preparando.add(cena);
      const pronta = () => { prontas.add(cena); desenhar.call(this, cena, camera); };
      Promise.race([this.compileAsync(cena, camera), new Promise((ok) => setTimeout(ok, 45000))]).then(pronta, pronta);
    };
  }
}
