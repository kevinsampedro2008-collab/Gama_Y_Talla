/* Etapa 26 · Se importa ANTES que las ayudas: las pruebas de esta etapa usan siempre el entorno aislado (8770) y el
 * Supabase LOCAL. Las ayudas de etapas anteriores toman SITIO de la variable de entorno al cargarse; aquí se fija si no
 * viene dada, y las pruebas se niegan a seguir contra cualquier otro puerto (8765 es el panel oficial). */
process.env.SITIO ||= 'http://127.0.0.1:8770';
// La tienda (solo lectura) también desde el entorno aislado: las ayudas de la etapa 9 leen BASE_URL.
process.env.BASE_URL ||= process.env.SITIO;
export const SITIO26 = process.env.SITIO;
export function exigirAislado() {
  if (new URL(SITIO26).port !== '8770' || new URL(process.env.BASE_URL).port !== '8770') throw new Error(`RECHAZADO: las pruebas de la etapa 26 solo corren contra el entorno aislado 8770 (SITIO = ${SITIO26}).`);
}
