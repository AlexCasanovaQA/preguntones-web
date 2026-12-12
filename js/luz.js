// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// La luz de Minecraft. El cliente alumbra en gris: las antorchas no son cálidas, la noche no tira a azul y el End y el Nether se
// apagan cuando en el pueblo es de noche. Aquí va la fórmula del juego (core/lightmap.fsh de la 1.21.5) para los bloques, las
// criaturas, los cofres, los carteles y lo que se lleva en la mano. Los demás módulos la piden en window.pgtLuz.
const PULSO = 100;
const CLARIDAD = 0.5;
const FAROL = 1.5;
const VISION = 'NightVision';

const entre01 = (n) => Math.min(Math.max(n, 0), 1);
const mezclar = (a, b, cuanto) => a + (b - a) * cuanto;

// La de verdad la lleva la tarjeta gráfica; `alumbra` es la misma cuenta para lo que se pinta de una vez.
const FORMULA = `
uniform vec4 u_luz;
uniform vec4 u_luzDe;
float brilloDe(float nivel) { return mix(nivel / (4.0 - 3.0 * nivel), 1.0, u_luzDe.x); }
// El cliente escribe los bloques sin bajar nunca de dos. Aquí lo oscuro vuelve a cero, y de cuatro para arriba queda igual.
float nivelDe(float n) { return n < 4.0 / 15.0 ? max(0.0, (n - 2.0 / 15.0) * 2.0) : n; }
vec3 luzDe(float farol, float cielo) {
    farol = nivelDe(farol);
    cielo = nivelDe(cielo);
    float b = brilloDe(farol) * u_luz.z;
    vec3 color = vec3(b, b * ((b * 0.6 + 0.4) * 0.6 + 0.4), b * (b * b * 0.6 + 0.4));
    if (u_luzDe.z > 0.5) color = clamp(mix(color, vec3(0.99, 1.12, 1.0), 0.25), 0.0, 1.0);
    else {
        color += mix(vec3(u_luz.x, u_luz.x, 1.0), vec3(1.0), 0.35) * brilloDe(cielo * u_luzDe.y) * u_luz.y;
        color = mix(color, vec3(0.75), 0.04);
    }
    float tope = max(color.r, max(color.g, color.b));
    if (u_luz.w > 0.0 && tope < 1.0) color = mix(color, color / tope, u_luz.w);
    color = clamp(color, 0.0, 1.0);
    vec3 falta = 1.0 - color;
    color = mix(color, 1.0 - falta * falta * falta * falta, ${CLARIDAD.toFixed(2)});
    return clamp(mix(color, vec3(0.75), 0.04), 0.0, 1.0);
}
`;

const REPOSO = 1500;

// Las celdas de un trozo con alguna cara sin nada de luz (el cliente nunca baja de dos sobre quince).
function oscuras(malla) {
  const { skyLights: cielo, blockLights: farol, positions: sitio } = malla ?? {};
  const celdas = new Map();
  if (!cielo || !farol || !sitio) return [];
  for (let i = 0; i + 3 < cielo.length && celdas.size < 64; i += 4) {
    if (cielo[i] > 0.14 || farol[i] > 0.14 || cielo[i + 2] > 0.14 || farol[i + 2] > 0.14) continue;
    const celda = [malla.sx, malla.sy, malla.sz].map((centro, eje) => Math.floor(centro
      + (sitio[i * 3 + eje] + sitio[i * 3 + 3 + eje] + sitio[i * 3 + 6 + eje] + sitio[i * 3 + 9 + eje]) / 4));
    celdas.set(celda.join(), celda);
  }
  return [...celdas.values()];
}

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => new Luz(window.bot));
}

class Luz {
  constructor(bot) {
    this.bot = bot;
    // u_luz: lo claro que está el cielo, cuánto manda, cuánto mandan los faroles y la visión nocturna.
    // u_luzDe: la luz que tiene el sitio por sí solo, si hay cielo y si es el End.
    this.valores = { u_luz: { value: null }, u_luzDe: { value: null } };
    this.tiembla = 0;
    this.aqui = [1, 1, 1];
    window.pgtLuz = this;
    this.reloj = setInterval(() => {
      if (window.bot !== bot) return clearInterval(this.reloj);
      return this.pulso();
    }, PULSO);
  }

  pulso() {
    const motor = window.world;
    const { THREE } = window;
    if (!motor?.chunkMeshManager || !motor.scene || !THREE || !this.bot.game?.dimension) return;
    this.valores.u_luz.value ??= new THREE.Vector4();
    this.valores.u_luzDe.value ??= new THREE.Vector4();
    this.alViajar(motor);
    this.repasar(motor);
    this.medir(motor);
    const { u_luz: cielo, u_luzDe: sitio } = this.valores;
    const azar = Math.random;
    this.tiembla = (this.tiembla + (azar() - azar()) * azar() * azar() * 0.1) * 0.9;
    cielo.value.set(this.dia, this.manda, FAROL + this.tiembla, this.vision);
    sitio.value.set(this.ambiente, this.conCielo ? 1 : 0, this.esFin ? 1 : 0, 0);
    this.teñir(motor);
    this.repartir(motor);
    this.mano(motor);
  }

