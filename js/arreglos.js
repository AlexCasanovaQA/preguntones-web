// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// Arreglos sueltos: cosas pequeñas que en Minecraft van solas y en el cliente no.
export default function () {
  let cartel = null;
  raton();
  otraMano();
  window.customEvents.prependListener('activateItem', hojear);
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot._client.prependListener('open_sign_entity', ({ location, isFrontText }) => { cartel = { location, cara: isFrontText === false ? 'back_text' : 'front_text' }; });
    seguirSiendo(window.bot);
    cuadrar(bot);
    planear(bot);
    empujar(bot);
    dormir(bot);
    barrer(bot);
    bot._client.prependListener('open_book', () => hojear(bot.heldItem));
    // Un cartel recién escrito salía en blanco hasta que cambiaba algo a su lado: el bloque es el mismo y el cliente no
    // repintaba. Se le pide ese trozo entero.
    bot._client.on('tile_entity_data', ({ location: { x, y, z } }) => {
      setTimeout(() => {
        const mundo = window.world;
        if (!mundo?.forceGeometrySections || !bot.entity) return;
        const alto = mundo.getSectionHeight();
        mundo.forceGeometrySections.add([16 * Math.floor(x / 16), alto * Math.floor(y / alto), 16 * Math.floor(z / 16)].join());
        mundo.setSectionDirty(bot.entity.position.clone().set(x, y, z));
      }, 50);
    });
  });
  // Al poner un cartel se escribe directamente, sin pinchar antes. Al corregir uno, sale lo que ya decía: el cliente lo
  // enseñaba vacío y al cerrar se borraba.
  const abrir = (casillas) => {
    const { location: { x, y, z } = {}, cara } = cartel ?? {};
    const lineas = window.world?.blockEntities?.[`${x},${y},${z}`]?.value?.[cara]?.value?.messages?.value?.value ?? [];
    casillas.forEach((casilla, cual) => {
      const texto = llano(lineas[cual]);
      if (!texto) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(casilla, texto);
      casilla.dispatchEvent(new Event('input', { bubbles: true }));
    });
    casillas[0].focus();
  };
  new MutationObserver((cambios) => {
    for (const { addedNodes } of cambios) {
      for (const nodo of addedNodes) {
        const casillas = nodo.nodeType === 1 ? nodo.querySelectorAll('.signs-editor-container input') : [];
        if (casillas.length) abrir([...casillas]);
        // Lo mismo con el libro.
        if (nodo.nodeType === 1 && nodo.querySelector('textarea[class*="textArea-"]')) setTimeout(() => nodo.querySelector('textarea')?.focus(), 60);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}

// Al abrir un cofre con el botón derecho, la ventana sale antes de soltarlo, y el cliente cogía lo que quedaba debajo. Lo que
// empieza jugando no toca la ventana. Y al cerrarla con Escape el ratón vuelve al juego; antes había que pinchar otra vez.
function raton() {
  let jugando = false;
  window.addEventListener('mousedown', () => { jugando = !window.activeModalStack.length; }, true);
  for (const tipo of ['pointerup', 'mouseup', 'contextmenu']) {
    window.addEventListener(tipo, (gesto) => {
      if (!jugando || !gesto.isTrusted || !window.activeModalStack.length) return;
      gesto.preventDefault();
      gesto.stopImmediatePropagation();
      // El juego sí tiene que saber que se ha soltado: se le dice sin pasar por la ventana.
      if (tipo !== 'contextmenu') document.dispatchEvent(new gesto.constructor(tipo, gesto));
    }, true);
  }
  window.addEventListener('keydown', ({ code }) => {
    const ventanas = window.activeModalStack;
    if (code !== 'Escape' || !ventanas.length || ventanas.at(-1).reactType === 'pause-screen') return;
    setTimeout(volverAlJuego, 0);
  }, true);
}

// Al cambiar de mundo se quedaban pintados trozos del anterior: el pueblo se veía detrás de la arena de la XO. Lo que el
// juego ya no tiene cargado no se dibuja.
const BARRIDA = 1000;
function barrer(bot) {
  const reloj = window.setInterval(() => {
    const motor = window.world;
    if (window.bot !== bot) return window.clearInterval(reloj);
    if (!motor?.loadedChunks || !bot.world) return undefined;
    for (const trozo of Object.keys(motor.loadedChunks)) {
      const [x, z] = trozo.split(',').map(Number);
      if (!bot.world.getColumn(x / 16, z / 16)) motor.removeColumn(x, z);
    }
    return undefined;
  }, BARRIDA);
}

// La cama: el cliente ponía su pantalla con solo pincharla y ya no la quitaba, ni al despertar ni al irse a otro sitio. Sale
// cuando el servidor dice que duermes y se va cuando dice que no.
function dormir(bot) {
  const ventanas = window.activeModalStack;
  const quitar = () => {
    const sitio = ventanas.findIndex(({ reactType }) => reactType === 'bed');
    if (sitio >= 0) ventanas.splice(sitio, 1);
    return sitio >= 0;
  };
  const levantarse = () => {
    bot.isSleeping = false;
    if (quitar() && !ventanas.length) volverAlJuego();
  };
  bot.on('goingToSleep', () => setTimeout(() => { if (!bot.isSleeping) quitar(); }, 0));
  bot.on('sleep', () => {
    if (ventanas.length) return;
    document.exitPointerLock?.();
    ventanas.push({ reactType: 'bed' });
  });
  bot.on('wake', levantarse);
  bot._client.on('respawn', levantarse);
}

// El ratón vuelve al juego sin pinchar otra vez.
function volverAlJuego() {
  if (window.activeModalStack.length || document.pointerLockElement || !window.bot?.entity || !window.matchMedia('(pointer: fine)').matches) return;
  document.documentElement.requestPointerLock({ unadjustedMovement: window.options?.mouseRawInput })?.catch(() => {});
}

// La F encima de una casilla: pasa ese objeto a la otra mano, y en un cofre lo ordena (plugin Cofres). El cliente no la
// mandaba. Se manda sin decir cómo queda: el servidor contesta con la ventana entera.
const OTRA_MANO = 40;
const NADA = { itemCount: 0, components: [], removeComponents: [] };
function otraMano() {
  window.addEventListener('keydown', (tecla) => {
    const { bot } = window;
    if (tecla.code !== 'KeyF' || tecla.repeat || !bot?.entity || tecla.target.closest?.('input, textarea')) return;
    const casilla = document.querySelector('.mc-inv-overlay-window [data-slot]:hover');
    const ventana = bot.currentWindow ?? bot.inventory;
    if (!casilla || ventana.selectedItem) return;
    bot._client.write('window_click', {
      windowId: ventana.id, stateId: -1, slot: Number(casilla.dataset.slot), mouseButton: OTRA_MANO, mode: 2, changedSlots: [], cursorItem: NADA,
    });
  }, true);
}

// Lo que vuela (el corcho de la caña, una perla, un huevo) lo mueve el cliente por su cuenta entre aviso y aviso, y cada
// aviso del servidor lo sumaba encima: acababa metros más allá. Antes de sumar se le devuelve al sitio del último aviso.
const PASO = 4096;

// Al cambiar de mundo el cliente borra a todo el mundo de su lista, también a quien juega, y lo siguiente que manda el servidor
// para él va a una ficha nueva que nadie mira: ni pociones, ni el empujón de un golpe, ni montarse.
function seguirSiendo(bot) {
  bot.on('worldSwitch', () => queueMicrotask(() => {
    const { entity } = bot;
    if (!entity) return;
    entity.isValid = true;
    entity.effects = {};
    bot.entities[entity.id] = entity;
  }));
}

function cuadrar(bot) {
  const sitios = new Map();
  const poner = ({ entityId, x, y, z }) => sitios.set(entityId, { x, y, z });
  bot._client.on('spawn_entity', poner);
  bot._client.on('sync_entity_position', poner);
  bot._client.on('entity_teleport', ({ entityId }) => sitios.delete(entityId));
  bot._client.on('entity_destroy', ({ entityIds }) => { for (const id of entityIds) sitios.delete(id); });
  bot._client.on('respawn', () => sitios.clear());
  for (const aviso of ['rel_entity_move', 'entity_move_look']) {
    bot._client.prependListener(aviso, ({ entityId, dX, dY, dZ }) => {
      const sitio = sitios.get(entityId);
      if (!sitio) return;
      bot.entities[entityId]?.position.set(sitio.x, sitio.y, sitio.z);
      sitio.x += dX / PASO;
      sitio.y += dY / PASO;
      sitio.z += dZ / PASO;
    });
  }
}

// Los élitros: el cliente se ponía a planear sin decírselo al servidor, y el servidor lo devolvía al sitio una y otra vez.
// Minecraft lo dice en el mismo momento, antes de mandar las teclas y dónde está.
const DONDE = /^(player_input|position|position_look|look|flying)$/;

function planear(bot) {
  let dicho = false;
  const mandar = bot._client.write;
  bot._client.write = function (nombre, datos) {
    const planea = Boolean(bot.entity?.fallFlying);
    if (DONDE.test(nombre) && planea !== dicho) {
      dicho = planea;
      if (planea && !bot.entity.onGround) mandar.call(this, 'entity_action', { entityId: bot.entity.id, actionId: 'start_fall_flying', jumpBoost: 0 });
    }
    return mandar.call(this, nombre, datos);
  };
}

// El cohete empuja mientras existe, y cuánto dura lo sabe el servidor. El cliente se inventaba otra duración.
const SIN_PRISA = 1000;

function empujar(bot) {
  const encendidos = new Set();
  bot.on('usedFirework', (id) => {
    encendidos.add(id);
    bot.fireworkRocketDuration = SIN_PRISA;
  });
  bot._client.on('entity_destroy', ({ entityIds }) => {
    if (!entityIds.filter((id) => encendidos.delete(id)).length || encendidos.size) return;
    bot.fireworkRocketDuration = 0;
  });
}

// Los libros no se abrían: el cliente busca las hojas donde las guardaban las versiones viejas. Se le ponen ahí.
function hojear(libro) {
  const escrito = libro?.name === 'written_book';
  if (!escrito && libro?.name !== 'writable_book') return;
  const datos = libro.components?.find(({ type }) => type === `${libro.name}_content`)?.data;
  const hojas = (datos?.pages ?? []).map(({ content }) => (escrito ? JSON.stringify({ text: llano(content) }) : String(content ?? '')));
  // Sin hojas no hay dónde escribir.
  if (!hojas.length) hojas.push(escrito ? '{"text":""}' : '');
  const letra = (value) => ({ type: 'string', value });
  libro.nbt = {
    type: 'compound',
    name: '',
    value: { pages: { type: 'list', value: { type: 'string', value: hojas } }, title: letra(datos?.rawTitle ?? ''), author: letra(datos?.author ?? '') },
  };
}

function llano(nodo) {
  if (typeof nodo === 'string') return nodo;
  if (!nodo || typeof nodo !== 'object') return '';
  if ('value' in nodo && 'type' in nodo) return llano(nodo.value);
  if (Array.isArray(nodo)) return nodo.map(llano).join('');
  return llano(nodo.text ?? nodo['']) + llano(nodo.extra);
}
