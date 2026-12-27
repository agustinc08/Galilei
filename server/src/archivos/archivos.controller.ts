import {
  Controller,
  Delete,
  Get,
  InternalServerErrorException,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiExtension,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { open, type FileHandle } from 'node:fs/promises';
import { basename } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ROLES } from '../auth/constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { ArchivosService } from './archivos.service';
import { LocalDocumentStorageAdapter } from '../corpus/document-storage.adapter';
import {
  safeContentDisposition,
  singleByteRange,
} from '../corpus/corpus-document-access.service';

const verifiedStorage = new LocalDocumentStorageAdapter();
async function sendPdfFile(req: Request, res: Response, absolutePath: string) {
  let handle: FileHandle | undefined;
  let size: number;
  const contentHash = /^([a-f0-9]{64})\.pdf$/u.exec(
    basename(absolutePath),
  )?.[1];
  try {
    if (contentHash)
      ({ handle, size } = await verifiedStorage.openVerifiedPath(
        absolutePath,
        contentHash,
      ));
    else {
      handle = await open(absolutePath, 'r');
      const info = await handle.stat();
      if (!info.isFile()) throw new Error('Invalid PDF file');
      size = info.size;
    }
  } catch (error) {
    await handle?.close();
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new NotFoundException('Archivo no encontrado.');
    throw new InternalServerErrorException('No se pudo abrir el PDF.');
  }
  try {
    const bytes = singleByteRange(req.get('Range'), size);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(bytes.status);
    if (bytes.status === 416) {
      res.setHeader('Content-Range', `bytes */${size}`);
      return res.end();
    }
    if (bytes.status === 206)
      res.setHeader(
        'Content-Range',
        `bytes ${bytes.start}-${bytes.end}/${size}`,
      );
    res.setHeader(
      'Content-Length',
      String(bytes.status === 206 ? bytes.end - bytes.start + 1 : size),
    );
    if (req.method === 'HEAD' || size === 0) return res.end();
    await pipeline(
      handle.createReadStream({
        start: bytes.start,
        end: bytes.end,
        autoClose: false,
      }),
      res,
    );
  } finally {
    await handle.close();
  }
}

@ApiTags('archivos')
@ApiBearerAuth()
@Roles(ROLES.ADMIN, ROLES.OPERADOR)
@Controller('archivos')
export class ArchivosController {
  constructor(private readonly archivosService: ArchivosService) {}

  @Post('upload/sentencia/:sentenciaId')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiOperation({ summary: 'Sube un PDF asociado a una sentencia' })
  uploadSentenciaPdf(
    @Param('sentenciaId', ParseIntPipe) sentenciaId: number,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.archivosService.uploadSentenciaPdf(sentenciaId, file, user.id);
  }

  @Post('upload/jurisprudencia')
  @Roles(ROLES.ADMIN, ROLES.OPERADOR, ROLES.JURISPRUDENCIA)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Incorpora un PDF y crea un borrador de Jurisprudencia',
  })
  uploadJurisprudenciaDraft(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.archivosService.uploadJurisprudenciaDraft(file, user.id);
  }

  @Get('sentencia/:sentenciaId')
  @ApiOperation({ summary: 'Lista PDFs de una sentencia' })
  findBySentencia(@Param('sentenciaId', ParseIntPipe) sentenciaId: number) {
    return this.archivosService.findBySentencia(sentenciaId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene metadata de un PDF' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.archivosService.findOne(id);
  }

  @Get(':id/download')
  @Roles(ROLES.ADMIN, ROLES.OPERADOR, ROLES.JURISPRUDENCIA)
  @ApiOperation({ summary: 'Descarga un PDF' })
  async download(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const { archivo, absolutePath } = await this.archivosService.getDownload(
      id,
      user.id,
    );

    res.setHeader('Content-Type', archivo.mimeType ?? 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      safeContentDisposition(
        archivo.nombreOriginal ?? archivo.nombreArchivo,
        false,
      ),
    );

    return sendPdfFile(req, res, absolutePath);
  }

  @Delete(':id')
  @ApiExtension('x-galilei-contract', 'judicial-preservation-v1')
  @Roles(ROLES.ADMIN)
  @ApiOperation({
    summary: 'Borrado bloqueado por conservación de la procedencia del PDF',
    description:
      'La ruta se mantiene por compatibilidad. Para retirar el fallo de consulta se debe archivar la sentencia. No elimina metadatos ni archivos.',
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sesión no válida.' })
  @ApiForbiddenResponse({ description: 'Se requiere administración.' })
  @ApiConflictResponse({
    description: 'El PDF y su procedencia se conservan, incluso para ADMIN.',
  })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.archivosService.remove(id, user.id);
  }
}

@ApiTags('public-archivos')
@Public()
@Controller('public/sentencias')
export class PublicArchivosController {
  constructor(private readonly archivosService: ArchivosService) {}

  @Get(':slug/pdf')
  @ApiOperation({ summary: 'Abre el PDF público principal de una sentencia' })
  async downloadPublicPdf(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { archivo, absolutePath } =
      await this.archivosService.getPublicPdfByIdentifier(slug);

    res.setHeader('Content-Type', archivo.mimeType ?? 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      safeContentDisposition(
        archivo.nombreOriginal ?? archivo.nombreArchivo,
        true,
      ),
    );

    return sendPdfFile(req, res, absolutePath);
  }
}
