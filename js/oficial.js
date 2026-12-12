// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js, y va el primero porque los demás piden por aquí.
// Los dibujos y los textos de Minecraft no se guardan en preguntones.es: cada navegador los lee de copias públicas de esa
// versión. Si una copia no responde, se pide a la siguiente; si no responde ninguna, se juega igual sin eso.
const FUENTES = {
  java: [
    'https://assets.mcasset.cloud/1.21.5/assets/minecraft/',
    'https://raw.githubusercontent.com/misode/mcmeta/1.21.5-assets/assets/minecraft/',
    'https://cdn.jsdelivr.net/gh/misode/mcmeta@1.21.5-assets/assets/minecraft/',
  ],
  bedrock: [
    'https://raw.githubusercontent.com/Mojang/bedrock-samples/v1.21.90.3/resource_pack/',
    'https://cdn.jsdelivr.net/gh/Mojang/bedrock-samples@v1.21.90.3/resource_pack/',
  ],
};
const ESPERA = 12000;

const pedidos = new Map();
function pedir(ruta, copia = 'java') {
  const clave = `${copia}:${ruta}`;
  if (!pedidos.has(clave)) {
    pedidos.set(clave, buscar(ruta, FUENTES[copia]).catch(() => { pedidos.delete(clave); return null; }));
  }
  return pedidos.get(clave);
}

async function buscar(ruta, fuentes) {
  for (const fuente of fuentes) {
    try {
      const respuesta = await fetch(fuente + ruta, { cache: 'force-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ESPERA) });
      if (respuesta.ok) return await respuesta.blob();
    } catch { /* la siguiente */ }
  }
  throw new Error(ruta);
}

const datos = async (ruta, copia) => {
  const trozo = await pedir(ruta, copia);
  return trozo ? JSON.parse(await trozo.text()) : null;
};

const imagen = async (ruta, copia) => {
  const trozo = await pedir(ruta, copia);
  if (!trozo) return null;
  const hoja = new Image();
  hoja.src = URL.createObjectURL(trozo);
  try { await hoja.decode(); } catch { return null; }
  return hoja;
};

// La textura se da ya y se llena al llegar.
const texturas = new Map();
function textura(ruta, copia) {
  const { THREE } = window;
  if (!texturas.has(ruta)) {
    const tela = new THREE.Texture();
    tela.magFilter = tela.minFilter = THREE.NearestFilter;
    // El cliente pinta sin convertir colores: con otra cosa salen oscuros.
    tela.colorSpace = THREE.NoColorSpace;
    tela.generateMipmaps = false;
    texturas.set(ruta, tela);
    imagen(ruta, copia).then((hoja) => {
      if (!hoja) return;
      tela.image = hoja;
      tela.needsUpdate = true;
    });
  }
  return texturas.get(ruta);
}

export default function () {
  window.pgtOficial = { pedir, datos, imagen, textura };
}
