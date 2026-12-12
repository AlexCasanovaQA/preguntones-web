// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El tiempo. El cliente no se enteraba de que llovía; cuando sí, ponía unas barras sueltas con el cielo azul. Aquí llueve y
// nieva como en Minecraft: cortinas con sus dibujos, gotas que salpican, cielo gris, menos luz y rayos.
const DIBUJOS = { lluvia: 'textures/environment/rain.png', nieve: 'textures/environment/snow.png' };
const RADIO = 10;
const COLUMNAS = (2 * RADIO + 1) ** 2;
const PULSO = 50;
const FRIO = 0.15;
const SALPICAN = 40;
const CADUCA = 5000;
const DESTELLO = 120;

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => new Clima(window.bot));
}

const azar = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

class Clima {
  constructor(bot) {
    this.bot = bot;
    this.cae = new Map();
    this.suena = 0;
    this.claro = 0;
    this.hecho = '';
    bot._client.on('game_state_change', () => {
      // El cliente apuntaba la fuerza de la lluvia y no que llovía.
      const llueve = bot.rainState > 0.2;
      if (bot.isRaining === llueve) return;
      bot.isRaining = llueve;
      bot.emit('rain');
    });
    bot.on('entitySpawn', (cosa) => { if (cosa.name === 'lightning_bolt') this.rayo(cosa.position.clone()); });
    const reloj = window.setInterval(() => this.pulso(), PULSO);
    const paso = () => {
      if (window.bot !== bot) { window.clearInterval(reloj); this.quitar(); return; }
      this.pintar();
      window.requestAnimationFrame(paso);
    };
    window.requestAnimationFrame(paso);
  }

  // Solo hay tiempo en el mundo normal.
  get fuerza() { return /nether$|end$/.test(this.bot.game?.dimension ?? '') ? 0 : this.bot.rainState || 0; }

  get tormenta() { return Math.min(this.fuerza, this.bot.thunderState || 0); }

  // Lo alto que está el último bloque de esa columna, o null si aún no ha llegado.
  alto(x, z) {
    const mapa = this.motor.reactiveState.world.heightmaps[`${x >> 4},${z >> 4}`];
    const y = mapa?.[16 * (z & 15) + (x & 15)];
    return y === undefined || y === -32768 ? null : y + 1;
  }

  // Qué cae ahí: lluvia, nieve o nada. Arriba en la montaña hace más frío.
  que(x, y, z) {
    const llave = `${x},${z}`;
    const ahora = performance.now();
    const sabido = this.cae.get(llave);
    if (sabido && sabido.hasta > ahora) return sabido.que;
    const { bot } = this;
    const sitio = bot.entity.position.clone();
    const clima = bot.registry.biomes[bot.world.getBiome(sitio.set(x, y, z))];
    let que = null;
    if (clima?.has_precipitation) que = clima.temperature - Math.max(0, y - 80) * 0.00125 < FRIO ? 'nieve' : 'lluvia';
    if (this.cae.size > 4 * COLUMNAS) this.cae.clear();
    this.cae.set(llave, { que, hasta: ahora + CADUCA * (1 + Math.random()) });
    return que;
  }

  preparar(motor) {
    if (this.motor !== motor) {
      this.quitar();
      this.motor = motor;
      const { THREE } = window;
      this.cortinas = Object.entries(DIBUJOS).map(([que, dibujo]) => {
        const tela = window.pgtOficial.textura(dibujo);
        tela.wrapS = tela.wrapT = THREE.RepeatWrapping;
        const forma = new THREE.BufferGeometry();
        for (const [nombre, cuantos] of [['position', 3], ['uv', 2], ['color', 4]]) {
          const trozo = new THREE.BufferAttribute(new Float32Array(COLUMNAS * 4 * cuantos), cuantos);
          trozo.setUsage(THREE.DynamicDrawUsage);
          forma.setAttribute(nombre, trozo);
        }
        forma.setIndex(Array.from({ length: COLUMNAS }, (_, i) => [0, 1, 2, 0, 2, 3].map((v) => v + 4 * i)).flat());
        const cortina = new THREE.Mesh(forma, new THREE.MeshBasicMaterial({
          map: tela, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        }));
        cortina.name = `pgt-${que}`;
        cortina.frustumCulled = false;
        cortina.renderOrder = 4;
        cortina.visible = false;
        motor.sceneOrigin.track(cortina);
        motor.scene.add(cortina);
        return { que, cortina };
      });
    }
    // Las barras del cliente no salen nunca.
    const suyo = motor.modules?.rain?.controller;
    if (suyo && !suyo.pgtClima) {
      suyo.pgtClima = true;
      suyo.createRain = () => {};
      if (suyo.instancedMesh) suyo.instancedMesh.visible = false;
      suyo.instancedMesh = undefined;
    }
    this.luz(motor.chunkMeshManager);
    this.cielo(motor.skyboxRenderer);
  }

