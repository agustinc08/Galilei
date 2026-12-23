import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class DigestoNameDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class DigestoCatalogDto extends DigestoNameDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
