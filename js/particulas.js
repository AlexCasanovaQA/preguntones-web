// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente no pinta partículas: ni el aura de una pieza mejorada, ni el humo de una antorcha, ni un golpe crítico, ni los
// corazones. Aquí están, con las cuentas que hace Minecraft con cada una. Los dibujos se piden la primera vez que hacen falta.
const DIBUJOS = 'textures/particle/';
const TOPE = 4000;
const CERCA = 32;
const PULSO = 50;
const ATRASO = 250;

const azar = Math.random;
const entero = (n) => Math.floor(azar() * n);
const normal = () => Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
const vida = (n) => n / (azar() * 0.8 + 0.2);
const desde = (nombre, de, a) => Array.from({ length: Math.abs(a - de) + 1 }, (_, i) => `${nombre}_${de + Math.sign(a - de) * i}`);
const partes = (color) => [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];

const NUBE = desde('generic', 7, 0);
const BRILLO = desde('glitter', 7, 0);
const EFECTO = desde('effect', 7, 0);
const HECHIZO = desde('spell', 7, 0);
const HUMO_GRANDE = desde('big_smoke', 0, 11);
const CHISPA = desde('spark', 7, 0);

// Cada tipo: los dibujos y cómo nace. Lo que no se diga es lo de una partícula corriente.
const crece = (p, edad) => Math.min(1, (edad / p.vida) * 32);
const mengua = (p, edad) => 1 - (edad / p.vida) ** 2 * 0.5;
const tono = (p, n) => { p.color = [n, n, n]; };
const empuje = (p, parte, v) => { p.v = p.v.map((x, i) => x * parte + v[i]); };

const humo = (escala, gris) => (p, v) => {
  Object.assign(p, { gravedad: -0.1, freno: 0.96, vida: Math.floor(vida(8) * escala), tam: p.tam * 0.75 * escala, crece, sube: true });
  empuje(p, 0.1, v);
  tono(p, gris === undefined ? azar() * 0.3 : gris);
};
const llama = (p, v) => {
  Object.assign(p, { freno: 0.96, vida: Math.floor(vida(8)) + 4, crece: mengua, brilla: true });
  empuje(p, 0.01, v);
};
const polvo = (p, v, datos) => {
  const escala = datos?.scale ?? 1;
  Object.assign(p, { freno: 0.96, vida: Math.max(1, Math.floor(vida(8) * escala)), tam: p.tam * 0.75 * escala, crece, sube: true });
  empuje(p, 0.1, v);
  const luz = azar() * 0.4 + 0.6;
  const matiz = (color) => partes(color ?? 0xff0000).map((x) => (azar() * 0.2 + 0.8) * x * luz);
  p.color = matiz(datos?.color ?? datos?.fromColor);
  if (datos?.toColor !== undefined) p.hacia = matiz(datos.toColor);
};
const critico = (p, v) => {
  Object.assign(p, { gravedad: 0.5, freno: 0.7, vida: Math.max(1, Math.floor(6 / (azar() * 0.8 + 0.6))), tam: p.tam * 0.75, crece });
  empuje(p, 0.1, v.map((x) => x * 0.4));
  tono(p, azar() * 0.3 + 0.6);
};
const corazon = (p) => {
  Object.assign(p, { freno: 0.86, vida: 16, tam: p.tam * 1.5, crece });
  p.v = p.v.map((x) => x * 0.01);
  p.v[1] += 0.1;
};
const suspendida = (p) => {
  Object.assign(p, { freno: 0.99, vida: Math.floor(vida(20)), tam: p.tam * (azar() * 0.6 + 0.5) });
  p.v = p.v.map((x) => x * 0.02);
};
const pocion = (p, v, datos) => {
  Object.assign(p, { gravedad: -0.1, freno: 0.96, vida: Math.floor(vida(8)), tam: p.tam * 0.75, sube: true });
  p.v[1] *= 0.2;
  if (!v[0] && !v[2]) { p.v[0] *= 0.1; p.v[2] *= 0.1; }
  const color = typeof datos === 'number' ? datos : datos?.color;
  if (color !== undefined) p.color = partes(color);
};
const portal = (p, v) => {
  const luz = azar() * 0.6 + 0.4;
  Object.assign(p, { vida: entero(10) + 40, tam: 0.1 * (azar() * 0.2 + 0.5), color: [luz * 0.9, luz * 0.3, luz], brilla: true });
  const [x, y, z] = p.p;
  p.sitio = (parte) => {
    const f = 1 - (-parte + parte * parte * 2);
    return [x + v[0] * f, y + v[1] * f + (1 - parte), z + v[2] * f];
  };
  p.crece = (_, edad) => 1 - (1 - edad / p.vida) ** 2;
};
const letra = (p, v) => {
  const luz = azar() * 0.6 + 0.4;
  Object.assign(p, { vida: entero(10) + 30, tam: 0.1 * (azar() * 0.5 + 0.2), color: [luz * 0.9, luz * 0.9, luz], brilla: true });
  const [x, y, z] = p.p;
  p.sitio = (parte) => [x + v[0] * (1 - parte), y + v[1] * (1 - parte) - parte ** 4 * 1.2, z + v[2] * (1 - parte)];
};
const destello = (freno, gravedad, fin) => (p, v) => {
  Object.assign(p, { freno, gravedad, vida: 48 + entero(12), tam: p.tam * 0.75, v: [...v], brilla: true, apaga: true });
  if (fin) p.hacia = partes(fin);
};
const nube = (p, v) => {
  Object.assign(p, { freno: 0.96, vida: Math.max(1, Math.floor((8 / (azar() * 0.8 + 0.3)) * 2.5)), tam: p.tam * 1.875, crece });
  empuje(p, 0.1, v);
  tono(p, 1 - azar() * 0.3);
};
const bocanada = (p, v) => {
  Object.assign(p, { freno: 0.9, gravedad: -0.1, vida: Math.floor(vida(16)) + 2, tam: 0.1 * (azar() * azar() * 6 + 1) });
  p.v = v.map((x) => x + (azar() * 2 - 1) * 0.05);
  tono(p, azar() * 0.3 + 0.7);
};
const explosion = (p, v) => {
  Object.assign(p, { vida: 6 + entero(4), tam: 2 * (1 - v[0] * 0.5), v: [0, 0, 0], brilla: true });
  tono(p, azar() * 0.6 + 0.4);
};
const hoguera = (dura) => (p, v) => {
  Object.assign(p, { freno: 1, gravedad: 3e-6, vida: dura + entero(50), tam: p.tam * 3, humoLento: true, alfa: 0.9 });
  p.v = [v[0] + azar() / 5000, v[1] + azar() / 500, v[2] + azar() / 5000];
};
const gota = (color, gravedad, dura) => (p) => {
  Object.assign(p, { gravedad, vida: Math.floor(dura / (azar() * 0.8 + 0.2)), v: [0, 0, 0], color, choca: true });
};
const salpica = (p, v) => {
  Object.assign(p, { gravedad: 0.04, vida: Math.floor(vida(8)), choca: true });
  p.v = [p.v[0] * 0.3 + v[0], azar() * 0.2 + 0.1, p.v[2] * 0.3 + v[2]];
};
const hoja = (p) => {
  Object.assign(p, { freno: 1, gravedad: 0.0075 * 0.25, vida: 300, tam: azar() < 0.5 ? 0.05 : 0.075, v: [0, 0, 0], choca: true, vaiven: azar() * 6.28 });
};
const miga = (p, v) => {
  Object.assign(p, { gravedad: 1, tam: p.tam / 2, choca: true, trozo: [entero(4) / 4, entero(4) / 4, 0.25] });
  empuje(p, 0.1, v);
};

