// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente solo sabe pintar el cielo de siempre: al cruzar un portal, el Nether y el End salían con cielo azul, nubes y sol.
// Y el de siempre lo pintaba mal: se hacía de noche tarde y de golpe, sin amanecer ni atardecer, con una franja azul oscura
// bajo el horizonte y el borde del mundo cortado a pico. Las cuentas de aquí son las de Minecraft 1.21.5.
// Los colores de la niebla del Nether son los de cada bioma en Minecraft.
const NETHER = {
  nether_wastes: 0x330808, crimson_forest: 0x330303, warped_forest: 0x1a051a, soul_sand_valley: 0x1b4745, basalt_deltas: 0x685f70,
};
const FIN = 0x181318;
const CADA = 500;
const DE_ARRIBA = new Set(['sun-moon', 'clouds']);

export default function () {
  window.setInterval(() => {
    const mundo = window.world;
    const cielo = mundo?.skyboxRenderer;
    if (!cielo || !window.bot?.game) return;
    if (!cielo.pgtCielo) poner(mundo, cielo);
    const antes = cielo.pgtNiebla;
    cielo.pgtNiebla = niebla(window.bot);
    if (antes !== cielo.pgtNiebla) cielo.updateSkyColors();
    // El sol, las nubes y las estrellas solo están en el mundo normal.
    const fuera = cielo.pgtNiebla !== null;
    for (const cosa of mundo.scene.children) {
      const delCielo = DE_ARRIBA.has(cosa.name) || (cosa.isPoints && !cosa.name);
      if (delCielo && cosa.name !== 'clouds') alFondo(cosa);
      if (!delCielo || (!fuera && !cosa.pgtFuera)) continue;
      cosa.pgtFuera = fuera;
      cosa.visible = !fuera;
    }
  }, CADA);
}

// El sol, la luna y las estrellas están a unos cien bloques: tapaban las montañas de más allá. Van antes que el terreno.
function alFondo(astro) {
  if (astro.pgtAlFondo) return;
  astro.pgtAlFondo = true;
  astro.traverse((parte) => {
    // Al grupo no: un grupo con orden se pinta entero antes que nada, y el techo del cielo lo taparía.
    if (!parte.material) return;
    parte.renderOrder = astro.isPoints ? -998 : -997;
    Object.assign(parte.material, { transparent: false, depthTest: false, depthWrite: false, blending: window.THREE.AdditiveBlending, needsUpdate: true });
  });
}

// null: el mundo normal.
function niebla(bot) {
  const donde = bot.game.dimension;
  if (/end$/.test(donde)) return FIN;
  if (!/nether$/.test(donde)) return null;
  const bioma = bot.entity && bot.blockAt(bot.entity.position)?.biome?.name;
  return NETHER[bioma] ?? NETHER.nether_wastes;
}

const hora = (pulso) => {
  const d = (((pulso / 24000 - 0.25) % 1) + 1) % 1;
  return (d * 2 + (0.5 - Math.cos(d * Math.PI) / 2)) / 3;
};
const entre01 = (n) => Math.min(Math.max(n, 0), 1);
const mezclar = (a, b, cuanto) => a + (b - a) * cuanto;

// El naranja del horizonte al salir y al ponerse el sol: rojo, verde, azul y cuánto se nota. Solo con el sol cerca del suelo.
function arrebol(angulo) {
  const alto = Math.cos(angulo * Math.PI * 2);
  if (alto < -0.4 || alto > 0.4) return null;
  const n = (alto / 0.4) * 0.5 + 0.5;
  return [n * 0.3 + 0.7, n * n * 0.7 + 0.2, 0.2, (1 - (1 - Math.sin(n * Math.PI)) * 0.99) ** 2];
}

// El techo del cielo, que se funde con la niebla según se acerca al horizonte.
function techo(THREE, viejo) {
  const uniforms = { cielo: { value: new THREE.Color() }, bruma: { value: new THREE.Color() }, lejos: { value: 192 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec3 sitio; void main() { sitio = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 cielo; uniform vec3 bruma; uniform float lejos; varying vec3 sitio; void main() { gl_FragColor = vec4(mix(cielo, bruma, clamp(length(sitio) / lejos, 0.0, 1.0)), 1.0); }',
  });
  // El cliente escribe aquí el color.
  material.color = uniforms.cielo.value;
  viejo.dispose();
  return material;
}

const RADIOS = 16;
function horizonte(THREE) {
  const puntos = new Float32Array((RADIOS + 2) * 3);
  const colores = new Float32Array((RADIOS + 2) * 4);
  const caras = [];
  for (let i = 1; i <= RADIOS; i += 1) caras.push(0, i, i + 1);
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.BufferAttribute(puntos, 3));
  forma.setAttribute('color', new THREE.BufferAttribute(colores, 4));
  forma.setIndex(caras);
  // Sin «transparent»: si no, se pintaría después de los bloques y los taparía.
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    // El lienzo se queda opaco; si no, se transparenta la página de detrás.
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const abanico = new THREE.Mesh(forma, material);
  abanico.name = 'pgt-arrebol';
  abanico.frustumCulled = false;
  abanico.visible = false;
  abanico.pgtPintar = (color, oeste) => {
    abanico.visible = Boolean(color);
    if (!color) return;
    const [r, g, b, a] = color;
    const lado = oeste ? -1 : 1;
    puntos.set([lado * 100, 0, 0]);
    colores.set([r, g, b, a]);
    for (let i = 0; i <= RADIOS; i += 1) {
      const giro = (i * Math.PI * 2) / RADIOS;
      puntos.set([lado * Math.cos(giro) * 120, Math.cos(giro) * 40 * a, -lado * Math.sin(giro) * 120], (i + 1) * 3);
      colores.set([r, g, b, 0], (i + 1) * 4);
    }
    forma.attributes.position.needsUpdate = true;
    forma.attributes.color.needsUpdate = true;
  };
  return abanico;
}

