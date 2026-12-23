import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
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
import {
  MakeDocumentPersonalDto,
  MoveWorkspaceDocumentDto,
} from './document-visibility.dto';
import {
  CreateWorkspaceDto,
  CreateWorkspaceFolderDto,
  ManageWorkspaceMemberDto,
  RenameDocumentFolderDto,
  SetWorkspaceActiveDto,
  SetWorkspaceFolderAccessDto,
} from './workspace-administration.dto';

import {
  boundedDocumentUpload,
  documentUploadPolicy,
  DocumentUploadCapacityInterceptor,
} from './bounded-document-upload';

@ApiTags('document-workspaces')
@ApiBearerAuth()
@Roles(
  ROLES.ADMIN,
  ROLES.OPERADOR,
  ROLES.LECTOR,
  ROLES.REVISOR,
  ROLES.JURISPRUDENCIA,
  ROLES.DIGESTO,
)
@Controller('workspaces')
export class WorkspaceDocumentController {
  constructor(
    private readonly workspaces: WorkspaceDocumentService,
    private readonly corpusDocuments: CorpusDocumentAccessService,
  ) {}

  @Get('mine')
  @ApiOperation({
    summary: 'Lista espacios con membresía explícita del usuario',
  })
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaces.mine(user);
  }

  @Get('upload-policy')
  uploadPolicy() {
    return documentUploadPolicy;
  }

  @Get('admin/list')
  @Roles(ROLES.ADMIN)
  administered(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaces.administeredWorkspaces(user);
  }

  @Patch('admin/:workspaceId/active')
  @Roles(ROLES.ADMIN)
  setActive(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SetWorkspaceActiveDto,
  ) {
    return this.workspaces.setWorkspaceActive(workspaceId, user, body.active);
  }

  @Post()
  @Roles(ROLES.ADMIN)
  @ApiOperation({
    summary: 'Crea un espacio documental privado asociado a una dependencia',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWorkspaceDto,
  ) {
    return this.workspaces.createWorkspace(user, body);
  }

  @Get(':workspaceId/folders')
  folders(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.folders(workspaceId, user);
  }

  @Post(':workspaceId/folders')
  createFolder(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWorkspaceFolderDto,
  ) {
    return this.workspaces.createFolder(workspaceId, user, body);
  }

  @Post(':workspaceId/folder-uploads/summary')
  recordFolderUploadSummary(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      folderImportId: string;
      rootFolderCount: number;
      rootFolderNames?: string[];
      folderCount: number;
      totalFiles: number;
      eligibleFiles: number;
      omittedFiles: number;
      preflightErrorFiles: number;
      attemptedFiles: number;
      addedFiles: number;
      duplicateFiles: number;
      failedFiles: number;
      notSentFiles: number;
    },
  ) {
    return this.workspaces.recordFolderUploadSummary(workspaceId, user, body);
  }

  @Patch(':workspaceId/folders/:folderId/access')
  setRestrictedFolderMembers(
    @Param('workspaceId') workspaceId: string,
    @Param('folderId') folderId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SetWorkspaceFolderAccessDto,
  ) {
    return this.workspaces.setRestrictedFolderMembers(
      workspaceId,
      folderId,
      user,
      body,
    );
  }

  @Get(':workspaceId/folders/:folderId/access')
  restrictedFolderMembers(
    @Param('workspaceId') workspaceId: string,
    @Param('folderId') folderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.restrictedFolderMembers(workspaceId, folderId, user);
  }

  @Patch(':workspaceId/folders/:folderId')
  renameFolder(
    @Param('workspaceId') workspaceId: string,
    @Param('folderId') folderId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RenameDocumentFolderDto,
  ) {
    return this.workspaces.renameFolder(workspaceId, folderId, user, body);
  }

  @Delete(':workspaceId/folders/:folderId')
  deleteFolder(
    @Param('workspaceId') workspaceId: string,
    @Param('folderId') folderId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { reason?: string },
  ) {
    return this.workspaces.deleteFolder(
      workspaceId,
      folderId,
      user,
      body?.reason ?? '',
    );
  }

  @Get(':workspaceId/documents')
  documents(
    @Param('workspaceId') workspaceId: string,
    @Query('folderId') folderId: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('type') type: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const requestedPage = page === undefined ? undefined : positiveInt(page, 1);
    const requestedPageSize =
      pageSize === undefined
        ? undefined
        : Math.min(100, positiveInt(pageSize, 20));
    return this.workspaces.documentsInWorkspace(
      workspaceId,
      user,
      folderId === 'ROOT' ? null : folderId,
      requestedPage,
      requestedPageSize,
      { type, dateFrom, dateTo },
    );
  }

  @Patch(':workspaceId/documents/:id/folder')
  moveDocument(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: MoveWorkspaceDocumentDto,
  ) {
    return this.workspaces.moveDocument(
      workspaceId,
      id,
      user,
      body.folderId,
      body.confirmVisibilityChange,
    );
  }

  @Delete(':workspaceId/documents/:id')
  deleteDocument(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { reason?: string },
  ) {
    return this.workspaces.deleteDocument(
      workspaceId,
      id,
      user,
      body?.reason ?? '',
    );
  }

  @Post(':workspaceId/jurisprudencia/:sentenceId')
  attachPublishedJudgment(
    @Param('workspaceId') workspaceId: string,
    @Param('sentenceId', ParseIntPipe) sentenceId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { folderId?: string | null; reason?: string },
  ) {
    return this.workspaces.attachPublishedJudgment(
      workspaceId,
      sentenceId,
      user,
      { folderId: body?.folderId, reason: body?.reason ?? '' },
    );
  }

  @Patch(':workspaceId/documents/:id/personal')
  makeDocumentPersonal(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: MakeDocumentPersonalDto,
  ) {
    return this.workspaces.makeDocumentPersonal(workspaceId, id, user, body);
  }

  @Post(':workspaceId/documents/upload')
  @UseInterceptors(
    DocumentUploadCapacityInterceptor,
    FilesInterceptor('files', 20, boundedDocumentUpload),
  )
  upload(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      buffer: Buffer;
      size: number;
    }>,
    @Query('folderId') folderId?: string,
    @Body('folderImportId') folderImportId?: string,
  ) {
    return this.workspaces.upload(
      workspaceId,
      user,
      files,
      folderId,
      folderImportId,
    );
  }

  @Get(':workspaceId/search')
  search(
    @Param('workspaceId') workspaceId: string,
    @Query('q') q: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('folderId') folderId: string | undefined,
    @Query('sourceId') sourceId: string | undefined,
    @Query('sourceFolder') sourceFolder: string | undefined,
    @Query('type') type: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.searchWorkspace(
      workspaceId,
      user,
      q ?? '',
      positiveInt(page, 1),
      Math.min(100, positiveInt(pageSize, 20)),
      folderId === 'ROOT' ? null : folderId,
      sourceId,
      sourceFolder,
      { type, dateFrom, dateTo },
    );
  }

  @Get(':workspaceId/search/sources')
  searchSources(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.searchSources(workspaceId, user);
  }

  @Get(':workspaceId/search/sources/:sourceId/folders')
  searchSourceFolders(
    @Param('workspaceId') workspaceId: string,
    @Param('sourceId') sourceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.searchSourceFolders(workspaceId, sourceId, user);
  }

  @Get(':workspaceId/member-candidates')
  memberCandidates(
    @Param('workspaceId') workspaceId: string,
    @Query('q') q: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.memberCandidates(workspaceId, user, q ?? '');
  }

  @Get(':workspaceId/membership-candidates')
  membershipCandidates(
    @Param('workspaceId') workspaceId: string,
    @Query('q') q: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.membershipCandidates(workspaceId, user, q ?? '');
  }

  @Get(':workspaceId/search/names')
  searchNames(
    @Param('workspaceId') workspaceId: string,
    @Query('q') q: string | undefined,
    @Query('folderId') folderId: string | undefined,
    @Query('sourceId') sourceId: string | undefined,
    @Query('sourceFolder') sourceFolder: string | undefined,
    @Query('type') type: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.searchNames(
      workspaceId,
      user,
      q ?? '',
      folderId === 'ROOT' ? null : folderId,
      positiveInt(page, 1),
      Math.min(100, positiveInt(pageSize, 20)),
      sourceId,
      sourceFolder,
      { type, dateFrom, dateTo },
    );
  }

  @Get(':workspaceId/documents/:id')
  metadata(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Query('pageNumber') page: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.metadata(
      workspaceId,
      id,
      user,
      page ? positiveInt(page, 1) : undefined,
    );
  }

  @Post(':workspaceId/documents/:id/ocr')
  @ApiOperation({
    summary: 'Inicia OCR local aislado para el PDF de una dependencia',
  })
  startDocumentOcr(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.startWorkspaceOcr(workspaceId, id, user);
  }

  @Get(':workspaceId/documents/:id/structure')
  @ApiOperation({ summary: 'Detecta secciones con ACL del espacio documental' })
  structure(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.corpusDocuments.structure(
      id,
      'RESTRICTED',
      workspaceId,
      user.id,
    );
  }

  @Get(':workspaceId/documents/:id/matches')
  matches(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Query('q') q: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.matches(workspaceId, id, user, q ?? '');
  }

  @Get(':workspaceId/documents/:id/file')
  async file(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Headers('range') range: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    return this.workspaces.streamFile(
      workspaceId,
      id,
      user,
      response,
      range,
      download === 'true',
    );
  }

  @Post(':workspaceId/members')
  upsertMember(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ManageWorkspaceMemberDto,
  ) {
    return this.workspaces.manageMember(workspaceId, user, body);
  }

  @Get(':workspaceId/members')
  members(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.members(workspaceId, user);
  }

  @Get(':workspaceId/activity')
  activity(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspaces.activity(workspaceId, user);
  }
}

function positiveInt(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (
    typeof value !== 'string' ||
    !/^\d+$/u.test(value) ||
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > 1_000_000
  ) {
    throw new BadRequestException(
      'La paginación requiere un número entero positivo válido.',
    );
  }
  return parsed;
}
