// Por donde va la ropa interior del muñeco (camiseta de tirantes y pantalon corto), que siempre lleva puesta.
// Cuanto de dentro esta un punto del cuerpo, en tanto por uno de la altura. brazo: 0 tronco, 1 brazo
export function ropaInterior(x, y, z, brazo) {
  x = Math.abs(x)
  const pantalon = Math.min(y - 0.425, 0.6 - y)
  const escote = (z < 0 ? 0.805 : 0.775) + 9 * x * x
  const sisa = 0.088 + Math.max(0, 0.77 - y) * 1.6 - x
  const camiseta = Math.min(y - 0.56, escote - y, sisa, (0.55 - brazo) * 0.06)
  return Math.min(Math.max(pantalon, camiseta), (0.55 - brazo) * 0.06)
}