const TIPOS = {
  dust: [NUBE, polvo], dust_color_transition: [NUBE, polvo], dust_pillar: [NUBE, miga],
  smoke: [NUBE, humo(1)], large_smoke: [NUBE, humo(2.5)], white_smoke: [NUBE, humo(1, 0.73)], dust_plume: [NUBE, humo(1, 0.6)],
  ash: [['generic_0'], humo(1, 0.5)], white_ash: [['generic_0'], humo(1, 0.75)], falling_dust: [NUBE, humo(1, 0.6)], squid_ink: [NUBE, nube],
  flame: [['flame'], llama], small_flame: [['flame'], (p, v) => { llama(p, v); p.tam *= 0.5; }],
  soul_fire_flame: [['soul_fire_flame'], llama], copper_fire_flame: [['copper_fire_flame'], llama], soul: [desde('soul', 0, 10), llama],
  lava: [['lava'], (p) => {
    Object.assign(p, { gravedad: 0.75, freno: 0.999, vida: Math.floor(vida(16)), tam: p.tam * (azar() * 2 + 0.2), brilla: true, choca: true, humea: true });
    p.v = [p.v[0] * 0.8, azar() * 0.4 + 0.05, p.v[2] * 0.8];
    p.crece = (_, edad) => 1 - (edad / p.vida) ** 2;
  }],
  happy_villager: [['glint'], suspendida], composter: [['glint'], suspendida], dolphin: [['generic_0'], suspendida], egg_crack: [['glint'], suspendida],
  mycelium: [['generic_0'], (p) => { suspendida(p); tono(p, azar() * 0.1 + 0.2); }],
  angry_villager: [['angry'], corazon], heart: [['heart'], corazon],
  note: [['note'], (p, v) => {
    Object.assign(p, { freno: 0.66, vida: 6, tam: p.tam * 1.5, crece, v: [0, 0.2, 0] });
    p.color = [0, 1 / 3, 2 / 3].map((i) => Math.max(0, Math.sin((v[0] + i) * Math.PI * 2) * 0.65 + 0.35));
  }],
  crit: [['critical_hit'], critico],
  enchanted_hit: [['enchanted_hit'], (p, v) => { critico(p, v); p.color = [p.color[0] * 0.3, p.color[1] * 0.8, p.color[2]]; }],
  damage_indicator: [['damage'], (p, v) => { critico(p, [v[0], v[1] + 1, v[2]]); p.vida = 20; }],
  portal: [NUBE, portal, 'uno'], reverse_portal: [NUBE, portal, 'uno'], nautilus: [['nautilus'], letra],
  enchant: [Array.from('abcdefghijklmnopqrstuvwxyz', (x) => `sga_${x}`), letra, 'uno'],
  vault_connection: [Array.from('abcdefghijklmnopqrstuvwxyz', (x) => `sga_${x}`), letra, 'uno'],
  end_rod: [BRILLO, destello(0.91, 0.0125, 0xf2dec9)], firework: [CHISPA, destello(0.91, 0.1)],
  totem_of_undying: [BRILLO, (p, v) => {
    destello(0.6, 1.25)(p, v);
    p.vida = 60 + entero(12);
    p.color = entero(4) ? [0.1 + azar() * 0.2, 0.4 + azar() * 0.3, azar() * 0.2] : [0.6 + azar() * 0.2, 0.6 + azar() * 0.3, azar() * 0.2];
  }],
  cloud: [NUBE, nube], sneeze: [NUBE, (p, v) => { nube(p, v); p.color = [0.6, 0.78, 0.31]; }], spit: [NUBE, nube], snowflake: [NUBE, nube],
  poof: [NUBE, bocanada], explosion: [desde('explosion', 0, 15), explosion],
  sonic_boom: [desde('sonic_boom', 0, 15), explosion], gust: [desde('gust', 0, 11), explosion],
  small_gust: [desde('small_gust', 0, 6), (p, v) => { explosion(p, v); p.tam = 0.4; }],
  sweep_attack: [desde('sweep', 0, 7), (p, v) => { explosion(p, v); Object.assign(p, { vida: 4, tam: 1 - v[0] * 0.5 }); }],
  flash: [['flash'], (p, v) => { explosion(p, v); Object.assign(p, { vida: 4, tam: 3, apaga: true }); }],
  effect: [EFECTO, pocion], instant_effect: [HECHIZO, pocion], entity_effect: [EFECTO, pocion],
  witch: [HECHIZO, (p, v) => { pocion(p, v); const luz = azar() * 0.5 + 0.35; p.color = [luz, 0, luz]; }],
  infested: [['infested'], pocion], trial_omen: [['trial_omen'], pocion], raid_omen: [['raid_omen'], pocion],
  dragon_breath: [desde('generic', 7, 5), (p, v) => {
    Object.assign(p, { freno: 0.96, vida: Math.floor(vida(20)), tam: p.tam * 0.75, crece, v: [...v] });
    p.color = [0.72 + azar() * 0.16, 0, 0.82 + azar() * 0.15];
  }],
  campfire_cosy_smoke: [HUMO_GRANDE, hoguera(80), 'uno'], campfire_signal_smoke: [HUMO_GRANDE, hoguera(280), 'uno'],
  cherry_leaves: [desde('cherry', 0, 11), hoja, 'uno'], pale_oak_leaves: [desde('pale_oak', 0, 11), hoja, 'uno'],
  tinted_leaves: [desde('leaf', 0, 11), (p, v, datos) => { hoja(p); p.color = partes(datos?.color ?? datos ?? 0x77ab2f); }, 'uno'],
  splash: [desde('splash', 0, 3), salpica, 'uno'], rain: [desde('splash', 0, 3), salpica, 'uno'], fishing: [desde('splash', 0, 3), salpica, 'uno'],
  bubble: [['bubble'], (p, v) => { Object.assign(p, { freno: 0.85, gravedad: -0.05, vida: Math.floor(vida(8)) }); empuje(p, 0.2, v); }],
  bubble_column_up: [['bubble'], (p, v) => { Object.assign(p, { freno: 0.85, gravedad: -0.125, vida: Math.floor(vida(40)) }); empuje(p, 0.2, v); }],
  bubble_pop: [desde('bubble_pop', 0, 4), (p, v) => { Object.assign(p, { vida: 4, v: [...v] }); }],
  falling_water: [['drip_fall'], gota([0.2, 0.3, 1], 0.06, 64)], falling_lava: [['drip_fall'], gota([1, 0.29, 0.08], 0.06, 64)],
  dripping_water: [['drip_hang'], gota([0.2, 0.3, 1], 0, 40)], dripping_lava: [['drip_hang'], gota([1, 0.29, 0.08], 0, 40)],
  falling_honey: [['drip_fall'], gota([0.58, 0.39, 0.08], 0.01, 64)], dripping_honey: [['drip_hang'], gota([0.62, 0.51, 0.04], 0, 100)],
  falling_nectar: [['drip_fall'], gota([0.92, 0.78, 0.08], 0.007, 16)], falling_spore_blossom: [['drip_fall'], gota([0.32, 0.5, 0.22], 0.005, 64)],
  falling_obsidian_tear: [['drip_fall'], gota([0.51, 0.03, 0.89], 0.01, 64)], dripping_obsidian_tear: [['drip_hang'], gota([0.51, 0.03, 0.89], 0, 100)],
  electric_spark: [['glow'], (p, v) => { destello(0.96, 0)(p, v); p.vida = 2 + entero(4); }], glow: [['glow'], suspendida],
  wax_on: [['glow'], (p, v) => { suspendida(p, v); p.color = [0.91, 0.55, 0.08]; }], wax_off: [['glow'], suspendida], scrape: [['glow'], (p) => { suspendida(p); p.color = [0.29, 0.58, 0.49]; }],
  ominous_spawning: [['ominous_spawning'], portal], trial_spawner_detection: [desde('trial_spawner_detection', 0, 4), llama],
  item: [null, miga], item_slime: [null, miga], item_snowball: [null, miga], item_cobweb: [null, miga], block: [null, miga], block_crumble: [null, miga],
};
const COMO = { item_slime: 'slime_ball', item_snowball: 'snowball', item_cobweb: 'cobweb' };

