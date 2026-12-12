/* Una sola fuente de la identidad cuando este archivo carga.
   El HTML repite los mismos valores para poder leerse si el script falla. */
(function () {
  window.IDENTIDAD = {
    nombre: "Preguntones",
    hostname: "play.preguntones.es",
    version: "26.1.2",
    clientes: "26.1, 26.2 o 26.3",
    discord: "https://discord.gg/ZjcnvSkqsQ",
    // false hasta que Tebex esté enlazado con el servidor: sin enlace, se cobra y no se entrega.
    tiendaAbierta: false,
    tiendaUrl: "https://preguntones.tebex.store/package/7805453",
    tiendaZorro: "https://preguntones.tebex.store/package/7818716",
    tiendaCorcel: "https://preguntones.tebex.store/package/7818721",
    tiendaGhast: "https://preguntones.tebex.store/package/7818722",
    tiendaDragon: "https://preguntones.tebex.store/package/7818724",
    precioVecino: "4,99 €",
    cita: "sábado a las 21:30, hora de Madrid"
  };
})();
