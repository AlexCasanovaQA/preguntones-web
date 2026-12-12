// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El brillo de lo encantado. El cliente no lo dibujaba: una espada con Filo V se veía igual que una recién hecha. Se pone por
// encima de cada cosa, en la mano, en el suelo, en la armadura y en los huecos, con el mismo dibujo y al mismo paso que Minecraft.
const DE_SERIE = /^(enchanted_golden_apple|enchanted_book|experience_bottle|nether_star|end_crystal|written_book|debug_stick)$/;
const PIEZAS = { geometry_armor_feet: 2, geometry_armor_legs: 3, geometry_armor_chest: 4, geometry_armor_head: 5, custom_item_right: 0, custom_item_left: 1 };
const CADA = 250;
const FUERZA = 0.75;
// Lo que tarda el dibujo en dar una vuelta, de lado y de alto, en segundos.
const VUELTA = [27.5, 7.5];

export default function () {
  const ahora = { value: 0 };
  const telas = new WeakMap();

  const tela = (mapa, armadura) => {
    if (telas.has(mapa)) return telas.get(mapa);
    const { THREE } = window;
    const dibujo = window.pgtOficial.textura(`textures/misc/enchanted_glint_${armadura ? 'armor' : 'item'}.png`);
    dibujo.wrapS = dibujo.wrapT = THREE.RepeatWrapping;
    dibujo.magFilter = dibujo.minFilter = THREE.LinearFilter;
    mapa.updateMatrix();
    const nueva = new THREE.ShaderMaterial({
      uniforms: { mapa: { value: mapa }, trozo: { value: mapa.matrix }, dibujo: { value: dibujo }, ahora, escala: { value: armadura ? 0.16 : 0.125 } },
      vertexShader: `
        uniform mat3 trozo;
        varying vec2 vTrozo;
        #include <common>
        #include <skinning_pars_vertex>
        void main() {
          vTrozo = (trozo * vec3(uv, 1.0)).xy;
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
        }`,
      fragmentShader: `
        uniform sampler2D mapa;
        uniform sampler2D dibujo;
        uniform float ahora;
        uniform float escala;
        varying vec2 vTrozo;
        void main() {
          if (texture2D(mapa, vTrozo).a < 0.1) discard;
          vec2 p = mat2(0.98481, 0.17365, -0.17365, 0.98481) * (vTrozo * escala);
          p += vec2(-fract(ahora / ${VUELTA[0].toFixed(1)}), fract(ahora / ${VUELTA[1].toFixed(1)}));
          vec3 luz = texture2D(dibujo, p).rgb * ${FUERZA};
          gl_FragColor = vec4(luz * luz, 1.0);
        }`,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    telas.set(mapa, nueva);
    return nueva;
  };

  // Va colgado de la propia pieza: se mueve con ella y se va con ella.
  const vestir = (pieza, encantada, armadura) => {
    if (!pieza.isMesh || pieza.pgtBrillo === true) return;
    let capa = pieza.pgtBrillo;
    const mapa = pieza.material?.map;
    if (!encantada || !mapa) {
      if (capa) capa.visible = false;
      return;
    }
    if (!capa) {
      const { Mesh, SkinnedMesh } = window.THREE;
      const material = tela(mapa, armadura);
      if (pieza.isSkinnedMesh) {
        capa = new SkinnedMesh(pieza.geometry, material);
        capa.bind(pieza.skeleton, pieza.bindMatrix);
      } else capa = new Mesh(pieza.geometry, material);
      capa.frustumCulled = pieza.frustumCulled;
      capa.name = 'pgt-brillo';
      capa.pgtBrillo = true;
      pieza.pgtBrillo = capa;
      pieza.add(capa);
    }
    capa.geometry = pieza.geometry;
    capa.material = tela(mapa, armadura);
    // Con otra medida se contaría a otra distancia y se pintaría antes que la pieza, que la taparía.
    if (pieza.isSkinnedMesh) {
      if (!pieza.boundingSphere) pieza.computeBoundingSphere();
      capa.boundingSphere = pieza.boundingSphere;
    }
    capa.visible = true;
  };
  const vestirTodo = (grupo, encantada) => grupo?.traverse((pieza) => vestir(pieza, encantada, false));

  const mirar = () => {
    const { bot, world: motor, THREE } = window;
    if (!bot?.inventory || !motor?.entities || !THREE) return;
    for (const entidad of Object.values(bot.entities)) {
      const grupo = motor.entities.entities[entidad.id];
      if (!grupo) continue;
      if (entidad.name === 'item') {
        let caido = null;
        try { caido = entidad.getDroppedItem?.(); } catch { /* aún no ha llegado qué es */ }
        vestirTodo(grupo, brilla(caido));
        continue;
      }
      if (!entidad.equipment?.some(Boolean) && !grupo.pgtBrillo) continue;
      grupo.pgtBrillo = true;
      grupo.traverse((pieza) => {
        const cual = PIEZAS[pieza.name];
        if (cual === undefined) return;
        const si = brilla(entidad.equipment?.[cual]);
        if (cual < 2) vestirTodo(pieza, si);
        else vestir(pieza, si, true);
      });
    }
    vestirTodo(motor.holdingBlock?.holdingBlock, brilla(bot.heldItem));
    vestirTodo(motor.holdingBlockLeft?.holdingBlock, brilla(bot.inventory.slots[45]));
    huecos(bot);
  };

  const pulso = () => {
    ahora.value = (performance.now() / 1000) % (VUELTA[0] * VUELTA[1] * 2);
    requestAnimationFrame(pulso);
  };
  pulso();
  setInterval(() => { try { mirar(); } catch (fallo) { console.warn('brillo', fallo); } }, CADA);
  hoja();
}

function brilla(objeto) {
  if (!objeto?.name) return false;
  const dato = (tipo) => objeto.components?.find((parte) => parte.type === tipo)?.data;
  const puesto = dato('enchantment_glint_override');
  if (puesto !== undefined) return Boolean(puesto);
  return DE_SERIE.test(objeto.name) || Boolean(dato('enchantments')?.enchantments?.length) || Boolean(dato('lodestone_tracker'));
}

// En los huecos no hay nada en tres dimensiones: el brillo se recorta con el propio dibujo del objeto.
function huecos(bot) {
  const ventana = bot.currentWindow ?? bot.inventory;
  for (const hueco of document.querySelectorAll('[data-slot]')) {
    const imagen = hueco.querySelector('.mc-inv-item-image');
    const caja = imagen?.parentElement;
    if (!caja) continue;
    // La barra de abajo cuenta siempre como en el inventario, aunque haya un cofre abierto.
    const suyo = hueco.closest('.hotbar') ? bot.inventory : ventana;
    const si = brilla(suyo.slots[Number(hueco.dataset.slot)]);
    if (caja.classList.contains('pgt-brilla') !== si) caja.classList.toggle('pgt-brilla', si);
    if (si && caja.pgtDe !== imagen.src) {
      caja.pgtDe = imagen.src;
      caja.style.setProperty('--pgt-recorte', `url("${imagen.src}")`);
    }
  }
}

async function hoja() {
  const imagen = await window.pgtOficial.imagen('textures/misc/enchanted_glint_item.png');
  if (!imagen) return;
  const lienzo = document.createElement('canvas');
  lienzo.width = imagen.width;
  lienzo.height = imagen.height;
  const mano = lienzo.getContext('2d');
  mano.drawImage(imagen, 0, 0);
  const puntos = mano.getImageData(0, 0, lienzo.width, lienzo.height);
  for (let i = 0; i < puntos.data.length; i++) puntos.data[i] = i % 4 === 3 ? 255 : ((puntos.data[i] / 255) * FUERZA) ** 2 * 255;
  mano.putImageData(puntos, 0, 0);
  const estilo = document.createElement('style');
  estilo.textContent = `
    .pgt-brilla::after {
      content: ''; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: plus-lighter;
      background: url("${lienzo.toDataURL()}") 0 0 / 800% 800%;
      -webkit-mask: var(--pgt-recorte) 0 0 / 100% 100%; mask: var(--pgt-recorte) 0 0 / 100% 100%;
      image-rendering: auto; mask-mode: alpha;
      animation: pgt-brillo-x ${VUELTA[0]}s steps(550) infinite, pgt-brillo-y ${VUELTA[1]}s steps(150) infinite;
    }
    /* En tanto por ciento, una vuelta entera son 800/700 del hueco. */
    @keyframes pgt-brillo-x { to { background-position-x: ${(-800 / 7).toFixed(3)}%; } }
    @keyframes pgt-brillo-y { to { background-position-y: ${(800 / 7).toFixed(3)}%; } }`;
  document.head.append(estilo);
}
