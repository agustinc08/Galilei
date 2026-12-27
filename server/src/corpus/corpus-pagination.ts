import { BadRequestException } from '@nestjs/common';

// Share the workspace limit and keep offsets within int32.
export function paginationNumber(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (
    typeof value !== 'string' ||
    !/^[0-9]+$/u.test(value) ||
    Number(value) < 1 ||
    Number(value) > 1_000_000
  ) {
    throw new BadRequestException(
      'La paginación requiere enteros positivos dentro del rango admitido.',
    );
  }
  return Number(value);
}