export default function () {
  let motor = null;
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    motor?.quitar();
    motor = new Motor(bot);
    window.pgtParticulas = motor;
    escuchar(bot, motor);
    bot.once('end', () => motor.quitar());
  });
}

class Motor {
  constructor(bot) {
    this.bot = bot;
    this.vivas = [];
    this.antes = 0;
    this.lamina = new Lamina();
    this.reloj = window.setInterval(() => this.montar(), ATRASO);
  }

  // El cliente rehace su mundo al cambiar de dimensión: se engancha otra vez cuando falta.
  montar() {
    const mundo = window.world;
    if (!mundo?.scene || !mundo.sceneOrigin || this.mundo === mundo && this.nube.parent === mundo.scene) return;
    this.mundo = mundo;
    this.nube ??= this.hacer();
    mundo.scene.add(this.nube);
  }

  hacer() {
    const { THREE } = window;
    const forma = new THREE.BufferGeometry();
    this.puntos = new Float32Array(TOPE * 3);
    this.colores = new Float32Array(TOPE * 4);
    this.trozos = new Float32Array(TOPE * 4);
    forma.setAttribute('position', new THREE.BufferAttribute(this.puntos, 3).setUsage(THREE.DynamicDrawUsage));
    forma.setAttribute('tinte', new THREE.BufferAttribute(this.colores, 4).setUsage(THREE.DynamicDrawUsage));
    forma.setAttribute('trozo', new THREE.BufferAttribute(this.trozos, 4).setUsage(THREE.DynamicDrawUsage));
    const tela = new THREE.ShaderMaterial({
      uniforms: { lamina: { value: this.lamina.tela }, alto: { value: 1 } },
      vertexShader: `attribute vec4 tinte; attribute vec4 trozo; uniform float alto; varying vec4 vTinte; varying vec3 vTrozo;
        void main() {
          vTinte = tinte; vTrozo = trozo.xyz;
          vec4 sitio = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * sitio;
          gl_PointSize = min(512.0, trozo.w * alto * projectionMatrix[1][1] / max(0.05, -sitio.z));
        }`,
      fragmentShader: `uniform sampler2D lamina; varying vec4 vTinte; varying vec3 vTrozo;
        void main() {
          vec4 color = texture2D(lamina, vTrozo.xy + gl_PointCoord * vTrozo.z * vec2(0.5, 1.0)) * vTinte;
          if (color.a < 0.1) discard;
          gl_FragColor = color;
        }`,
      transparent: true,
      depthWrite: false,
    });
    const nube = new THREE.Points(forma, tela);
    nube.name = 'pgt-particulas';
    nube.frustumCulled = false;
    nube.renderOrder = 5;
    nube.onBeforeRender = (pintor) => { tela.uniforms.alto.value = pintor.domElement.height; };
    // Se mueve y se coloca antes de pintar cada fotograma.
    const paso = () => {
      if (this.fuera) return;
      window.requestAnimationFrame(paso);
      this.pintar();
    };
    window.requestAnimationFrame(paso);
    return nube;
  }

  quitar() {
    this.fuera = true;
    window.clearInterval(this.reloj);
    this.nube?.removeFromParent();
  }

  // Lo mismo que pide el servidor: cuántas, cuánto se esparcen y con qué fuerza salen.
  echar(tipo, [x, y, z], cuantas, [ax, ay, az], fuerza, datos) {
    if (!cuantas) {
      this.soltar(tipo, [x, y, z], [ax * fuerza, ay * fuerza, az * fuerza], datos);
      return;
    }
    for (let i = 0; i < Math.min(cuantas, 2000); i += 1) {
      this.soltar(tipo, [x + normal() * ax, y + normal() * ay, z + normal() * az], [normal() * fuerza, normal() * fuerza, normal() * fuerza], datos);
    }
  }

