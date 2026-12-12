// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js, que le pone delante SONIDOS, la lista de
// sonidos.json: los nombres de los sonidos de Minecraft 1.21.5 en el orden en que los numera el servidor.
//
// El cliente trae los sonidos pero casi no toca ninguno: si el servidor los pide por número no mira cuál es, y si los
// pide por nombre no quita el «minecraft:» y no los encuentra. Aquí se le da la lista y se ponen los que en Minecraft
// salen del propio juego y no del servidor: colocar, picar, abrir una puerta, recoger, los de los bloques…
const azar = Math.random;
const entre = (a, b) => a + azar() * (b - a);
const limpio = (nombre) => String(nombre).replace(/^minecraft:/, '');

// Lo que no llega a tiempo no se toca: un golpe que suena dos segundos después confunde más que ayuda.
const TARDE = 1500;
const GUARDAR = 400;
const GRANDE = 400000;

export default function () {
  const bajados = new Map();
  window.pgtSonar = sonar;

  // Cada sonido se baja una vez por partida. El cliente lo pedía de nuevo cada vez.
  function traer(direccion) {
    if (!/^https?:/.test(direccion)) return Promise.resolve(direccion);
    if (!bajados.has(direccion)) {
      const pedido = fetch(direccion, { cache: 'force-cache', credentials: 'omit', referrerPolicy: 'no-referrer' })
        .then((respuesta) => (respuesta.ok ? respuesta.blob() : Promise.reject(respuesta.status)))
        .then((trozo) => {
          if (trozo.size > GRANDE) bajados.delete(direccion);
          return URL.createObjectURL(trozo);
        });
      pedido.catch(() => bajados.delete(direccion));
      bajados.set(direccion, pedido);
      if (bajados.size > GUARDAR) {
        const [primera, vieja] = bajados.entries().next().value;
        bajados.delete(primera);
        vieja.then((local) => URL.revokeObjectURL(local), () => {});
      }
    }
    return bajados.get(direccion);
  }

  function preparar() {
    const altavoz = window.appViewer?.backend?.soundSystem;
    if (altavoz?.playSound && !altavoz.pgt) {
      altavoz.pgt = true;
      const tocar = altavoz.playSound.bind(altavoz);
      altavoz.playSound = async (sitio, direccion, volumen, tono, plazo, alcance) => {
        const pedido = performance.now();
        const margen = Math.max(plazo || 0, TARDE);
        const local = await traer(direccion).catch(() => null);
        if (!local || performance.now() - pedido > margen) return null;
        const antes = new Set(altavoz.activeSounds);
        tocar(sitio, local, volumen, tono, margen, alcance);
        return [...altavoz.activeSounds].find((uno) => !antes.has(uno)) ?? null;
      };
    }
    const mapa = window.soundMap;
    if (mapa?.getBlockSound && !mapa.pgt) {
      mapa.pgt = true;
      const suyo = mapa.getBlockSound.bind(mapa);
      mapa.getBlockSound = (bloque, que, siNo) => {
        for (const clase of [bloque, familia(bloque)]) {
          if (clase && mapa.soundsPerName[`block.${clase}.${que}`]) return `block.${clase}.${que}`;
        }
        return suyo(bloque, que, siNo);
      };
    }
    return altavoz && mapa;
  }

  // Los que son de la 1.21.5 y el cliente no tiene se leen de la lista oficial.
  let oficiales = null;
  async function nuevo(nombre, sitio, volumen, tono) {
    oficiales ??= window.pgtOficial.datos('sounds.json').catch(() => null);
    const lista = (await oficiales)?.[nombre]?.sounds;
    if (!lista?.length) return;
    let suerte = azar() * lista.reduce((suma, { weight = 1 }) => suma + weight, 0);
    const cual = lista.find(({ weight = 1 }) => (suerte -= weight) <= 0) ?? lista[0];
    const { name = cual, volume = 1, pitch = 1, type, attenuation_distance: alcance = 16 } = cual;
    if (type === 'event') { sonar(name, sitio, volumen, tono); return; }
    const trozo = await window.pgtOficial.pedir(`sounds/${limpio(name)}.ogg`);
    const altavoz = trozo && window.appViewer?.backend?.soundSystem;
    if (!altavoz || window.options.mutedSounds.includes(nombre) || !window.options.volume) return;
    const local = URL.createObjectURL(trozo);
    altavoz.playSound(sitio ?? window.bot.entity.position, local, volume * volumen, Math.min(Math.max(tono * pitch, 0.5), 2), TARDE, alcance);
    setTimeout(() => URL.revokeObjectURL(local), 10000);
  }

  // Sin sitio suena dentro de la cabeza, como los de uno mismo.
  function sonar(nombre, sitio, volumen = 1, tono = 1) {
    window.bot?.emit('soundEffectHeard', limpio(nombre), sitio, volumen, tono);
  }

  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    const oidos = new Map();
    let canciones = null;
    bot._client.on('registry_data', (datos) => {
      if (limpio(datos.id) === 'jukebox_song') canciones = datos.entries.map(({ key }) => limpio(key));
    });
    bot.once('login', () => { bot.registry.sounds ??= SONIDOS.map((name, id) => ({ id, name })); });
    bot.on('soundEffectHeard', (nombre, sitio, volumen, tono) => {
      const corto = limpio(nombre);
      oidos.set(corto, performance.now());
      if (!preparar()) return;
      if (!window.soundMap.soundsPerName[corto]) nuevo(corto, sitio, volumen, tono);
      else if (corto !== nombre) sonar(corto, sitio, volumen, tono);
    });
    bot._client.on('entity_sound_effect', ({ sound, entityId, volume, pitch }) => {
      const nombre = sound?.data?.soundName ?? SONIDOS[sound?.soundId];
      const quien = entityId === bot.entity?.id ? null : bot.entities[entityId];
      if (nombre && (quien || entityId === bot.entity?.id)) sonar(nombre, quien?.position.clone(), volume, pitch);
    });

    const tocadiscos = ponerDiscos(bot, () => canciones);
    bot._client.on('world_event', (suceso) => sucesoDelMundo(bot, suceso, tocadiscos));
    bot._client.on('collect', ({ collectedEntityId: cual }) => {
      const cosa = bot.entities[cual];
      if (!cosa) return;
      if (cosa.name === 'experience_orb') sonar('entity.experience_orb.pickup', cosa.position.clone(), 0.1, entre(0.55, 1.25));
      else sonar('entity.item.pickup', cosa.position.clone(), 0.2, entre(0.6, 3.4));
    });
    loMio(bot, (nombre) => performance.now() - (oidos.get(nombre) ?? -1e9) < 250);
    alPicar(bot);
    volando(bot);
    bot.on('physicsTick', preparar);
  });

  // ---- Lo que hace uno mismo ----
  // El servidor se lo cuenta a los demás y no a quien lo hace, porque en Minecraft ese sonido lo pone su propio juego.
  const PUERTA = [[/^iron_/, 'iron'], [/copper/, 'copper'], [/^cherry_/, 'cherry_wood'], [/^bamboo_/, 'bamboo_wood'], [/^(crimson|warped)_/, 'nether_wood'], [/./, 'wooden']];
  const CUBO = { water: 'bucket.%', lava: 'bucket.%_lava', powder_snow: 'bucket.%_powder_snow' };

  function loMio(bot, yaSono) {
    let uso = null;
    // El cliente coloca el bloque y luego se lo dice al servidor: el cambio puede llegar antes que el uso.
    let recientes = [];
    const casa = ([viejo, nuevo]) => {
      const p = nuevo.position;
      if (p.distanceTo(bot.entity.position) > 8) return;
      if (uso.sitio && Math.max(Math.abs(p.x - uso.sitio.x), Math.abs(p.y - uso.sitio.y), Math.abs(p.z - uso.sitio.z)) > 1) return;
      const que = cambio(viejo, nuevo, uso);
      if (!que || yaSono(que[0])) return;
      uso = null;
      sonar(que[0], p.offset(0.5, 0.5, 0.5), que[1], que[2]);
    };
    const mandar = bot._client.write;
    bot._client.write = function (nombre, datos, ...resto) {
      if (nombre === 'block_place' || nombre === 'use_item') {
        const ahora = performance.now();
        uso = { cuando: ahora, sitio: datos?.location ?? null, mano: bot.heldItem?.name ?? '', otra: bot.inventory?.slots?.[45]?.name ?? '' };
        for (const uno of recientes) if (uso && ahora - uno[2] < 60) casa(uno);
        recientes = [];
      }
      return mandar.call(this, nombre, datos, ...resto);
    };
    bot.on('blockUpdate', (viejo, nuevo) => {
      if (!nuevo) return;
      const ahora = performance.now();
      if (uso && ahora - uso.cuando < 700) { casa([viejo, nuevo]); return; }
      recientes.push([viejo, nuevo, ahora]);
      if (recientes.length > 8) recientes.shift();
    });
  }

  function cambio(viejo, nuevo, { mano, otra }) {
    const de = viejo?.name ?? 'air';
    const a = nuevo.name;
    const antes = viejo?.getProperties?.() ?? {};
    const ahora = nuevo.getProperties?.() ?? {};
    if (de === a) {
      if ('open' in ahora && ahora.open !== antes.open && /(door|gate)$/.test(a)) {
        const [, madera] = PUERTA.find(([forma]) => forma.test(a));
        const que = /trapdoor$/.test(a) ? 'trapdoor' : /gate$/.test(a) ? 'fence_gate' : 'door';
        const clase = que === 'fence_gate' ? (madera === 'wooden' ? 'fence_gate' : madera + '_fence_gate') : `${madera}_${que}`;
        return [`block.${clase}.${ahora.open ? 'open' : 'close'}`, 1, entre(0.9, 1)];
      }
      if (a === 'lever' && ahora.powered !== antes.powered) return ['block.lever.click', 0.3, ahora.powered ? 0.6 : 0.5];
      if (/_button$/.test(a) && ahora.powered && !antes.powered) {
        const clase = /stone/.test(a) ? 'stone' : PUERTA.find(([forma]) => forma.test(a))[1];
        return [`block.${clase}_button.click_on`, 1, 1];
      }
      if (ahora.lit && !antes.lit && 'lit' in ahora) {
        if ([mano, otra].includes('flint_and_steel')) return ['item.flintandsteel.use', 1, entre(0.8, 1.2)];
        if ([mano, otra].includes('fire_charge')) return ['item.firecharge.use', 1, entre(0.8, 1.2)];
      }
      if ('waterlogged' in ahora && ahora.waterlogged !== antes.waterlogged) return [ahora.waterlogged ? 'item.bucket.empty' : 'item.bucket.fill', 1, 1];
      if (a === 'comparator' && ahora.mode !== antes.mode) return ['block.comparator.click', 0.3, ahora.mode === 'subtract' ? 0.55 : 0.5];
      return null;
    }
    if (/bucket/.test(mano + otra)) {
      const sale = CUBO[de];
      const entra = CUBO[a];
      if (entra && (a === 'powder_snow' || Number(ahora.level) === 0)) return ['item.' + entra.replace('%', 'empty'), 1, 1];
      if (sale && !entra) return ['item.' + sale.replace('%', 'fill'), 1, 1];
    }
    if (a === 'farmland') return ['item.hoe.till', 1, 1];
    if (a === 'dirt_path') return ['item.shovel.flatten', 1, 1];
    if (/^stripped_/.test(a) && !/^stripped_/.test(de)) return ['item.axe.strip', 1, 1];
    if (/^(soul_)?fire$/.test(a)) return [[mano, otra].includes('fire_charge') ? 'item.firecharge.use' : 'item.flintandsteel.use', 1, entre(0.8, 1.2)];
    // Colocar: lo que aparece es lo que se llevaba en la mano (o su versión de pared).
    const puesto = a.replace(/wall_(?=torch|sign|banner|head|skull|hanging|fan)/, '');
    const colocado = [mano, otra].some((cosa) => cosa && (cosa === a || cosa === puesto || cosa.replace(/wall_/, '') === puesto || SIEMBRA[cosa] === a));
    if (!colocado) return null;
    if (SIEMBRA[[mano, otra].find((cosa) => SIEMBRA[cosa] === a)]) return ['item.crop.plant', 1, 1];
    return [window.soundMap.getBlockSound(a, 'place', 'block.stone.place'), 1, 0.8];
  }
  const SIEMBRA = { wheat_seeds: 'wheat', carrot: 'carrots', potato: 'potatoes', beetroot_seeds: 'beetroots', melon_seeds: 'melon_stem', pumpkin_seeds: 'pumpkin_stem', torchflower_seeds: 'torchflower_crop', pitcher_pod: 'pitcher_crop' };

  // Mientras se pica, un golpe cada cuatro pulsos.
  function alPicar(bot) {
    let picando = null;
    let pulso = 0;
    bot.on('blockBreakProgressStage', (bloque, parte) => { picando = parte === null ? null : bloque; });
    bot.on('startDigging', (bloque) => { picando = bloque ?? picando; pulso = 0; });
    for (const fin of ['diggingCompleted', 'diggingAborted', 'end']) bot.on(fin, () => { picando = null; });
    bot.on('physicsTick', () => {
      if (!picando || pulso++ % 4) return;
      sonar(window.soundMap?.getBlockSound(picando.name, 'hit', 'block.stone.hit') ?? 'block.stone.hit', picando.position.offset(0.5, 0.5, 0.5), 0.25, 0.5);
    });
  }

  // El viento de los élitros: uno solo, seguido, que sube con la velocidad.
  function volando(bot) {
    let viento = null;
    let pidiendo = false;
    let dentro = 0;
    const parar = () => { callar(viento); viento = null; dentro = 0; };
    bot.on('end', parar);
    bot.on('physicsTick', async () => {
      const vuela = bot.entity?.elytraFlying;
      if (!vuela) { if (viento) parar(); dentro = 0; return; }
      dentro += 1;
      if (!viento && !pidiendo && preparar()) {
        pidiendo = true;
        const { url } = await window.soundMap.getSoundUrl('item.elytra.flying', 1).catch(() => null) ?? {};
        const audio = url && window.options.volume ? await window.appViewer.backend.soundSystem.playSound(bot.entity.position.clone(), url, 1, 1, 4000, 16) : null;
        audio?.setLoop(true);
        viento = audio;
        pidiendo = false;
        return;
      }
      if (!viento) return;
      const rapidez = bot.entity.velocity.x ** 2 + bot.entity.velocity.y ** 2 + bot.entity.velocity.z ** 2;
      const fuerza = dentro < 20 ? 0 : Math.min(rapidez / 4, 1) * Math.min((dentro - 20) / 20, 1);
      const { x, y, z } = bot.entity.position;
      viento.position.set(x, y + 1, z);
      viento.setVolume(fuerza * (window.options.volume / 100));
      viento.setPlaybackRate(fuerza > 0.8 ? 1 + (fuerza - 0.8) : 1);
    });
  }

  function callar(audio) {
    const altavoz = window.appViewer?.backend?.soundSystem;
    if (!audio || !altavoz) return;
    try { if (audio.isPlaying) audio.stop(); } catch { /* aún no había empezado */ }
    altavoz.activeSounds.delete(audio);
    altavoz.soundVolumes.delete(audio);
    altavoz.worldRenderer.sceneOrigin.removeAndUntrack(audio);
  }

  // ---- Tocadiscos ----
  function ponerDiscos(bot, canciones) {
    const sonando = new Map();
    const clave = ({ x, y, z }) => `${x},${y},${z}`;
    const quitar = (sitio) => {
      const disco = sonando.get(clave(sitio));
      sonando.delete(clave(sitio));
      if (disco) disco.then(callar);
    };
    const todos = () => { for (const disco of sonando.values()) disco.then(callar); sonando.clear(); };
    bot.on('end', todos);
    bot.on('respawn', todos);
    return {
      quitar,
      async poner(sitio, numero) {
        quitar(sitio);
        const nombre = (canciones() ?? [])[numero];
        if (!nombre || !preparar() || !window.options.volume) return;
        const cual = await window.soundMap.getSoundUrl(`music_disc.${nombre}`, 4);
        if (!cual) return;
        const { x, y, z } = sitio;
        sonando.set(clave(sitio), window.appViewer.backend.soundSystem.playSound(bot.entity.position.clone().set(x + 0.5, y + 0.5, z + 0.5), cual.url, 4, 1, 15000, 16));
      },
    };
  }

  // ---- Sucesos del mundo ----
  // El servidor manda un número y cada juego pone su sonido. Los que faltan aquí ya los pone el cliente.
  const grave = () => entre(0.9, 1);
  const voz = () => entre(0.8, 1.2);
  const SUCESOS = {
    1000: ['block.dispenser.dispense', 1, 1], 1001: ['block.dispenser.fail', 1, 1.2], 1015: ['entity.ghast.warn', 10, voz], 1016: ['entity.ghast.shoot', 10, voz],
    1017: ['entity.ender_dragon.shoot', 10, voz], 1018: ['entity.blaze.shoot', 2, voz], 1019: ['entity.zombie.attack_wooden_door', 2, voz],
    1020: ['entity.zombie.attack_iron_door', 2, voz], 1021: ['entity.zombie.break_wooden_door', 2, voz], 1022: ['entity.wither.break_block', 2, voz],
    1025: ['entity.bat.takeoff', 0.05, voz], 1026: ['entity.zombie.infect', 2, voz], 1027: ['entity.zombie_villager.converted', 2, voz],
    1029: ['block.anvil.destroy', 1, grave], 1030: ['block.anvil.use', 1, grave], 1033: ['block.chorus_flower.grow', 1, 1], 1034: ['block.chorus_flower.death', 1, 1],
    1035: ['block.brewing_stand.brew', 1, 1], 1039: ['entity.phantom.bite', 0.3, grave], 1040: ['entity.zombie.converted_to_drowned', 2, voz],
    1041: ['entity.husk.converted_to_zombie', 2, voz], 1042: ['block.grindstone.use', 1, grave], 1043: ['item.book.page_turn', 1, grave],
    1044: ['block.smithing_table.use', 1, grave], 1045: ['block.pointed_dripstone.land', 2, grave], 1046: ['block.pointed_dripstone.drip_lava_into_cauldron', 2, grave],
    1047: ['block.pointed_dripstone.drip_water_into_cauldron', 2, grave], 1048: ['entity.skeleton.converted_to_stray', 2, voz],
    1049: ['block.crafter.craft', 1, 1], 1050: ['block.crafter.fail', 1, 1], 1051: ['entity.wind_charge.throw', 0.5, () => 0.4 / entre(0.8, 1.2)],
    1501: ['block.lava.extinguish', 0.5, () => entre(1.8, 3.4)], 1502: ['block.redstone_torch.burnout', 0.5, () => entre(1.8, 3.4)], 1503: ['block.end_portal_frame.fill', 1, 1],
    1505: ['item.bone_meal.use', 1, 1], 2006: ['entity.dragon_fireball.explode', 1, grave], 3000: ['block.end_gateway.spawn', 10, () => entre(0.56, 0.84)],
    3001: ['entity.ender_dragon.growl', 64, () => entre(0.8, 1.1)], 3003: ['item.honeycomb.wax_on', 1, 1],
  };
  // Estos se oyen en todo el mundo, a dos pasos de quien escucha y hacia donde pasan.
  const LEJOS = { 1023: ['entity.wither.spawn', 1], 1028: ['entity.ender_dragon.death', 5], 1038: ['block.end_portal.spawn', 1] };

  function sucesoDelMundo(bot, { effectId: cual, location: sitio, data: dato }, tocadiscos) {
    if (cual === 1010) { tocadiscos.poner(sitio, dato); return; }
    if (cual === 1011) { tocadiscos.quitar(sitio); return; }
    if (cual === 1009) {
      if (dato) sonar('entity.generic.extinguish_fire', centro(bot, sitio), 0.7, entre(1.2, 2));
      else sonar('block.fire.extinguish', centro(bot, sitio), 0.5, entre(1.8, 3.4));
      return;
    }
    if (cual === 1032) { sonar('block.portal.travel', undefined, 0.25, entre(0.8, 1.2)); return; }
    if (cual === 1500) { sonar(dato > 0 ? 'block.composter.fill_success' : 'block.composter.fill', centro(bot, sitio), 1, 1); return; }
    if (LEJOS[cual]) {
      const yo = bot.entity.position;
      const hacia = centro(bot, sitio).minus(yo);
      const largo = Math.hypot(hacia.x, hacia.y, hacia.z) || 1;
      sonar(LEJOS[cual][0], yo.offset((hacia.x / largo) * 2, (hacia.y / largo) * 2, (hacia.z / largo) * 2), LEJOS[cual][1], 1);
      return;
    }
    const suyo = SUCESOS[cual];
    if (suyo) sonar(suyo[0], centro(bot, sitio), suyo[1], typeof suyo[2] === 'function' ? suyo[2]() : suyo[2]);
  }
  const centro = (bot, { x, y, z }) => bot.entity.position.clone().set(x + 0.5, y + 0.5, z + 0.5);
}

