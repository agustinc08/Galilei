import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsoStatsQueryDto } from './dto/uso-stats-query.dto';

type TrackEventInput = {
  tipoEvento: string;
  usuarioId?: number | null;
  sentenciaId?: number | null;
  metadata?: Prisma.InputJsonValue | Record<string, unknown>;
};

@Injectable()
export class EventosConsultaService {
  constructor(private readonly prisma: PrismaService) {}

  async track(input: TrackEventInput) {
    return this.prisma.eventoConsulta.create({
      data: {
        tipoEvento: input.tipoEvento,
        usuarioId: input.usuarioId ?? null,
        sentenciaId: input.sentenciaId ?? null,
        metadata: minimizeEventMetadata(input.metadata),
      },
    });
  }

  trackSafe(input: TrackEventInput) {
    void this.track(input).catch(() => undefined);
  }

  async countByTipo(tipoEvento: string, query?: UsoStatsQueryDto) {
    return this.prisma.eventoConsulta.count({
      where: this.buildWhere({
        ...query,
        tipoEvento,
      }),
    });
  }

  async topSentenciasByEvent(
    tipoEvento: string,
    take = 10,
    query?: UsoStatsQueryDto,
  ) {
    const grouped = await this.prisma.eventoConsulta.groupBy({
      by: ['sentenciaId'],
      where: {
        ...this.buildWhere({
          ...query,
          tipoEvento,
        }),
        sentenciaId: { not: null },
      },
      _count: { sentenciaId: true },
      orderBy: {
        _count: { sentenciaId: 'desc' },
      },
      take,
    });

    const sentenciaIds = grouped
      .map((item: { sentenciaId: number | null }) => item.sentenciaId)
      .filter((item: number | null): item is number => item !== null);

    if (sentenciaIds.length === 0) {
      return [];
    }

    const sentencias = await this.prisma.sentencia.findMany({
      where: { id: { in: sentenciaIds } },
      select: {
        id: true,
        numeroSentencia: true,
        caratula: true,
        sala: true,
        fecha: true,
        publicado: true,
        destacada: true,
      },
    });

    return grouped.map(
      (item: {
        sentenciaId: number | null;
        _count: { sentenciaId: number };
      }) => ({
        sentenciaId: item.sentenciaId,
        total: item._count.sentenciaId,
        sentencia:
          sentencias.find((sentencia) => sentencia.id === item.sentenciaId) ??
          null,
      }),
    );
  }

  async groupedByTipo(prefix?: string, query?: UsoStatsQueryDto) {
    const rows = await this.prisma.eventoConsulta.groupBy({
      by: ['tipoEvento'],
      where: {
        ...this.buildWhere(query),
        ...(prefix
          ? {
              tipoEvento: {
                startsWith: prefix,
              },
            }
          : {}),
      },
      _count: { tipoEvento: true },
      orderBy: {
        _count: { tipoEvento: 'desc' },
      },
    });

    return rows.map(
      (row: { tipoEvento: string; _count: { tipoEvento: number } }) => ({
        tipoEvento: row.tipoEvento,
        total: row._count.tipoEvento,
      }),
    );
  }

  async activityByDay(query?: UsoStatsQueryDto) {
    const rows = await this.prisma.$queryRaw<
      { fecha: string; total: bigint }[]
    >(Prisma.sql`
      SELECT to_char("createdAt", 'YYYY-MM-DD') AS fecha, COUNT(*) AS total
        FROM "EventoConsulta"
       WHERE ${this.statisticsConditions(query)}
        GROUP BY fecha
        ORDER BY fecha
    `);
    return rows.map(({ fecha, total }) => ({ fecha, total: Number(total) }));
  }

