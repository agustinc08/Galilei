import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Matches,
  ValidateIf,
} from 'class-validator';

export class CreateSumarioDto {
  @ApiPropertyOptional({ example: 'SUM 1' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  numeroSumario?: string;

  @ApiPropertyOptional({ example: 'Responsabilidad civil' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  tema?: string;

  @ApiProperty({ example: 'Texto del sumario jurisprudencial.' })
  @IsString()
  @MinLength(1)
  @Matches(/\S/u)
  texto!: string;

  @ApiPropertyOptional({ example: 'Palabras clave para búsqueda inicial' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resumenBusqueda?: string;

  @ApiPropertyOptional({ example: false })
  @ValidateIf((_record, value) => value !== undefined)
  @IsBoolean()
  publicado?: boolean;

  @ApiPropertyOptional({ example: true })
  @ValidateIf((_record, value) => value !== undefined)
  @IsBoolean()
  activo?: boolean;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sentenciaId!: number;
}
