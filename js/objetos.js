// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// La ficha de un objeto: lo que sale al pasar por encima. El cliente solo enseña el nombre, así que se le pone todo en el
// nombre, una línea debajo de otra: los encantamientos, el efecto de una poción, la descripción y lo que hace un arma.
const CLAVES = { black: '0', dark_blue: '1', dark_green: '2', dark_aqua: '3', dark_red: '4', dark_purple: '5', gold: '6', gray: '7', dark_gray: '8', blue: '9', green: 'a', aqua: 'b', red: 'c', light_purple: 'd', yellow: 'e', white: 'f' };
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

// Las pociones de la 1.21.5, por su número.
const POCIONES = ('water mundane thick awkward night_vision long_night_vision invisibility long_invisibility leaping long_leaping strong_leaping '
  + 'fire_resistance long_fire_resistance swiftness long_swiftness strong_swiftness slowness long_slowness strong_slowness turtle_master '
  + 'long_turtle_master strong_turtle_master water_breathing long_water_breathing healing strong_healing harming strong_harming poison '
  + 'long_poison strong_poison regeneration long_regeneration strong_regeneration strength long_strength strong_strength weakness '
  + 'long_weakness luck slow_falling long_slow_falling wind_charged weaving oozing infested').split(' ');
const CON_POCION = /^(potion|splash_potion|lingering_potion|tipped_arrow)$/;

// Daño y golpes por segundo de cada arma, y armadura de cada pieza, que Minecraft lleva dentro y el servidor no manda.
const MATERIALES = ['wooden', 'stone', 'iron', 'golden', 'diamond', 'netherite'];
const ARMAS = {
  sword: [[4, 5, 6, 4, 7, 8], [1.6, 1.6, 1.6, 1.6, 1.6, 1.6]],
  axe: [[7, 9, 9, 7, 9, 10], [0.8, 0.8, 0.9, 1, 1, 1]],
  pickaxe: [[2, 3, 4, 2, 5, 6], [1.2, 1.2, 1.2, 1.2, 1.2, 1.2]],
  shovel: [[2.5, 3.5, 4.5, 2.5, 5.5, 6.5], [1, 1, 1, 1, 1, 1]],
  hoe: [[1, 1, 1, 1, 1, 1], [1, 2, 3, 1, 4, 4]],
};
const SUELTAS = { trident: [9, 1.1], mace: [6, 0.6] };
const ATAQUE = 2;
const VELOCIDAD = 4;
const PIEZAS = ['helmet', 'chestplate', 'leggings', 'boots'];
const ARMADURAS = { leather: [1, 3, 2, 1], chainmail: [2, 5, 4, 1], iron: [2, 6, 5, 2], golden: [2, 5, 3, 1], diamond: [3, 8, 6, 3], netherite: [3, 8, 6, 3], turtle: [2, 0, 0, 0] };

export default function () {
  window.pgtVentana = { hojaEnVentana, elegir, plano };
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    ordenarEncantamientos(bot);
    for (const paquete of ['window_items', 'set_slot', 'set_player_inventory', 'set_cursor_item']) {
      bot._client.prependListener(paquete, (datos) => {
        for (const objeto of [...(datos.items || []), datos.item, datos.contents, datos.carriedItem]) describir(objeto, bot);
      });
    }
    comerciar(bot);
    cortar(bot);
    // Al yunque le falta esto para mandar el nombre que se escribe.
    bot.on('windowOpen', (ventana) => { if (/anvil/.test(ventana.type)) ventana.rename ??= () => {}; });
  });
}

// El servidor numera los encantamientos a su manera y lo dice al entrar. El cliente usaba su lista, que tiene uno menos: a
// partir de ahí salían todos corridos, y Filo se leía Toque de seda.
function ordenarEncantamientos(bot) {
  let orden = null;
  bot._client.on('registry_data', ({ id, entries }) => {
    if (/^(minecraft:)?enchantment$/.test(id) && entries?.length) orden = entries.map(({ key }) => key.replace('minecraft:', ''));
  });
  const ordenar = () => {
    if (!orden || !bot.registry) return;
    const conocidos = { ...bot.registry.enchantmentsByName };
    const lista = orden.map((name, id) => {
      const uno = conocidos[name] ?? { name, displayName: name.replace(/_/g, ' '), maxLevel: 3 };
      uno.id = id;
      return uno;
    });
    const listas = new Set([bot.registry, window.loadedData, window.mcData].filter(Boolean));
    for (const registro of listas) {
      if (!registro.enchantments) continue;
      for (const id of Object.keys(registro.enchantments)) delete registro.enchantments[id];
      lista.forEach((uno, id) => { registro.enchantments[id] = uno; registro.enchantmentsByName[uno.name] = uno; });
      registro.enchantmentsArray?.splice(0, registro.enchantmentsArray.length, ...lista);
    }
  };
  bot._client.prependListener('login', ordenar);
  bot.once('login', ordenar);
}