  luz(trozos) {
    if (!trozos || trozos.pgtClima) return;
    trozos.pgtClima = this;
    const poner = trozos.setSkyLevel;
    const clima = this;
    trozos.setSkyLevel = function (dia) {
      trozos.pgtDia = dia;
      poner.call(this, clima.claro > performance.now() ? 1 : dia * (1 - 0.2 * clima.fuerza) * (1 - 0.17 * clima.tormenta));
    };
  }

  // Los colores del cielo y de la niebla de Minecraft cuando llueve, con tormenta y al caer un rayo.
  cielo(cielo) {
    if (!cielo || cielo.pgtClima) return;
    cielo.pgtClima = this;
    const clima = this;
    const { getSkyColor, getFogColor } = cielo;
    const gris = (color, cuanto, brillo) => {
      if (!cuanto) return;
      const tono = (color.x * 0.3 + color.y * 0.59 + color.z * 0.11) * brillo;
      const queda = 1 - cuanto * 0.75;
      for (const eje of ['x', 'y', 'z']) color[eje] = color[eje] * queda + tono * (1 - queda);
    };
    cielo.getSkyColor = function (...datos) {
      const color = getSkyColor.apply(this, datos);
      gris(color, clima.fuerza, 0.6);
      gris(color, clima.tormenta, 0.2);
      if (clima.claro > performance.now()) {
        color.x = color.x * 0.55 + 0.36;
        color.y = color.y * 0.55 + 0.36;
        color.z = color.z * 0.55 + 0.45;
      }
      return color;
    };
    cielo.getFogColor = function (...datos) {
      const color = getFogColor.apply(this, datos);
      const truena = 1 - clima.tormenta * 0.5;
      color.x *= (1 - clima.fuerza * 0.5) * truena;
      color.y *= (1 - clima.fuerza * 0.5) * truena;
      color.z *= (1 - clima.fuerza * 0.4) * truena;
      return color;
    };
  }

  pintar() {
    const motor = window.world;
    if (!motor?.sceneOrigin || !motor.scene || !motor.cameraWorldPos || !motor.reactiveState || !window.pgtOficial || !this.bot.entity) return;
    this.preparar(motor);
    this.aclarar(motor);
    const { fuerza } = this;
    const ojo = motor.cameraWorldPos;
    const base = { x: Math.floor(ojo.x), y: Math.floor(ojo.y), z: Math.floor(ojo.z) };
    const tiempo = performance.now() / PULSO;
    const dia = 0.3 + 0.7 * (motor.chunkMeshManager?.pgtDia ?? 1);
    for (const { que, cortina } of this.cortinas) {
      cortina.visible = fuerza > 0;
      if (!cortina.visible) continue;
      const { position, uv, color } = cortina.geometry.attributes;
      let van = 0;
      for (let dz = -RADIO; dz <= RADIO; dz += 1) {
        for (let dx = -RADIO; dx <= RADIO; dx += 1) {
          const x = base.x + dx;
          const z = base.z + dz;
          const suelo = this.alto(x, z);
          if (suelo === null) continue;
          const abajo = Math.max(base.y - RADIO, suelo);
          const arriba = Math.max(base.y + RADIO, suelo);
          if (arriba <= abajo || this.que(x, suelo, z) !== que) continue;
          const hx = x + 0.5 - ojo.x;
          const hz = z + 0.5 - ojo.z;
          const lejos = Math.hypot(hx, hz) || 1;
          const suerte = azar(x, z);
          let corre = 0;
          let lado = 0;
          if (que === 'lluvia') corre = -(((tiempo + suerte * 256) / 32) * (3 + suerte)) % 32;
          else {
            lado = suerte + tiempo * 0.01 * (azar(z, x) - 0.5);
            corre = -((tiempo % 512) / 512) + azar(x + 7, z) + tiempo * 0.001 * (azar(z + 7, x) - 0.5);
          }
          const ancho = [(-hz / lejos) / 2, (hx / lejos) / 2];
          const alfa = fuerza * (0.5 + (1 - Math.min(1, (lejos / RADIO) ** 2)) * (que === 'lluvia' ? 0.5 : 0.3));
          const puntos = [[-1, arriba, 0, abajo], [1, arriba, 1, abajo], [1, abajo, 1, arriba], [-1, abajo, 0, arriba]];
          for (let i = 0; i < 4; i += 1) {
            const [signo, y, u, v] = puntos[i];
            const cual = 4 * van + i;
            position.setXYZ(cual, dx + 0.5 + signo * ancho[0], y - base.y, dz + 0.5 + signo * ancho[1]);
            uv.setXY(cual, u + lado, 1 - (v * 0.25 + corre));
            color.setXYZW(cual, dia, dia, dia, alfa);
          }
          van += 1;
        }
      }
      cortina.geometry.setDrawRange(0, 6 * van);
      position.needsUpdate = uv.needsUpdate = color.needsUpdate = true;
      cortina.position.set(base.x, base.y, base.z);
    }
  }

