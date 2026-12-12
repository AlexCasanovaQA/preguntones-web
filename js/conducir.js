// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente sabe ir montado, pero en la versión del servidor no sabe llevar nada: la barca, el caballo, el cerdo y las
// monturas se quedan clavadas. Aquí se mueven con las cuentas de Minecraft, en el ordenador de cada uno y pulso a pulso,
// y se le dice al servidor dónde van, que es lo que hace el juego de siempre.
const RAD = Math.PI / 180;
const EJES = ['x', 'y', 'z'];

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot.once('login', () => new Cochera(bot));
  });
}

class Cochera {
  constructor(bot) {
    this.bot = bot;
    this.sillas = new Map();
    this.llevada = null;
    this.alto = 0;
    const conexion = bot._client;
    const mandar = conexion.write.bind(conexion);
    conexion.write = (nombre, datos) => {
      if (nombre === 'vehicle_move') {
        // De lo que no se conduce no se dice nada: lo mueve el servidor (el dragón, una vagoneta). Decirlo son dos
        // movimientos por pulso, y el antitrampas avisa a quien solo va montado.
        if (!this.llevada) return undefined;
        return mandar(nombre, this.llevada.parte());
      }
      // Para bajarse, el cliente manda la tecla de saltar. Desde hace versiones es la de agacharse: no bajaba nunca.
      const teclas = nombre === 'player_input' && bot.vehicle ? Object.keys(datos.inputs) : [];
      if (teclas.length === 1 && teclas[0] === 'jump') {
        mandar(nombre, { inputs: { shift: true } });
        setTimeout(() => mandar(nombre, { inputs: {} }), 100);
        return undefined;
      }
      return mandar(nombre, datos);
    };
    this.mandar = mandar;
    // El cliente trae la tabla de atributos de otra versión y les cambia el nombre: la velocidad del caballo le llega
    // como «escala». Se deshace el cambio con el número de cada uno, que sí es el bueno.
    this.atributos = new Map();
    const tabla = JSON.stringify(bot.registry.protocol?.play?.toClient?.types?.packet_entity_update_attributes ?? '');
    const numeros = {};
    for (const [, numero, nombre] of (/"mappings":(\{[^}]*\})/.exec(tabla)?.[1] ?? '').matchAll(/"(\d+)":"([^"]+)"/g)) numeros[nombre] = Number(numero);
    conexion.on('entity_update_attributes', ({ entityId, properties }) => {
      const suyos = this.atributos.get(entityId) ?? {};
      for (const { key, value, modifiers } of properties) {
        const nombre = bot.registry.attributesArray?.[numeros[key] ?? Number(key)]?.resource ?? String(key);
        suyos[nombre.replace(/^minecraft:/, '')] = { value, modifiers };
      }
      this.atributos.set(entityId, suyos);
    });
    conexion.on('entity_equipment', ({ entityId, equipments }) => {
      for (const { slot, item } of equipments || []) {
        if ((slot & 127) === 7) this.sillas.set(entityId, Boolean(item?.itemCount));
      }
    });
    // El servidor dice que no está ahí: se vuelve a donde diga, y se le contesta.
    conexion.on('vehicle_move', (datos) => {
      if (!this.llevada) return;
      this.llevada.corregir(datos);
      mandar('vehicle_move', this.llevada.parte());
    });
    bot.on('entityGone', (entidad) => {
      this.sillas.delete(entidad.id);
      this.atributos.delete(entidad.id);
    });
    this.sinParar();
    bot.on('physicsTickBegin', () => this.pulso());
    window.pgtCochera = this;
    this.enSuSitio();
  }

  // El cliente suaviza el movimiento de todo lo que no eres tú, y tu montura iba detrás: el ghast, siete bloques. La que
  // llevas se dibuja donde se te ve a ti.
  enSuSitio() {
    const reloj = window.setInterval(() => {
      if (window.bot !== this.bot) return window.clearInterval(reloj);
      const motor = window.world;
      const { entities } = motor ?? {};
      if (!entities || entities.pgtMontura === this) return undefined;
      const antes = entities.pgtMontura ? entities.pgtRender : entities.render.bind(entities);
      entities.pgtRender = antes;
      entities.pgtMontura = this;
      entities.render = (...datos) => {
        const dado = antes(...datos);
        const dibujo = this.llevada && entities.entities[this.llevada.entidad.id];
        if (!dibujo) return dado;
        const enPrimera = /first/.test(motor.playerStateReactive?.perspective ?? 'first');
        const yo = enPrimera ? motor.cameraWorldPos : entities.playerEntity && motor.sceneOrigin.getWorldPosition(entities.playerEntity);
        const baja = this.alto + (enPrimera ? this.bot.entity.eyeHeight ?? 1.62 : 0);
        if (yo) dibujo.position.set(yo.x, yo.y - baja, yo.z);
        return dado;
      };
      return undefined;
    }, 200);
  }

  // Al montar, el cliente se queda quieto hasta que el servidor lo recoloque, salvo en lo que llama «boat», que hoy ya no
  // se llama así. Si la recolocación llegó antes, no vuelve a moverse ni se puede bajar. Durante ese aviso ve una barca suya.
  sinParar() {
    const { bot } = this;
    let deVerdad = null;
    bot.prependListener('mount', () => {
      const monta = bot.vehicle;
      if (!monta) return;
      deVerdad = { monta, name: monta.name, passengers: monta.passengers };
      Object.assign(monta, { name: 'boat', passengers: [bot.entity] });
    });
    bot.on('mount', () => {
      if (!deVerdad) return;
      const { monta, name, passengers } = deVerdad;
      Object.assign(monta, { name, passengers });
      deVerdad = null;
    });
  }

  pulso() {
    const { bot } = this;
    const monta = bot.vehicle;
    // Quien va montado no pisa el suelo. El cliente sigue diciendo que sí, y el antitrampas lo tomaba por trampa.
    if (monta) bot.entity.onGround = false;
    if (!monta || bot.entity.vehicle !== monta || (monta.passengers?.length && monta.passengers[0]?.id !== bot.entity.id)) {
      this.llevada = null;
      return;
    }
    if (this.llevada?.entidad !== monta) {
      const Clase = this.clase(monta);
      this.llevada = Clase ? new Clase(bot, monta, this.atributos.get(monta.id)) : null;
    }
    if (!this.llevada) return;
    if (this.llevada.seDeja && !this.llevada.seDeja(this)) {
      this.llevada = null;
      return;
    }
    const alto = bot.entity.position.y - monta.position.y;
    this.alto = alto;
    this.llevada.paso();
    if (this.llevada.remos) this.mandar('steer_boat', this.llevada.remos());
    const { pos } = this.llevada;
    bot.entity.position.set(pos.x, pos.y + alto, pos.z);
    bot.entity.velocity.set(0, 0, 0);
  }

  clase({ name, id }) {
    if (/(boat|raft)$/.test(name)) return Barca;
    if (/^(horse|donkey|mule|camel|skeleton_horse|zombie_horse)$/.test(name)) return this.sillas.get(id) === false ? null : Caballo;
    if (/^(pig|strider)$/.test(name)) return ConCania;
    // Al ghast feliz, que es más nuevo que el cliente, el servidor lo manda como ghast.
    if (/ghast$/.test(name)) return Ghast;
    return null;
  }
}