  soltar(tipo, p, v = [0, 0, 0], datos = null) {
    const nombre = tipo.replace('minecraft:', '');
    if (nombre === 'explosion_emitter') { this.reventar(p); return null; }
    const [dibujos, nacer, uno] = TIPOS[nombre] ?? [NUBE, humo(1, 0.8)];
    if (this.vivas.length >= TOPE) this.vivas.shift();
    const largo = (azar() + azar() + 1) * 0.15;
    const giro = v.map((x) => x + (azar() * 2 - 1) * 0.4);
    const mide = Math.hypot(...giro) || 1;
    const nueva = {
      p: [...p], de: [...p], v: giro.map((x, i) => (x / mide) * largo * 0.4 + (i === 1 ? 0.1 : 0)), color: [1, 1, 1], alfa: 1, edad: 0,
      vida: Math.floor(4 / (azar() * 0.9 + 0.1)), gravedad: 0, freno: 0.98, tam: 0.1 * (azar() * 0.5 + 0.5) * 2, trozo: [0, 0, 1],
    };
    nacer(nueva, v, datos);
    const migas = dibujos === null && this.migas(nombre, datos);
    if (dibujos === null && !migas) return null;
    nueva.dibujos = migas ? [migas] : uno ? [dibujos[entero(dibujos.length)]] : dibujos;
    if (!migas) for (const cual of dibujos) this.lamina.pedir(cual);
    nueva.luz = nueva.brilla ? 1 : this.luz(p);
    this.vivas.push(nueva);
    return nueva;
  }

  // Trocitos del bloque o del objeto del que salen.
  migas(nombre, datos) {
    const { registry } = this.bot;
    if (nombre.startsWith('block')) {
      const bloque = registry.blocksByStateId[typeof datos === 'number' ? datos : datos?.blockState];
      return bloque && this.lamina.miga(bloque.name, this.bot);
    }
    const objeto = COMO[nombre] ?? registry.items[datos?.itemId ?? datos?.item?.itemId]?.name ?? datos?.name;
    return objeto && this.lamina.miga(objeto, this.bot);
  }

  reventar(p) {
    let quedan = 8;
    const turno = () => {
      for (let i = 0; i < 6; i += 1) this.soltar('explosion', p.map((x) => x + (azar() - azar()) * 4), [(8 - quedan) / 8, 0, 0]);
      quedan -= 1;
      if (quedan) setTimeout(turno, PULSO);
    };
    turno();
  }

  luz([x, y, z]) {
    try {
      const sitio = this.bot.entity.position.clone().set(Math.floor(x), Math.floor(y), Math.floor(z));
      const hora = ((this.bot.time?.timeOfDay ?? 6000) / 24000) * Math.PI * 2;
      const dia = /overworld|survival/.test(this.bot.game.dimension) ? Math.min(1, Math.max(0.25, Math.sin(hora) * 2 + 0.6)) : 0.3;
      const nivel = Math.max(this.bot.world.getBlockLight(sitio), this.bot.world.getSkyLight(sitio) * dia) / 15;
      return 0.12 + (0.88 * nivel) / (4 - 3 * nivel);
    } catch {
      return 1;
    }
  }

  solido(x, y, z) {
    const sitio = this.bot.entity.position.clone().set(Math.floor(x), Math.floor(y), Math.floor(z));
    const estado = this.bot.world.getBlockStateId(sitio);
    return Boolean(estado) && this.bot.registry.blocksByStateId[estado]?.boundingBox === 'block';
  }

  pulso() {
    for (const a of this.vivas) {
      a.edad += 1;
      [a.de[0], a.de[1], a.de[2]] = a.p;
      if (a.sitio) { a.p = a.sitio(a.edad / a.vida); continue; }
      a.v[1] -= 0.04 * a.gravedad;
      if (a.humoLento) {
        a.v[0] += (azar() - 0.5) / 2500;
        a.v[2] += (azar() - 0.5) / 2500;
        if (a.edad >= a.vida - 60) a.alfa = Math.max(0, a.alfa - 0.015);
      }
      if (a.vaiven !== undefined) {
        a.v[0] = Math.sin(a.vaiven + a.edad / 20) * 0.03;
        a.v[2] = Math.cos(a.vaiven + a.edad / 27) * 0.03;
      }
      const siguiente = a.p.map((x, i) => x + a.v[i]);
      if (a.choca && a.v[1] < 0 && this.solido(...siguiente)) {
        siguiente[1] = Math.max(siguiente[1], Math.floor(siguiente[1]) + 1);
        if (this.solido(...siguiente)) [siguiente[0], siguiente[1], siguiente[2]] = a.p;
        a.v = [a.v[0] * 0.7, 0, a.v[2] * 0.7];
        if (a.vaiven !== undefined) a.edad = a.vida;
      }
      a.p = siguiente;
      for (let i = 0; i < 3; i += 1) a.v[i] *= a.freno;
      if (a.humea && azar() > a.edad / a.vida) this.soltar('smoke', a.p, a.v);
    }
    this.vivas = this.vivas.filter((a) => a.edad < a.vida && a.alfa > 0);
    this.alPulso?.();
  }

