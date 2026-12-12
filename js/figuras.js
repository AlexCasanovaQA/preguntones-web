// Esto tampoco corre en preguntones.es: jugar.js se lo da al cliente web junto con figuras.json, que le llega como FIGURAS.
// El cliente no dibuja las figuras del servidor: PEPE, Doch, el dragón de montar, las alas, los cofres de venta, las
// piedras. Las deja en blanco. Aquí se dibujan como las dibuja Minecraft: mismo modelo, mismo sitio, mismo movimiento.
/* global FIGURAS */
const PULSO = 50;

// Las esquinas de cada cara, en el orden en que Minecraft les reparte la textura.
const ESQUINAS = {
  b: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
  a: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  n: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]],
  s: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]],
  o: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]],
  e: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]],
};
const HACIA = { b: [0, -1, 0], a: [0, 1, 0], n: [0, 0, -1], s: [0, 0, 1], o: [-1, 0, 0], e: [1, 0, 0] };

// Los datos de una figura, por su número en la 1.21.5.
const DATO = {
  espera: 8, duracion: 9, viaje: 10, sitio: 11, escala: 12, izquierda: 13, derecha: 14,
  mira: 15, brillo: 16, lejos: 17, dibujo: 23, postura: 24,
};
const PRIMERO = 8;
const ULTIMO = 14;
// Cómo encoge Minecraft un objeto según la postura: [plano, bloque].
const POSTURA = { 0: [1, 1], 5: [1, 1], 6: [1, 0.625], 7: [0.5, 0.25], 8: [1, 0.5] };

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot.once('login', () => {
      const taller = new Taller(bot);
      bot.once('end', () => taller.recoger());
    });
  });
}

class Taller {
  constructor(bot) {
    this.bot = bot;
    this.figuras = new Map();
    window.pgtFiguras = this.figuras;
    this.formas = new Map();
    this.texturas = new Map();
    bot.on('entityGone', (entidad) => this.quitar(entidad.id));
    bot.on('entityMoved', (entidad) => this.figuras.get(entidad.id)?.mover());
    bot.on('entityUpdate', (entidad) => this.mirar(entidad));
    bot._client.on('entity_metadata', ({ entityId, metadata }) => {
      this.figuras.get(entityId)?.cambiar(new Set(metadata.map((dato) => dato.key)));
    });
    // El cliente monta su motor al entrar, y otro nuevo si se reconecta.
    this.reloj = setInterval(() => this.enchufar(), 250);
    this.enchufar();
  }

  enchufar() {
    const motor = window.world;
    if (!motor?.entities || !motor.sceneOrigin || motor === this.motor) return;
    for (const id of [...this.figuras.keys()]) this.quitar(id);
    this.motor = motor;
    const entidades = motor.entities;
    const dibujar = entidades.render.bind(entidades);
    entidades.render = (...datos) => {
      dibujar(...datos);
      if (this.motor === motor) this.pintar();
    };
    const montar = entidades.getItemMesh.bind(entidades);
    this.montar = montar;
    // Lo mismo vale para una figura que se tira al suelo o se lleva en la mano.
    entidades.getItemMesh = (objeto, modo, ...datos) => {
      const propia = this.propia(objeto);
      if (!propia) return montar(objeto, modo, ...datos);
      const grupo = new window.THREE.Group();
      grupo.add(propia);
      const lugar = modo?.['minecraft:display_context'];
      grupo.scale.setScalar(lugar === 'ground' ? 0.5 : lugar === 'thirdperson' ? 6 : 1);
      return { mesh: grupo, isBlock: true, modelName: propia.name, cleanup: () => propia.material.dispose() };
    };
    for (const entidad of Object.values(this.bot.entities)) this.mirar(entidad);
  }

  mirar(entidad) {
    if (entidad?.name !== 'item_display' && entidad?.name !== 'block_display') return;
    if (!this.motor || this.figuras.has(entidad.id) || entidad.metadata?.[DATO.dibujo] === undefined) return;
    this.figuras.set(entidad.id, new Figura(this, entidad));
  }

  quitar(id) {
    const figura = this.figuras.get(id);
    if (!figura) return;
    figura.borrar();
    this.figuras.delete(id);
  }

  pintar() {
    const ahora = performance.now();
    window.pgtCochera?.montados(ahora);
    for (const [id, figura] of this.figuras) {
      if (this.bot.entities[id] !== figura.entidad) this.quitar(id);
      else figura.pintar(ahora);
    }
  }

  recoger() {
    clearInterval(this.reloj);
    for (const id of [...this.figuras.keys()]) this.quitar(id);
    for (const forma of this.formas.values()) forma.dispose();
    for (const textura of this.texturas.values()) textura.dispose();
  }