  async countEmptySearches(query?: UsoStatsQueryDto) {
    const rows = await this.prisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT COUNT(*) AS total FROM "EventoConsulta"
       WHERE ${this.statisticsConditions(query)}
         AND starts_with("tipoEvento", 'search_')
         AND CASE WHEN jsonb_typeof(metadata->'cantidadResultados') = 'number'
           THEN metadata->'cantidadResultados' = '0'::jsonb
           ELSE metadata->'total' = '0'::jsonb END
    `);
    return Number(rows[0]?.total ?? 0);
  }

  async filterUsage(query?: UsoStatsQueryDto) {
    const allowed = [...filterNames];
    const rows = await this.prisma.$queryRaw<
      { filtro: string; total: bigint }[]
    >(Prisma.sql`
      SELECT field.key AS filtro, COUNT(*) AS total
        FROM "EventoConsulta"
        CROSS JOIN LATERAL jsonb_each(CASE
          WHEN jsonb_typeof(metadata->'filtrosUsados') = 'object' THEN metadata->'filtrosUsados'
          WHEN jsonb_typeof(metadata->'filtersUsed') = 'object' THEN metadata->'filtersUsed'
          ELSE '{}'::jsonb END) field
       WHERE ${this.statisticsConditions(query)}
         AND starts_with("tipoEvento", 'search_')
         AND field.key IN (${Prisma.join(allowed)})
         AND field.value NOT IN ('null'::jsonb, 'false'::jsonb, '""'::jsonb, '[]'::jsonb)
       GROUP BY field.key
    `);
    return rows
      .map(({ filtro, total }) => ({ filtro, total: Number(total) }))
      .sort(
        (left, right) =>
          right.total - left.total || left.filtro.localeCompare(right.filtro),
      )
      .slice(0, 20);
  }

  private statisticsConditions(query?: UsoStatsQueryDto) {
    const conditions: Prisma.Sql[] = [];
    if (query?.tipoEvento)
      conditions.push(Prisma.sql`"tipoEvento" = ${query.tipoEvento}`);
    if (query?.fechaDesde)
      conditions.push(Prisma.sql`"createdAt" >= ${query.fechaDesde}`);
    if (query?.fechaHasta)
      conditions.push(Prisma.sql`"createdAt" <= ${query.fechaHasta}`);
    return conditions.length
      ? Prisma.join(conditions, ' AND ')
      : Prisma.sql`TRUE`;
  }

  private buildWhere(query?: UsoStatsQueryDto) {
    if (!query) {
      return undefined;
    }

    return {
      ...(query.tipoEvento && { tipoEvento: query.tipoEvento }),
      ...((query.fechaDesde || query.fechaHasta) && {
        createdAt: {
          ...(query.fechaDesde && { gte: query.fechaDesde }),
          ...(query.fechaHasta && { lte: query.fechaHasta }),
        },
      }),
    };
  }
}

const textOptions: Record<string, readonly string[]> = {
  origen: [
    'avanzada',
    'avanzada-v2',
    'cita-v2',
    'simple',
    'consulta',
    'busqueda-avanzada',
    'detalle-interno',
  ],
  source: ['public', 'internal'],
  formato: ['pdf', 'csv', 'xlsx', 'json'],
  sortUsed: [
    'relevancia',
    'fecha',
    'sala',
    'numeroSentencia',
    'recientes',
    'antiguas',
  ],
};
const filterNames = new Set([
  'q',
  'fraseExacta',
  'excluir',
  'operador',
  'tema',
  'sala',
  'salas',
  'tipoFallo',
  'tribunalOrigen',
  'numeroSumario',
  'numeroSentencia',
  'magistrados',
  'caratula',
  'expediente',
  'actor',
  'demandado',
  'objeto',
  'fechaDesde',
  'fechaHasta',
  'anio',
  'soloConPdf',
  'pdf',
  'tienePdf',
  'soloConResumen',
  'destacada',
  'buscarEn',
  'digestoCollectionId',
  'digestoTopicId',
  'digestoTagId',
  'publicado',
  'activo',
]);

function minimizeEventMetadata(
  input: TrackEventInput['metadata'],
): Prisma.InputJsonObject | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return undefined;
  const data = input as Record<string, unknown>;
  const result: Record<string, Prisma.InputJsonValue> = {};
  for (const key of ['cantidadResultados', 'total', 'page', 'durationMs']) {
    const value = data[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
      result[key] = value;
  }
  for (const [key, options] of Object.entries(textOptions)) {
    const value = data[key];
    if (typeof value === 'string' && options.includes(value))
      result[key] = value;
  }
  const filters = data.filtrosUsados ?? data.filtersUsed;
  if (filters && typeof filters === 'object' && !Array.isArray(filters))
    result.filtrosUsados = Object.fromEntries(
      Object.entries(filters)
        .filter(
          ([key, value]) =>
            filterNames.has(key) &&
            value != null &&
            value !== false &&
            value !== '',
        )
        .map(([key]) => [key, true]),
    );
  return result;
}