function describir(objeto, bot) {
  const partes = objeto?.components;
  const nombre = bot.registry.items[objeto?.itemId]?.name;
  // En creativo el objeto vuelve al servidor tal como se ve: no se toca.
  if (!partes || !nombre || bot.game?.gameMode === 'creative') return;
  const textos = bot.registry.language;
  const dato = (tipo) => partes.find((parte) => parte.type === tipo)?.data;
  const lineas = [
    ...encantamientos(dato('enchantments'), bot),
    ...encantamientos(dato('stored_enchantments'), bot),
    ...(window.pgtEstandartes?.capas(dato('banner_patterns')) ?? []),
    ...[].concat(dato('lore') ?? []).map((linea) => enClave(linea, '§7', textos)),
    ...fuerza(nombre, dato('attribute_modifiers'), textos),
  ];
  let titulo = dato('custom_name') ?? dato('item_name');
  titulo = titulo === undefined ? null : enClave(titulo, '§f', textos);
  const pocion = CON_POCION.test(nombre) ? POCIONES[dato('potion_contents')?.potionId] : null;
  if (pocion) {
    const base = pocion.replace(/^(long|strong)_/, '');
    titulo ??= textos[`item.minecraft.${nombre}.effect.${base}`] ?? null;
    if (pocion.startsWith('long_')) lineas.unshift('§9Dura más');
    if (pocion.startsWith('strong_')) lineas.unshift('§9Más fuerte');
  }
  if (!lineas.length && !pocion) return;
  titulo ??= (dato('enchantments')?.enchantments?.length ? '§b' : '') + (bot.registry.items[objeto.itemId].displayName ?? '');
  objeto.components = partes.filter(({ type }) => type !== 'lore' && type !== 'custom_name');
  // Dentro de un texto con forma el cliente respeta los colores; suelto, los quita.
  objeto.components.push({ type: 'custom_name', data: JSON.stringify({ text: [titulo, ...lineas].join('\n') }) });
}

// Comerciar con un aldeano: el cliente abre la ventana pero no enseña las ofertas. Se pintan en su hueco, a la izquierda.
// Al pulsar una, el servidor pone los objetos en su sitio y se recoge el resultado, como en Minecraft.
function comerciar(bot) {
  const { hoja, poner, senalar } = hojaEnVentana(bot, 276);
  const lista = document.createElement('div');
  lista.className = 'pgt-tratos';
  hoja.append(lista);
  let tratos = [];
  let numero = null;
  let elegido = -1;
  const hueco = (objeto, cantidad, antes) => {
    const caja = document.createElement('span');
    caja.className = 'pgt-hueco';
    caja.append(dibujo(objeto.nombre, bot));
    for (const [cuanto, clase] of [[antes, 'pgt-antes'], [cantidad, 'pgt-cuantos']]) {
      if (!cuanto || (cuanto === 1 && clase === 'pgt-cuantos' && !antes)) continue;
      const letra = document.createElement('b');
      letra.className = clase;
      letra.textContent = cuanto;
      caja.append(letra);
    }
    senalar(caja, objeto.ficha);
    return caja;
  };
  const pintar = () => {
    lista.replaceChildren(...tratos.map((trato, cual) => {
      const fila = document.createElement('button');
      fila.type = 'button';
      fila.className = 'pgt-trato';
      fila.classList.toggle('pgt-elegido', cual === elegido);
      fila.classList.toggle('pgt-agotado', trato.agotado);
      const flecha = document.createElement('i');
      fila.append(hueco(trato.precio, trato.cuesta, trato.cuesta === trato.precio.cuantos ? 0 : trato.precio.cuantos));
      if (trato.ademas) fila.append(hueco(trato.ademas, trato.ademas.cuantos));
      fila.append(flecha, hueco(trato.da, trato.da.cuantos));
      fila.addEventListener('click', () => {
        elegido = cual;
        bot._client.write('select_trade', { slot: cual });
        pintar();
      });
      return fila;
    }));
  };
  bot._client.on('trade_list', ({ windowId, trades }) => {
    tratos = (trades || []).map((trato) => {
      const precio = leer(trato.inputItem1, bot);
      const subida = Math.max(0, Math.floor(precio.cuantos * trato.demand * trato.priceMultiplier));
      return {
        precio,
        cuesta: Math.min(Math.max(precio.cuantos + subida + trato.specialPrice, 1), bot.registry.items[trato.inputItem1.itemId]?.stackSize ?? 64),
        ademas: trato.inputItem2 ? leer(trato.inputItem2, bot) : null,
        da: leer(trato.outputItem, bot),
        agotado: trato.tradeDisabled || trato.nbTradeUses >= trato.maximumNbTradeUses,
      };
    });
    if (numero !== windowId) elegido = -1;
    numero = windowId;
    pintar();
    poner(windowId);
  });
}

