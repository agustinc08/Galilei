export function showResearchSelection(pathname: string) {
  return /^\/(consulta|colecciones|favoritos|comparar|evolucion)(?:\/|$)/u.test(pathname)
    && !/\/(documento|imprimir|ficha)\/?$/u.test(pathname);
}