  pintar() {
    const { nube, mundo } = this;
    if (!nube || !mundo?.sceneOrigin) return;
    const ahora = performance.now();
    // Con la pestaña tapada no se acumula nada: al volver, sigue desde ahí.
    if (ahora - this.antes > 1000) this.antes = ahora - PULSO;
    while (ahora - this.antes >= PULSO) {
      this.antes += PULSO;
      try { this.pulso(); } catch { this.vivas = []; }
    }
    const parte = (ahora - this.antes) / PULSO;
    const { x: ox, y: oy, z: oz } = mundo.sceneOrigin;
    let n = 0;
    for (const a of this.vivas) {
      const edad = a.edad + parte;
      const cual = a.dibujos.length > 1 ? Math.min(a.dibujos.length - 1, Math.floor((a.edad / a.vida) * a.dibujos.length)) : 0;
      const casilla = typeof a.dibujos[cual] === 'number' ? a.dibujos[cual] : this.lamina.pedir(a.dibujos[cual]);
      if (casilla < 0) continue;
      this.puntos[n * 3] = a.de[0] + (a.p[0] - a.de[0]) * parte - ox;
      this.puntos[n * 3 + 1] = a.de[1] + (a.p[1] - a.de[1]) * parte - oy;
      this.puntos[n * 3 + 2] = a.de[2] + (a.p[2] - a.de[2]) * parte - oz;
      const fin = a.hacia ? Math.min(1, edad / a.vida) : 0;
      for (let i = 0; i < 3; i += 1) this.colores[n * 4 + i] = (a.hacia ? a.color[i] + (a.hacia[i] - a.color[i]) * fin : a.color[i]) * a.luz;
      this.colores[n * 4 + 3] = a.apaga && a.edad > a.vida / 2 ? a.alfa * (1 - (edad - a.vida / 2) / a.vida) : a.alfa;
      const [u, v, lado] = this.lamina.sitio(casilla);
      this.trozos[n * 4] = u + a.trozo[0] * lado * 0.5;
      this.trozos[n * 4 + 1] = v + a.trozo[1] * lado;
      this.trozos[n * 4 + 2] = lado * a.trozo[2];
      this.trozos[n * 4 + 3] = a.tam * Math.max(0, a.crece ? a.crece(a, edad) : 1);
      n += 1;
    }
    this.lamina.subir();
    nube.geometry.setDrawRange(0, n);
    nube.visible = n > 0;
    if (!n) return;
    for (const [nombre, por] of [['position', 3], ['tinte', 4], ['trozo', 4]]) {
      const lista = nube.geometry.attributes[nombre];
      lista.clearUpdateRanges();
      lista.addUpdateRange(0, n * por);
      lista.needsUpdate = true;
    }
  }
}

// Todos los dibujos en una sola imagen, en casillas de 32. Cada uno entra cuando hace falta.
const ANCHO = 1024;
const ALTO = 512;
const CASILLA = 32;
class Lamina {
  constructor() {
    const { THREE } = window;
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = ANCHO;
    this.lienzo.height = ALTO;
    this.mano = this.lienzo.getContext('2d');
    this.mano.imageSmoothingEnabled = false;
    this.tela = new THREE.CanvasTexture(this.lienzo);
    Object.assign(this.tela, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, flipY: false, generateMipmaps: false });
    this.casillas = new Map();
    this.cuantas = 0;
  }

  nueva() {
    this.cuantas = (this.cuantas + 1) % ((ANCHO / CASILLA) * (ALTO / CASILLA));
    return this.cuantas;
  }

  sitio(casilla) {
    const porFila = ANCHO / CASILLA;
    return [((casilla % porFila) * CASILLA) / ANCHO, (Math.floor(casilla / porFila) * CASILLA) / ALTO, CASILLA / ALTO];
  }

  poner(imagen, casilla) {
    const porFila = ANCHO / CASILLA;
    const [x, y] = [(casilla % porFila) * CASILLA, Math.floor(casilla / porFila) * CASILLA];
    this.mano.clearRect(x, y, CASILLA, CASILLA);
    this.mano.drawImage(imagen, 0, 0, imagen.width, Math.min(imagen.height, imagen.width), x, y, CASILLA, CASILLA);
    this.sucia = true;
  }

  // -1 mientras no ha llegado.
  pedir(nombre) {
    const hay = this.casillas.get(nombre);
    if (hay !== undefined) return hay;
    this.casillas.set(nombre, -1);
    window.pgtOficial.imagen(`${DIBUJOS}${nombre}.png`).then((imagen) => {
      if (!imagen) return;
      const casilla = this.nueva();
      this.poner(imagen, casilla);
      this.casillas.set(nombre, casilla);
    });
    return -1;
  }

  miga(nombre, bot) {
    const clave = `miga:${nombre}`;
    if (!this.casillas.has(clave)) {
      const imagen = window.pgtVentana?.plano(nombre, bot);
      if (!imagen) return undefined;
      const casilla = this.nueva();
      this.poner(imagen, casilla);
      this.casillas.set(clave, casilla);
    }
    return this.casillas.get(clave);
  }

  subir() {
    if (!this.sucia) return;
    this.sucia = false;
    this.tela.needsUpdate = true;
  }
}

// Lo que manda el servidor y lo que Minecraft saca por su cuenta de lo que pasa alrededor.
const CRECE = 2005;
const POCION = new Set([2002, 2007]);
function escuchar(bot, motor) {
  const cliente = bot._client;
  const lejos = (x, y, z) => bot.entity.position.distanceTo({ x, y, z });
  const cerca = (x, y, z, cuanto = CERCA) => Boolean(bot.entity?.position) && lejos(x, y, z) <= cuanto;
  cliente.on('world_particles', (d) => {
    if (!cerca(d.x, d.y, d.z, d.longDistance || d.alwaysShow ? 512 : CERCA)) return;
    motor.echar(d.particle.type, [d.x, d.y, d.z], d.amount, [d.offsetX, d.offsetY, d.offsetZ], d.velocityOffset, d.particle.data);
  });
  cliente.on('explosion', (d) => {
    const { x, y, z } = d.center ?? d;
    if (cerca(x, y, z, 64)) motor.soltar(d.explosionParticle?.type ?? 'explosion_emitter', [x, y, z], [1, 0, 0]);
  });
  cliente.on('world_event', ({ effectId, location: { x, y, z }, data }) => {
    if (cerca(x, y, z, 48)) suceso(motor, effectId, [x, y, z], data);
  });
  cliente.on('animation', ({ entityId, animation }) => {
    const quien = bot.entities[entityId];
    if (quien && (animation === 4 || animation === 5)) envolver(motor, quien, animation === 4 ? 'crit' : 'enchanted_hit', 3);
  });
  cliente.on('entity_status', ({ entityId, entityStatus }) => {
    const quien = bot.entities[entityId];
    if (quien && cerca(quien.position.x, quien.position.y, quien.position.z, 64)) estado(motor, quien, entityStatus);
  });
  motor.alPulso = () => {
    if (!bot.entity?.position) return;
    ambiente(bot, motor);
    criaturas(bot, motor);
  };
}

const enElCuerpo = (quien, ancho = 1) => [
  quien.position.x + (azar() * 2 - 1) * (quien.width ?? 0.6) * ancho,
  quien.position.y + azar() * (quien.height ?? 1.8),
  quien.position.z + (azar() * 2 - 1) * (quien.width ?? 0.6) * ancho,
];
const varias = (motor, quien, tipo, cuantas, fuerza, sube = 0) => {
  for (let i = 0; i < cuantas; i += 1) {
    const [x, y, z] = enElCuerpo(quien);
    motor.soltar(tipo, [x, y + sube, z], [normal() * fuerza, normal() * fuerza, normal() * fuerza]);
  }
};