// El cortapiedras tampoco enseña qué se puede sacar. La lista la manda el servidor al entrar y va por orden.
function cortar(bot) {
  let recetas = [];
  bot._client.on('declare_recipes', ({ stoneCutterRecipes }) => { recetas = stoneCutterRecipes || []; });
  elegir(bot, /stonecutter/, 'pgt-corte', (ventana) => {
    const piedra = ventana.slots[0];
    return [piedra?.type ?? 0, () => recetas.filter(({ input }) => input.ids?.includes(piedra?.type)).map(({ slotDisplay }) => {
      const objeto = leer(slotDisplay.data?.itemId === undefined ? { itemId: slotDisplay.data } : slotDisplay.data, bot);
      return { dibujo: dibujo(objeto.nombre, bot), ficha: objeto.ficha, cuantos: objeto.cuantos };
    })];
  });
}

// Una rejilla para elegir dentro de una ventana: el servidor hace lo demás. «opciones» dice de qué depende y cuáles son.
function elegir(bot, tipo, clase, opciones) {
  const { hoja, poner, senalar } = hojaEnVentana(bot, 176);
  const rejilla = document.createElement('div');
  rejilla.className = `pgt-rejilla ${clase}`;
  hoja.append(rejilla);
  bot.on('windowOpen', (ventana) => {
    if (!tipo.test(ventana.type)) return;
    let antes = null;
    poner(ventana.id, () => {
      const [clave, cuales] = opciones(ventana, hoja);
      if (clave === antes) return;
      antes = clave;
      rejilla.replaceChildren(...cuales().map(({ dibujo: imagen, ficha, cuantos }, cual) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.append(imagen);
        if (cuantos > 1) {
          const letra = document.createElement('b');
          letra.textContent = cuantos;
          boton.append(letra);
        }
        boton.addEventListener('click', () => {
          rejilla.querySelector('.pgt-elegido')?.classList.remove('pgt-elegido');
          boton.classList.add('pgt-elegido');
          bot._client.write('enchant_item', { windowId: ventana.id, enchantment: cual });
        });
        senalar(boton, ficha);
        return boton;
      }));
    });
  });
}

// Una hoja nuestra encima de una ventana del cliente, del mismo tamaño y en píxeles de Minecraft (--punto).
function hojaEnVentana(bot, ancho) {
  const hoja = document.createElement('div');
  hoja.className = 'pgt-hoja-ventana';
  const nota = document.createElement('div');
  nota.className = 'pgt-ficha';
  let numero = null;
  let reloj = null;
  const quitar = () => {
    clearInterval(reloj);
    hoja.remove();
    nota.remove();
    numero = null;
  };
  const poner = (id, alMirar) => {
    const mirar = () => {
      if (bot.currentWindow?.id !== numero) return quitar();
      const ventana = document.querySelector('.mc-inv-overlay-window .mc-inv-root');
      if (!ventana) return;
      alMirar?.();
      const { left, top, width } = ventana.getBoundingClientRect();
      hoja.style.setProperty('--punto', `${width / ancho}px`);
      hoja.style.left = `${left}px`;
      hoja.style.top = `${top}px`;
      if (!hoja.isConnected) document.body.append(hoja, nota);
    };
    clearInterval(reloj);
    numero = id;
    nota.replaceChildren();
    reloj = setInterval(mirar, 100);
    mirar();
  };
  const senalar = (sitio, texto) => {
    sitio.addEventListener('pointerenter', () => {
      const caja = sitio.getBoundingClientRect();
      nota.replaceChildren(...aColores(texto));
      nota.style.left = `${caja.right + 8}px`;
      nota.style.top = `${caja.top}px`;
    });
    sitio.addEventListener('pointerleave', () => nota.replaceChildren());
  };
  for (const gesto of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu', 'wheel', 'touchstart', 'touchend']) {
    hoja.addEventListener(gesto, (suceso) => suceso.stopPropagation(), { passive: true });
  }
  bot.on('windowClose', quitar);
  bot.once('end', quitar);
  return { hoja, poner, senalar };
}

