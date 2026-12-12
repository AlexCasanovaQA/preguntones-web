// Esto no corre en preguntones.es: jugar.js se lo da al cliente web, que lo admite de la página que lo lleva dentro
// («parentFrameMods»). Dibuja los menús del servidor como pantallas. Los manda el plugin Navegador por un canal propio;
// quien no lleva esto los ve en un cofre.
const CANAL = 'preguntones:menu';
const VENTANA = 'preguntones-menu';

export default function () {
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot.once('login', () => {
      const pantalla = new Pantalla((mensaje) => bot._client.writeChannel(CANAL, JSON.stringify(mensaje)));
      bot._client.registerChannel(CANAL, ['pstring', { countType: 'varint' }], true);
      bot._client.on(CANAL, (texto) => {
        let mensaje;
        try { mensaje = JSON.parse(texto); } catch (e) { return; }
        if (mensaje.op === 'menu') pantalla.abrir(mensaje);
        else if (mensaje.op === 'fuera') pantalla.quitar();
      });
      const quitarBoton = botonDelPanel(bot);
      sinCaida(bot);
      enOrden(bot);
      bot.once('end', () => { pantalla.quitar(); quitarBoton(); });
    });
  });
}

// El cliente calcula por su cuenta cómo cae y se mueve todo, y lo que no sabe calcular lo estropea: hundía en el suelo a
// PEPE, a Doch y las monturas, hundía las barcas vacías y arrastraba a los aldeanos quietos. En Minecraft eso lo dice el
// servidor; el juego solo calcula lo que cae o vuela suelto.
const SUELTO = /^(item|experience_orb|falling_block|tnt|snowball|egg|ender_pearl|arrow|spectral_arrow|trident|potion|splash_potion|lingering_potion|experience_bottle|fishing_bobber|firework_rocket|llama_spit)$/;
const SIN_GRAVEDAD = 5;
function sinCaida(bot) {
  const { contexts: calculadas } = bot.entityPhysics || {};
  if (!calculadas) return;
  const suelta = (entidad) => entidad && SUELTO.test(entidad.name) && entidad.metadata?.[SIN_GRAVEDAD] !== true;
  const apuntar = calculadas.set.bind(calculadas);
  calculadas.set = (id, caso) => (suelta(bot.entities[id]) ? apuntar(id, caso) : calculadas);
  bot.on('entityUpdate', (entidad) => { if (!suelta(entidad)) calculadas.delete(entidad.id); });
  for (const id of [...calculadas.keys()]) if (!suelta(bot.entities[id])) calculadas.delete(id);
}

// En Minecraft, lo que se hace (golpear, usar, picar, soltar) sale al empezar el pulso, pegado a dónde se está. El cliente
// lo manda en cuanto se pulsa, a destiempo, y el antitrampas avisaba a quien solo hacía clic. Aquí espera a su pulso, que
// son como mucho 50 milisegundos.
const DE_HACER = /^(use_entity|attack|arm_animation|block_dig|block_place|use_item|held_item_slot|entity_action|abilities|pick_item|spectate)$/;
const SIN_PULSO = 120;
function enOrden(bot) {
  const conexion = bot._client;
  const escribir = conexion.write.bind(conexion);
  const giro = seguirElGiro();
  const luego = [];
  // Todo lo de un pulso, hasta que acaba: lo que se usa tiene que llevar el mismo giro que el pulso en el que sale.
  let tanda = null;
  let aTiempo = false;
  let reloj = null;
  const mandar = (nombre, datos) => { if (tanda) tanda.push([nombre, datos]); else escribir(nombre, giro.deUso(nombre, datos)); };
  const soltar = () => {
    clearTimeout(reloj);
    reloj = null;
    for (const uno of luego.splice(0)) mandar(...uno);
  };
  const despachar = () => {
    const entera = tanda || [];
    tanda = null;
    for (const [nombre, datos] of entera) escribir(nombre, giro.deUso(nombre, datos));
  };
  bot.on('physicsTickBegin', () => {
    if (!tanda) {
      tanda = [];
      queueMicrotask(despachar);
    }
    aTiempo = true;
    soltar();
  });
  bot.once('end', () => clearTimeout(reloj));
  conexion.write = (nombre, datos) => {
    if (!aTiempo && DE_HACER.test(nombre)) {
      luego.push([nombre, datos]);
      // En la cama o mientras carga no hay pulso: entonces sale igual.
      reloj ??= setTimeout(soltar, SIN_PULSO);
      return;
    }
    if (/^(position|position_look|look|flying)$/.test(nombre)) aTiempo = false;
    mandar(nombre, giro.deMirar(nombre, datos));
    if (nombre === 'tick_end') aTiempo = false;
  };
}