  // Un modelo del servidor, si el objeto lleva uno de los que hay aquí.
  propia(objeto) {
    const parte = objeto?.components?.find((una) => una.type === 'item_model');
    const nombre = /^preguntones:(\w+)$/.exec(parte?.data)?.[1];
    const modelo = nombre && FIGURAS.modelos[nombre];
    if (!modelo) return null;
    const { Mesh, MeshLambertMaterial } = window.THREE;
    const tela = new MeshLambertMaterial({ map: this.textura(modelo.t), alphaTest: 0.1 });
    const pieza = new Mesh(this.forma(nombre, modelo), tela);
    pieza.name = nombre;
    return pieza;
  }

  textura(nombre) {
    if (!this.texturas.has(nombre)) {
      const { Texture, NearestFilter } = window.THREE;
      const textura = new Texture();
      textura.magFilter = NearestFilter;
      textura.minFilter = NearestFilter;
      textura.generateMipmaps = false;
      textura.flipY = false;
      textura.colorSpace = this.motor.itemsTexture?.colorSpace ?? textura.colorSpace;
      const imagen = new Image();
      imagen.onload = () => { textura.image = imagen; textura.needsUpdate = true; };
      imagen.src = FIGURAS.texturas[nombre];
      this.texturas.set(nombre, textura);
    }
    return this.texturas.get(nombre);
  }

  // Las cajas del modelo, en una sola pieza centrada en su sitio y en bloques.
  forma(nombre, modelo) {
    if (!this.formas.has(nombre)) {
      const { BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Euler } = window.THREE;
      const puntos = [];
      const normales = [];
      const tela = [];
      const orden = [];
      const punto = new Vector3();
      for (const [desde, hasta, caras, giro] of modelo.c) {
        const vuelta = giro && new Matrix4().makeRotationFromEuler(
          new Euler(...giro[1].map((grados) => grados * Math.PI / 180), 'ZYX'));
        for (const [lado, uv] of Object.entries(caras)) {
          const primera = puntos.length / 3;
          ESQUINAS[lado].forEach((esquina, i) => {
            punto.set(...esquina.map((cual, eje) => (cual ? hasta : desde)[eje]));
            if (vuelta) {
              const eje = new Vector3(...giro[0]);
              punto.sub(eje).applyMatrix4(vuelta).add(eje);
            }
            puntos.push(punto.x / 16 - 0.5, punto.y / 16 - 0.5, punto.z / 16 - 0.5);
            punto.set(...HACIA[lado]);
            if (vuelta) punto.applyMatrix4(vuelta);
            normales.push(punto.x, punto.y, punto.z);
            tela.push(uv[i < 2 ? 0 : 2] / 16, uv[i === 0 || i === 3 ? 1 : 3] / 16);
          });
          orden.push(primera, primera + 1, primera + 2, primera, primera + 2, primera + 3);
        }
      }
      const forma = new BufferGeometry();
      forma.setAttribute('position', new Float32BufferAttribute(puntos, 3));
      forma.setAttribute('normal', new Float32BufferAttribute(normales, 3));
      forma.setAttribute('uv', new Float32BufferAttribute(tela, 2));
      forma.setIndex(orden);
      if (modelo.fijo) forma.scale(...modelo.fijo);
      this.formas.set(nombre, forma);
    }
    return this.formas.get(nombre);
  }
}

// Una figura del servidor: dónde está, cómo está girada y qué lleva puesto.
class Figura {
  constructor(taller, entidad) {
    const { Group, Vector3, Quaternion } = window.THREE;
    this.taller = taller;
    this.entidad = entidad;
    this.motor = taller.motor;
    this.grupo = new Group();
    this.grupo.name = 'figura';
    this.cuerpo = new Group();
    this.cuerpo.matrixAutoUpdate = false;
    this.grupo.add(this.cuerpo);
    this.motor.sceneOrigin.track(this.grupo);
    this.motor.scene.add(this.grupo);

    this.sitio = { de: new Vector3(), a: new Vector3(), es: new Vector3(), desde: 0, dura: 0 };
    this.rumbo = { de: new Quaternion(), a: new Quaternion(), es: new Quaternion() };
    this.sitio.es.copy(entidad.position);
    this.sitio.a.copy(entidad.position);
    this.rumbo.a.copy(this.miraHacia());
    this.rumbo.es.copy(this.rumbo.a);

    const nueva = () => ({ sitio: new Vector3(), escala: new Vector3(1, 1, 1), izquierda: new Quaternion(), derecha: new Quaternion() });
    this.pose = { de: nueva(), a: nueva(), es: nueva(), desde: 0, dura: 0 };
    this.leerPose(this.pose.a);
    this.ponerPose(this.pose.a);
    this.vestir();
  }