// A qué suena cada bloque. El cliente solo conoce unos pocos y lo demás le sonaba a piedra.
const FAMILIAS = [
  [/^cherry_leaves$/, 'cherry_leaves'], [/azalea_leaves$/, 'azalea_leaves'], [/(_leaves|sapling|_tulip|fern|bush|flower|orchid|allium|dandelion|poppy|daisy|bluet|rose|lilac|peony|crops|wheat|carrots|potatoes|beetroots|stem|hay_block|mycelium|podzol|target|dried_kelp_block)$/, 'grass'],
  [/^cherry_/, 'cherry_wood'], [/^(stripped_)?bamboo_/, 'bamboo_wood'], [/^(stripped_)?(crimson|warped)_(stem|hyphae)$/, 'stem'], [/^(crimson|warped)_(nylium|fungus|roots)$/, 'nylium'], [/^(crimson|warped)_/, 'nether_wood'],
  [/(wool|carpet)$/, 'wool'], [/candle$/, 'candle'], [/lantern$/, (nombre) => (nombre === 'sea_lantern' ? 'glass' : /^jack/.test(nombre) ? 'wood' : 'lantern')],
  [/(glass|glass_pane|ice|glowstone|beacon|redstone_lamp)$/, 'glass'], [/(concrete_powder|^sand|^red_sand)$/, 'sand'], [/^(dirt|coarse_dirt|clay|farmland|gravel)$/, 'gravel'], [/^(grass_block|dirt_path)$/, 'grass'],
  [/copper/, 'copper'], [/^(iron_|gold_block|diamond_block|emerald_block|redstone_block|heavy_|.*rail$|hopper|bell|chain)/, (nombre) => (nombre === 'chain' ? 'chain' : 'metal')],
  [/anvil$/, 'anvil'], [/deepslate_bricks?|deepslate_tiles?/, 'deepslate_bricks'], [/polished_deepslate/, 'polished_deepslate'], [/deepslate/, 'deepslate'],
  [/polished_tuff/, 'polished_tuff'], [/tuff_bricks?/, 'tuff_bricks'], [/tuff/, 'tuff'], [/mud_bricks?/, 'mud_bricks'], [/nether_bricks?/, 'nether_bricks'], [/^nether_wart_block|^warped_wart_block/, 'wart_block'],
  [/^(netherrack|magma_block)$/, 'netherrack'], [/_nylium$/, 'nylium'], [/basalt/, 'basalt'], [/_(ore)$/, 'stone'], [/^snow/, 'snow'], [/^soul_sand$/, 'soul_sand'], [/^soul_soil$/, 'soul_soil'],
  [/^(slime_block|honey_block)$/, 'slime_block'], [/^scaffolding$/, 'scaffolding'], [/^ladder$/, 'ladder'],
  [/(planks|_log|_wood|_stairs|_slab|_fence|_fence_gate|_door|_trapdoor|_sign|_button|_pressure_plate)$/, (nombre) => (/^(stripped_)?(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|pale_oak)_/.test(nombre) ? 'wood' : 'stone')],
  [/(chest|barrel|bookshelf|crafting_table|cartography_table|fletching_table|smithing_table|loom|lectern|composter|campfire|beehive|bee_nest|_bed|_banner|torch|note_block|jukebox|daylight_detector|pumpkin|melon|mushroom_block|mushroom_stem|painting|item_frame)$/, 'wood'],
];
const vistas = new Map();
function familia(bloque) {
  if (!vistas.has(bloque)) {
    const [, clase] = FAMILIAS.find(([forma]) => forma.test(bloque)) ?? [];
    vistas.set(bloque, typeof clase === 'function' ? clase(bloque) : clase ?? 'stone');
  }
  return vistas.get(bloque);
}