function envolver(motor, quien, tipo, pulsos) {
  let quedan = pulsos;
  const turno = () => {
    for (let i = 0; i < 16; i += 1) {
      const [a, b, c] = [azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1];
      if (a * a + b * b + c * c > 1) continue;
      const { x, y, z } = quien.position;
      const ancho = quien.width ?? 0.6;
      motor.soltar(tipo, [x + (a * ancho) / 4, y + (quien.height ?? 1.8) * (0.5 + b / 4), z + (c * ancho) / 4], [a, b + 0.2, c]);
    }
    quedan -= 1;
    if (quedan) setTimeout(turno, PULSO);
  };
  turno();
}

function estado(motor, quien, cual) {
  const { x, y, z } = quien.position;
  if (cual === 60) varias(motor, quien, 'poof', 20, 0.02);
  else if (cual === 35) envolver(motor, quien, 'totem_of_undying', 30);
  else if (cual === 7 || cual === 18) varias(motor, quien, 'heart', 7, 0.02, 0.5);
  else if (cual === 6) varias(motor, quien, 'smoke', 7, 0.02, 0.5);
  else if (/villager/.test(quien.name) && cual >= 12 && cual <= 14) varias(motor, quien, ['heart', 'angry_villager', 'happy_villager'][cual - 12], 5, 0.02, 1);
  else if (cual === 46) for (let i = 0; i < 64; i += 1) motor.soltar('portal', enElCuerpo(quien), [(azar() - 0.5) * 0.2, (azar() - 0.5) * 0.2, (azar() - 0.5) * 0.2]);
  else if (cual === 3 && /^(snowball|egg|.*_egg)$/.test(quien.name)) for (let i = 0; i < 8; i += 1) motor.soltar('item', [x, y, z], [0, 0, 0], { name: quien.name });
}

function suceso(motor, cual, [x, y, z], datos) {
  const dentro = () => [x + azar(), y + azar(), z + azar()];
  if (POCION.has(cual)) {
    for (let i = 0; i < 8; i += 1) motor.soltar('item', [x + 0.5, y, z + 0.5], [normal() * 0.15, azar() * 0.2, normal() * 0.15], { name: 'splash_potion' });
    for (let i = 0; i < 100; i += 1) {
      const fuerza = azar() * 4;
      const giro = azar() * Math.PI * 2;
      const va = [Math.cos(giro) * fuerza, 0.01 + azar() * 0.5, Math.sin(giro) * fuerza];
      const una = motor.soltar(cual === 2002 ? 'effect' : 'instant_effect', [x + 0.5 + va[0] * 0.1, y + 0.3, z + 0.5 + va[2] * 0.1], va, datos);
      if (una) una.v = [va[0] * 0.1, va[1] * 0.1, va[2] * 0.1];
    }
  } else if (cual === CRECE || cual === 1505) {
    for (let i = 0; i < Math.max(15, datos); i += 1) motor.soltar('happy_villager', dentro());
  } else if (cual === 2000 || cual === 2010) {
    const [a, b, c] = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]][datos] ?? [0, 1, 0];
    for (let i = 0; i < 10; i += 1) {
      const fuerza = azar() * 0.2 + 0.01;
      motor.soltar(cual === 2000 ? 'smoke' : 'white_smoke', [x + 0.5 + a * 0.6, y + 0.5 + b * 0.6, z + 0.5 + c * 0.6], [a * fuerza + normal() * 0.01, b * fuerza + normal() * 0.01, c * fuerza + normal() * 0.01]);
    }
  } else if (cual === 2003) {
    for (let i = 0; i < 8; i += 1) motor.soltar('item', [x + 0.5, y, z + 0.5], [normal() * 0.15, azar() * 0.2, normal() * 0.15], { name: 'ender_eye' });
    for (let giro = 0; giro < Math.PI * 2; giro += Math.PI / 20) motor.soltar('portal', [x + 0.5 + Math.cos(giro) * 5, y - 0.4, z + 0.5 + Math.sin(giro) * 5], [Math.cos(giro) * -5, 0, Math.sin(giro) * -5]);
  } else if (cual === 2004) {
    for (let i = 0; i < 20; i += 1) for (const tipo of ['smoke', 'flame']) motor.soltar(tipo, [x + 0.5 + (azar() - 0.5) * 2, y + 0.5 + (azar() - 0.5) * 2, z + 0.5 + (azar() - 0.5) * 2]);
  } else if (cual === 2006) {
    for (let i = 0; i < 200; i += 1) {
      const giro = azar() * Math.PI * 2;
      const fuerza = azar() * 0.4;
      motor.soltar('dragon_breath', [x, y + 0.3, z], [Math.cos(giro) * fuerza, 0.01 + azar() * 0.1, Math.sin(giro) * fuerza]);
    }
  } else if (cual === 2008) motor.soltar('explosion', [x + 0.5, y + 0.5, z + 0.5]);
  else if (cual === 2009) for (let i = 0; i < 8; i += 1) motor.soltar('cloud', [x + azar(), y + 1.2, z + azar()]);
  else if (cual === 1500) for (let i = 0; i < 10; i += 1) motor.soltar('composter', [x + 0.13 + azar() * 0.73, y + 0.5 + azar() * 0.5, z + 0.13 + azar() * 0.73]);
  else if (cual >= 3003 && cual <= 3005) for (let i = 0; i < 15; i += 1) motor.soltar(['wax_on', 'wax_off', 'scrape'][cual - 3003], dentro());
}