const RESBALA = { ice: 0.98, packed_ice: 0.98, frosted_ice: 0.98, blue_ice: 0.989, slime_block: 0.8 };
const CON_AGUA = /^(water|bubble_column|kelp|kelp_plant|seagrass|tall_seagrass)$/;

// Lo común: dónde está, qué lleva y contra qué choca.
class Movil {
  constructor(bot, entidad, atributos = {}) {
    this.bot = bot;
    this.atributos = atributos;
    this.entidad = entidad;
    this.Punto = entidad.position.constructor;
    this.pos = { x: entidad.position.x, y: entidad.position.y, z: entidad.position.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.rumbo = 180 - (entidad.yaw ?? Math.PI) / RAD;
    this.cabeceo = 0;
    this.enSuelo = true;
    this.escalon = 0;
    const tamano = this.atributo('scale', 1);
    this.ancho = (entidad.width ?? 1) * tamano;
    this.alto = (entidad.height ?? 1) * tamano;
    this.tamano = tamano;
  }

  atributo(nombre, siNo) {
    const dato = this.atributos[nombre];
    if (!dato) return siNo;
    const suma = (cual) => (dato.modifiers || []).filter((uno) => uno.operation === cual).map((uno) => uno.amount);
    const base = suma(0).reduce((total, uno) => total + uno, dato.value);
    const conParte = suma(1).reduce((total, uno) => total + base * uno, base);
    return suma(2).reduce((total, uno) => total * (1 + uno), conParte);
  }

  jinete() {
    const { yaw, pitch } = this.bot.entity;
    return { rumbo: 180 - yaw / RAD, cabeceo: -pitch / RAD };
  }

  mandos() {
    const { forward, back, left, right, jump } = this.bot.controlState;
    return { forward, back, left, right, jump };
  }

  // Cuánto empuja cada tecla. En diagonal se reparten.
  empuje({ forward, back, left, right }) {
    const lado = (left ? 1 : 0) - (right ? 1 : 0);
    const recto = (forward ? 1 : 0) - (back ? 1 : 0);
    const cada = lado && recto ? Math.SQRT1_2 : 0.98;
    return { lado: lado * cada, recto: recto * cada };
  }

  parte() {
    return { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: Math.fround(this.rumbo), pitch: Math.fround(this.cabeceo), onGround: this.enSuelo };
  }

  corregir({ x, y, z, yaw, pitch }) {
    Object.assign(this.pos, { x, y, z });
    this.rumbo = yaw;
    this.cabeceo = pitch;
    this.poner();
  }

  poner() {
    const { entidad, pos, vel } = this;
    entidad.position.set(pos.x, pos.y, pos.z);
    entidad.velocity?.set(vel.x, vel.y, vel.z);
    entidad.yaw = Math.PI - this.rumbo * RAD;
    entidad.headYaw = entidad.yaw;
    entidad.pitch = -this.cabeceo * RAD;
    entidad.onGround = this.enSuelo;
    this.bot.emit('entityMoved', entidad);
  }

  // En Minecraft la montura se mueve antes que quien la lleva, así que va con las teclas del pulso anterior. El servidor
  // echa la misma cuenta: con las de ahora, cada giro salía desviado.
  paso() {
    const teclas = this.mandos();
    this.usadas = this.pulsadas ?? teclas;
    this.pulsadas = teclas;
    this.calcular(this.usadas);
    this.despues?.(teclas);
    this.poner();
  }

  bloque(x, y, z) {
    return this.bot.blockAt(new this.Punto(x, y, z), false);
  }

  caja(pos = this.pos) {
    const medio = this.ancho / 2;
    return { x: [pos.x - medio, pos.x + medio], y: [pos.y, pos.y + this.alto], z: [pos.z - medio, pos.z + medio] };
  }

  // Los bloques que podría tocar al moverse. Una valla sube medio bloque por encima del suyo: se mira uno más abajo.
  estorbos(caja, va) {
    const cajas = [];
    const desde = {};
    const hasta = {};
    for (const eje of EJES) {
      desde[eje] = Math.floor(caja[eje][0] + Math.min(0, va[eje]) - 1e-7);
      hasta[eje] = Math.floor(caja[eje][1] + Math.max(0, va[eje]) + 1e-7);
    }
    for (let y = desde.y - 1; y <= hasta.y; y++) {
      for (let x = desde.x; x <= hasta.x; x++) {
        for (let z = desde.z; z <= hasta.z; z++) {
          const bloque = this.bloque(x, y, z);
          // Un trozo del mundo sin llegar es un muro: si no, se caería al vacío mientras carga.
          if (!bloque) { cajas.push({ x: [x, x + 1], y: [y, y + 1], z: [z, z + 1] }); continue; }
          for (const [x0, y0, z0, x1, y1, z1] of this.formas(bloque, y)) {
            cajas.push({ x: [x + x0, x + x1], y: [y + y0, y + y1], z: [z + z0, z + z1] });
          }
        }
      }
    }
    return cajas;
  }

  formas(bloque) {
    return bloque.shapes || [];
  }

  chocar(caja, va, estorbos) {
    const queda = { ...va };
    const aqui = { x: [...caja.x], y: [...caja.y], z: [...caja.z] };
    for (const eje of Math.abs(va.x) < Math.abs(va.z) ? ['y', 'z', 'x'] : ['y', 'x', 'z']) {
      const otros = EJES.filter((otro) => otro !== eje);
      let cuanto = queda[eje];
      if (!cuanto) continue;
      for (const uno of estorbos) {
        if (otros.some((otro) => aqui[otro][1] - 1e-7 <= uno[otro][0] || aqui[otro][0] + 1e-7 >= uno[otro][1])) continue;
        if (cuanto > 0 && aqui[eje][1] <= uno[eje][0] + 1e-7) cuanto = Math.min(cuanto, Math.max(0, uno[eje][0] - aqui[eje][1]));
        else if (cuanto < 0 && aqui[eje][0] >= uno[eje][1] - 1e-7) cuanto = Math.max(cuanto, Math.min(0, uno[eje][1] - aqui[eje][0]));
      }
      queda[eje] = Math.abs(cuanto) < 1e-7 ? 0 : cuanto;
      aqui[eje][0] += queda[eje];
      aqui[eje][1] += queda[eje];
    }
    return queda;
  }

  mover() {
    const va = { ...this.vel };
    const caja = this.caja();
    const estorbos = this.estorbos(caja, { ...va, y: va.y > 0 ? va.y + this.escalon : va.y });
    let hecho = this.chocar(caja, va, estorbos);
    const plano = (uno) => uno.x * uno.x + uno.z * uno.z;
    const tocaSuelo = va.y < 0 && hecho.y !== va.y;
    // Subir un escalón: se prueba a pasar por arriba, y si así avanza más, se sube.
    if (this.escalon && (this.enSuelo || tocaSuelo) && (hecho.x !== va.x || hecho.z !== va.z)) {
      const altos = this.estorbos(caja, { x: va.x, y: this.escalon, z: va.z });
      const arriba = this.chocar(caja, { x: va.x, y: this.escalon, z: va.z }, altos);
      if (plano(arriba) > plano(hecho) + 1e-9) {
        const alli = {};
        for (const eje of EJES) alli[eje] = caja[eje].map((valor) => valor + arriba[eje]);
        const baja = this.chocar(alli, { x: 0, y: -arriba.y + Math.min(0, va.y), z: 0 }, altos);
        hecho = { x: arriba.x, y: arriba.y + baja.y, z: arriba.z };
      }
    }
    for (const eje of EJES) this.pos[eje] += hecho[eje];
    this.choca = hecho.x !== va.x || hecho.z !== va.z;
    if (hecho.x !== va.x) this.vel.x = 0;
    if (hecho.z !== va.z) this.vel.z = 0;
    this.enSuelo = va.y < 0 && hecho.y !== va.y;
    if (hecho.y !== va.y) this.vel.y = 0;
  }

  // Suma a la velocidad lo que se pide, mirando hacia donde mira.
  empujar(pide, cuanto) {
    const largo = Math.hypot(pide.x, pide.y, pide.z);
    if (largo < 1e-4) return;
    const parte = cuanto / Math.max(1, largo);
    const seno = Math.sin(this.rumbo * RAD);
    const coseno = Math.cos(this.rumbo * RAD);
    this.vel.x += (pide.x * coseno - pide.z * seno) * parte;
    this.vel.y += pide.y * parte;
    this.vel.z += (pide.z * coseno + pide.x * seno) * parte;
  }

  agua(x, y, z) {
    const bloque = this.bloque(x, y, z);
    if (!bloque) return 0;
    const datos = bloque.getProperties?.() || {};
    if (!CON_AGUA.test(bloque.name) && String(datos.waterlogged) !== 'true') return 0;
    const encima = this.bloque(x, y + 1, z);
    if (encima && (CON_AGUA.test(encima.name) || String(encima.getProperties?.().waterlogged) === 'true')) return 1;
    const nivel = bloque.name === 'water' ? Number(datos.level ?? 0) : 0;
    return nivel > 0 && nivel < 8 ? (8 - nivel) / 9 : 8 / 9;
  }

  // Cuánto sube el agua dentro de la caja.
  hundida() {
    const caja = this.caja();
    let sube = 0;
    for (let x = Math.floor(caja.x[0]); x < Math.ceil(caja.x[1]); x++) {
      for (let y = Math.floor(caja.y[0]); y < Math.ceil(caja.y[1]); y++) {
        for (let z = Math.floor(caja.z[0]); z < Math.ceil(caja.z[1]); z++) {
          const hay = this.agua(x, y, z);
          if (hay) sube = Math.max(sube, y + hay - caja.y[0]);
        }
      }
    }
    return sube;
  }

  // Andar como anda una criatura: agarre del suelo, aire, caída y agua.
  andar(pide, rapidez, enAire) {
    for (const eje of EJES) if (Math.abs(this.vel[eje]) < 0.003) this.vel[eje] = 0;
    if (this.hundida() > 0) {
      this.empujar(pide, 0.02);
      this.mover();
      this.vel.x *= 0.8;
      this.vel.z *= 0.8;
      this.vel.y = this.choca ? 0.3 : this.vel.y * 0.8 - 0.005;
      return;
    }
    const debajo = this.bloque(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.500001), Math.floor(this.pos.z));
    const agarre = this.enSuelo ? RESBALA[debajo?.name] ?? 0.6 : 1;
    this.empujar(pide, this.enSuelo ? rapidez * (0.21600002 / agarre ** 3) : enAire);
    this.mover();
    this.vel.x *= agarre * 0.91;
    this.vel.z *= agarre * 0.91;
    this.vel.y = (this.vel.y - this.atributo('gravity', 0.08)) * 0.98;
  }
}

