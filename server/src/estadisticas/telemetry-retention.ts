import type { Prisma } from '../generated/prisma/client';

const eligibleEventTypes = new Set([
  'search_internal',
  'search_internal_simple',
  'search_internal_cita',
  'search_public',
]);

export function telemetryRetentionFilter(policy: {
  cutoffUtc: string;
  eventTypes: string[];
  protectedEventIds: number[];
  subjectUserIds?: number[];
}): Prisma.EventoConsultaWhereInput {
  const cutoff = new Date(policy.cutoffUtc);
  if (
    !Number.isFinite(cutoff.getTime()) ||
    cutoff.toISOString() !== policy.cutoffUtc
  )
    throw new Error(
      'La fecha de corte debe estar expresada en UTC con milisegundos.',
    );
  if (
    !policy.eventTypes.length ||
    policy.eventTypes.some((type) => !eligibleEventTypes.has(type))
  ) {
    throw new Error('Seleccioná tipos de telemetría de búsqueda admitidos.');
  }
  if (
    [...policy.protectedEventIds, ...(policy.subjectUserIds ?? [])].some(
      (id) => !Number.isInteger(id) || id < 1 || id > 2_147_483_647,
    )
  ) {
    throw new Error(
      'La lista de eventos protegidos contiene identificadores inválidos.',
    );
  }
  return {
    createdAt: { lt: cutoff },
    tipoEvento: { in: [...new Set(policy.eventTypes)] },
    id: { notIn: [...new Set(policy.protectedEventIds)] },
    ...(policy.subjectUserIds
      ? { usuarioId: { in: [...new Set(policy.subjectUserIds)] } }
      : {}),
  };
}

/** Inventory only. Any execution policy belongs to a separate authorized operation. */
export async function previewTelemetryRetention(
  db: Pick<Prisma.TransactionClient, 'eventoConsulta'>,
  policy: Parameters<typeof telemetryRetentionFilter>[0],
) {
  const groups = await db.eventoConsulta.groupBy({
    by: ['tipoEvento'],
    where: telemetryRetentionFilter(policy),
    orderBy: { tipoEvento: 'asc' },
    _count: { _all: true },
  });
  const eventTypes = groups.map(({ tipoEvento, _count }) => ({
    type: tipoEvento,
    count: _count._all,
  }));
  return {
    mode: 'preview' as const,
    cutoffUtc: policy.cutoffUtc,
    total: eventTypes.reduce((total, group) => total + group.count, 0),
    eventTypes,
  };
}