  dato(cual, siNo) {
    return this.entidad.metadata?.[DATO[cual]] ?? siNo;
  }

  miraHacia() {
    const { Quaternion, Euler } = window.THREE;
    return new Quaternion().setFromEuler(new Euler(-(this.entidad.pitch || 0), (this.entidad.yaw ?? Math.PI) - Math.PI, 0, 'YXZ'));
  }

  leerPose(pose) {
    const sitio = this.dato('sitio', { x: 0, y: 0, z: 0 });
    const escala = this.dato('escala', { x: 1, y: 1, z: 1 });
    const izquierda = this.dato('izquierda', { x: 0, y: 0, z: 0, w: 1 });
    const derecha = this.dato('derecha', { x: 0, y: 0, z: 0, w: 1 });
    pose.sitio.set(sitio.x, sitio.y, sitio.z);
    pose.escala.set(escala.x, escala.y, escala.z);
    pose.izquierda.set(izquierda.x, izquierda.y, izquierda.z, izquierda.w);
    pose.derecha.set(derecha.x, derecha.y, derecha.z, derecha.w);
  }

  ponerPose({ sitio, escala, izquierda, derecha }) {
    const { Matrix4, Vector3 } = window.THREE;
    this.cuerpo.matrix.compose(sitio, izquierda, escala)
      .multiply(new Matrix4().compose(new Vector3(), derecha, new Vector3(1, 1, 1)));
    this.cuerpo.matrixWorldNeedsUpdate = true;
  }

  mover() {
    const ahora = performance.now();
    this.sitio.de.copy(this.sitio.es);
    this.rumbo.de.copy(this.rumbo.es);
    this.sitio.a.copy(this.entidad.position);
    this.rumbo.a.copy(this.miraHacia());
    this.sitio.desde = ahora;
    this.sitio.dura = this.dato('viaje', 0) * PULSO;
    // Un salto largo es un viaje de un sitio a otro, no un paseo.
    if (this.sitio.de.distanceTo(this.sitio.a) > 32) this.sitio.dura = 0;
  }

  cambiar(datos) {
    if (datos.has(DATO.dibujo) || datos.has(DATO.postura) || datos.has(DATO.brillo)) this.vestir();
    let tocada = false;
    for (let dato = PRIMERO; dato <= ULTIMO; dato++) if (dato !== DATO.viaje && datos.has(dato)) tocada = true;
    if (!tocada) return;
    const { de, a, es } = this.pose;
    for (const parte of ['sitio', 'escala', 'izquierda', 'derecha']) de[parte].copy(es[parte]);
    this.leerPose(a);
    if (datos.has(DATO.espera)) this.pose.desde = performance.now() + this.dato('espera', 0) * PULSO;
    this.pose.dura = this.dato('duracion', 0) * PULSO;
    this.pose.quieta = false;
  }

  vestir() {
    this.desvestir();
    const { taller, entidad } = this;
    const bloque = entidad.name === 'block_display';
    const objeto = this.dato('dibujo');
    let pieza = null;
    if (bloque) {
      const hecha = objeto ? taller.montar({ blockState: objeto }, {}) : null;
      if (hecha) {
        pieza = hecha.mesh;
        // Un bloque se cuenta desde su esquina; una figura, desde su centro.
        pieza.position.set(0.5, 0.5, 0.5);
        this.soltar = hecha.cleanup;
      }
    } else if (objeto?.itemCount) {
      const objetoYa = { ...objeto, name: objeto.name ?? taller.bot.registry.items[objeto.itemId]?.name };
      pieza = taller.propia(objetoYa);
      if (pieza) {
        this.soltar = () => pieza.material.dispose();
      } else {
        const hecha = objetoYa.name ? taller.montar(objetoYa, {}) : null;
        if (hecha) {
          const [plano, entero] = POSTURA[this.dato('postura', 0)] ?? [1, 1];
          pieza = new window.THREE.Group();
          pieza.add(hecha.mesh);
          pieza.scale.setScalar(hecha.isBlock ? entero : plano);
          this.soltar = hecha.cleanup;
        }
      }
      // Minecraft enseña los objetos de espaldas a donde mira la figura.
      if (pieza) pieza.rotation.y = Math.PI;
    }
    if (!pieza) return;
    this.pieza = pieza;
    this.cuerpo.add(pieza);
    this.alumbrar();
  }

  // La luz del sitio, como a las demás criaturas. Si el servidor le pone una fija, esa.
  alumbrar() {
    this.fija = this.dato('brillo', -1);
    this.luz = -1;
    this.conLuz = this.fija < 0 && Boolean(this.motor.entityLightController);
    if (this.conLuz) this.motor.entities.registerEntityLight(this.grupo, { name: this.entidad.name, height: 0 });
  }

