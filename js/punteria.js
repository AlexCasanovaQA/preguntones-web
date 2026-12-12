// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// A qué se apunta y qué pasa al pulsar, con las reglas de Minecraft. El cliente dejaba llegar más lejos de la cuenta (y el
// antitrampas lo anotaba), contaba como blanco los objetos del suelo y no veía las figuras que se pulsan, como PEPE.
const ALCANCE = { bloque: 4.5, criatura: 3, creativo: 5 };

// Lo que se atraviesa con la mano: ni se golpea ni se usa.
const NO_SE_TOCA = /^(item|experience_orb|eye_of_ender|fishing_bobber|firework_rocket|area_effect_cloud|evoker_fangs|lightning_bolt|marker|ominous_item_spawner|llama_spit|small_fireball|dragon_fireball|wither_skull|(text|item|block)_display|.*arrow|trident|snowball|egg|ender_pearl|experience_bottle|.*potion)$/;

// Lo que responde al clic derecho. Con cualquier otra criatura delante, se usa lo que se lleva en la mano.
const RESPONDE = /^(villager|wandering_trader|interaction|item_frame|glow_item_frame|armor_stand|leash_knot|allay|strider|.*(boat|raft|minecart|horse|llama|ghast)|donkey|mule|camel)$/;
const ANIMAL = /^(pig|cow|mooshroom|sheep|chicken|rabbit|wolf|cat|ocelot|fox|panda|parrot|bee|turtle|goat|axolotl|frog|sniffer|armadillo|hoglin|horse)$/;
const SIN_COMER = /^(bow|crossbow|shield|trident|spyglass|goat_horn|ender_pearl|snowball|egg|fishing_rod|wind_charge|mace|.*sword|.*potion|experience_bottle)$/;

// Lo que se usa manteniendo el clic, y lo que hace algo con solo pulsar. Lo demás no hace nada y pasa el turno a la otra
// mano: así se levanta el escudo llevando la espada.
const DURA = /^(bow|crossbow|shield|trident|spyglass|goat_horn|brush|potion|milk_bucket|ominous_bottle)$/;
const AL_MOMENTO = /^(snowball|egg|(blue|brown)_egg|ender_(pearl|eye)|wind_charge|experience_bottle|(splash|lingering)_potion|fishing_rod|.*_on_a_stick|.*bucket|.*(boat|raft|book|map|bundle|spawn_egg)|.*_(helmet|chestplate|leggings|boots)|elytra)$/;
const SIEMPRE_SE_COME = /^(golden_apple|enchanted_golden_apple|chorus_fruit|honey_bottle|suspicious_stew)$/;
const YA_ESTA = 9;
const SEGUNDA_MANO = 45;

// Los bloques que se abren o se mueven al pulsarlos: entonces no se usa lo que se lleva en la mano.
const SE_PULSA = /(chest|shulker_box|furnace|smoker|_table|anvil|button|door|trapdoor|fence_gate|_bed|candle_cake)$|^(barrel|hopper|dispenser|dropper|brewing_stand|beacon|grindstone|stonecutter|loom|lever|repeater|comparator|daylight_detector|note_block|bell|lectern|crafter|decorated_pot|cake)$/;

// Los datos de una criatura, por su número en la 1.21.5.
const DATO = { postura: 6, ancho: 8, alto: 9, soporte: 15, cria: 16 };

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot.once('login', () => {
      const poner = () => {
        if (!bot.mouse) return false;
        punteria(bot);
        return true;
      };
      if (poner()) return;
      const reloj = setInterval(() => { if (poner()) clearInterval(reloj); }, 100);
      bot.once('end', () => clearInterval(reloj));
    });
  });
}

