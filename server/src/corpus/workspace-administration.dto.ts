import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  WorkspaceDependencyType,
  WorkspaceVisibilityScope,
} from '../generated/prisma/client';

export class CreateWorkspaceDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsEnum(WorkspaceDependencyType)
  type!: WorkspaceDependencyType;
}

export class SetWorkspaceActiveDto {
  @IsBoolean()
  active!: boolean;
}

export class RenameDocumentFolderDto {
  @IsString()
  name!: string;
}

export class CreatePersonalFolderDto extends RenameDocumentFolderDto {
  @IsOptional()
  @IsString()
  parentId?: string | null;
}

export class CreateWorkspaceFolderDto extends CreatePersonalFolderDto {
  @IsOptional()
  @IsEnum(WorkspaceVisibilityScope)
  visibilityScope?: WorkspaceVisibilityScope;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  userIds?: number[];

  @IsOptional()
  @IsString()
  folderImportId?: string;
}
