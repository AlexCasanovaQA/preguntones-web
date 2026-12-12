// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// Los estandartes y sus dibujos. El cliente espera los de las versiones viejas y pintaba la tela lisa: aquí se le pone a cada
// uno su tela de verdad, por delante y por detrás. El telar también sale de aquí: enseña los dibujos y cómo va quedando.
const TELAS = 'textures/entity/banner/';
const TINTES = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const COLORES = ['#f9fffe', '#f9801d', '#c74ebd', '#3ab3da', '#fed83d', '#80c71f', '#f38baa', '#474f52', '#9d9d97', '#169c9c', '#8932b8', '#3c44aa', '#835432', '#5e7c16', '#b02e26', '#1d1d21'];
const ANCHO = 20;
const ALTO = 40;
const CADA = 500;

const imagenes = new Map();
const telas = new Map();
let dibujos = [];
let grupos = {};

export default function () {
  window.pgtEstandartes = { capas: enPalabras };
  let reloj = null;
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot._client.on('registry_data', ({ id, entries }) => {
      if (/banner_pattern$/.test(id) && entries?.length) dibujos = entries.map(({ key }) => key.replace('minecraft:', ''));
    });
    bot._client.on('tags', ({ tags }) => {
      const suyos = tags?.find(({ tagType }) => /banner_pattern$/.test(tagType))?.tags;
      if (suyos) grupos = Object.fromEntries(suyos.map(({ tagName, entries }) => [tagName.replace('minecraft:', ''), entries]));
    });
    telar(bot);
    clearInterval(reloj);
    reloj = setInterval(vestir, CADA);
    bot.once('end', () => clearInterval(reloj));
  });
}

// Los que están puestos en el mundo.
function vestir() {
  for (const trozo of window.world?.scene?.children ?? []) {
    for (const estandarte of trozo.bannersContainer?.children ?? []) {
      const suyo = estandarte.userData.blockEntityReuse;
      const tela = estandarte.bannerMaterial;
      if (!suyo?.entity || !tela || tela.userData.pgt === suyo.entity) continue;
      tela.userData.pgt = suyo.entity;
      const capas = delBloque(suyo.entity);
      if (!capas.length) continue;
      const cara = estandarte.children[0];
      pintar(null, capas).then((lienzo) => {
        tela.map = textura(lienzo, estandarte.bannerTexture);
        tela.needsUpdate = true;
        const enPared = suyo.signature.startsWith('true');
        colocar(cara, enPared ? -0.348 : 0.089);
        // El del suelo se ve por los dos lados.
        if (!enPared && estandarte.children.length === 1) {
          const espalda = cara.clone();
          espalda.rotation.y = Math.PI;
          estandarte.add(espalda);
          colocar(espalda, 0.036);
        }
      });
    }
  }
}

// El cliente la deja dentro de la tela, que es un poco más gruesa: se saca a la cara de fuera.
function colocar(plano, fondo) {
  plano.position.z = fondo;
  plano.updateMatrix();
  plano.updateMatrixWorld(true);
}

function delBloque(entidad) {
  const lista = entidad.value?.patterns?.value?.value ?? [];
  return lista.map(({ pattern, color }) => [String(pattern?.value ?? '').replace('minecraft:', ''), TINTES.indexOf(color?.value)])
    .filter(([dibujo, tinte]) => dibujo && tinte >= 0);
}

function delObjeto(datos) {
  return (datos?.layers ?? []).map(({ pattern, colorId }) => [dibujos[pattern?.patternId] ?? '', colorId]).filter(([dibujo]) => dibujo);
}

function enPalabras(datos) {
  const textos = window.bot?.registry?.language ?? {};
  return delObjeto(datos).map(([dibujo, tinte]) => '§7' + (textos[`block.minecraft.banner.${dibujo}.${TINTES[tinte]}`] ?? dibujo));
}

function textura(lienzo, modelo) {
  if (!telas.has(lienzo)) {
    const nueva = new modelo.constructor(lienzo);
    nueva.magFilter = modelo.magFilter;
    nueva.minFilter = modelo.minFilter;
    nueva.colorSpace = modelo.colorSpace;
    nueva.needsUpdate = true;
    telas.set(lienzo, nueva);
  }
  return telas.get(lienzo);
}

