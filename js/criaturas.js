// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// Lo que el cliente no sabe dibujar salía como un cubo rosa: los cristales del End y las criaturas más nuevas. Aquí tienen figura.
const DIBUJOS = 'textures/entity/';
const CON_FORMA = { armadillo: 'armadillo', breeze: 'breeze/breeze', creaking: 'creaking/creaking' };
// Estas son otra criatura con otra ropa, o casi.
const COMO = { bogged: 'skeleton', illusioner: 'evoker', wind_charge: 'snowball', breeze_wind_charge: 'snowball' };
const ROPA = { bogged: 'skeleton/bogged', illusioner: 'illager/illusioner' };
// El cliente dibuja estas a otro tamaño que Minecraft: el ghast salía de un bloque y el murciélago, de dos y medio.
const TALLA = {
  bat: 0.35, cat: 0.8, cave_spider: 0.7, elder_guardian: 2.35, ghast: 4.5, husk: 1.0625, polar_bear: 1.2, rabbit: 0.6, wither: 2, wither_skeleton: 1.2,
};
// Y a estas no les hacía caso al tamaño que manda el servidor.
const A_MEDIDA = { slime: (medida) => medida, magma_cube: (medida) => medida, phantom: (medida) => 1 + 0.15 * medida };
const MEDIDA = 16;
const CADA = 200;
const PULSO = 50;

export default function () {
  const formas = {};
  for (const [nombre, dibujo] of Object.entries(CON_FORMA)) traer(nombre, dibujo).then((forma) => { formas[nombre] = forma; }, () => {});
  cuboDeMagma().then((forma) => { formas.magma_cube = forma; }, () => {});
  ghastFeliz().then((forma) => { formas.happy_ghast = forma; }, () => {});
  window.setInterval(() => {
    const todas = window.world?.entities;
    if (!todas || todas.pgtCriaturas) return;
    todas.pgtCriaturas = true;
    const antes = todas.beforeEntityAdded;
    todas.beforeEntityAdded = function (criatura) {
      antes.call(this, criatura);
      // Al ghast feliz, que es más nuevo que el cliente, el servidor lo manda como ghast. De los otros solo hay en el Nether.
      if (criatura.name === 'ghast' && formas.happy_ghast && !/nether/.test(window.bot.game.dimension)) criatura.name = 'happy_ghast';
      const { id, name: nombre } = criatura;
      if (formas[nombre]) criatura.customModel = formas[nombre];
      if (COMO[nombre]) criatura.name = COMO[nombre];
      if (nombre === 'end_crystal') setTimeout(() => cristal(this.entities[id]), 0);
      else if (ROPA[nombre]) setTimeout(() => vestir(this.entities[id], DIBUJOS + ROPA[nombre] + '.png'), 0);
      setTimeout(() => tallar(this.entities[id], nombre, id), 0);
      for (const rato of [0, 1000]) setTimeout(() => porLosDosLados(this.entities[id]), rato);
    };
  }, CADA);
}

// En Minecraft las criaturas se pintan por las dos caras. El cliente solo pintaba la de fuera, y lo que no tiene grosor
// desaparecía por un lado: al dragón no se le veían las alas desde abajo.
function porLosDosLados(grupo) {
  grupo?.children.find((pieza) => pieza.name === 'mesh')?.traverse(({ material }) => {
    for (const tela of [].concat(material ?? [])) {
      if (tela.side === window.THREE.DoubleSide) continue;
      tela.side = window.THREE.DoubleSide;
      tela.forceSinglePass = true;
      tela.needsUpdate = true;
    }
  });
}

// El cliente pone la escala de las crías en ese mismo grupo, cada vez que la mira: se le multiplica la que pida.
function tallar(grupo, nombre, id) {
  const cuerpo = grupo?.children.find((pieza) => pieza.name === 'mesh');
  if (!cuerpo) return;
  const { scale: escala } = cuerpo;
  const poner = Object.getPrototypeOf(escala).set;
  let pedida = [escala.x, escala.y, escala.z];
  const cuanto = () => {
    const criatura = window.bot?.entities[id];
    // El nombre que les da el cliente a los atributos no es el suyo: conducir.js ya los guarda bien puestos.
    const propia = nombre === 'player' ? 1 : window.pgtCochera?.atributos.get(id)?.scale?.value ?? 1;
    const medida = Number(criatura?.metadata?.[MEDIDA]);
    return (TALLA[nombre] ?? 1) * propia * (A_MEDIDA[nombre] && Number.isFinite(medida) ? A_MEDIDA[nombre](medida) : 1);
  };
  const aplicar = () => {
    const talla = cuanto();
    poner.call(escala, ...pedida.map((lado) => lado * talla));
  };
  escala.set = (...lados) => {
    pedida = lados;
    aplicar();
    return escala;
  };
  aplicar();
  const reloj = window.setInterval(() => {
    if (grupo.parent) aplicar();
    else window.clearInterval(reloj);
  }, CADA);
}