class Caballo extends Movil {
  constructor(...datos) {
    super(...datos);
    this.escalon = this.atributo('step_height', 1);
    this.carga = null;
    this.salto = 0;
  }

  // Sin silla no se lleva: se está domando.
  seDeja(cochera) {
    return cochera.sillas.get(this.entidad.id) !== false;
  }

  calcular(mandos) {
    const { rumbo, cabeceo } = this.jinete();
    this.rumbo = rumbo;
    this.cabeceo = cabeceo / 2;
    const { lado, recto: pulsado } = this.empuje(mandos);
    const recto = pulsado < 0 ? pulsado * 0.25 : pulsado;
    if (this.salto && this.enSuelo) {
      this.vel.y = this.atributo('jump_strength', 0.7) * this.salto;
      if (recto > 0) {
        this.vel.x -= 0.4 * Math.sin(rumbo * RAD) * this.salto;
        this.vel.z += 0.4 * Math.cos(rumbo * RAD) * this.salto;
      }
      this.salto = 0;
    }
    const rapidez = this.atributo('movement_speed', 0.225);
    this.andar({ x: lado * 0.5, y: 0, z: recto }, rapidez, rapidez * 0.1);
  }

  // El salto se carga con la tecla pulsada y sale al soltarla: se avisa en este pulso y salta en el siguiente.
  despues({ jump }) {
    if (jump) { this.carga = this.carga === null ? 0 : this.carga + 1; return; }
    if (this.carga === null) return;
    const llena = this.carga < 10 ? this.carga * 0.1 : 0.8 + (2 / (this.carga - 9)) * 0.1;
    const fuerza = Math.floor(Math.fround(Math.fround(llena) * 100));
    this.bot._client.write('entity_action', { entityId: this.bot.entity.id, actionId: 'start_riding_jump', jumpBoost: fuerza });
    this.salto = fuerza >= 90 ? 1 : 0.4 + (0.4 * fuerza) / 90;
    this.carga = null;
  }
}