  // La fija trae dos partes: la de los faroles, que no cambia, y la del cielo, que de noche se apaga.
  luzFija() {
    const color = window.pgtLuz?.alumbra(((this.fija >> 4) & 15) / 15, ((this.fija >> 20) & 15) / 15) ?? [1, 1, 1];
    const luz = color.map((c) => c.toFixed(3)).join();
    if (luz === this.luz) return;
    this.luz = luz;
    this.pieza.traverse((parte) => {
      if (!parte.material) return;
      if (parte.material === this.motor.material) parte.material = parte.material.clone();
      parte.material.color.setRGB(...color);
    });
  }

  desvestir() {
    if (this.conLuz) this.motor.entityLightController?.unregister(this.grupo);
    this.conLuz = false;
    if (!this.pieza) return;
    this.pieza.removeFromParent();
    this.soltar?.();
    this.soltar = null;
    this.pieza = null;
  }

  // Si va montada en alguien, va donde se le ve a él, encima de la cabeza.
  montada() {
    const monta = this.entidad.vehicle;
    if (!monta || monta === this.entidad) return null;
    const { entities } = this.motor;
    const propio = monta === this.taller.bot.entity;
    const dibujo = propio ? entities.playerEntity : entities.entities[monta.id];
    const sitio = (dibujo && this.motor.sceneOrigin.getWorldPosition(dibujo)) || monta.position;
    return { propio, x: sitio.x, y: sitio.y + (monta.height ?? 1.8), z: sitio.z };
  }

  // Dónde va en este momento, entre el último sitio que mandó el servidor y el de antes.
  vaPor(ahora) {
    const { sitio } = this;
    const parte = sitio.dura ? Math.min(1, (ahora - sitio.desde) / sitio.dura) : 1;
    sitio.es.lerpVectors(sitio.de, sitio.a, parte);
    return parte;
  }

  pintar(ahora) {
    const { sitio, rumbo, pose, grupo } = this;
    const parte = this.vaPor(ahora);
    rumbo.es.slerpQuaternions(rumbo.de, rumbo.a, parte);
    const monta = this.montada();
    const donde = monta ?? (this.empuje ? sitio.es.add(this.empuje) : sitio.es);
    grupo.position.set(donde.x, donde.y, donde.z);

    // Se mide con el sitio del mundo: el del grupo, ya puesto, se cuenta desde el origen de la escena, que se mueve.
    const ojo = this.motor.cameraWorldPos;
    const lejos = 64 * this.dato('lejos', 1);
    const dx = ojo.x - donde.x;
    const dz = ojo.z - donde.z;
    // Las alas propias, en primera persona, taparían la cara.
    const enLaCara = monta?.propio && /first/.test(this.motor.playerStateReactive?.perspective ?? 'first');
    grupo.visible = !enLaCara && dx * dx + dz * dz < lejos * lejos;
    if (!grupo.visible) return;

    const mira = this.dato('mira', 0);
    if (mira) {
      const { Euler } = window.THREE;
      const camara = new Euler().setFromQuaternion(this.motor.camera.getWorldQuaternion(grupo.quaternion), 'YXZ');
      const propia = new Euler().setFromQuaternion(rumbo.es, 'YXZ');
      // 1: gira de lado a lado; 2: solo se inclina; 3: mira siempre a quien la ve.
      grupo.quaternion.setFromEuler(new Euler(mira === 1 ? propia.x : camara.x, mira === 2 ? propia.y : camara.y, 0, 'YXZ'));
    } else {
      grupo.quaternion.copy(rumbo.es);
    }

    if (!pose.quieta) {
      const avance = pose.dura ? Math.min(1, Math.max(0, (ahora - pose.desde) / pose.dura)) : 1;
      pose.es.sitio.lerpVectors(pose.de.sitio, pose.a.sitio, avance);
      pose.es.escala.lerpVectors(pose.de.escala, pose.a.escala, avance);
      pose.es.izquierda.slerpQuaternions(pose.de.izquierda, pose.a.izquierda, avance);
      pose.es.derecha.slerpQuaternions(pose.de.derecha, pose.a.derecha, avance);
      this.ponerPose(pose.es);
      pose.quieta = avance === 1;
    }
    if (this.pieza && this.fija >= 0) this.luzFija();
    if (this.conLuz) {
      const { x, y, z } = this.motor.sceneOrigin.getWorldPosition(grupo);
      this.motor.entityLightController.update(grupo, { x, y, z }, this.motor.entities.entityLightSharedMaterials());
    }
  }

  borrar() {
    this.desvestir();
    this.motor.sceneOrigin.removeAndUntrack(this.grupo);
  }
}
