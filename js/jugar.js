// Jugar en el navegador. Aquí se dice dónde está el cliente web y a qué servidor entra.
// Es el único sitio que hay que tocar para cambiarlo.
const JUGAR = {
  // El cliente web. Hoy, el público, que no es de Preguntones. Cuando esté el propio en el VPS, su dirección.
  cliente: 'https://mcraft.fun/',
  // El servidor. Esta dirección es solo para la pasarela: con Minecraft Java no se entra.
  servidor: 'play.preguntones.es',
  // La versión que habla el cliente web. El servidor la admite con ViaBackwards.
  // La 1.21.5 y no una anterior: ViaVersion avisa de que el protocolo de la 1.20.5 a la 1.21.4 se deja engañar.
  version: '1.21.5',
  // La pasarela. Va escrita porque el servidor solo deja entrar a la gente que llega por ella: es la misma que está en
  // tools/navegador/config.yml. Cambiar una sin la otra deja a todo el mundo fuera.
  proxy: 'https://proxy.mcraft.fun',
  // Entrar sin pulsar el botón del cliente. Solo funciona con el cliente propio (allowAutoConnect).
  entrarSolo: false,
  // true: abierto al público desde el 11 de diciembre de 2026. Con false, la página dice que está cerrado
  // y no deja entrar. Para probar cerrado: jugar.html?probar=1. Contra el servidor de este PC: jugar.html?probar=local
  abierto: true,
  // Lo que se le pide al cliente para que se vea como el juego de siempre:
  // sin el recuadro de depuración, con el pack del servidor puesto sin preguntar y con la luz y los colores de Minecraft.
  // Dibuja la tarjeta gráfica buena de cada equipo, si tiene dos. Y no se le mandan datos del equipo a nadie.
  // Cada valor viaja como JSON; un valor mal escrito deja el cliente sin cargar.
  ajustes: {
    renderDebug: 'none',
    serverResourcePacks: 'always',
    inventoryJei: false,
    inventoryNotes: false,
    vanillaLook: true,
    // En Minecraft las orejas son de una sola cuenta. El cliente se las ponía a cualquiera con algo pintado en ese trozo de la skin.
    renderEars: false,
    // El recuadro del bloque al que se apunta, negro. En creativo lo ponía azul.
    highlightBlockColor: 'classic',
    colorGrading: 'off',
    sunShadows: 'off',
    wavingGrass: false,
    gpuPreference: 'high-performance',
    preserveDrawingBuffer: false,
    sendPerfData: false,
    vrSupport: false,
    voiceChatEnabled: false,
    displayRecordButton: false,
  },
  // Lo nuestro dentro del cliente: los menús del servidor como pantallas y las figuras que él no dibuja.
  // El cliente se lo pide a esta página.
  dentro: {
    codigo: 'js/en-el-juego.js?v=2',
    estilo: 'css/en-el-juego.css?v=2',
    oficial: 'js/oficial.js?v=1',
    castellano: 'js/castellano.js?v=3',
    aldeanos: 'js/aldeanos.js?v=2',
    rendimiento: 'js/rendimiento.js?v=1',
    conducir: 'js/conducir.js?v=2',
    punteria: 'js/punteria.js?v=1',
    objetos: 'js/objetos.js?v=1',
    capas: 'js/capas.js?v=1',
    estandartes: 'js/estandartes.js?v=1',
    arreglos: 'js/arreglos.js?v=2',
    pesca: 'js/pesca.js?v=1',
    cielos: 'js/cielos.js?v=2',
    criaturas: 'js/criaturas.js?v=2',
    particulas: 'js/particulas.js?v=3',
    frontera: 'js/frontera.js?v=1',
    luz: 'js/luz.js?v=1',
    brillo: 'js/brillo.js?v=1',
    clima: 'js/clima.js?v=2',
    sonidos: 'js/sonidos.js?v=1',
    nombres: 'js/sonidos.json?v=1',
    figuras: 'js/figuras.js?v=2',
    modelos: 'js/figuras.json?v=1',
  },
  // Distancia de visión, en chunks. El botón del lanzador pasa de una a otra. La automática empieza según el equipo
  // y sube o baja sola mientras se juega (js/rendimiento.js).
  vistas: [['Automática', 0], ['Corta', 3], ['Normal', 6], ['Lejos', 10]],
  // Desde este ancho de ventana, en píxeles, el cliente enseña solo la tecla «Jugar».
  anchoTeclaSola: 900,
  // El servidor de este PC, para ?probar=local (tools\nuevo\web.cmd lo deja en marcha).
  local: { servidor: 'localhost:25568', proxy: 'http://localhost:8080' },
};

