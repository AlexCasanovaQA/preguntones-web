// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente viene en inglés. Aquí se le pone el castellano de Minecraft para lo del juego (objetos, criaturas, muertes,
// mensajes) y el nuestro para sus pantallas.

// El archivo de idioma es de Minecraft y llega por oficial.js. Si no llega, se juega igual y eso sale en inglés.
const IDIOMA = 'lang/es_es.json';

const LETREROS = {
  // Al entrar y al salir
  'Click to capture mouse': 'Pulsa para jugar',
  'Connecting to server': 'Entrando en Preguntones',
  'Logging in': 'Entrando',
  'Loading world': 'Cargando el pueblo',
  'Loading world chunks': 'Cargando el mundo',
  'Downloading Minecraft data': 'Bajando el juego',
  'Disconnect': 'Salir',
  'Disconnected': 'Fuera de la partida',
  'Reconnect': 'Volver a entrar',
  'The Minecraft server kicked you. Kick reason:': 'El servidor dice:',
  'You Died!': '¡Has muerto!',
  'Respawn': 'Reaparecer',
  'Leave Bed': 'Levantarse',
  // Pausa. GitHub y Discord son los del cliente, no los de Preguntones.
  'Game Menu': 'Pausa',
  'Back to Game': 'Volver al juego',
  'Options...': 'Ajustes...',
  'GitHub': 'GitHub (mcraft)',
  'Discord': 'Discord (mcraft)',
  'Report Problem': 'Avisar de un fallo',
  // Botones
  'Back': 'Volver',
  'Cancel': 'Cancelar',
  'Settings': 'Ajustes',
  'Save': 'Guardar',
  'Reload': 'Recargar',
  'Done': 'Hecho',
  'Edit...': 'Cambiar...',
  'Open...': 'Abrir...',
  'Open': 'Abrir',
  'Show...': 'Ver...',
  'Setup...': 'Colocar...',
  'Export': 'Exportar',
  'Import': 'Importar',
  'Reset...': 'Restablecer...',
  'Remove...': 'Borrar...',
  'ON': 'SÍ',
  'OFF': 'NO',
  'Always': 'Siempre',
  'Never': 'Nunca',
  'None': 'Nada',
  'Off': 'No',
  'All': 'Todo',
  'Prompt': 'Preguntar',
  'Basic': 'Básico',
  'Smooth': 'Suave',
  'Soft': 'Suaves',
  'Default': 'De serie',
  'Maximum': 'Máximo',
  'Classic': 'Clásico',
  'Modern': 'Moderno',
  'Buttons': 'Botones',
  // Ajustes
  'Quick': 'Básico',
  'Content': 'Contenido',
  'Graphics': 'Gráficos',
  'Interface': 'Pantalla',
  'Controls': 'Controles',
  'Audio': 'Sonido',
  'Advanced': 'Avanzado',
  'Render Distance': 'Distancia de visión',
  'Field of View': 'Campo de visión',
  'Mouse Sensitivity': 'Sensibilidad del ratón',
  'Mouse Sensitivity X': 'Sensibilidad horizontal',
  'Mouse Sensitivity Y': 'Sensibilidad vertical',
  'Same as X': 'La misma',
  'GUI Scale': 'Tamaño de la interfaz',
  'Master Volume': 'Volumen general',
  'Music Volume': 'Volumen de la música',
  'Volume': 'Volumen',
  'Music': 'Música',
  'Sound Muffler': 'Silenciar sonidos',
  'Voice Chat': 'Chat de voz',
  'Visual Preset': 'Aspecto',
  'Debug Overlay': 'Datos en pantalla',
  'Auto Jump': 'Salto automático',
  'Auto Parkour': 'Saltar en los bordes',
  'Keybindings': 'Teclas',
  'Auto Fullscreen': 'Pantalla completa al entrar',
  'Show advanced settings': 'Ver los ajustes avanzados',
  'Point at a setting to see what it does. Type to search.': 'Escribe para buscar un ajuste.',
  'Display': 'Vista',
  'Block Highlight Color': 'Borde del bloque apuntado',
  'Minimap': 'Minimapa',
  'First Person': 'Primera persona',
  'View Bobbing': 'Balanceo al andar',
  'Show Hand': 'Ver la mano',
  'Chat Width': 'Ancho del chat',
  'Chat Height': 'Alto del chat',
  'Chat Opacity': 'Opacidad del chat',
  'Chat Opacity Opened': 'Opacidad del chat abierto',
  'Inventory & Containers': 'Inventario y cofres',
  'Scoreboard': 'Marcador',
  'Titles': 'Títulos',
  'Boss Bars': 'Barras de jefe',
  'Effects': 'Efectos',
  'Keyboard & Mouse': 'Teclado y ratón',
  'Movement': 'Movimiento',
  'Touch': 'Pantalla táctil',
  'Movement Controls': 'Control de movimiento',
  'Interaction Controls': 'Control de acciones',
  'Touch Buttons Layout': 'Sitio de los botones',
  'Quality': 'Calidad',
  'Frame Limit': 'Tope de fotogramas',
  'Background FPS Limit': 'Tope en segundo plano',
  'Waving grass': 'Hierba que se mueve',
  'Color grading': 'Color',
  'Vanilla shading': 'Sombreado de Minecraft',
  'Sun shadows': 'Sombras del sol',
  'Shadow distance': 'Distancia de las sombras',
  'Antialiasing': 'Suavizado de bordes',
  'God rays': 'Rayos de sol',
  'Vignette': 'Viñeta',
  'Motion blur': 'Desenfoque de movimiento',
  'World': 'Mundo',
  'Animated blocks': 'Bloques animados',
  'Clouds': 'Nubes',
  'Starfield': 'Estrellas',
  'Render entities': 'Ver criaturas',
  'Server Connection': 'Conexión',
  'Save Login Passwords': 'Guardar contraseñas',
  'Data': 'Datos',
  'Export Data': 'Exportar los datos',
  'Import Data': 'Importar los datos',
  'Reset Settings': 'Restablecer los ajustes',
  'Remove All Data': 'Borrar todos los datos',
  // Teclas
  'Left, right and middle click cannot be rebound for now.': 'Los botones del ratón no se pueden cambiar.',
  'Action': 'Acción',
  'Key': 'Tecla',
  'Alt Key': 'Otra tecla',
  'Gamepad': 'Mando',
  'movement': 'movimiento',
  'communication': 'hablar',
  'advanced': 'avanzado',
  'Forward': 'Adelante',
  'Left': 'Izquierda',
  'Right': 'Derecha',
  'Jump': 'Saltar',
  'Space': 'Espacio',
  'Sneak': 'Agacharse',
  'Sprint': 'Correr',
  'Inventory': 'Inventario',
  'Drop': 'Soltar',
  'Drop Stack': 'Soltar el montón',
  'Next Hotbar Slot': 'Casilla siguiente',
  'Prev Hotbar Slot': 'Casilla anterior',
  'Attack Destroy': 'Golpear o picar',
  'Interact Place': 'Usar o poner',
  'Swap Hands': 'Cambiar de mano',
  'Select Item': 'Elegir bloque',
  'Command': 'Orden',
  'Players List': 'Lista de jugadores',
  'Toggle Perspective': 'Cambiar la vista',
  'Take Screenshot': 'Captura de pantalla',
  'Toggle Fullscreen': 'Pantalla completa',
  'Toggle Map': 'Mapa',
  // Libros. «Edit» guarda lo escrito.
  'Sign': 'Firmar',
  'Edit': 'Guardar',
  'Close': 'Cerrar',
  'Sign and Save': 'Firmar y guardar',
  'Enter Book Title:': 'Título del libro:',
  'Note! When you sign the book, it will no longer be editable.': 'Una vez firmado ya no se puede cambiar.',
  // Encantar
  'Enchant': 'Encantar',
  'No enchantment available': 'No hay encantamientos',
  'Pause Menu': 'Pausa',
};