// El cerdo y el lavagante van solos hacia donde se mira, con la caña en la mano.
class ConCania extends Movil {
  constructor(...datos) {
    super(...datos);
    this.lava = this.entidad.name === 'strider';
    this.escalon = this.atributo('step_height', this.lava ? 1 : 0.6);
  }

  seDeja() {
    const cania = this.lava ? 'warped_fungus_on_a_stick' : 'carrot_on_a_stick';
    return this.bot.heldItem?.name === cania || this.bot.inventory?.slots?.[45]?.name === cania;
  }

  // El lavagante pisa la lava.
  formas(bloque, y) {
    if (this.lava && bloque.name === 'lava' && this.pos.y >= y + 0.5 - 1e-6) return [[0, 0, 0, 1, 0.5, 1]];
    return super.formas(bloque, y);
  }

  calcular() {
    const { rumbo, cabeceo } = this.jinete();
    this.rumbo = rumbo;
    this.cabeceo = cabeceo / 2;
    const rapidez = this.atributo('movement_speed', this.lava ? 0.175 : 0.25) * (this.lava ? 0.55 : 0.225);
    this.andar({ x: 0, y: 0, z: 1 }, rapidez, rapidez * 0.1);
  }
}

// Vuela hacia donde se mira, y con saltar sube.
class Ghast extends Movil {
  calcular(mandos) {
    const { rumbo, cabeceo } = this.jinete();
    this.cabeceo = cabeceo / 2;
    let falta = (rumbo - this.rumbo) % 360;
    if (falta >= 180) falta -= 360;
    if (falta < -180) falta += 360;
    this.rumbo += falta * 0.08;
    const { lado, recto } = this.empuje(mandos);
    let delante = 0;
    let sube = 0;
    if (recto) {
      const parte = recto < 0 ? -0.5 : 1;
      delante = Math.cos(cabeceo * RAD) * parte;
      sube = -Math.sin(cabeceo * RAD) * parte;
    }
    if (mandos.jump) sube += 0.5;
    const vuelo = this.atributo('flying_speed', 0.05);
    const pide = { x: lado * 3.9 * vuelo, y: sube * 3.9 * vuelo, z: delante * 3.9 * vuelo };
    this.empujar(pide, (vuelo * 5) / 3);
    this.mover();
    for (const eje of EJES) this.vel[eje] *= 0.91;
  }
}

