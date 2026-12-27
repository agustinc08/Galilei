import { ForbiddenException } from '@nestjs/common';
import { ROLES, type RoleName } from '../auth/constants';

type State = { publicado?: boolean; activo?: boolean };

// Keep legacy forms that send unchanged flags compatible. Do not write those
// flags back, even if another editor changes the status after the read.
export function allowedSumarioData<T extends State>(
  data: T,
  role: RoleName,
  current: Required<State> = { publicado: false, activo: true },
): T {
  const result = { ...data };
  if (role !== ROLES.ADMIN && role !== ROLES.OPERADOR) {
    if (data.publicado !== undefined && data.publicado !== current.publicado) {
      throw new ForbiddenException(
        'No tenés permiso para cambiar la publicación del sumario.',
      );
    }
    delete result.publicado;
  }
  if (role !== ROLES.ADMIN) {
    if (data.activo !== undefined && data.activo !== current.activo) {
      throw new ForbiddenException(
        'No tenés permiso para cambiar el estado activo del sumario.',
      );
    }
    delete result.activo;
  }
  return result;
}
