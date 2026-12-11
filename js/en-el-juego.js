// Esto no corre en preguntones.es: jugar.js se lo da al cliente web, que lo admite de la página que lo lleva dentro
// («parentFrameMods»). Dibuja los menús del servidor como pantallas. Los manda el plugin Navegador por un canal propio;
// quien no lleva esto los ve en un cofre.
const CANAL = 'preguntones:menu';
const VENTANA = 'preguntones-menu';

// Los letreros del cliente que se ven jugando. Lo que no está aquí sale como lo trae él.
const LETREROS = {
  'Click to capture mouse': 'Pulsa para jugar',
  'Connecting to server': 'Entrando en Preguntones',
  'Logging in': 'Entrando',
  'Loading world': 'Cargando el pueblo',
  'Downloading Minecraft data': 'Bajando el juego',
  'Back': 'Volver',
  'Cancel': 'Cancelar',
  'Settings': 'Ajustes',
  'Save': 'Guardar',
  'Reload': 'Recargar',
};

export default function () {
  const antes = window.translateText;
  window.translateText = (texto) => LETREROS[texto] ?? (antes ? antes(texto) : undefined);
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    for (const paquete of ['window_items', 'set_slot', 'set_player_inventory', 'set_cursor_item']) {
      bot._client.prependListener(paquete, (datos) => {
        for (const objeto of [...(datos.items || []), datos.item, datos.contents, datos.carriedItem]) describir(objeto, bot);
      });
    }
    bot.once('login', () => {
      const pantalla = new Pantalla((mensaje) => bot._client.writeChannel(CANAL, JSON.stringify(mensaje)));
      bot._client.registerChannel(CANAL, ['pstring', { countType: 'varint' }], true);
      bot._client.on(CANAL, (texto) => {
        let mensaje;
        try { mensaje = JSON.parse(texto); } catch (e) { return; }
        if (mensaje.op === 'menu') pantalla.abrir(mensaje);
        else if (mensaje.op === 'fuera') pantalla.quitar();
      });
      bot.once('end', () => pantalla.quitar());
    });
  });
}