// En Minecraft el giro no da saltos: pasada la media vuelta sigue en 181 y no vuelve a -179. El cliente sí saltaba, y para el
// antitrampas eso es una cabeza que da la vuelta entera de golpe.
function seguirElGiro() {
  let vueltas = 0;
  let antes = null;
  let dicho = null;
  let devuelto = false;
  return {
    deMirar(nombre, datos) {
      if (nombre === 'teleport_confirm') devuelto = true;
      if (!/^(position_look|look)$/.test(nombre)) return datos;
      // Al cambiar de sitio se contesta con el giro que ha dicho el servidor, tal cual, y se cuenta desde ahí.
      if (devuelto || antes === null) vueltas = 0;
      else if (Math.abs(datos.yaw - antes) > 180) vueltas += datos.yaw < antes ? 1 : -1;
      devuelto = false;
      antes = datos.yaw;
      dicho = { x: datos.yaw + 360 * vueltas, y: datos.pitch };
      return { ...datos, yaw: dicho.x };
    },
    deUso: (nombre, datos) => (nombre === 'use_item' && dicho ? { ...datos, rotation: { ...dicho } } : datos),
  };
}

// El panel se abre con la tecla N o con su botón. En el juego de siempre lo abre el menú de pausa, que aquí no lo lleva.
function botonDelPanel(bot) {
  const libre = () => !window.activeModalStack.length;
  const abrir = () => { if (libre()) bot.chat('/menu'); };
  const tecla = (evento) => {
    if (evento.code !== 'KeyN' || evento.repeat || evento.ctrlKey || evento.altKey || evento.metaKey || !libre()) return;
    evento.preventDefault();
    abrir();
  };
  const boton = crear('button', 'pgt-panel', 'Menú');
  boton.type = 'button';
  boton.append(crear('span', 'pgt-tecla', 'N'));
  for (const tipo of ['mousedown', 'mouseup', 'touchstart', 'pointerdown', 'pointerup']) {
    boton.addEventListener(tipo, (evento) => evento.stopPropagation(), { passive: true });
  }
  // Con el dedo, el cliente se queda el toque y el «click» no llega: se abre al levantar el dedo.
  boton.addEventListener('touchend', (evento) => { evento.stopPropagation(); evento.preventDefault(); abrir(); });
  boton.addEventListener('click', (evento) => { evento.stopPropagation(); abrir(); });
  const ver = () => { boton.hidden = !libre(); };
  const dejarDeVer = window.mcraft.valtio.subscribe(window.activeModalStack, ver);
  ver();
  document.body.append(boton);
  window.addEventListener('keydown', tecla, true);
  return () => {
    window.removeEventListener('keydown', tecla, true);
    dejarDeVer();
    boton.remove();
  };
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
    const trozo = crear('span', '', enCastellano(texto));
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
    if (mismo) return;
    // Con teclado se escribe sin pulsar nada; en el móvil abriría el teclado encima de lo que se lee.
    const primero = window.matchMedia('(pointer: fine)').matches && this.fondo.querySelector('input[type=text], input[type=password]');
    (primero || this.hojaAbierta).focus({ preventScroll: true });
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
      const secreto = /contrase|password|clave/i.test(campo.k + llano(campo.x));
      letra.type = secreto ? 'password' : 'text';
      if (secreto) letra.name = 'password';
      letra.maxLength = campo.max;
      letra.value = campo.v;
      letra.autocomplete = secreto ? 'current-password' : 'off';
      letra.addEventListener('input', () => poner(letra.value));
      letra.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        const campos = [...this.fondo.querySelectorAll('input[type=text], input[type=password]')];
        const otro = campos[campos.indexOf(letra) + 1];
        if (otro) { otro.focus(); return; }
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
  return (trozos || []).map((trozo) => enCastellano(trozo[0])).join('');
}

// El nombre de un objeto llega como su clave («item.minecraft.apple»): lo dice cada cliente en su idioma.
function enCastellano(texto) {
  return window.loadedData?.language?.[texto] ?? texto;
}

function largo(trozos) {
  return llano(trozos).trim().length;
}
