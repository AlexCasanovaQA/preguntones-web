// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// Hay objetos que Minecraft dibuja con dos capas, una teñida y otra encima: las pociones, la armadura de cuero, las flechas
// con efecto. El cliente solo pinta la de abajo y en blanco, y de una poción se veía un borrón. Aquí se juntan las dos en su
// textura. El tinte es uno para todas: qué poción es lo dice su ficha.
const AGUA = '#385dc6';
const CUERO = '#a06540';
const CAPAS = [
  // [la de abajo, la de encima, el tinte]
  ['potion_overlay', 'potion', AGUA],
  ['tipped_arrow_head', 'tipped_arrow_base', AGUA],
  ['leather_helmet', 'leather_helmet_overlay', CUERO],
  ['leather_chestplate', 'leather_chestplate_overlay', CUERO],
  ['leather_leggings', 'leather_leggings_overlay', CUERO],
  ['leather_boots', 'leather_boots_overlay', CUERO],
  ['leather_horse_armor', 'leather_horse_armor_overlay', CUERO],
  ['firework_star', 'firework_star_overlay', '#8a8a8a'],
];

export default function () {
  let hecha = null;
  let reloj = null;
  const mirar = () => {
    const recursos = window.appViewer?.resourcesManager?.currentResources;
    const textura = window.world?.itemsTexture;
    if (!recursos?.itemsAtlasImage || !recursos.itemsAtlasJson || !textura) return;
    if (recursos.itemsAtlasImage !== hecha) {
      const lienzo = juntar(recursos.itemsAtlasImage, recursos.itemsAtlasJson);
      recursos.itemsAtlasImage = hecha = lienzo;
      window.appViewer.resourcesManager.emit('assetsInventoryReady');
    }
    if (textura.image !== hecha) {
      textura.image = hecha;
      textura.needsUpdate = true;
    }
  };
  // El pack del servidor y el cambio de mundo rehacen la textura: se vuelve a mirar de vez en cuando.
  window.customEvents.on('mineflayerBotCreated', () => {
    clearInterval(reloj);
    reloj = setInterval(mirar, 1000);
    window.bot.once('end', () => clearInterval(reloj));
  });
}

function juntar(imagen, { textures, suSv, width, height }) {
  const lienzo = document.createElement('canvas');
  lienzo.width = imagen.width;
  lienzo.height = imagen.height;
  const pincel = lienzo.getContext('2d');
  pincel.imageSmoothingEnabled = false;
  pincel.drawImage(imagen, 0, 0);
  const sitio = (nombre) => {
    const cual = textures[nombre];
    if (!cual) return null;
    const lado = Math.round((cual.su ?? suSv) * width);
    return [Math.round(cual.u * width), Math.round(cual.v * height), lado, lado];
  };
  for (const [abajo, encima, tinte] of CAPAS) {
    const uno = sitio(abajo);
    const otro = sitio(encima);
    if (!uno || !otro) continue;
    const [x, y, lado] = uno;
    const ficha = document.createElement('canvas');
    ficha.width = ficha.height = lado;
    const mano = ficha.getContext('2d');
    mano.imageSmoothingEnabled = false;
    mano.drawImage(imagen, ...uno, 0, 0, lado, lado);
    mano.globalCompositeOperation = 'multiply';
    mano.fillStyle = tinte;
    mano.fillRect(0, 0, lado, lado);
    // Teñir pinta también lo transparente: se recorta con la forma de antes.
    mano.globalCompositeOperation = 'destination-in';
    mano.drawImage(imagen, ...uno, 0, 0, lado, lado);
    mano.globalCompositeOperation = 'source-over';
    mano.drawImage(imagen, ...otro, 0, 0, lado, lado);
    pincel.clearRect(x, y, lado, lado);
    pincel.drawImage(ficha, x, y);
  }
  return lienzo;
}
