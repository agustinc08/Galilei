import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLES } from '../auth/constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { CorpusDocumentAccessService } from './corpus-document-access.service';

@ApiTags('corpus')
@ApiBearerAuth()
@Roles(
  ROLES.ADMIN,
  ROLES.OPERADOR,
  ROLES.LECTOR,
  ROLES.REVISOR,
  ROLES.JURISPRUDENCIA,
  ROLES.DIGESTO,
)
@Controller('corpus/documents')
export class CorpusDocumentController {
  constructor(private readonly documents: CorpusDocumentAccessService) {}

  @Get('admin/summary')
  @Roles(ROLES.ADMIN, ROLES.OPERADOR)
  @ApiOperation({
    summary: 'Resumen de inventario institucional Corpus para operadores',
  })
  institutionalSummary() {
    return this.documents.institutionalSummary();
  }

  @Get('admin/review')
  @Roles(ROLES.ADMIN, ROLES.OPERADOR, ROLES.REVISOR, ROLES.JURISPRUDENCIA)
  @ApiOperation({ summary: 'Cola paginada de revisión documental' })
  institutionalReview(
    @Query('filter') filter: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
  ) {
    return this.documents.institutionalReviewQueue(
      filter ?? 'all',
      parsePage(page) ?? 1,
      parsePage(pageSize) ?? 50,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Metadata y procedencia de un documento Corpus' })
  metadata(
    @Param('id') id: string,
    @Query('pageNumber') pageNumber: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.metadata(
      id,
      user.rol.nombre === ROLES.ADMIN ? 'ADMIN' : 'INTERNAL',
      parseOptionalPage(pageNumber),
    );
  }

  @Get(':id/matches')
  @ApiOperation({
    summary: 'Busca coincidencias dentro de las páginas de un documento Corpus',
  })
  matches(
    @Param('id') id: string,
    @Query('q') query: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.matches(
      id,
      user.rol.nombre === ROLES.ADMIN ? 'ADMIN' : 'INTERNAL',
      query ?? '',
    );
  }

  @Get(':id/citation')
  @ApiOperation({
    summary: 'Forma una cita con página a partir del documento autorizado',
  })
  citation(
    @Param('id') id: string,
    @Query('page') page: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const pageNumber = parseOptionalPage(page);
    if (pageNumber === undefined)
      throw new BadRequestException('La página debe ser un entero positivo.');
    return this.documents.citation(
      id,
      user.rol.nombre === ROLES.ADMIN ? 'ADMIN' : 'INTERNAL',
      pageNumber,
    );
  }

  @Get(':id/structure')
  @ApiOperation({
    summary: 'Detecta secciones con texto extraído del documento',
  })
  structure(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documents.structure(
      id,
      user.rol.nombre === ROLES.ADMIN ? 'ADMIN' : 'INTERNAL',
    );
  }

  @Get(':id/file')
  @ApiOperation({
    summary: 'Lee el archivo Corpus respetando permisos y rangos HTTP',
  })
  async file(
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Headers('range') range: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    return this.documents.streamFile(
      id,
      user.rol.nombre === ROLES.ADMIN ? 'ADMIN' : 'INTERNAL',
      response,
      range,
      download === 'true',
    );
  }
}

@ApiTags('public-corpus')
@Public()
@Controller('public/corpus/documents')
export class PublicCorpusDocumentController {
  constructor(private readonly documents: CorpusDocumentAccessService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Metadata pública de un documento Corpus' })
  metadata(
    @Param('id') id: string,
    @Query('pageNumber') pageNumber: string | undefined,
  ) {
    return this.documents.metadata(id, 'PUBLIC', parseOptionalPage(pageNumber));
  }

  @Get(':id/structure')
  @ApiOperation({ summary: 'Detecta secciones de un documento público' })
  structure(@Param('id') id: string) {
    return this.documents.structure(id, 'PUBLIC');
  }

  @Get(':id/file')
  @ApiOperation({ summary: 'Lee un archivo Corpus público' })
  async file(
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ) {
    return this.documents.streamFile(
      id,
      'PUBLIC',
      response,
      range,
      download === 'true',
    );
  }
}

function parsePage(value?: string) {
  if (value === undefined) return undefined;
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : undefined;
}

function parseOptionalPage(value?: string) {
  if (value === undefined) return undefined;
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) {
    throw new BadRequestException('La página debe ser un entero positivo.');
  }
  return page;
}
