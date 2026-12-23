import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, Min } from 'class-validator';

export class TrackEventoDto {
  @ApiProperty({
    example: 'suggestion_click',
  })
  @IsIn([
    'suggestion_click',
    'share_link',
    'view_documento',
    'print_result',
    'export_results',
    'print_ficha',
  ])
  tipoEvento!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sentenciaId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
