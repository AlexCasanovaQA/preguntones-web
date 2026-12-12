// Esto corre dentro del cliente web, como figuras.js: se lo da jugar.js.
// El cliente solo sabe pintar el cielo de siempre: al cruzar un portal, el Nether y el End salían con cielo azul, nubes y sol.
// Los colores de la niebla del Nether son los de cada bioma en Minecraft.
const NETHER = {
  nether_wastes: 0x330808, crimson_forest: 0x330303, warped_forest: 0x1a051a, soul_sand_valley: 0x1b4745, basalt_deltas: 0x685f70,
};
const FIN = 0x181318;
const CADA = 500;
const DE_ARRIBA = new Set(['sun-moon', 'clouds']);

export default function () {
  window.setInterval(() => {
    const mundo = window.world;
    const cielo = mundo?.skyboxRenderer;
    if (!cielo || !window.bot?.game) return;
    if (!cielo.pgtCielo) poner(mundo, cielo);
    const antes = cielo.pgtNiebla;
    cielo.pgtNiebla = niebla(window.bot);
    if (antes !== cielo.pgtNiebla) cielo.updateSkyColors();
    // El sol, las nubes y las estrellas solo están en el mundo normal.
    const fuera = cielo.pgtNiebla !== null;
    for (const cosa of mundo.scene.children) {
      const delCielo = DE_ARRIBA.has(cosa.name) || (cosa.isPoints && !cosa.name);
      if (!delCielo || (!fuera && !cosa.pgtFuera)) continue;
      cosa.pgtFuera = fuera;
      cosa.visible = !fuera;
    }
  }, CADA);
}

// null: el mundo normal, que el cliente ya pinta bien.
function niebla(bot) {
  const donde = bot.game.dimension;
  if (/end$/.test(donde)) return FIN;
  if (!/nether$/.test(donde)) return null;
  const bioma = bot.entity && bot.blockAt(bot.entity.position)?.biome?.name;
  return NETHER[bioma] ?? NETHER.nether_wastes;
}

function poner(mundo, cielo) {
  const deSiempre = cielo.updateSkyColors;
  cielo.pgtCielo = true;
  cielo.pgtNiebla = null;
  cielo.updateSkyColors = function () {
    deSiempre.call(this);
    if (this.pgtNiebla === null || this.inWater || !this.skyMesh) return;
    const lejos = 16 * this.viewDistance * this.distanceFactor;
    const color = this.tempColor.setHex(this.pgtNiebla);
    // En el Nether la niebla empieza casi en los ojos; en el End se ve hasta el fondo.
    if (this.pgtNiebla === FIN) this.applyFog(color, 0.0025, lejos);
    else this.applyFog(color, lejos * 0.05, Math.min(lejos, 192) * 0.75);
    this.skyMesh.material.color.copy(color);
    this.voidMesh.material.color.copy(color);
  };
}
