// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// La caña de pescar: el cliente no dibujaba ni el corcho ni el sedal, y sin verlo hundirse no se sabe cuándo pica.
const CORCHO = 'textures/entity/fishing_hook.png';
const TROZOS = 16;
const COMBA = 0.25;
// Dónde acaba la caña en la pantalla de quien pesca, y a cuánto de los ojos.
const PUNTA = [0.8, 0.2];
const LEJOS = 0.8;

export default function () {
  const { THREE } = window;
  const dibujo = window.pgtOficial.textura(CORCHO);
  window.customEvents.on('mineflayerBotCreated', () => {
    const bot = window.bot;
    bot._client.on('spawn_entity', ({ entityId, objectData }) => setTimeout(() => {
      const corcho = bot.entities[entityId];
      const grupo = window.world?.entities?.entities?.[entityId];
      if (!grupo || !/bobber/.test(corcho?.name)) return;
      for (const hijo of grupo.children) hijo.visible = false;
      grupo.add(...montar(THREE, dibujo, grupo, () => (objectData === bot.entity?.id ? null : bot.entities[objectData])));
    }, 60));
  });
}

function montar(THREE, dibujo, grupo, dueno) {
  const figura = new THREE.Sprite(new THREE.SpriteMaterial({ map: dibujo, alphaTest: 0.1 }));
  figura.scale.setScalar(0.25);
  figura.position.y = 0.125;
  const puntos = new Float32Array((TROZOS + 1) * 3);
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.BufferAttribute(puntos, 3));
  const sedal = new THREE.Line(forma, new THREE.LineBasicMaterial({ color: 0x101010 }));
  sedal.frustumCulled = figura.frustumCulled = false;
  const mano = new THREE.Vector3();
  const ojos = new THREE.Vector3();
  sedal.onBeforeRender = (_, __, camara) => {
    const otro = dueno();
    const suya = otro && window.world.entities.entities[otro.id];
    if (suya) {
      suya.getWorldPosition(mano);
      mano.x += Math.cos(otro.yaw) * 0.35 - Math.sin(otro.yaw) * 0.8;
      mano.y += 1.3;
      mano.z -= Math.sin(otro.yaw) * 0.35 + Math.cos(otro.yaw) * 0.8;
    } else {
      camara.getWorldPosition(ojos);
      mano.set(...PUNTA, 0.5).unproject(camara).sub(ojos).setLength(LEJOS).add(ojos);
    }
    grupo.worldToLocal(mano);
    for (let i = 0; i <= TROZOS; i += 1) {
      const parte = i / TROZOS;
      puntos[i * 3] = mano.x * parte;
      puntos[i * 3 + 1] = 0.25 + (mano.y - 0.25) * (parte * parte * COMBA + parte * (1 - COMBA));
      puntos[i * 3 + 2] = mano.z * parte;
    }
    forma.attributes.position.needsUpdate = true;
  };
  return [figura, sedal];
}