// Los dibujos, uno debajo de otro, en una dirección que el cliente acepta: a las demás les pone «.png» detrás.
function enTexto(ancho, alto, hojas) {
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto * hojas.length;
  const pincel = lienzo.getContext('2d');
  pincel.imageSmoothingEnabled = false;
  hojas.forEach((hoja, cual) => { if (hoja) pincel.drawImage(hoja, 0, alto * cual, ancho, alto); });
  return lienzo.toDataURL();
}

async function traer(nombre, dibujo) {
  const [todo, hoja] = await Promise.all([
    window.pgtOficial.datos(`models/entity/${nombre}.geo.json`, 'bedrock'),
    window.pgtOficial.imagen(`${DIBUJOS}${dibujo}.png`, 'bedrock'),
  ]);
  if (!todo || !hoja) throw new Error(nombre);
  const [{ description: medidas, bones }] = todo['minecraft:geometry'];
  return {
    modelType: 'bedrock',
    modelPath: JSON.stringify({
      geometry: { default: { bones, texturewidth: medidas.texture_width, textureheight: medidas.texture_height } },
      textures: { default: enTexto(hoja.width, hoja.height, [hoja]) },
    }),
  };
}

// El cubo de magma: ocho lonchas y el corazón. El dibujo cambió de sitio y el cliente aún lo busca en el de antes: le faltaba media cara.
async function cuboDeMagma() {
  const hoja = await window.pgtOficial.imagen(`${DIBUJOS}slime/magmacube.png`);
  if (!hoja) throw new Error('magma_cube');
  const lonchas = Array.from({ length: 8 }, (_, cual) => ({
    name: `bodyCube_${cual}`, pivot: [0, 0, 0], cubes: [{ origin: [-4, 7 - cual, -4], size: [8, 1, 8], uv: [cual < 4 ? 0 : 32, 9 * (cual % 4)] }],
  }));
  const bones = [...lonchas, { name: 'insideCube', pivot: [0, 0, 0], cubes: [{ origin: [-2, 2, -2], size: [4, 4, 4], uv: [24, 40] }] }];
  return {
    modelType: 'bedrock',
    modelPath: JSON.stringify({ geometry: { default: { bones, texturewidth: 64, textureheight: 64 } }, textures: { default: enTexto(64, 64, [hoja]) } }),
  };
}

// El ghast feliz, con su arnés blanco y las gafas puestas: es la montura. El cliente solo sabe repartir el dibujo por cubos
// enteros, a un punto por píxel, y este viene por caras y cuatro veces más grande: se le agranda el papel. El arnés va
// debajo, en el mismo papel, y un poco más gordo que el cuerpo.
const AUMENTO = 4;
const PAPEL = 64 * AUMENTO;
async function ghastFeliz() {
  const [todo, ...hojas] = await Promise.all([
    window.pgtOficial.datos('models/entity/happy_ghast.geo.json', 'bedrock'),
    window.pgtOficial.imagen(`${DIBUJOS}happy_ghast/happy_ghast.png`, 'bedrock'),
    window.pgtOficial.imagen(`${DIBUJOS}harness/harness_white.png`, 'bedrock'),
  ]);
  if (!todo || !hojas[0]) throw new Error('happy_ghast');
  const bones = todo['minecraft:geometry'][0].bones.map((hueso) => ({
    ...hueso, cubes: hueso.cubes?.map((cubo) => ({ ...cubo, uv: [cubo.uv.east.uv[0] * AUMENTO, cubo.uv.up.uv[1] * AUMENTO] })),
  }));
  bones.push(
    { name: 'arnes', parent: 'body', pivot: [0, 0, 0], cubes: [{ origin: [-32, 2, -32], size: [64, 64, 64], inflate: 2, uv: [0, PAPEL] }] },
    { name: 'gafas', parent: 'body', pivot: [0, 46, -22], cubes: [{ origin: [-32, 30, -32], size: [64, 20, 20], inflate: 2.5, uv: [0, PAPEL * 1.5] }] },
  );
  return {
    modelType: 'bedrock',
    modelPath: JSON.stringify({
      geometry: { default: { bones, texturewidth: PAPEL, textureheight: PAPEL * 2 } },
      textures: { default: enTexto(PAPEL, PAPEL, hojas) },
    }),
  };
}

