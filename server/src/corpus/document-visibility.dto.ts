import {
  IsBoolean,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';

export class MakeDocumentPersonalDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  folderId?: string | null;

  @IsBoolean()
  confirmAccessChange!: boolean;
}

export class SharePersonalDocumentDto extends MakeDocumentPersonalDto {
  @IsString()
  @Length(1, 64)
  workspaceId!: string;
}

export class MoveWorkspaceDocumentDto {
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  confirmVisibilityChange?: boolean;
}