function punteria(bot) {
  const raton = bot.mouse;
  const creativo = () => bot.game.gameMode === 'creative';

  const verBloque = bot.blockAtCursor.bind(bot);
  // El cliente pide siempre 5. En Minecraft se llega a 4 y medio, y a 5 solo en creativo.
  bot.blockAtCursor = (lejos = 256, cual = null) => verBloque(lejos === 5 && !creativo() ? ALCANCE.bloque : lejos, cual);

  impulso(bot, raton);

  const donde = seguir(bot);
  let golpe = null;
  raton.getCachedRaycastEntity = function () {
    if (!bot.entity) return null;
    if (this.entityRaycastCache?.tick !== this.tick) {
      golpe = apuntada(bot, creativo() ? ALCANCE.creativo : ALCANCE.criatura, donde);
      this.entityRaycastCache = { tick: this.tick, entity: golpe?.entidad ?? null };
    }
    return this.entityRaycastCache.entity;
  };

  // Como en Minecraft: se dice en qué punto se ha tocado, y si la criatura no responde, se usa lo de la mano.
  raton.activateEntity = function (criatura) {
    const sneaking = bot.getControlState('sneak');
    const { x, y, z } = golpe?.entidad === criatura ? golpe.donde : { x: 0, y: 0, z: 0 };
    bot.emit('botArmSwingStart', 'right');
    bot.emit('botArmSwingEnd', 'right');
    bot._client.write('use_entity', { target: criatura.id, mouse: 2, x, y, z, sneaking, hand: 0 });
    bot._client.write('use_entity', { target: criatura.id, mouse: 0, sneaking, hand: 0 });
    const llevo = bot.heldItem;
    const nombre = criatura.name ?? '';
    if (!llevo || RESPONDE.test(nombre) || (ANIMAL.test(nombre) && !SIN_COMER.test(llevo.name))) {
      bot.swingArm('right');
      return;
    }
    if (!bot.registry.blocksByName[llevo.name]) this.startUsingItem(llevo, false);
  };

  const alUsar = (objeto) => {
    if (objeto.name === 'crossbow' && objeto.componentMap?.get('charged_projectiles')?.data?.projectiles?.length) return 'hecho';
    if (DURA.test(objeto.name) || SIEMPRE_SE_COME.test(objeto.name)) return 'dura';
    if (bot.registry.foodsByName?.[objeto.name]) return bot.food < 20 || creativo() ? 'dura' : 'nada';
    return AL_MOMENTO.test(objeto.name) ? 'hecho' : 'nada';
  };
  const empezar = raton.startUsingItem;
  raton.startUsingItem = function (objeto, segunda) {
    if (this.itemBeingUsed || this.seAbre) return;
    const que = alUsar(objeto);
    if (que === 'dura') { empezar.call(this, objeto, segunda); return; }
    bot.activateItem(segunda);
    window.customEvents.emit('activateItem', objeto, segunda ? SEGUNDA_MANO : bot.quickBarSlot, segunda);
    bot.usingHeldItem = false;
    const otra = bot.inventory.slots[SEGUNDA_MANO];
    if (que === 'nada' && !segunda && otra) this.startUsingItem(otra, true);
  };
  const acabar = () => { raton.itemBeingUsed = null; bot.usingHeldItem = false; };
  bot._client.on('entity_status', ({ entityId, entityStatus }) => {
    if (entityId !== bot.entity?.id || entityStatus !== YA_ESTA || !raton.itemBeingUsed) return;
    const { item, isOffhand } = raton.itemBeingUsed;
    bot.emit('stopUsingItem', item, isOffhand ? SEGUNDA_MANO : bot.quickBarSlot, isOffhand);
    acabar();
  });

  const usar = raton.updatePlaceInteract;
  raton.updatePlaceInteract = function (bloque) {
    const uso = this.itemBeingUsed;
    if (uso && !uso.isOffhand && bot.heldItem?.name !== uso.name) acabar();
    // Mientras se come o se tensa el arco no se hace nada más con las manos.
    if (this.itemBeingUsed) { this.rightClickDelay = 0; return; }
    this.seAbre = Boolean(bloque) && SE_PULSA.test(bloque.name) && !/^iron_/.test(bloque.name) && !bot.getControlState('sneak');
    try { usar.call(this, bloque); } finally { this.seAbre = false; }
  };

  const poner = raton.placeBlock;
  raton.placeBlock = function (bloque, cara, donde, segunda, ...resto) {
    const llevo = bot.heldItem;
    if (segunda) {
      const otra = bot.inventory.slots[SEGUNDA_MANO];
      if (!otra || this.itemBeingUsed || this.seAbre || (llevo && (bot.registry.blocksByName[llevo.name] || alUsar(llevo) !== 'nada'))) return undefined;
    }
    const quieta = !segunda && llevo && !this.seAbre && alUsar(llevo) === 'dura';
    if (!quieta) return poner.call(this, bloque, cara, donde, segunda, ...resto);
    const mover = bot.swingArm;
    bot.swingArm = () => {};
    try { return poner.call(this, bloque, cara, donde, segunda, ...resto); } finally { bot.swingArm = mover; }
  };
}

// El tridente con Impulso: al soltarlo en el agua o bajo la lluvia sale uno detrás. Minecraft deja esa cuenta al juego de
// cada uno, y el cliente no la echaba.
const SE_TENSA = 10;
const SALTO = 1.1999999;
function impulso(bot, raton) {
  let desde = 0;
  bot.on('startUsingItem', () => { desde = raton.tick; });
  bot.on('stopUsingItem', (objeto) => {
    if (objeto?.name !== 'trident' || raton.tick - desde < SE_TENSA || bot.vehicle) return;
    const { id } = bot.registry.enchantmentsByName.riptide;
    const nivel = objeto.componentMap?.get('enchantments')?.data?.enchantments?.find((uno) => uno.id === id)?.level;
    const yo = bot.entity;
    if (!nivel || !(yo.isInWater || lloviendo(bot))) return;
    const fuerza = 1.5 + 0.75 * (nivel - 1);
    const llano = Math.cos(yo.pitch) * fuerza;
    yo.velocity.translate(-Math.sin(yo.yaw) * llano, Math.sin(yo.pitch) * fuerza, -Math.cos(yo.yaw) * llano);
    if (!yo.onGround) return;
    const techo = bot.blockAt(yo.position.offset(0, 2.2, 0), false);
    if (techo?.boundingBox === 'empty') yo.position.y += SALTO;
  });
}

