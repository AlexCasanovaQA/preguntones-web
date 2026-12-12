// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js, que escribe delante la constante VISTA con la
// distancia de partida. El juego lo dibuja el equipo de cada persona. Aquí se mira cómo va y se ajusta cuánto mundo se ve:
// más si sobra, menos si se arrastra. Con la distancia elegida a mano en el lanzador, esto no entra.
const NIVELES = [3, 4, 6, 8, 10];
const CADA = 4000;
const AL_ENTRAR = 15000;
const AL_BAJAR = 6000;
const RECUERDO = 'preguntones.vista';
const CADUCA = 24 * 3600 * 1000;

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot.once('login', () => {
      const ritmo = new Ritmo(VISTA.inicio);
      bot.on('respawn', () => ritmo.esperar());
      bot.once('end', () => ritmo.parar());
    });
  });
}

class Ritmo {
  constructor(inicio) {
    const recuerdo = this.leer();
    this.nivel = Math.max(0, NIVELES.indexOf(recuerdo.nivel ?? inicio));
    // Hasta dónde llega este equipo: lo que ya se arrastró no se vuelve a probar hasta el día siguiente.
    this.techo = recuerdo.techo ?? NIVELES.length - 1;
    this.mal = 0;
    this.bien = 0;
    this.parado = false;
    this.poner();
    this.esperar();
    this.mirar();
  }

  leer() {
    try {
      const guardado = JSON.parse(localStorage.getItem(RECUERDO) || '{}');
      return guardado.cuando > Date.now() - CADUCA ? guardado : {};
    } catch (e) { return {}; }
  }

  guardar() {
    try {
      localStorage.setItem(RECUERDO, JSON.stringify({ nivel: NIVELES[this.nivel], techo: this.techo, cuando: Date.now() }));
    } catch (e) { /* sin memoria se empieza de nuevo cada vez */ }
  }

  poner() {
    window.options.renderDistance = NIVELES[this.nivel];
  }

  // Al entrar y al cambiar de mundo se está cargando: eso no dice cómo va el equipo.
  esperar(cuanto = AL_ENTRAR) {
    this.desde = performance.now() + cuanto;
    this.tiempos = [];
  }

  parar() { this.parado = true; }

  mirar() {
    let antes = performance.now();
    const cuadro = (ahora) => {
      if (this.parado) return;
      const tarda = ahora - antes;
      antes = ahora;
      // Más de un segundo es que la pestaña estaba tapada, no un tirón.
      if (document.hidden || tarda > 1000) this.esperar();
      else if (ahora > this.desde) this.apuntar(tarda, ahora);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }

  apuntar(tarda, ahora) {
    if (!this.tiempos.length) this.empieza = ahora;
    this.tiempos.push(tarda);
    if (ahora - this.empieza < CADA) return;
    const orden = this.tiempos.sort((uno, otro) => uno - otro);
    const normal = orden[Math.floor(orden.length / 2)];
    const peores = orden[Math.floor(orden.length * 0.95)];
    this.tiempos = [];
    this.juzgar(normal, peores);
  }

  // Los tiempos son milisegundos por fotograma: 17 son 60 por segundo y 25 son 40.
  juzgar(normal, peores) {
    this.mal = normal > 25 || peores > 45 ? this.mal + 1 : 0;
    this.bien = normal < 18 && peores < 24 ? this.bien + 1 : 0;
    if (this.mal >= 2 && this.nivel > 0) {
      this.techo = this.nivel - 1;
      // Por debajo de 20 por segundo se baja de dos en dos: quien lo sufre no espera.
      this.cambiar(normal > 50 && this.nivel > 1 ? -2 : -1);
    } else if (this.bien >= 4 && this.nivel < this.techo) {
      this.cambiar(1);
    }
  }

  cambiar(paso) {
    this.nivel += paso;
    this.mal = 0;
    this.bien = 0;
    this.poner();
    this.guardar();
    this.esperar(paso < 0 ? AL_BAJAR : AL_ENTRAR);
  }
}
