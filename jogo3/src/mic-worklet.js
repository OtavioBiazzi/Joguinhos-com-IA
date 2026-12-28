class Captura extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; this.t = 0; this.vivo = true; this.port.onmessage = () => { this.vivo = false; }; }
  process([input]) {
    const ch = input[0];
    if (ch) {
      if (!this.n) this.t = currentTime;
      this.buf.set(ch, this.n); this.n += ch.length;
      if (this.n >= 1024) { this.port.postMessage({ t: this.t, pcm: this.buf.slice() }); this.n = 0; }
    }
    return this.vivo; // devolver falso é o que deixa o navegador jogar fora
  }
}
registerProcessor('captura', Captura);