  // La luz y el cielo solo se vuelven a echar cuando cambia algo.
  aclarar(motor) {
    const ahora = [this.fuerza.toFixed(2), this.tormenta.toFixed(2), this.claro > performance.now(), motor.chunkMeshManager?.pgtDia === undefined].join();
    if (ahora === this.hecho) return;
    this.hecho = ahora;
    motor.chunkMeshManager?.setSkyLevel(motor.chunkMeshManager.pgtDia ?? 1);
    motor.skyboxRenderer?.updateSkyColors();
    // Con lluvia no hay sol, luna ni estrellas.
    const tapado = this.fuerza > 0.5;
    for (const cosa of motor.scene.children) {
      if (cosa.name !== 'sun-moon' && !(cosa.isPoints && !cosa.name)) continue;
      if (tapado || cosa.pgtTapado) cosa.visible = !tapado && !cosa.pgtFuera;
      cosa.pgtTapado = tapado;
    }
  }

  pulso() {
    const { bot, fuerza } = this;
    if (window.bot !== bot || fuerza <= 0 || !this.motor || !bot.entity || !window.pgtParticulas) return;
    const ojo = this.motor.cameraWorldPos;
    let ultima = null;
    for (let i = SALPICAN * fuerza * fuerza; i > 0; i -= 1) {
      const x = Math.floor(ojo.x) + Math.floor(Math.random() * 21) - RADIO;
      const z = Math.floor(ojo.z) + Math.floor(Math.random() * 21) - RADIO;
      const y = this.alto(x, z);
      if (y === null || Math.abs(y - ojo.y) > RADIO || this.que(x, y, z) !== 'lluvia') continue;
      ultima = [x + Math.random(), y, z + Math.random()];
      window.pgtParticulas.soltar('rain', ultima);
    }
    if (!ultima) return;
    this.suena += 1;
    if (Math.floor(Math.random() * 3) >= this.suena) return;
    this.suena = 0;
    const techo = this.alto(Math.floor(ojo.x), Math.floor(ojo.z));
    const arriba = ultima[1] > ojo.y + 1 && techo !== null && techo > Math.floor(ojo.y);
    const sitio = bot.entity.position.clone().set(...ultima);
    if (arriba) bot.emit('soundEffectHeard', 'weather.rain.above', sitio, 0.1, 0.5);
    else bot.emit('soundEffectHeard', 'weather.rain', sitio, 0.2, 1);
  }

  rayo(sitio) {
    const { bot, motor } = this;
    if (!motor) return;
    this.claro = performance.now() + DESTELLO;
    bot.emit('soundEffectHeard', 'entity.lightning_bolt.thunder', bot.entity.position.clone(), 1, 0.8 + Math.random() * 0.2);
    bot.emit('soundEffectHeard', 'entity.lightning_bolt.impact', sitio, 1, 0.5 + Math.random() * 0.2);
    const { THREE } = window;
    const rayo = new THREE.Group();
    const tela = new THREE.MeshBasicMaterial({ color: 0x73737f, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const suma = () => Math.floor(Math.random() * 11) - 5;
    let [x, z] = [0, 0];
    for (let tramo = 0; tramo < 8; tramo += 1) {
      const [ox, oz] = [x + suma(), z + suma()];
      const de = new THREE.Vector3(x, 16 * tramo, z);
      const a = new THREE.Vector3(ox, 16 * (tramo + 1), oz);
      for (const grueso of [0.2, 0.5, 0.9]) {
        const trozo = new THREE.Mesh(new THREE.BoxGeometry(grueso, de.distanceTo(a), grueso), tela);
        trozo.position.copy(de).add(a).multiplyScalar(0.5);
        trozo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(de).normalize());
        trozo.frustumCulled = false;
        rayo.add(trozo);
      }
      [x, z] = [ox, oz];
    }
    motor.sceneOrigin.track(rayo);
    motor.scene.add(rayo);
    rayo.position.set(sitio.x, sitio.y, sitio.z);
    [100, 150, 250].forEach((cuando, i) => window.setTimeout(() => { rayo.visible = i === 1; }, cuando));
    window.setTimeout(() => {
      motor.sceneOrigin.removeAndUntrack(rayo);
      rayo.children.forEach((trozo) => trozo.geometry.dispose());
      tela.dispose();
    }, 300);
  }

  quitar() {
    for (const { cortina } of this.cortinas ?? []) {
      this.motor.sceneOrigin.removeAndUntrack(cortina);
      cortina.geometry.dispose();
      cortina.material.dispose();
    }
    this.cortinas = null;
    this.motor = null;
  }
}