function lloviendo(bot) {
  if (!(bot.rainState > 0.2)) return false;
  const aqui = bot.entity.position;
  const clima = bot.blockAt(aqui)?.biome;
  if (!clima || clima.has_precipitation === false || clima.temperature < 0.15) return false;
  const arriba = bot.game.minY + bot.game.height;
  for (let alto = 2; aqui.y + alto < arriba; alto += 1) {
    const bloque = bot.blockAt(aqui.offset(0, alto, 0), false);
    if (bloque && bloque.boundingBox !== 'empty') return false;
  }
  return true;
}

// En Minecraft una criatura tarda tres pulsos en llegar a donde dice el servidor, y se apunta a donde se la ve. El cliente
// apuntaba a donde va a estar, y con un monstruo que se acerca o se aleja eso falla el golpe.
const PASOS = 3;
function seguir(bot) {
  const viajes = new Map();
  bot.on('entityMoved', ({ id, position }) => {
    const viaje = viajes.get(id);
    if (viaje) viaje.faltan = PASOS;
    else viajes.set(id, { sitio: position.clone(), faltan: 0 });
  });
  bot.on('entityGone', ({ id }) => viajes.delete(id));
  bot.on('respawn', () => viajes.clear());
  bot.on('physicsTickBegin', () => {
    for (const [id, viaje] of viajes) {
      const meta = bot.entities[id]?.position;
      if (!meta || viaje.faltan <= 0) continue;
      for (const eje of ['x', 'y', 'z']) viaje.sitio[eje] += (meta[eje] - viaje.sitio[eje]) / viaje.faltan;
      viaje.faltan -= 1;
    }
  });
  return ({ id, position }) => viajes.get(id)?.sitio ?? position;
}

// La criatura más cercana en la línea de la mirada, si no hay un bloque antes.
function apuntada(bot, alcance, donde) {
  const yo = bot.entity;
  const ojos = yo.position.offset(0, bot.getControlState('sneak') ? 1.27 : 1.62, 0);
  const hacia = {
    x: -Math.sin(yo.yaw) * Math.cos(yo.pitch),
    y: Math.sin(yo.pitch),
    z: -Math.cos(yo.yaw) * Math.cos(yo.pitch),
  };
  let cerca = alcance;
  const bloque = bot.blockAtCursor(alcance);
  if (bloque?.intersect) cerca = Math.min(cerca, bloque.intersect.distanceTo(ojos));
  let cual = null;
  for (const otra of Object.values(bot.entities)) {
    if (otra === yo || !otra.position || otra === bot.vehicle || otra.vehicle === yo || (bot.vehicle && otra.vehicle === bot.vehicle)) continue;
    const caja = tamano(otra);
    if (!caja) continue;
    const mitad = caja.ancho / 2;
    const lejos = corta(ojos, hacia, donde(otra), mitad, caja.alto);
    if (lejos !== null && lejos <= cerca) { cerca = lejos; cual = otra; }
  }
  if (!cual) return null;
  const { x, y, z } = donde(cual);
  return {
    entidad: cual,
    donde: { x: ojos.x + hacia.x * cerca - x, y: ojos.y + hacia.y * cerca - y, z: ojos.z + hacia.z * cerca - z },
  };
}

function tamano(criatura) {
  const { name, metadata = [] } = criatura;
  if (!name || NO_SE_TOCA.test(name)) return null;
  if (name === 'interaction') return { ancho: metadata[DATO.ancho] ?? 1, alto: metadata[DATO.alto] ?? 1 };
  let { width: ancho, height: alto } = criatura;
  if (!ancho || !alto) return null;
  if (name === 'player') return { ancho: 0.6, alto: { 5: 1.5, 1: 0.6, 3: 0.6, 4: 0.6 }[metadata[DATO.postura]] ?? 1.8 };
  if (name === 'armor_stand') {
    const soporte = Number(metadata[DATO.soporte]) || 0;
    if (soporte & 16) return null;
    return soporte & 1 ? { ancho: 0.25, alto: 0.9875 } : { ancho: 0.5, alto: 1.975 };
  }
  if (/^(slime|magma_cube)$/.test(name)) {
    const talla = Number(metadata[DATO.cria]) || 1;
    return { ancho: 0.52 * talla, alto: 0.52 * talla };
  }
  if (metadata[DATO.cria] === true) { ancho /= 2; alto /= 2; }
  return { ancho, alto };
}

// A qué distancia entra la mirada en la caja; null si no la toca.
function corta(ojos, hacia, sitio, mitad, alto) {
  let entra = 0;
  let sale = Infinity;
  for (const [eje, menos, mas] of [['x', mitad, mitad], ['y', 0, alto], ['z', mitad, mitad]]) {
    const cara = sitio[eje] - menos;
    const otra = sitio[eje] + mas;
    if (Math.abs(hacia[eje]) < 1e-9) {
      if (ojos[eje] < cara || ojos[eje] > otra) return null;
      continue;
    }
    const a = (cara - ojos[eje]) / hacia[eje];
    const b = (otra - ojos[eje]) / hacia[eje];
    entra = Math.max(entra, Math.min(a, b));
    sale = Math.min(sale, Math.max(a, b));
  }
  return entra <= sale ? entra : null;
}