const pintados = new Map();

// La tela: el fondo, si se pide, y encima cada dibujo con su tinte.
function pintar(fondo, capas) {
  const clave = `${fondo}|${capas.join('|')}`;
  if (!pintados.has(clave)) {
    pintados.set(clave, Promise.all(capas.map(([dibujo]) => imagen(dibujo))).then((hojas) => {
      const lienzo = document.createElement('canvas');
      lienzo.width = ANCHO;
      lienzo.height = ALTO;
      const pincel = lienzo.getContext('2d');
      if (fondo !== null) {
        pincel.fillStyle = COLORES[fondo];
        pincel.fillRect(0, 0, ANCHO, ALTO);
      }
      hojas.forEach((hoja, cual) => {
        if (!hoja) return;
        const capa = document.createElement('canvas');
        capa.width = ANCHO;
        capa.height = ALTO;
        const mano = capa.getContext('2d');
        const parte = hoja.width / 64;
        const recorte = [hoja, parte, parte, ANCHO * parte, ALTO * parte, 0, 0, ANCHO, ALTO];
        mano.drawImage(...recorte);
        mano.globalCompositeOperation = 'multiply';
        mano.fillStyle = COLORES[capas[cual][1]];
        mano.fillRect(0, 0, ANCHO, ALTO);
        mano.globalCompositeOperation = 'destination-in';
        mano.drawImage(...recorte);
        pincel.drawImage(capa, 0, 0);
      });
      return lienzo;
    }));
  }
  return pintados.get(clave);
}

function imagen(dibujo) {
  if (!imagenes.has(dibujo)) {
    imagenes.set(dibujo, window.pgtOficial.imagen(`${TELAS}${dibujo}.png`).then((hoja) => {
      if (!hoja) imagenes.delete(dibujo);
      return hoja;
    }));
  }
  return imagenes.get(dibujo);
}

function telar(bot) {
  const muestra = document.createElement('canvas');
  muestra.className = 'pgt-muestra';
  muestra.width = ANCHO;
  muestra.height = ALTO;
  const poner = (lienzo, capas, fondo) => pintar(fondo, capas).then((tela) => {
    const mano = lienzo.getContext('2d');
    mano.clearRect(0, 0, ANCHO, ALTO);
    mano.drawImage(tela, 0, 0);
  });
  let visto = null;
  window.pgtVentana.elegir(bot, /loom/, 'pgt-telar', (ventana, hoja) => {
    const [tela, tinte, molde, hecho] = ventana.slots;
    const fondo = TINTES.indexOf(tela?.name.replace('_banner', ''));
    const color = TINTES.indexOf(tinte?.name.replace('_dye', ''));
    const capasDe = (objeto) => delObjeto(objeto?.components?.find(({ type }) => type === 'banner_patterns')?.data);
    const puestas = capasDe(hecho ?? tela);
    const ahora = JSON.stringify([fondo, puestas]);
    if (!muestra.isConnected) hoja.append(muestra);
    if (ahora !== visto) {
      visto = ahora;
      muestra.hidden = fondo < 0;
      if (fondo >= 0) poner(muestra, puestas, fondo);
    }
    const grupo = molde ? `pattern_item/${molde.name.replace('_banner_pattern', '')}` : 'no_item_required';
    const llena = fondo < 0 || color < 0 || capasDe(tela).length >= 6;
    return [JSON.stringify([fondo, color, grupo, llena]), () => (llena ? [] : grupos[grupo] ?? []).map((cual) => {
      const lienzo = document.createElement('canvas');
      lienzo.width = ANCHO;
      lienzo.height = ALTO;
      poner(lienzo, [[dibujos[cual], color]], fondo);
      return { dibujo: lienzo, ficha: bot.registry.language[`block.minecraft.banner.${dibujos[cual]}.${TINTES[color]}`] ?? '' };
    })];
  });
}
