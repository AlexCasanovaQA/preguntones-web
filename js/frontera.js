// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// La frontera del mundo. El cliente no la conoce: no se veía y se podía cruzar a caballo, y al otro lado se muere. Aquí es la
// pared azul de Minecraft, y para a quien va andando, volando o montado.
const DIBUJO = 'textures/misc/forcefield.png';
const AZUL = 0x20a0ff;
const SE_VE = 96;
const VUELTA = 3000;

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => new Frontera(window.bot));
}

class Frontera {
  constructor(bot) {
    this.bot = bot;
    this.centro = { x: 0, z: 0 };
    this.medida = null;
    const { _client: conexion } = bot;
    conexion.on('initialize_world_border', (datos) => { this.centrar(datos); this.medir(datos.oldDiameter, datos.newDiameter, datos.speed); });
    conexion.on('world_border_center', (datos) => this.centrar(datos));
    conexion.on('world_border_size', ({ diameter }) => this.medir(diameter, diameter, 0));
    conexion.on('world_border_lerp_size', ({ oldDiameter, newDiameter, speed }) => this.medir(oldDiameter, newDiameter, speed));
    bot.once('login', () => this.cerrar());
    const paso = () => {
      if (window.bot !== bot) return this.quitar();
      this.pintar();
      return window.requestAnimationFrame(paso);
    };
    window.requestAnimationFrame(paso);
  }

  centrar({ x, z }) { this.centro = { x, z }; }

  medir(de, a, dura) { this.medida = { de: Number(de), a: Number(a), dura: Number(dura) || 0, desde: performance.now() }; }

  // Los cuatro lados. Puede ir cambiando de tamaño poco a poco.
  lados() {
    if (!this.medida) return null;
    const { de, a, dura, desde } = this.medida;
    const parte = dura ? Math.min(1, (performance.now() - desde) / dura) : 1;
    const medio = (de + (a - de) * parte) / 2;
    const { x, z } = this.centro;
    return { x0: x - medio, x1: x + medio, z0: z - medio, z1: z + medio };
  }

  // Minecraft la redondea hacia fuera, a bloques enteros. Quien ya está al otro lado tiene que poder volver: para él no hay pared.
  fuera(sitio) {
    const lados = this.lados();
    const yo = this.bot.entity?.position;
    if (!lados || !yo) return false;
    const pasa = ({ x, z }) => x < Math.floor(lados.x0) || x >= Math.ceil(lados.x1) || z < Math.floor(lados.z0) || z >= Math.ceil(lados.z1);
    return pasa(sitio) && !pasa(yo);
  }

  // Las cuentas de moverse miran los bloques de alrededor: al otro lado son todos barreras. Las de ir montado piden el
  // bloque; las de andar, solo su número, y ese solo se cambia mientras se echan.
  cerrar() {
    const { bot } = this;
    const barrera = bot.registry.blocksByName.barrier.defaultState;
    const mirar = bot.blockAt.bind(bot);
    bot.blockAt = (sitio, entero = true) => {
      const bloque = mirar(sitio, entero);
      if (entero || !bloque || !this.fuera(sitio)) return bloque;
      const pared = bloque.constructor.fromStateId(barrera, 0);
      pared.position = bloque.position;
      return pared;
    };
    let mundo = null;
    let andando = false;
    bot.on('physicsTickBegin', () => {
      andando = true;
      if (bot.world === mundo) return;
      mundo = bot.world;
      const numero = mundo.getBlockStateId.bind(mundo);
      mundo.getBlockStateId = (sitio) => (andando && this.fuera(sitio) ? barrera : numero(sitio));
    });
    bot.on('physicsTick', () => { andando = false; });
  }

  preparar(motor) {
    if (this.motor === motor) return;
    this.quitar();
    this.motor = motor;
    const { THREE } = window;
    const dibujo = window.pgtOficial.textura(DIBUJO);
    dibujo.wrapS = THREE.RepeatWrapping;
    dibujo.wrapT = THREE.RepeatWrapping;
    this.dibujo = dibujo;
    this.paredes = ['x0', 'x1', 'z0', 'z1'].map((lado) => {
      // Un dibujo cada dos bloques.
      const forma = new THREE.PlaneGeometry(2 * SE_VE, 2 * SE_VE);
      forma.attributes.uv.array.forEach((valor, cual, todos) => { todos[cual] = valor * SE_VE; });
      const tela = new THREE.MeshBasicMaterial({
        map: dibujo, color: AZUL, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
      });
      const pared = new THREE.Mesh(forma, tela);
      pared.name = 'frontera';
      pared.visible = false;
      pared.frustumCulled = false;
      pared.renderOrder = 5;
      if (lado[0] === 'x') pared.rotation.y = Math.PI / 2;
      motor.sceneOrigin.track(pared);
      motor.scene.add(pared);
      return { lado, pared };
    });
  }

  pintar() {
    const motor = window.world;
    const lados = this.lados();
    if (!lados || !motor?.sceneOrigin || !motor.scene || !motor.cameraWorldPos || !window.pgtOficial) return;
    const ojo = motor.cameraWorldPos;
    const cerca = Math.min(ojo.x - lados.x0, lados.x1 - ojo.x, ojo.z - lados.z0, lados.z1 - ojo.z) < SE_VE;
    if (!cerca && !this.paredes) return;
    this.preparar(motor);
    const par = (valor) => 2 * Math.round(valor / 2);
    for (const { lado, pared } of this.paredes) {
      const deX = lado[0] === 'x';
      const lejos = Math.abs(ojo[lado[0]] - lados[lado]);
      pared.visible = lejos < SE_VE;
      if (!pared.visible) continue;
      pared.material.opacity = (1 - lejos / SE_VE) ** 4;
      // A lo largo no sigue más allá de la esquina.
      const [menos, mas] = deX ? [lados.z0, lados.z1] : [lados.x0, lados.x1];
      const centro = par(Math.min(Math.max(ojo[deX ? 'z' : 'x'], menos + SE_VE), Math.max(mas - SE_VE, menos + SE_VE)));
      pared.position.set(deX ? lados[lado] : centro, par(ojo.y), deX ? centro : lados[lado]);
    }
    const vuelta = (performance.now() % VUELTA) / VUELTA;
    this.dibujo.offset.set(vuelta, vuelta);
  }

  quitar() {
    for (const { pared } of this.paredes ?? []) {
      this.motor.sceneOrigin.removeAndUntrack(pared);
      pared.geometry.dispose();
      pared.material.dispose();
    }
    this.paredes = null;
    this.motor = null;
  }
}