  // Quien calcula la luz va aparte y con retraso. Si se cambia de mundo con el otro a medio cargar, le llegaban mezclados y
  // quedaban trozos a oscuras: en cada viaje empieza de cero.
  alViajar(motor) {
    const quien = motor.lightCoordinator;
    if (!quien?.maybeSpawn || !Array.isArray(motor.onWorldSwitched) || motor.pgtViaje) return;
    motor.pgtViaje = true;
    motor.onWorldSwitched.push(() => {
      if (!quien.session) return;
      quien.terminate();
      quien.maybeSpawn();
    });
  }

  // Alguna vez el cliente dibuja un trozo antes de tener su luz y no lo repite: los botones y las enredaderas se quedaban en
  // negro junto a una pared bien iluminada. Se apunta lo que llega a oscuras y, si ya hay luz en ese sitio, se vuelve a pedir.
  repasar(motor) {
    const quien = motor.lightCoordinator;
    if (!quien?.rejectStaleOwnerGeometry || quien.pgtRepaso || !motor.onWorldSwitched) return;
    quien.pgtRepaso = true;
    const suya = quien.rejectStaleOwnerGeometry;
    const dudosos = new Map();
    motor.onWorldSwitched.push(() => dudosos.clear());
    quien.rejectStaleOwnerGeometry = function rechaza(recado) {
      const no = suya.call(this, recado);
      // Sin malla es que contesta «sigue igual»: la duda se queda.
      if (recado.type === 'geometry' && recado.geometry && !no) {
        const celdas = oscuras(recado.geometry);
        if (celdas.length) dudosos.set(recado.key, { celdas, desde: performance.now(), van: dudosos.get(recado.key)?.van ?? 0 });
        else dudosos.delete(recado.key);
      }
      return no;
    };
    setInterval(() => {
      const { bot } = window;
      if (!bot?.entity || window.world !== motor) return;
      let cupo = 12;
      for (const [cual, duda] of dudosos) {
        if (performance.now() - duda.desde < REPOSO * 2 ** duda.van) continue;
        if (cupo-- <= 0) break;
        const Punto = bot.entity.position.constructor;
        const mal = duda.van < 4 && duda.celdas.some(([x, y, z]) => {
          const hay = motor.rendererLightCache.getRawLight(x, y, z);
          if (!hay || hay.sky + hay.block < 7) return false;
          const bloque = bot.blockAt(new Punto(x, y, z));
          return bloque && bloque.boundingBox === 'empty' && bloque.name !== 'air';
        });
        if (!mal) {
          dudosos.delete(cual);
          continue;
        }
        duda.van += 1;
        duda.desde = performance.now();
        motor.forceGeometrySections?.add(cual);
        motor.setSectionDirty(new Punto(...cual.split(',').map(Number)), true, true);
      }
    }, 250);
  }

  medir(motor) {
    const donde = this.bot.game.dimension;
    this.esFin = /end$/.test(donde);
    this.conCielo = !this.esFin && !/nether$/.test(donde);
    this.ambiente = this.esFin ? 0.25 : this.conCielo ? 0 : 0.1;
    const clima = motor.chunkMeshManager.pgtClima;
    // Fuera del mundo normal la hora no cuenta: el Nether vive siempre a medianoche.
    const angulo = this.conCielo ? (motor.skyboxRenderer?.calculateCelestialAngle?.(motor.timeOfTheDay ?? 6000, 0) ?? 0) : 0.5;
    const claro = entre01(Math.cos(angulo * Math.PI * 2) * 2 + 0.2);
    this.dia = claro * (1 - (5 / 16) * (clima?.fuerza ?? 0)) * (1 - (5 / 16) * (clima?.tormenta ?? 0)) * 0.8 + 0.2;
    this.manda = clima?.claro > performance.now() ? 1 : this.dia * 0.95 + 0.05;
    const efecto = this.bot.entity?.effects?.[this.bot.registry.effectsByName[VISION]?.id];
    this.vision = efecto ? 1 : 0;
  }

  // Los bloques: se cambia la cuenta de la luz en el sombreador del cliente, en los suyos y en las copias que hace.
  teñir(motor) {
    const trozos = motor.chunkMeshManager;
    const suyos = [trozos.cubeShaderMaterial, trozos.legacyShaderMaterial, trozos.globalLegacyShaderMaterial, trozos.globalLegacyBlendShaderMaterial];
    for (const material of suyos) this.cambiar(material);
    motor.scene.traverse((cosa) => {
      if (cosa.material?.uniforms?.u_skyLevel) this.cambiar(cosa.material);
    });
  }