class Barca extends Movil {
  constructor(...datos) {
    super(...datos);
    this.giro = 0;
    this.estado = null;
    this.caida = 0;
  }

  remos() {
    const { forward, left, right } = this.usadas;
    return { leftPaddle: Boolean((right && !left) || forward), rightPaddle: Boolean((left && !right) || forward) };
  }

  // Encima del agua, debajo, en tierra o en el aire.
  mirar() {
    const caja = this.caja();
    const recorrer = (desde, hasta, hacer) => {
      for (let x = Math.floor(caja.x[0]); x < Math.ceil(caja.x[1]); x++) {
        for (let y = Math.floor(desde); y < Math.ceil(hasta); y++) {
          for (let z = Math.floor(caja.z[0]); z < Math.ceil(caja.z[1]); z++) hacer(x, y, z);
        }
      }
    };
    let debajo = false;
    recorrer(caja.y[1], caja.y[1] + 0.001, (x, y, z) => {
      const hay = this.agua(x, y, z);
      if (hay && caja.y[1] + 0.001 < y + hay) debajo = true;
    });
    if (debajo) { this.nivel = caja.y[1]; return 'hundida'; }
    let nivel = -Infinity;
    let flota = false;
    recorrer(caja.y[0], caja.y[0] + 0.001, (x, y, z) => {
      const hay = this.agua(x, y, z);
      if (!hay) return;
      nivel = Math.max(nivel, y + hay);
      if (caja.y[0] < y + hay) flota = true;
    });
    if (flota) { this.nivel = nivel; return 'agua'; }
    const suelos = [];
    recorrer(caja.y[0] - 0.001, caja.y[0], (x, y, z) => {
      const bloque = this.bloque(x, y, z);
      if (!bloque || bloque.name === 'lily_pad') return;
      const pisa = (bloque.shapes || []).some(([x0, , z0, x1, y1, z1]) => Math.abs(y + y1 - caja.y[0]) < 0.0015
        && x + x1 > caja.x[0] && x + x0 < caja.x[1] && z + z1 > caja.z[0] && z + z0 < caja.z[1]);
      if (pisa) suelos.push(RESBALA[bloque.name] ?? 0.6);
    });
    if (suelos.length) {
      this.agarre = suelos.reduce((total, uno) => total + uno, 0) / suelos.length;
      return 'tierra';
    }
    return 'aire';
  }