// Por debajo de aquí, en Minecraft, mirar hacia abajo es ver negro.
const NIVEL_DEL_MAR = 63;

function poner(mundo, cielo) {
  const { THREE } = window;
  const deSiempre = cielo.updateSkyColors;
  cielo.pgtCielo = true;
  cielo.pgtNiebla = null;
  cielo.calculateCelestialAngle = (pulso, parte) => hora(pulso + (parte || 0));
  const abanico = horizonte(THREE);
  const mira = new THREE.Vector3();
  const vestir = () => {
    if (cielo.skyMesh.material.uniforms) return;
    cielo.skyMesh.material = techo(THREE, cielo.skyMesh.material);
    cielo.skyMesh.renderOrder = -1000;
    cielo.voidMesh.material.fog = false;
    cielo.voidMesh.material.needsUpdate = true;
    cielo.voidMesh.material.depthWrite = false;
    cielo.voidMesh.renderOrder = -1000;
    abanico.renderOrder = -999;
    cielo.scene.add(abanico);
  };
  cielo.updateSkyColors = function () {
    deSiempre.call(this);
    if (!this.skyMesh || !this.defaultSkybox) return;
    vestir();
    const techoCielo = this.skyMesh.material.uniforms;
    const R = 16 * this.viewDistance;
    if (this.inWater) {
      techoCielo.bruma.value.copy(techoCielo.cielo.value);
      abanico.pgtPintar(null);
      return;
    }
    if (this.pgtNiebla !== null) {
      const lejos = R * this.distanceFactor;
      const color = this.tempColor.setHex(this.pgtNiebla);
      // En el Nether la niebla empieza casi en los ojos; en el End se ve hasta el fondo.
      if (this.pgtNiebla === FIN) this.applyFog(color, 0.0025, lejos);
      else this.applyFog(color, lejos * 0.05, Math.min(lejos, 192) * 0.75);
      techoCielo.cielo.value.copy(color);
      techoCielo.bruma.value.copy(color);
      this.voidMesh.material.color.copy(color);
      abanico.pgtPintar(null);
      return;
    }
    const angulo = this.getCelestialAngle(this.partialTicks);
    const arriba = this.getSkyColor(0, 0, this.partialTicks);
    const bruma = this.getFogColor(this.partialTicks);
    const sol = arrebol(angulo);
    const oeste = Math.sin(angulo * Math.PI * 2) >= 0;
    let { x: r, y: g, z: b } = bruma;
    // Mirando hacia donde está el sol, la niebla también se pone naranja.
    if (sol && this.viewDistance >= 4) {
      mundo.camera.getWorldDirection(mira);
      const cuanto = Math.max(mira.x * (oeste ? -1 : 1), 0) * sol[3];
      [r, g, b] = [mezclar(r, sol[0], cuanto), mezclar(g, sol[1], cuanto), mezclar(b, sol[2], cuanto)];
    }
    const alCielo = 1 - (0.25 + (0.75 * Math.min(this.viewDistance, 32)) / 32) ** 0.25;
    r = entre01(mezclar(r, arriba.x, alCielo));
    g = entre01(mezclar(g, arriba.y, alCielo));
    b = entre01(mezclar(b, arriba.z, alCielo));
    this.applyFog(this.tempColor.setRGB(r, g, b), R - Math.min(Math.max(R / 10, 4), 64), R);
    techoCielo.cielo.value.setRGB(arriba.x, arriba.y, arriba.z);
    techoCielo.bruma.value.setRGB(r, g, b);
    techoCielo.lejos.value = R;
    if ((mundo.cameraWorldPos?.y ?? 100) < NIVEL_DEL_MAR) this.voidMesh.material.color.setRGB(0, 0, 0);
    else this.voidMesh.material.color.setRGB(r, g, b);
    abanico.pgtPintar(sol, oeste);
  };
}
