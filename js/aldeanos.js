// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente dibuja a todos los aldeanos igual, sin ropa de oficio. En el pueblo cada puesto es un aldeano, y por la ropa
// se sabe cuál. Aquí se les pone la de Minecraft, que llega por oficial.js; si no llega, se quedan como los trae el cliente.
const ROPERO = 'textures/entity/villager/';
const TIERRAS = ['desert', 'jungle', 'plains', 'savanna', 'snow', 'swamp', 'taiga'];
const OFICIOS = [null, 'armorer', 'butcher', 'cartographer', 'cleric', 'farmer', 'fisherman', 'fletcher', 'leatherworker',
  'librarian', 'mason', 'nitwit', 'shepherd', 'toolsmith', 'weaponsmith'];
const QUIEN_ES = 18;
const CADA = 700;

export default function () {
  const telas = new Map();
  const trajes = new Map();
  let piel = null;
  const tela = (cual) => {
    if (!telas.has(cual)) {
      telas.set(cual, window.pgtOficial.imagen(`${ROPERO}${cual}.png`));
    }
    return telas.get(cual);
  };

  // La piel del cliente con la ropa de su tierra y de su oficio encima, en una sola textura para todos los iguales.
  const traje = (clave, piel, capas) => {
    if (!trajes.has(clave)) {
      trajes.set(clave, Promise.all(capas.map(tela)).then((puestas) => {
        if (!puestas.some(Boolean)) return null;
        const { width, height } = piel.image;
        const lienzo = document.createElement('canvas');
        lienzo.width = width;
        lienzo.height = height;
        const pincel = lienzo.getContext('2d');
        pincel.imageSmoothingEnabled = false;
        pincel.drawImage(piel.image, 0, 0);
        for (const capa of puestas) if (capa) pincel.drawImage(capa, 0, 0, width, height);
        const textura = new window.THREE.CanvasTexture(lienzo);
        for (const dato of ['flipY', 'magFilter', 'minFilter', 'wrapS', 'wrapT', 'colorSpace', 'generateMipmaps']) textura[dato] = piel[dato];
        textura.userData = { traje: clave };
        textura.needsUpdate = true;
        return textura;
      }));
    }
    return trajes.get(clave);
  };

  // El cliente cambia la textura de cada parte cuando termina de cargarla, así que se mira siempre y se viste lo que falte.
  const vestir = async (entidad, malla) => {
    const datos = entidad.metadata?.[QUIEN_ES];
    if (!datos || typeof datos !== 'object') return;
    const partes = [];
    malla.traverse((parte) => { if (parte.isMesh && parte.material?.map?.image?.width === 64) partes.push(parte); });
    if (!partes.length) return;
    const oficio = OFICIOS[datos.villagerProfession] ?? null;
    const clave = `${datos.villagerType}-${oficio}`;
    const capas = ['type/' + (TIERRAS[datos.villagerType] ?? 'plains')];
    if (oficio) capas.push('profession/' + oficio);
    const desnuda = partes.find((parte) => !parte.material.map.userData.traje);
    if (!desnuda && partes.every((parte) => parte.material.map.userData.traje === clave)) return;
    piel ??= desnuda?.material.map;
    if (!piel) return;
    const puesto = await traje(clave, piel, capas);
    if (!puesto) return;
    for (const parte of partes) {
      if (parte.material.map === puesto) continue;
      parte.material = parte.material.clone();
      parte.material.map = puesto;
      // La luz se reparte por materiales: este es nuevo y hay que apuntarlo.
      window.world?.entityLightController?.invalidateFromDescendant(parte);
    }
  };

  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    const reloj = setInterval(() => {
      const mallas = window.world?.entities?.entities;
      if (!mallas || !window.THREE) return;
      for (const entidad of Object.values(bot.entities)) {
        if (entidad.name === 'villager' && mallas[entidad.id]) vestir(entidad, mallas[entidad.id]);
      }
    }, CADA);
    bot.once('end', () => clearInterval(reloj));
  });
}
