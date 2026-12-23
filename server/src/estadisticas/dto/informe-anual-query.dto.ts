import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class InformeAnualQueryDto {
  @ApiPropertyOptional({ example: 2026, minimum: 100, maximum: 9999 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d{1,4}$/u.test(value)
      ? Number(value)
      : value,
  )
  @IsInt()
  @Min(100)
  @Max(9999)
  anio?: number;
}

export class ExportarInformeAnualQueryDto extends InformeAnualQueryDto {
  @ApiPropertyOptional({ enum: ['pdf', 'docx'], default: 'pdf' })
  @IsOptional()
  @IsIn(['pdf', 'docx'])
  formato?: 'pdf' | 'docx';
}
