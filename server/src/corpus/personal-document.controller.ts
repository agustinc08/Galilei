import { PersonalDocumentChangeDto } from './personal-document-lifecycle';
import { paginationNumber } from './corpus-pagination';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ROLES } from '../auth/constants';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { CorpusDocumentAccessService } from './corpus-document-access.service';
import { WorkspaceDocumentService } from './workspace-document.service';
import { SharePersonalDocumentDto } from './document-visibility.dto';
import {
  CreatePersonalFolderDto,
  RenamePersonalFolderDto,
} from './workspace-administration.dto';

import {
  boundedDocumentUpload,
  DocumentUploadCapacityInterceptor,
} from './bounded-document-upload';

@ApiTags('personal-documents')
@ApiBearerAuth()
@Roles(
  ROLES.ADMIN,
  ROLES.OPERADOR,
  ROLES.LECTOR,
  ROLES.REVISOR,
  ROLES.JURISPRUDENCIA,
  ROLES.DIGESTO,
)
@Controller('personal')
export class PersonalDocumentController {
  constructor(
    private readonly documents: WorkspaceDocumentService,
    private readonly corpusDocuments: CorpusDocumentAccessService,
  ) {}

  @Get('folders')
  folders(@CurrentUser() user: AuthenticatedUser) {
    return this.documents.personalFolders(user);
  }

  @Post('folders')
  @ApiOperation({
    summary: 'Crea una carpeta personal sólo visible para quien inició sesión',
  })
  createFolder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePersonalFolderDto,
  ) {
    return this.documents.createPersonalFolder(user, body);
  }

  @Patch('folders/:id')
  renameFolder(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RenamePersonalFolderDto,
  ) {
    return this.documents.renamePersonalFolder(id, user, body);
  }

  @Get('archives')
  @ApiOperation({ summary: 'Referencias archivadas de la cuenta actual' })
  archives(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
  ) {
    return this.documents.personalArchives(user, pageNumber(page, 1, 1000000));
  }

  @Patch('documents/:id')
  @ApiOperation({
    summary:
      'Renombra, copia, mueve, archiva o restaura una referencia personal',
  })
  updatePersonalDocument(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: PersonalDocumentChangeDto,
  ) {
    return this.documents.changePersonal(id, user, input);
  }

  @Get('documents')
  documentsInPersonal(
    @CurrentUser() user: AuthenticatedUser,
    @Query('folderId') folderId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    if (
      folderId !== undefined &&
      (typeof folderId !== 'string' || folderId.length > 64)
    )
      throw new BadRequestException('Identificador de carpeta inválido.');
    if (page === undefined && pageSize === undefined)
      return this.documents.personalDocuments(
        user,
        folderId === 'ROOT' ? null : (folderId ?? null),
      );
    return this.documents.personalDocuments(
      user,
      folderId === 'ROOT' ? null : (folderId ?? null),
      {
        page: pageNumber(page, 1, 1_000_000),
        pageSize: pageNumber(pageSize, 25, 100),
      },
    );
  }

  @Post('documents/upload')
  @UseInterceptors(
    DocumentUploadCapacityInterceptor,
    FilesInterceptor('files', 20, boundedDocumentUpload),
  )
  @ApiOperation({
    summary:
      'Carga documentos personales; el propietario siempre es la identidad autenticada',
  })
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      buffer: Buffer;
      size: number;
    }>,
    @Query('folderId') folderId?: string,
  ) {
    return this.documents.uploadPersonal(user, files, folderId);
  }

  @Post('documents/folder-upload')
  @UseInterceptors(
    DocumentUploadCapacityInterceptor,
    FilesInterceptor('files', 20, boundedDocumentUpload),
  )
  @ApiOperation({
    summary:
      'Carga en lote archivos PDF y Word de una carpeta personal seleccionada en el navegador',
  })
  uploadFolder(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      buffer: Buffer;
      size: number;
    }>,
    @Query('folderId') folderId?: string,
  ) {
    return this.documents.uploadPersonalFolder(user, files, folderId);
  }

  @Get('search')
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') q: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('folderId') folderId: string | undefined,
  ) {
    return this.documents.searchPersonal(
      user,
      q ?? '',
      paginationNumber(page, 1),
      Math.min(100, paginationNumber(pageSize, 20)),
      folderId === 'ROOT' ? null : folderId,
    );
  }

  @Get('search/names')
  searchNames(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') q: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('folderId') folderId: string | undefined,
  ) {
    return this.documents.searchPersonalNames(
      user,
      q ?? '',
      folderId === 'ROOT' ? null : folderId,
      paginationNumber(page, 1),
      Math.min(100, paginationNumber(pageSize, 20)),
    );
  }

  @Patch('documents/:id/share')
  @ApiOperation({
    summary:
      'Comparte un documento personal con una dependencia tras confirmación explícita',
  })
  share(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SharePersonalDocumentDto,
  ) {
    return this.documents.sharePersonalDocument(id, user, body);
  }

  @Delete('documents/:id')
  @ApiOperation({
    summary: 'Elimina un documento personal de la cuenta autenticada',
  })
  deleteDocument(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { reason?: string },
  ) {
    return this.documents.deletePersonalDocument(id, user, body?.reason ?? '');
  }

  @Get('documents/:id')
  metadata(
    @Param('id') id: string,
    @Query('pageNumber') page: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.personalMetadata(
      id,
      user,
      page !== undefined ? paginationNumber(page, 1) : undefined,
    );
  }

  @Get('documents/:id/structure')
  @ApiOperation({ summary: 'Detecta secciones con ACL del documento personal' })
  structure(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.corpusDocuments.structure(id, 'RESTRICTED', undefined, user.id);
  }

  @Get('documents/:id/matches')
  matches(
    @Param('id') id: string,
    @Query('q') q: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.personalMatches(id, user, q ?? '');
  }

  @Get('documents/:id/file')
  async file(
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Headers('range') range: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    return this.corpusDocuments.streamFile(
      id,
      'RESTRICTED',
      response,
      range,
      download === 'true',
      undefined,
      user.id,
    );
  }
}

function pageNumber(value: unknown, fallback: number, maximum: number) {
  if (value === undefined) return fallback;
  if (
    typeof value !== 'string' ||
    !/^\d{1,7}$/u.test(value) ||
    Number(value) < 1 ||
    Number(value) > maximum
  )
    throw new BadRequestException('Parámetro de paginación inválido.');
  return Number(value);
}