// Lo que echan los bloques sin que nadie lo mande: se miran los mismos sitios al azar que mira Minecraft en cada pulso.
// En un aparato flojo, la mitad.
const MIRADAS = navigator.hardwareConcurrency > 4 ? 667 : 333;
const LADO = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
const llamas = (tipo) => (motor, x, y, z, props) => {
  const [a, c] = LADO[props.facing] ?? [0, 0];
  const sitio = props.facing ? [x + 0.5 - a * 0.27, y + 0.92, z + 0.5 - c * 0.27] : [x + 0.5, y + 0.7, z + 0.5];
  motor.soltar('smoke', sitio);
  motor.soltar(tipo, sitio);
};
const horno = (motor, x, y, z, props) => {
  if (!props.lit) return;
  const [a, c] = LADO[props.facing] ?? [0, 1];
  const aun = azar() * 0.6 - 0.3;
  const sitio = [x + 0.5 + (a ? a * 0.52 : aun), y + (azar() * 6) / 16, z + 0.5 + (c ? c * 0.52 : aun)];
  motor.soltar('smoke', sitio);
  motor.soltar('flame', sitio);
};
const PABILOS = [[[8, 8]], [[6, 8], [10, 7]], [[6, 8], [10, 9], [9, 6]], [[6, 6], [10, 6], [5, 10], [9, 10]]];
const BLOQUES = {
  torch: llamas('flame'), wall_torch: llamas('flame'), soul_torch: llamas('soul_fire_flame'), soul_wall_torch: llamas('soul_fire_flame'),
  redstone_torch: (motor, x, y, z, { lit }) => { if (lit) motor.soltar('dust', [x + 0.5 + (azar() - 0.5) * 0.2, y + 0.7 + (azar() - 0.5) * 0.2, z + 0.5 + (azar() - 0.5) * 0.2], [0, 0, 0], { color: 0xff0000, scale: 1 }); },
  furnace: horno, blast_furnace: horno, smoker: horno,
  nether_portal: (motor, x, y, z) => { for (let i = 0; i < 4; i += 1) motor.soltar('portal', [x + azar(), y + azar(), z + azar()], [(azar() - 0.5) * 2, (azar() - 0.5) * 0.5, (azar() - 0.5) * 2]); },
  end_portal: (motor, x, y, z) => motor.soltar('smoke', [x + azar(), y + 0.8, z + azar()]),
  ender_chest: (motor, x, y, z) => { for (let i = 0; i < 3; i += 1) motor.soltar('portal', [x + 0.5 + (azar() - 0.5) * 0.5, y + azar(), z + 0.5 + (azar() - 0.5) * 0.5], [(azar() - 0.5), (azar() - 0.5) * 0.125, (azar() - 0.5)]); },
  end_rod: (motor, x, y, z) => { if (!entero(5)) motor.soltar('end_rod', [x + 0.55 - azar() * 0.1, y + 0.55 - azar() * 0.1, z + 0.55 - azar() * 0.1], [normal() * 0.005, normal() * 0.005, normal() * 0.005]); },
  brewing_stand: (motor, x, y, z) => motor.soltar('smoke', [x + 0.4 + azar() * 0.2, y + 0.7 + azar() * 0.3, z + 0.4 + azar() * 0.2]),
  lava: (motor, x, y, z) => { if (!entero(100) && !motor.solido(x, y + 1, z)) motor.soltar('lava', [x + azar(), y + 1, z + azar()]); },
  campfire: (motor, x, y, z, { lit }) => { if (lit && !entero(5)) motor.soltar('lava', [x + 0.5, y + 0.5, z + 0.5], [azar() / 2, 5e-5, azar() / 2]); },
  fire: (motor, x, y, z) => { for (let i = 0; i < 3; i += 1) motor.soltar('large_smoke', [x + azar(), y + azar() * 0.5 + 0.5, z + azar()]); },
  mycelium: (motor, x, y, z) => { if (!entero(10)) motor.soltar('mycelium', [x + azar(), y + 1.1, z + azar()]); },
  cherry_leaves: (motor, x, y, z) => { if (!entero(10) && !motor.solido(x, y - 1, z)) motor.soltar('cherry_leaves', [x + azar(), y - 0.05, z + azar()]); },
  pale_oak_leaves: (motor, x, y, z) => { if (!entero(50) && !motor.solido(x, y - 1, z)) motor.soltar('pale_oak_leaves', [x + azar(), y - 0.05, z + azar()]); },
  spore_blossom: (motor, x, y, z) => motor.soltar('falling_spore_blossom', [x + azar(), y + 0.7, z + azar()]),
  enchanting_table: (motor, x, y, z) => {
    for (let a = -2; a <= 2; a += 1) for (let c = -2; c <= 2; c += 1) for (let b = 0; b <= 1; b += 1) {
      if (Math.max(Math.abs(a), Math.abs(c)) < 2 || entero(16) || motor.nombre(x + a, y + b, z + c) !== 'bookshelf') continue;
      motor.soltar('enchant', [x + 0.5, y + 2, z + 0.5], [a + azar() - 0.5, b - azar() - 1, c + azar() - 0.5]);
    }
  },
  candle: (motor, x, y, z, { lit, candles }) => {
    if (!lit) return;
    for (const [a, c] of PABILOS[(Number(candles) || 1) - 1]) {
      if (azar() < 0.3) motor.soltar('smoke', [x + a / 16, y + 0.5, z + c / 16]);
      motor.soltar('small_flame', [x + a / 16, y + 0.5, z + c / 16]);
    }
  },
};
// Y lo que suena de ellos: el chisporroteo del fuego, el zumbido del portal, el agua que corre.
const centro = (motor, x, y, z) => motor.bot.entity.position.clone().set(x + 0.5, y + 0.5, z + 0.5);
const RUIDOS = {
  fire: () => (entero(24) ? null : ['block.fire.ambient', 1 + azar(), azar() * 0.7 + 0.5]),
  campfire: ({ lit }) => (!lit || entero(10) ? null : ['block.campfire.crackle', 0.5 + azar(), azar() * 0.7 + 0.6]),
  furnace: ({ lit }) => (!lit || azar() > 0.1 ? null : ['block.furnace.fire_crackle', 1, 1]),
  blast_furnace: ({ lit }) => (!lit || azar() > 0.1 ? null : ['block.blastfurnace.fire_crackle', 1, 1]),
  smoker: ({ lit }) => (!lit || azar() > 0.1 ? null : ['block.smoker.smoke', 1, 1]),
  candle: ({ lit }) => (!lit || azar() > 0.05 ? null : ['block.candle.ambient', 1 + azar(), azar() * 0.7 + 0.5]),
  nether_portal: () => (entero(100) ? null : ['block.portal.ambient', 0.5, azar() * 0.4 + 0.8]),
  lava: () => (entero(100) ? (entero(200) ? null : ['block.lava.ambient', 0.2 + azar() * 0.2, 0.9 + azar() * 0.15]) : ['block.lava.pop', 0.2 + azar() * 0.2, 0.9 + azar() * 0.15]),
  water: ({ level }) => (Number(level) === 0 || Number(level) >= 8 || entero(64) ? null : ['block.water.ambient', azar() * 0.25 + 0.75, azar() + 0.5]),
};
const RUIDO = (nombre) => RUIDOS[nombre] ?? (/_candle$/.test(nombre) ? RUIDOS.candle : nombre === 'soul_campfire' ? RUIDOS.campfire : nombre === 'soul_fire' ? RUIDOS.fire : null);
const CUAL = (nombre) => BLOQUES[nombre] ?? (/_candle$/.test(nombre) ? BLOQUES.candle : nombre === 'soul_campfire' ? BLOQUES.campfire : nombre === 'soul_fire' ? BLOQUES.fire : null);

