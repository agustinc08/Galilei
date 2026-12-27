import { IsBoolean, IsString, ValidateIf } from 'class-validator';

export class TestSourceAccessDto {
  @IsString()
  path!: string;
}

export class CreateDocumentSourceDto extends TestSourceAccessDto {
  @IsString()
  name!: string;
}

export class UpdateDocumentSourceDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  name?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  path?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  enabled?: boolean;
}
