import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_QUERY_TOO_LONG_MESSAGE,
} from '../search-query-constraints';
import { SugerenciasQueryDto } from './sugerencias-query.dto';

export class BusquedaSimpleQueryDto {
  @ApiPropertyOptional({ maxLength: SEARCH_QUERY_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_QUERY_MAX_LENGTH, {
    message: SEARCH_QUERY_TOO_LONG_MESSAGE,
  })
  query?: string;
}

export class InterpretarQueryDto extends SugerenciasQueryDto {
  @ApiPropertyOptional({ enum: ['AND', 'OR'] })
  @IsOptional()
  @IsIn(['AND', 'OR'])
  operador?: 'AND' | 'OR';
}