function leer(objeto, bot) {
  const nombre = bot.registry.items[objeto.itemId]?.name ?? '';
  const suyo = { ...objeto };
  describir(suyo, bot);
  const puesto = suyo.components?.find(({ type }) => type === 'custom_name')?.data;
  let ficha = bot.registry.items[objeto.itemId]?.displayName ?? nombre;
  if (puesto !== undefined) {
    try { ficha = JSON.parse(puesto).text; } catch { ficha = enClave(puesto, '§f', bot.registry.language); }
  }
  return { nombre, cuantos: objeto.itemCount, ficha };
}

const TINTAS = { 0: '#000', 1: '#00a', 2: '#0a0', 3: '#0aa', 4: '#a00', 5: '#a0a', 6: '#fa0', 7: '#aaa', 8: '#555', 9: '#55f', a: '#5f5', b: '#5ff', c: '#f55', d: '#f5f', e: '#ff5', f: '#fff' };

function aColores(texto) {
  return texto.split('\n').map((renglon) => {
    const linea = document.createElement('div');
    for (const trozo of renglon.split('§')) {
      const tinta = TINTAS[trozo[0]];
      const parte = document.createElement('span');
      parte.textContent = tinta ? trozo.slice(1) : trozo;
      if (tinta) parte.style.color = tinta;
      linea.append(parte);
    }
    return linea;
  });
}

// El dibujo de un objeto, de las texturas que ya tiene el cliente: plano si es un objeto y en cubo si es un bloque.
const OTRO_DIBUJO = { potion: 'potion_overlay', splash_potion: 'potion_overlay', lingering_potion: 'potion_overlay', tipped_arrow: 'tipped_arrow_head', crossbow: 'crossbow_standby', compass: 'compass_16', clock: 'clock_00' };

// El dibujo plano de un objeto o de un lado de un bloque: de ahí salen los trocitos al romper, correr o estallar.
function plano(nombre, bot) {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 16;
  const { objeto, lados } = recortes(nombre);
  const trozo = bot.registry.blocksByName[nombre] ? lados ?? objeto : objeto ?? lados;
  if (!trozo) return null;
  lienzo.getContext('2d').drawImage(...trozo, 0, 0, 16, 16);
  return lienzo;
}

function recortes(nombre) {
  const { itemsAtlasImage, itemsAtlasJson, blocksAtlasImage, blocksAtlasJson } = window.appViewer.resourcesManager.currentResources;
  const recorte = (hoja, json, cual) => {
    const sitio = json?.textures[cual];
    if (!sitio) return null;
    const lado = Math.round((sitio.su ?? json.suSv) * json.width);
    return [hoja, Math.round(sitio.u * json.width), Math.round(sitio.v * json.height), Math.min(lado, 16), Math.min(lado, 16)];
  };
  const cara = (...nombres) => nombres.map((cual) => recorte(blocksAtlasImage, blocksAtlasJson, cual)).find(Boolean);
  const base = nombre.replace(/_(carpet|bed|banner|wall|stairs|slab)$/, (_, forma) => (/carpet|bed|banner/.test(forma) ? '_wool' : ''));
  return {
    objeto: recorte(itemsAtlasImage, itemsAtlasJson, OTRO_DIBUJO[nombre] ?? nombre),
    lados: nombre === 'grass_block' ? cara('dirt') : cara(`${base}_side`, `${base}_front`, base, `${base}s`, `${base}_planks`),
    arriba: cara(`${base}_top`, base),
  };
}