// Los que llevan un número dentro.
const CON_NUMERO = [
  [/^by (\S+)$/, 'de $1'],
  [/^Level cost: (\d+)$/, 'Cuesta $1 niveles'],
  [/^Lapis: (\d+)$/, 'Lapislázuli: $1'],
  [/^Enchantment Cost: (\d+)$/, 'Coste: $1 niveles'],
  // Al cambiar de mundo cuenta de más.
  [/^\d{3,}% \(\d+ \/ \d+\)$/, 'Casi está'],
  // Al quedarse fuera. Si lo ha echado el servidor, basta con lo que dice el servidor.
  [/^The Minecraft server kicked you\. Kick reason: ([\s\S]+)$/, '$1'],
  [/^You have been disconnected from the server\. End reason:[\s\S]*$/, 'Se ha cortado la conexión. Espera medio minuto y vuelve a entrar.'],
  [/^Last (Server Packet|status): .*$/, '\u00a0'],
];

// Lo que el cliente cuenta para quien lo programa. Se quita entero, con su botón, su aviso o su línea de chat.
const SOBRA = [
  [/^Click here to auto-fill \w+$/, '.chat-message'],
  [/^No exact sound ID mappings for this version$/, '.notification-container > *'],
  [/^(Inspect Last \d+ Packets|Download Packets Replay .*)$/, 'button'],
];

