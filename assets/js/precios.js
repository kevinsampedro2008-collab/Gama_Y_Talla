/* El panel y la tienda muestran el mismo porcentaje para una venta y un precio anterior reales. */
(() => {
  const descuento = (venta, anterior) => venta > 0 && anterior > venta ? Math.round((1 - venta / anterior) * 100) : 0;
  window.GamaTallaPrecios = { descuento };
})();