  calcular({ forward, back, left, right }) {
    const antes = this.estado;
    this.estado = this.mirar();
    let frena = 0.05;
    let cae = -0.04;
    let flota = 0;
    if (antes === 'aire' && this.estado !== 'aire' && this.estado !== 'tierra') {
      // Al caer al agua se queda encima.
      const arriba = this.superficie() - this.alto + 0.101;
      if (Number.isFinite(arriba) && Math.abs(arriba - this.pos.y) < 1.5) this.pos.y = arriba;
      this.vel.y = 0;
      this.caida = 0;
      this.estado = 'agua';
    } else {
      if (this.estado === 'agua') { flota = (this.nivel - this.pos.y) / this.alto; frena = 0.9; }
      else if (this.estado === 'hundida') { flota = 0.01; frena = 0.45; }
      else if (this.estado === 'aire') frena = 0.9;
      else frena = this.agarre / 2;
      this.vel.x *= frena;
      this.vel.z *= frena;
      this.vel.y += cae;
      this.giro *= frena;
      if (flota > 0) this.vel.y = (this.vel.y + flota * (0.04 / 0.65)) * 0.75;
    }
    let rema = 0;
    if (left) this.giro -= 1;
    if (right) this.giro += 1;
    if (left !== right && !forward && !back) rema += 0.005;
    this.rumbo += this.giro;
    if (forward) rema += 0.04;
    if (back) rema -= 0.005;
    this.vel.x -= Math.sin(this.rumbo * RAD) * rema;
    this.vel.z += Math.cos(this.rumbo * RAD) * rema;
    this.caida = this.vel.y;
    this.mover();

    // Quien rema gira con la barca y no puede mirar del todo atrás.
    const yo = this.bot.entity;
    yo.yaw -= this.giro * RAD;
    let mira = (180 - yo.yaw / RAD - this.rumbo) % 360;
    if (mira >= 180) mira -= 360;
    if (mira < -180) mira += 360;
    const puede = Math.max(-105, Math.min(105, mira));
    if (puede !== mira) yo.yaw += (mira - puede) * RAD;
  }

  superficie() {
    const caja = this.caja();
    const tope = Math.ceil(caja.y[1] - this.caida);
    for (let y = Math.floor(caja.y[0]); y <= tope; y++) {
      let sube = 0;
      for (let x = Math.floor(caja.x[0]); x < Math.ceil(caja.x[1]); x++) {
        for (let z = Math.floor(caja.z[0]); z < Math.ceil(caja.z[1]); z++) sube = Math.max(sube, this.agua(x, y, z));
      }
      if (sube > 0 && sube < 1) return y + sube;
    }
    return NaN;
  }
}