(function () {
  const por = (id) => document.getElementById(id);
  const consulta = new URLSearchParams(location.search);
  const prueba = consulta.get('probar');
  const enLocal = prueba === 'local';
  const abierto = JUGAR.abierto || prueba !== null;

  const entrada = por('entrada');
  const nombre = por('nombre');
  const fallo = por('nombre-error');
  const botonVista = por('vista');
  const botonCompleta = por('completa');
  const fuera = por('abrir-fuera');
  const partida = por('partida');
  const marco = por('marco-juego');

  if (!abierto) {
    const aviso = por('aun-no');
    if (aviso) aviso.hidden = false;
    return;
  }
  if (!entrada || !nombre || !marco || !partida) return;

  // Lo que el navegador recuerda de una visita a otra. Si no deja guardar, se sigue sin ello.
  const guardado = {
    leer(clave) {
      try { return localStorage.getItem('preguntones.' + clave); } catch (e) { return null; }
    },
    poner(clave, valor) {
      try { localStorage.setItem('preguntones.' + clave, valor); } catch (e) { /* sin memoria */ }
    },
  };

  const tactil = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // Con cuánto empieza la automática. La memoria no la dicen todos los navegadores.
  const nucleos = navigator.hardwareConcurrency || 4;
  const memoria = navigator.deviceMemory || 8;
  const fuerte = !tactil && nucleos >= 8 && memoria >= 8;
  const flojo = tactil || nucleos <= 2 || memoria <= 2;
  const inicio = flojo ? 4 : fuerte ? 8 : 6;
  // Se guarda el nombre y no el sitio en la lista, que cambia.
  let vista = Math.max(0, JUGAR.vistas.findIndex(([como]) => como === guardado.leer('distancia')));
  const puedeCompleta = Boolean(document.documentElement.requestFullscreen);
  let completa = puedeCompleta && (guardado.leer('completa') || (tactil ? 'no' : 'si')) === 'si';

  function pintar() {
    botonVista.textContent = 'Distancia de visión: ' + JUGAR.vistas[vista][0];
    botonCompleta.textContent = 'Pantalla completa: ' + (completa ? 'Sí' : 'No');
    botonCompleta.hidden = !puedeCompleta;
    if (fuera) fuera.href = direccion(valido(nombre.value) ? nombre.value.trim() : '', true);
  }

  function valido(texto) {
    return /^[A-Za-z0-9_]{3,16}$/.test(String(texto).trim());
  }

  // El cliente pregunta a la página que lo lleva dentro si trae algo. Solo se le contesta a él.
  const origenCliente = new URL(JUGAR.cliente).origin;
  const leer = (cual) => fetch(cual).then((respuesta) => (respuesta.ok ? respuesta.text() : Promise.reject(respuesta.status)));
  const menus = Promise.all([leer(JUGAR.dentro.codigo), leer(JUGAR.dentro.estilo)])
    .then(([codigo, estilo]) => ({ name: 'preguntones', version: '1', scriptMainUnstable: codigo, stylesGlobal: estilo }));
  const figuras = Promise.all([leer(JUGAR.dentro.figuras), leer(JUGAR.dentro.modelos)])
    .then(([codigo, modelos]) => ({ name: 'preguntones-figuras', version: '1', scriptMainUnstable: 'const FIGURAS = ' + modelos + ';\n' + codigo }));

  const sonidos = Promise.all([leer(JUGAR.dentro.sonidos), leer(JUGAR.dentro.nombres)])
    .then(([codigo, nombres]) => ({ name: 'preguntones-sonidos', version: '1', scriptMainUnstable: 'const SONIDOS = ' + nombres + ';\n' + codigo }));

  const suelto = (nombre) => leer(JUGAR.dentro[nombre])
    .then((codigo) => ({ name: 'preguntones-' + nombre, version: '1', scriptMainUnstable: codigo }));
  const rendimiento = leer(JUGAR.dentro.rendimiento)
    .then((codigo) => ({ name: 'preguntones-rendimiento', version: '1', scriptMainUnstable: 'const VISTA = ' + JSON.stringify({ inicio }) + ';\n' + codigo }));
  // Si falla una parte, las otras entran igual: sin menús propios hay cofres, y sin figuras se juega.
  const dentro = Promise.allSettled([suelto('oficial'), suelto('castellano'), menus, suelto('conducir'), suelto('punteria'), suelto('objetos'), suelto('capas'), suelto('estandartes'), suelto('arreglos'), suelto('pesca'), suelto('cielos'), suelto('criaturas'), suelto('particulas'), suelto('frontera'), suelto('luz'), suelto('brillo'), suelto('clima'), sonidos, figuras, suelto('aldeanos'), rendimiento])
    .then((partes) => partes.filter((parte) => parte.status === 'fulfilled').map((parte) => parte.value));
  window.addEventListener('message', (evento) => {
    if (evento.origin !== origenCliente || evento.source !== marco.contentWindow) return;
    if (!evento.data || evento.data.type !== 'mwc:modsRequest') return;
    const aMano = JUGAR.vistas[vista][1] > 0;
    dentro.then((todos) => {
      const mods = todos.filter((mod) => !aMano || mod.name !== 'preguntones-rendimiento');
      evento.source.postMessage({ type: 'mwc:modsResponse', mods }, origenCliente);
    });
  });

  function direccion(quien, suelto) {
    const datos = new URLSearchParams();
    if (!suelto) datos.set('parentFrameMods', '1');
    datos.set('ip', enLocal ? JUGAR.local.servidor : JUGAR.servidor);
    datos.set('version', JUGAR.version);
    const pasarela = enLocal ? JUGAR.local.proxy : JUGAR.proxy;
    if (pasarela) datos.set('proxy', pasarela);
    if (quien) datos.set('username', quien);
    datos.set('lockConnect', 'true');
    // En pantallas anchas el cliente enseña solo su tecla de entrar. En el móvil esa pantalla
    // se sale por los lados, así que ahí va su formulario de siempre, con todo ya puesto.
    if (window.innerWidth >= JUGAR.anchoTeclaSola) {
      datos.set('onlyConnect', 'true');
      datos.set('connectText', 'Jugar');
    }
    if (JUGAR.entrarSolo) datos.set('autoConnect', 'true');
    for (const [clave, valor] of Object.entries(JUGAR.ajustes)) {
      datos.append('setting', clave + ':' + JSON.stringify(valor));
    }
    datos.append('setting', 'renderDistance:' + (JUGAR.vistas[vista][1] || inicio));
    // Cuántos hilos preparan el mundo: todos los que tenga un equipo fuerte y uno solo en el flojo.
    datos.append('setting', 'rendererWorldPerformance:' + JSON.stringify(fuerte ? 'maximum' : flojo ? 'low-energy' : 'normal'));
    return JUGAR.cliente + '?' + datos.toString();
  }

  function pantallaCompleta() {
    const raiz = document.documentElement;
    if (!raiz.requestFullscreen || document.fullscreenElement) return;
    raiz.requestFullscreen().then(() => {
      // Con Escape cogida, la tecla abre el menú del juego en vez de sacar de la pantalla completa.
      if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {});
    }).catch(() => {});
  }

  function empezar(quien) {
    // Para hablar con la pasarela de este PC, el navegador pide que la página se lo permita al marco.
    if (enLocal) marco.allow += '; local-network-access; loopback-network; local-network';
    guardado.poner('nombre', quien);
    if (completa) pantallaCompleta();
    marco.src = direccion(quien);
    partida.hidden = false;
    document.body.classList.add('jugando');
    marco.addEventListener('load', () => marco.focus(), { once: true });
  }

  function salir() {
    marco.src = 'about:blank';
    partida.hidden = true;
    document.body.classList.remove('jugando');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    nombre.focus();
  }

  entrada.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const quien = nombre.value.trim();
    if (!valido(quien)) {
      fallo.textContent = quien.length < 3
        ? 'El nombre tiene que tener al menos 3 letras.'
        : 'Solo letras sin tilde, números y guion bajo. Sin espacios.';
      fallo.hidden = false;
      nombre.setAttribute('aria-invalid', 'true');
      nombre.focus();
      return;
    }
    empezar(quien);
  });
  nombre.addEventListener('input', () => {
    fallo.hidden = true;
    nombre.removeAttribute('aria-invalid');
    pintar();
  });
  botonVista.addEventListener('click', () => {
    vista = (vista + 1) % JUGAR.vistas.length;
    guardado.poner('distancia', JUGAR.vistas[vista][0]);
    pintar();
  });
  botonCompleta.addEventListener('click', () => {
    completa = !completa;
    guardado.poner('completa', completa ? 'si' : 'no');
    pintar();
  });
  por('salir').addEventListener('click', salir);
  const completaYa = por('completa-ya');
  completaYa.hidden = !puedeCompleta;
  completaYa.addEventListener('click', () => {
    pantallaCompleta();
    marco.focus();
  });

  const recordado = guardado.leer('nombre');
  if (recordado && valido(recordado)) nombre.value = recordado;
  entrada.hidden = false;
  por('nota-registro').hidden = false;
  por('nota-fuera').hidden = false;
  pintar();
})();