function vestir(grupo, ruta) {
  const dibujo = window.pgtOficial.textura(ruta);
  grupo?.traverse((pieza) => {
    if (!pieza.isSkinnedMesh) return;
    // El cliente pone su ropa cuando le llega: se le pone esta otra cada vez que la mira.
    dibujo.flipY = false;
    Object.defineProperty(pieza.material, 'map', { configurable: true, get: () => dibujo, set() {} });
    pieza.material.needsUpdate = true;
  });
}

// El cristal del End: un pie de roca madre y tres cubos, uno dentro de otro, que giran y suben y bajan.
function cristal(grupo) {
  if (!grupo) return;
  const { THREE } = window;
  for (const hijo of grupo.children) hijo.visible = false;
  const tela = new THREE.MeshBasicMaterial({ map: window.pgtOficial.textura(`${DIBUJOS}end_crystal/end_crystal.png`), alphaTest: 0.1, side: THREE.DoubleSide });
  const cubo = (medidas, u, v) => new THREE.Mesh(caja(THREE, medidas, u, v), tela);
  const pie = cubo([12, 4, 12], 0, 16);
  pie.position.y = -0.375;
  const fuera = cubo([8, 8, 8], 0, 0);
  const medio = cubo([8, 8, 8], 0, 0);
  const centro = cubo([8, 8, 8], 32, 0);
  const gira = new THREE.Group();
  const torcido = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 1).normalize(), Math.PI / 3);
  const arriba = new THREE.Vector3(0, 1, 0);
  const giro = new THREE.Quaternion();
  fuera.quaternion.copy(torcido);
  medio.scale.setScalar(0.875);
  centro.scale.setScalar(0.875);
  medio.add(centro);
  fuera.add(medio);
  gira.add(fuera);
  const todo = new THREE.Group();
  todo.scale.setScalar(2);
  todo.add(pie, gira);
  grupo.add(todo);
  pie.onBeforeRender = () => {
    const pulsos = performance.now() / PULSO;
    const onda = Math.sin(pulsos * 0.2) / 2 + 0.5;
    giro.setFromAxisAngle(arriba, (pulsos * 3 * Math.PI) / 180);
    gira.quaternion.copy(giro);
    gira.position.y = 1 + ((onda * onda + onda) * 0.4 - 1.4) / 2;
    medio.quaternion.copy(torcido).multiply(giro);
    centro.quaternion.copy(torcido).multiply(giro);
    for (const parte of [gira, medio, centro]) parte.updateMatrix();
    gira.updateMatrixWorld(true);
  };
  todo.traverse((parte) => parte.updateMatrix());
  todo.updateMatrixWorld(true);
}

// Una caja con su dibujo desdoblado como lo desdobla Minecraft.
function caja(THREE, [ancho, alto, hondo], u, v) {
  const forma = new THREE.BoxGeometry(ancho / 16, alto / 16, hondo / 16);
  const sitios = [
    [u, v + hondo, hondo, alto], [u + hondo + ancho, v + hondo, hondo, alto],
    [u + hondo, v, ancho, hondo], [u + hondo + ancho, v, ancho, hondo],
    [u + hondo * 2 + ancho, v + hondo, ancho, alto], [u + hondo, v + hondo, ancho, alto],
  ];
  const puntos = forma.attributes.uv;
  sitios.forEach(([x, y, w, h], cara) => {
    for (let i = 0; i < 4; i += 1) puntos.setXY(cara * 4 + i, (x + (i % 2) * w) / 64, 1 - (y + (i > 1 ? h : 0)) / 32);
  });
  return forma;
}