  cambiar(material) {
    if (!material || material.uniforms.u_luz === this.valores.u_luz) return;
    Object.assign(material.uniforms, this.valores);
    if (!material.fragmentShader.includes('vec3 luzDe(')) {
      const nuevo = material.fragmentShader
        .replace('void main() {', `${FORMULA}\nvoid main() {`)
        .replace('float Lm = applyLightmap(L);', 'vec3 Lm = luzDe(v_blockLight, v_skyLight);')
        .replace('float brightness = Lm *', 'vec3 brightness = Lm *');
      // Si el cliente cambia por dentro, se queda como estaba: gris, pero se ve.
      if (!nuevo.includes('vec3 Lm = luzDe(')) return;
      material.fragmentShader = nuevo;
    }
    material.needsUpdate = true;
  }

  // Las criaturas, los cofres y los carteles llevan su luz en el color. Solo se rehacen cuando cambia.
  repartir(motor) {
    const criaturas = motor.entityLightController;
    const cofres = motor.chunkMeshManager.blockEntityLightRegistry;
    if (criaturas && !criaturas.pgtLuz) {
      criaturas.pgtLuz = true;
      criaturas.computeBrightness = (quien, { x, y, z }, hay) => {
        let color = [1, 1, 1];
        if (hay && quien.override !== 'fullbright') color = this.en(x, y, z);
        const fuerte = Math.max(...color);
        for (const parte of quien.materials) {
          if (parte.base !== parte.pgtTono) { parte.pgtBase = parte.base; parte.pgtTono = parte.base.clone(); }
          parte.pgtTono.copy(parte.pgtBase);
          parte.pgtTono.r *= color[0] / fuerte;
          parte.pgtTono.g *= color[1] / fuerte;
          parte.pgtTono.b *= color[2] / fuerte;
          parte.base = parte.pgtTono;
        }
        return fuerte;
      };
      this.ultimo = null;
    }
    if (cofres && !cofres.pgtLuz) {
      cofres.pgtLuz = true;
      cofres.applyBrightness = ({ material, blockLightNorm, skyLightNorm }) => material.color.setRGB(...this.alumbra(blockLightNorm, skyLightNorm));
      this.ultimo = null;
    }
    const ahora = [this.dia.toFixed(2), this.manda.toFixed(2), this.ambiente, this.vision].join();
    if (ahora === this.ultimo) return;
    this.ultimo = ahora;
    criaturas?.refreshAll();
    cofres?.refreshAll();
  }

  // Lo que se lleva en la mano, con la luz de donde se está.
  mano(motor) {
    const ojo = this.bot.entity?.position;
    if (ojo) this.aqui = this.en(ojo.x, ojo.y + 1.62, ojo.z);
    for (const { handScene: escena } of [motor.holdingBlock, motor.holdingBlockLeft].filter(Boolean)) {
      if (!escena?.prepare || escena.pgtLuz === this) continue;
      // En cada cuadro copia los focos del mundo; justo después se les pone la luz de aquí.
      const preparar = Object.getPrototypeOf(escena).prepare;
      escena.pgtLuz = this;
      escena.prepare = (...datos) => {
        const lista = preparar.apply(escena, datos);
        for (const { color } of [escena.ambient, escena.directional]) {
          color.r *= this.aqui[0];
          color.g *= this.aqui[1];
          color.b *= this.aqui[2];
        }
        return lista;
      };
    }
  }

  en(x, y, z) {
    const de = window.world?.entityLightController?.sampler;
    const [bx, by, bz] = [x, y, z].map(Math.floor);
    // Al llegar a un sitio la gente aparece antes que la luz, y salía negra. Mientras, la de la calle.
    if (!de || de.getColumnRevision(16 * Math.floor(bx / 16), 16 * Math.floor(bz / 16)) === undefined) return this.alumbra(0, 1);
    // La cruda: la otra nunca baja de dos, y en Minecraft lo oscuro es oscuro.
    const { block, sky } = window.world.rendererLightCache.getRawLight(bx, by, bz) ?? { block: 0, sky: 15 };
    return this.alumbra(block / 15, sky / 15);
  }

  alumbra(farol, cielo) {
    if (this.dia === undefined) return [1, 1, 1];
    const brillo = (nivel) => mezclar(nivel / (4 - 3 * nivel), 1, this.ambiente);
    const b = brillo(farol) * FAROL;
    let color = [b, b * ((b * 0.6 + 0.4) * 0.6 + 0.4), b * (b * b * 0.6 + 0.4)];
    if (this.esFin) color = color.map((c, i) => entre01(mezclar(c, [0.99, 1.12, 1][i], 0.25)));
    else {
      const arriba = brillo(this.conCielo ? cielo : 0) * this.manda;
      color = color.map((c, i) => mezclar(c + mezclar(i === 2 ? 1 : this.dia, 1, 0.35) * arriba, 0.75, 0.04));
    }
    const tope = Math.max(...color);
    if (tope < 1) color = color.map((c) => mezclar(c, c / tope, this.vision));
    return color.map((c) => entre01(mezclar(mezclar(entre01(c), 1 - (1 - entre01(c)) ** 4, CLARIDAD), 0.75, 0.04)));
  }
}