export default function () {
  const antes = window.translateText;
  window.translateText = (texto) => LETREROS[texto] ?? (antes ? antes(texto) : undefined);
  traducirPantallas();
  const idioma = window.pgtOficial.datos(IDIOMA).catch(() => null);
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    // Así el servidor y sus plugins también saben que se le habla en castellano.
    const mandar = bot._client.write.bind(bot._client);
    bot._client.write = (nombre, datos) => mandar(nombre, nombre === 'settings' ? { ...datos, locale: 'es_es' } : datos);
    idioma.then((textos) => {
      if (!textos) return;
      if (bot.registry) ponerIdioma(bot.registry, textos);
      bot.once('login', () => ponerIdioma(bot.registry, textos));
    });
  });
}

function ponerIdioma(registro, textos) {
  if (!registro?.language || registro.language['gui.yes'] === textos['gui.yes']) return;
  Object.assign(registro.language, textos);
  const nombrar = (lista, ...claves) => {
    for (const uno of lista || []) {
      const nombre = claves.map((clave) => textos[clave + uno.name]).find(Boolean);
      if (nombre) uno.displayName = nombre;
    }
  };
  nombrar(registro.itemsArray, 'item.minecraft.', 'block.minecraft.');
  nombrar(registro.blocksArray, 'block.minecraft.');
  nombrar(registro.entitiesArray, 'entity.minecraft.');
  nombrar(registro.enchantmentsArray, 'enchantment.minecraft.');
  // Los efectos los escribe el cliente en la pantalla por su nombre inglés.
  for (const { name, displayName: ingles } of registro.effectsArray || []) {
    const clave = ingles === 'Bad Luck' ? 'unluck' : ingles.toLowerCase().replace(/'/g, '').replace(/ /g, '_');
    const nombre = textos['effect.minecraft.' + clave];
    if (nombre) { LETREROS[ingles] ??= nombre; LETREROS[name] ??= nombre; }
  }
}

// Sus pantallas traen el texto escrito. Se cambia al aparecer, y solo si es exactamente uno de los de arriba: lo que
// escribe la gente en el chat no se toca.
function traducirPantallas() {
  const cambiar = (texto) => {
    const limpio = texto.nodeValue.trim();
    if (!limpio) return;
    const sobra = SOBRA.find(([forma]) => forma.test(limpio));
    const caja = sobra && texto.parentElement?.closest(sobra[1]);
    if (caja) { caja.dataset.pgtSobra = ''; caja.style.display = 'none'; return; }
    // La caja se aprovecha para lo siguiente que haya que decir.
    const tapada = texto.parentElement?.closest('[data-pgt-sobra]');
    if (tapada) { delete tapada.dataset.pgtSobra; tapada.style.display = ''; }
    const conNumero = CON_NUMERO.find(([forma]) => forma.test(limpio));
    const nuestro = Object.hasOwn(LETREROS, limpio) ? LETREROS[limpio] : conNumero ? limpio.replace(...conNumero) : null;
    if (nuestro && !texto.parentElement?.closest('[class*=chat], [class*=scoreboard], input, textarea')) {
      texto.nodeValue = texto.nodeValue.replace(limpio, nuestro);
    }
  };
  const repasar = (nodo) => {
    if (nodo.nodeType === Node.TEXT_NODE) { cambiar(nodo); return; }
    if (nodo.nodeType !== Node.ELEMENT_NODE) return;
    const textos = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT);
    while (textos.nextNode()) cambiar(textos.currentNode);
  };
  new MutationObserver((cambios) => {
    for (const { type, target, addedNodes } of cambios) {
      if (type === 'characterData') cambiar(target);
      else addedNodes.forEach(repasar);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  repasar(document.body);
}
