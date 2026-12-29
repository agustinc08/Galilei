export function requisitoNormativa({ tipoNorma, normaArticuloId }: {
  tipoNorma: string;
  normaArticuloId?: string;
}) {
  return {
    completo: Boolean(tipoNorma.trim() || normaArticuloId?.trim()),
    ayuda: normaArticuloId === undefined
      ? 'Para agregar una norma, completá Tipo de norma.'
      : 'Para agregar una norma, completá Norma cargada (ID) o Tipo de norma.',
  };
}

export function requisitoJurisprudencial({ referencia }: { referencia: string }) {
  return {
    completo: Boolean(referencia.trim()),
    ayuda: 'Para vincular un fallo, completá Referencia.',
  };
}

export function requisitoDoctrinaria({ autor, titulo, textoReferencia }: {
  autor: string;
  titulo: string;
  textoReferencia: string;
}) {
  return {
    completo: Boolean(autor.trim() || titulo.trim() || textoReferencia.trim()),
    ayuda: 'Para agregar doctrina, completá al menos uno de los campos Autor, Título o Texto de referencia.',
  };
}