function crear(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

// Los colores oscuros del juego no se leen sobre estos fondos: se aclaran hasta que sí.
function claro(color) {
  const partes = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const luz = (0.21 * partes[0] + 0.72 * partes[1] + 0.07 * partes[2]) / 255;
  const falta = luz < 0.68 ? (0.68 - luz) / (1 - luz) : 0;
  return `rgb(${partes.map((parte) => Math.round(parte + (255 - parte) * falta)).join(' ')})`;
}

// Texto con colores: [texto, color, negrita]. Siempre como texto: lo que escribe otra persona no puede traer código.
function pintar(nodo, trozos) {
  for (const [texto, color, negrita] of trozos || []) {
    const trozo = crear('span', '', texto);
    if (/^#[0-9A-F]{6}$/.test(color)) trozo.style.color = claro(color);
    if (negrita) trozo.style.fontWeight = 'bold';
    nodo.append(trozo);
  }
  return nodo;
}

class Pantalla {
  constructor(mandar) {
    this.mandar = mandar;
    this.menu = null;
    this.valores = {};
    this.fondo = crear('div', 'pgt-fondo');
    this.fondo.hidden = true;
    // Lo que se escribe o se mueve aquí no llega al juego. Escape sí: el cliente cierra con ella su ventana de encima.
    for (const tipo of ['keydown', 'keyup', 'keypress']) {
      this.fondo.addEventListener(tipo, (evento) => { if (evento.code !== 'Escape') evento.stopPropagation(); });
    }
    for (const tipo of ['wheel', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup']) {
      this.fondo.addEventListener(tipo, (evento) => evento.stopPropagation(), { passive: true });
    }
    document.body.append(this.fondo);
    // Sin esto el cliente cree que la ventana no existe y pinta un error detrás.
    window.watchedModalsFromHooks?.value.push(VENTANA);
    // El cliente lleva la cuenta de sus ventanas. Si la nuestra desaparece de ahí, la ha cerrado la persona.
    window.mcraft.valtio.subscribe(window.activeModalStack, () => {
      if (this.menu && !this.puesta()) this.cerrar();
    });
  }

  puesta() {
    return window.activeModalStack.some((ventana) => ventana.reactType === VENTANA);
  }

  abrir(menu) {
    const mismo = this.menu && this.menu.titulo === menu.titulo;
    const bajado = mismo && this.centro ? this.centro.scrollTop : 0;
    this.menu = menu;
    this.valores = {};
    this.fondo.replaceChildren(this.hoja(menu));
    this.fondo.hidden = false;
    if (!this.puesta()) window.showModal({ reactType: VENTANA });
    this.centro.scrollTop = bajado;
    if (!mismo) this.hojaAbierta.focus({ preventScroll: true });
  }

  // Lo quita el servidor, o se ha ido la conexión.
  quitar() {
    this.menu = null;
    this.fondo.hidden = true;
    this.fondo.replaceChildren();
    const sitio = window.activeModalStack.findIndex((ventana) => ventana.reactType === VENTANA);
    if (sitio >= 0) window.activeModalStack.splice(sitio, 1);
  }

  cerrar() {
    const { n } = this.menu;
    this.quitar();
    this.mandar({ op: 'cierra', n });
  }

  pulsar(boton) {
    if (!this.menu || this.fondo.classList.contains('pgt-espera')) return;
    this.fondo.classList.add('pgt-espera');
    clearTimeout(this.reloj);
    // Si el servidor no contesta con otra pantalla, los botones vuelven a servir.
    this.reloj = setTimeout(() => this.fondo.classList.remove('pgt-espera'), 1500);
    this.mandar({ op: 'pulsa', n: this.menu.n, b: boton, v: this.valores });
  }

  hoja(menu) {
    clearTimeout(this.reloj);
    this.fondo.classList.remove('pgt-espera');
    const hoja = crear('div', 'pgt-hoja');
    hoja.setAttribute('role', 'dialog');
    hoja.setAttribute('aria-label', menu.titulo);
    hoja.tabIndex = -1;
    this.hojaAbierta = hoja;

    const cabeza = crear('div', 'pgt-cabeza');
    cabeza.append(crear('h2', 'pgt-titulo', menu.titulo));
    if (menu.escape) {
      const equis = crear('button', 'pgt-equis', '×');
      equis.type = 'button';
      equis.setAttribute('aria-label', 'Cerrar');
      equis.addEventListener('click', () => this.cerrar());
      cabeza.append(equis);
    }
    hoja.append(cabeza);

    const centro = crear('div', 'pgt-centro');
    this.centro = centro;
    for (const parte of menu.cuerpo) centro.append(pintar(crear('p', 'pgt-texto'), parte.x));
    for (const campo of menu.campos) centro.append(this.campo(campo));

    // Una fila de números (los días del cofre) va en casillas y la pista sale debajo; lo demás, con la pista dentro.
    const casillas = menu.columnas > 3 && menu.botones.length > 3 && menu.botones.slice(0, 4).every((boton) => largo(boton.x) <= 3);
    const conPistas = menu.botones.some((boton) => largo(boton.p));
    const tope = casillas ? menu.columnas : conPistas ? 3 : 4;
    const columnas = Math.max(1, Math.min(menu.columnas || 2, menu.botones.length, tope));
    const rejilla = crear('div', 'pgt-botones');
    rejilla.style.setProperty('--columnas', columnas);
    rejilla.style.setProperty('--columnas-movil', casillas ? columnas : Math.min(columnas, 2));
    menu.botones.forEach((boton, i) => {
      const tecla = this.boton(boton, i, !casillas);
      if (casillas && largo(boton.x) > 3) tecla.style.gridColumn = 'span 2';
      rejilla.append(tecla);
    });
    if (menu.botones.length) centro.append(rejilla);
    this.pista = crear('div', 'pgt-pista');
    if (casillas && conPistas) centro.append(this.pista);
    hoja.append(centro);

    const pie = crear('div', 'pgt-pie');
    if (menu.si) pie.append(this.boton(menu.si, 'si', true));
    if (menu.no) pie.append(this.boton(menu.no, 'no', true));
    if (menu.salida) pie.append(this.boton(menu.salida, 'salida', false));
    if (pie.childElementCount) hoja.append(pie);
    return hoja;
  }

  boton(boton, cual, conPista) {
    const tecla = crear('button', 'pgt-boton');
    tecla.type = 'button';
    // Un botón que solo lleva un dibujo llega sin letras: se llama como empieza su pista.
    if (largo(boton.x)) tecla.append(pintar(crear('span', 'pgt-nombre'), boton.x));
    else tecla.append(crear('span', 'pgt-nombre pgt-menor', llano(boton.p).trim().split('\n')[0]));
    if (largo(boton.p)) {
      if (conPista) {
        tecla.append(pintar(crear('span', 'pgt-detalle'), boton.p));
      } else {
        const decir = () => this.pista.replaceChildren(pintar(crear('span'), boton.p));
        tecla.addEventListener('pointerenter', decir);
        tecla.addEventListener('focus', decir);
      }
    }
    tecla.addEventListener('click', () => this.pulsar(cual));
    return tecla;
  }

  campo(campo) {
    const caja = crear('label', 'pgt-campo');
    caja.append(pintar(crear('span', 'pgt-campo-nombre'), campo.x));
    const poner = (valor) => { this.valores[campo.k] = valor; };
    poner(campo.v);
    if (campo.t === 'letra') {
      const letra = crear('input');
      letra.type = 'text';
      letra.maxLength = campo.max;
      letra.value = campo.v;
      letra.autocomplete = 'off';
      letra.addEventListener('input', () => poner(letra.value));
      letra.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        if (this.menu.si) this.pulsar('si');
        else if (this.menu.botones.length) this.pulsar(0);
      });
      caja.append(letra);
    } else if (campo.t === 'numero') {
      const fila = crear('span', 'pgt-numero');
      const barra = crear('input');
      barra.type = 'range';
      barra.min = campo.desde;
      barra.max = campo.hasta;
      barra.step = campo.paso;
      barra.value = campo.v;
      const cifra = crear('output', '', String(campo.v));
      const mover = (valor) => {
        barra.value = valor;
        cifra.textContent = barra.value;
        poner(Number(barra.value));
      };
      barra.addEventListener('input', () => mover(barra.value));
      const menos = crear('button', 'pgt-paso', '−');
      const mas = crear('button', 'pgt-paso', '+');
      menos.type = 'button';
      mas.type = 'button';
      menos.setAttribute('aria-label', 'Menos');
      mas.setAttribute('aria-label', 'Más');
      menos.addEventListener('click', () => mover(Number(barra.value) - campo.paso));
      mas.addEventListener('click', () => mover(Number(barra.value) + campo.paso));
      fila.append(menos, barra, mas, cifra);
      caja.append(fila);
    } else if (campo.t === 'lista') {
      const lista = crear('select');
      campo.opciones.forEach((opcion, i) => lista.append(new Option(opcion, i, false, i === campo.v)));
      lista.addEventListener('change', () => poner(Number(lista.value)));
      caja.append(lista);
    } else if (campo.t === 'marca') {
      const marca = crear('input');
      marca.type = 'checkbox';
      marca.checked = campo.v;
      marca.addEventListener('change', () => poner(marca.checked));
      caja.append(marca);
    }
    return caja;
  }
}

function llano(trozos) {
  return (trozos || []).map((trozo) => trozo[0]).join('');
}

function largo(trozos) {
  return llano(trozos).trim().length;
}

// El cliente pinta la descripción de un objeto tal como le llega, en clave. Se pasa al nombre, una línea debajo de otra.
const CLAVES = { black: '0', dark_blue: '1', dark_green: '2', dark_aqua: '3', dark_red: '4', dark_purple: '5', gold: '6', gray: '7', dark_gray: '8', blue: '9', green: 'a', aqua: 'b', red: 'c', light_purple: 'd', yellow: 'e', white: 'f' };

function enClave(nodo, heredado) {
  if (nodo === null || nodo === undefined) return '';
  if (typeof nodo !== 'object') return heredado + nodo;
  if (Array.isArray(nodo)) return nodo.map((parte) => enClave(parte, heredado)).join('');
  if ('type' in nodo && 'value' in nodo) return enClave(nodo.value, heredado);
  const color = nodo.color?.value ?? nodo.color;
  const clave = CLAVES[color] ? `§${CLAVES[color]}` : heredado;
  return enClave(nodo.text ?? nodo[''], clave) + enClave(nodo.extra, clave);
}

function describir(objeto, bot) {
  const partes = objeto?.components;
  const descripcion = partes?.find((parte) => parte.type === 'lore');
  if (!descripcion) return;
  const nombre = partes.find((parte) => parte.type === 'custom_name') ?? partes.find((parte) => parte.type === 'item_name');
  const titulo = nombre ? enClave(nombre.data, '§f') : bot.registry.items[objeto.itemId]?.displayName ?? '';
  const lineas = [].concat(descripcion.data).map((linea) => enClave(linea, '§7'));
  objeto.components = partes.filter((parte) => parte !== descripcion && parte.type !== 'custom_name');
  objeto.components.push({ type: 'custom_name', data: [titulo, ...lineas].join('\n') });
}