function dibujo(nombre, bot) {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 32;
  const mano = lienzo.getContext('2d');
  mano.imageSmoothingEnabled = false;
  const { objeto, lados, arriba } = recortes(nombre);
  if (objeto) {
    mano.drawImage(...objeto, 0, 0, 32, 32);
    return lienzo;
  }
  if (!lados) return lienzo;
  if (bot.registry.blocksByName[nombre]?.boundingBox === 'empty') {
    mano.drawImage(...lados, 0, 0, 32, 32);
    return lienzo;
  }
  for (const [luz, imagen, ...forma] of [
    [1, arriba ?? lados, 14 / 16, 7 / 16, -14 / 16, 7 / 16, 16, 1],
    [0.8, lados, 14 / 16, 7 / 16, 0, 16 / 16, 2, 8],
    [0.6, lados, 14 / 16, -7 / 16, 0, 16 / 16, 16, 15],
  ]) {
    mano.setTransform(...forma);
    mano.filter = `brightness(${luz})`;
    mano.drawImage(...imagen, 0, 0, 16, 16);
  }
  return lienzo;
}

function encantamientos(datos, bot) {
  return (datos?.enchantments ?? []).map(({ id, level }) => {
    const { name, displayName, maxLevel } = bot.registry.enchantments[id] ?? {};
    const color = /_curse$|^(binding|vanishing)/.test(name) ? '§c' : '§7';
    return color + (displayName ?? name ?? '') + (level === 1 && maxLevel === 1 ? '' : ' ' + (ROMANOS[level] ?? level));
  });
}

function fuerza(nombre, propios, textos) {
  const numero = (valor) => String(Math.round(valor * 100) / 100).replace('.', ',');
  if (propios) {
    // Las piezas de la Forja traen lo suyo escrito: a eso se le suma lo de cualquier mano vacía.
    const suma = (cual, base) => propios.filter(({ typeId, operation }) => typeId === cual && operation === 'add')
      .reduce((total, { value }) => total + value, base);
    return propios.some(({ typeId }) => typeId === ATAQUE) ? ensenar(numero(suma(ATAQUE, 1)), numero(suma(VELOCIDAD, 4)), textos) : [];
  }
  const corte = nombre.lastIndexOf('_');
  const [material, forma] = [nombre.slice(0, corte), nombre.slice(corte + 1)];
  const cual = MATERIALES.indexOf(material);
  const arma = SUELTAS[nombre] ?? (ARMAS[forma] && cual >= 0 ? ARMAS[forma].map((valores) => valores[cual]) : null);
  if (arma) return ensenar(numero(arma[0]), numero(arma[1]), textos);
  const armadura = ARMADURAS[material]?.[PIEZAS.indexOf(forma)];
  return armadura ? [`§9+${armadura} ${textos['attribute.name.armor']}`] : [];
}

function ensenar(ataque, velocidad, textos) {
  return ['§7' + textos['item.modifiers.mainhand'],
    `§2 ${ataque} ${textos['attribute.name.attack_damage']}`, `§2 ${velocidad} ${textos['attribute.name.attack_speed']}`];
}

function enClave(nodo, heredado, textos) {
  if (nodo === null || nodo === undefined) return '';
  if (typeof nodo !== 'object') return heredado + nodo;
  if (Array.isArray(nodo)) return nodo.map((parte) => enClave(parte, heredado, textos)).join('');
  if ('type' in nodo && 'value' in nodo) return enClave(nodo.value, heredado, textos);
  const color = nodo.color?.value ?? nodo.color;
  const clave = CLAVES[color] ? `§${CLAVES[color]}` : heredado;
  const traducir = nodo.translate?.value ?? nodo.translate;
  if (traducir) {
    const con = [].concat(nodo.with?.value?.value ?? nodo.with?.value ?? nodo.with ?? []);
    let turno = 0;
    const frase = (textos[traducir] ?? traducir).replace(/%(?:(\d+)\$)?s/g, (_, cual) => enClave(con[cual ? cual - 1 : turno++], clave, textos) + clave);
    return clave + frase + enClave(nodo.extra, clave, textos);
  }
  return enClave(nodo.text ?? nodo[''], clave, textos) + enClave(nodo.extra, clave, textos);
}