Motor.prototype.nombre = function (x, y, z) {
  const sitio = this.bot.entity.position.clone().set(x, y, z);
  return this.bot.registry.blocksByStateId[this.bot.world.getBlockStateId(sitio)]?.name;
};

function ambiente(bot, motor) {
  motor.echan ??= new Map();
  const { x: px, y: py, z: pz } = bot.entity.position;
  const sitio = bot.entity.position.clone();
  for (const lado of [16, 32]) {
    for (let i = 0; i < MIRADAS; i += 1) {
      const [x, y, z] = [px, py, pz].map((n) => Math.floor(n) + entero(lado) - entero(lado));
      const estado = bot.world.getBlockStateId(sitio.set(x, y, z));
      if (!estado) continue;
      if (!motor.echan.has(estado)) {
        const nombre = bot.registry.blocksByStateId[estado]?.name;
        motor.echan.set(estado, [CUAL(nombre), RUIDO(nombre)]);
      }
      const [echa, suena] = motor.echan.get(estado);
      if (!echa && !suena) continue;
      const props = bot.blockAt(sitio)?.getProperties?.() ?? {};
      echa?.(motor, x, y, z, props);
      const ruido = suena?.(props);
      if (ruido) window.pgtSonar?.(ruido[0], centro(motor, x, y, z), ruido[1], ruido[2]);
    }
  }
  // Las hogueras echan humo siempre, no cuando toca mirarlas.
  for (const { position: p, block } of motor.hogueras(bot)) {
    if (azar() >= 0.11) continue;
    const alta = block.getProperties?.().signal_fire;
    for (let i = 0; i < entero(2) + 2; i += 1) {
      motor.soltar(alta ? 'campfire_signal_smoke' : 'campfire_cosy_smoke', [p.x + 0.5 + (azar() / 3) * (entero(2) ? 1 : -1), p.y + azar() + azar(), p.z + 0.5 + (azar() / 3) * (entero(2) ? 1 : -1)], [0, 0.07, 0]);
    }
  }
}

const BUSCAR_HOGUERAS = 3000;
Motor.prototype.hogueras = function (bot) {
  const ahora = performance.now();
  if (!this.hogueraVista || ahora - this.hogueraVista > BUSCAR_HOGUERAS) {
    this.hogueraVista = ahora;
    const tipos = ['campfire', 'soul_campfire'].map((nombre) => bot.registry.blocksByName[nombre].id);
    this.lumbres = bot.findBlocks({ matching: tipos, maxDistance: CERCA, count: 24 })
      .map((position) => ({ position, block: bot.blockAt(position) }))
      .filter(({ block }) => block?.getProperties?.().lit);
  }
  return this.lumbres;
};

// Estelas, humo y destellos de lo que se mueve.
const EFECTOS = 10;
const CRITICA = 8;
const ESTELAS = {
  firework_rocket: (motor, e, v) => motor.soltar('firework', [e.position.x, e.position.y, e.position.z], [normal() * 0.05, -v.y * 0.5, normal() * 0.05]),
  fireball: (motor, e) => motor.soltar('smoke', [e.position.x, e.position.y + 0.5, e.position.z]),
  small_fireball: (motor, e) => motor.soltar('smoke', [e.position.x, e.position.y + 0.3, e.position.z]),
  wither_skull: (motor, e) => motor.soltar('smoke', [e.position.x, e.position.y + 0.2, e.position.z]),
  dragon_fireball: (motor, e) => motor.soltar('dragon_breath', [e.position.x, e.position.y + 0.5, e.position.z]),
  tnt: (motor, e) => motor.soltar('smoke', [e.position.x, e.position.y + 0.5, e.position.z]),
  ender_pearl: (motor, e) => motor.soltar('portal', enElCuerpo(e)),
  eye_of_ender: (motor, e) => motor.soltar('portal', enElCuerpo(e), [azar() - 0.5, -azar(), azar() - 0.5]),
  enderman: (motor, e) => { for (let i = 0; i < 2; i += 1) motor.soltar('portal', enElCuerpo(e, 0.5), [(azar() - 0.5) * 2, -azar(), (azar() - 0.5) * 2]); },
  blaze: (motor, e) => { for (let i = 0; i < 2; i += 1) motor.soltar('large_smoke', enElCuerpo(e, 0.5)); },
  ender_dragon: (motor, e) => { if (e.metadata?.[16] === 9) motor.soltar('explosion_emitter', [e.position.x, e.position.y + 2, e.position.z]); },
};

function criaturas(bot, motor) {
  const yo = bot.entity.position;
  for (const e of Object.values(bot.entities)) {
    if (!e.position || yo.distanceTo(e.position) > CERCA * 1.5) continue;
    const va = e.pgtAntes ? e.position.minus(e.pgtAntes) : yo.minus(yo);
    e.pgtAntes = e.position.clone();
    ESTELAS[e.name]?.(motor, e, va);
    if (/arrow/.test(e.name) && e.metadata?.[CRITICA] & 1 && va.norm() > 0.1) {
      for (let i = 0; i < 4; i += 1) motor.soltar('crit', [e.position.x + (va.x * i) / 4, e.position.y + (va.y * i) / 4, e.position.z + (va.z * i) / 4], [-va.x, 0.2 - va.y, -va.z]);
    }
    // Quien corre levanta trocitos del suelo.
    const corre = e === bot.entity ? bot.controlState.sprint && e.onGround : e.type === 'player' && e.metadata?.[0] & 8;
    if (corre && Math.hypot(va.x, va.z) > 0.05) {
      const suelo = bot.world.getBlockStateId(e.position.offset(0, -0.2, 0));
      if (suelo) motor.soltar('block', [e.position.x + (azar() - 0.5) * 0.6, e.position.y + 0.1, e.position.z + (azar() - 0.5) * 0.6], [va.x * -4, 1.5, va.z * -4], suelo);
    }
    // Los efectos puestos: las burbujas de colores. La primera persona no las ve encima de los ojos.
    const efectos = e.metadata?.[EFECTOS];
    if (Array.isArray(efectos) && efectos.length && !entero(e === bot.entity ? 15 : 4)) {
      const { type, data } = efectos[entero(efectos.length)];
      motor.soltar(type, enElCuerpo(e, 0.5), [0, 0, 0], data);
    }
  }
}
