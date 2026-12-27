import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  WorkspaceDependencyType,
  WorkspaceRole,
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

export class RenamePersonalFolderDto extends RenameDocumentFolderDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  expectedName?: string;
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

export class ManageWorkspaceMemberDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  userId!: number;

  @IsEnum(WorkspaceRole)
  role!: WorkspaceRole;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}

export class SetWorkspaceFolderAccessDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2_147_483_647, { each: true })
  userIds?: number[];

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(WorkspaceVisibilityScope)
  visibilityScope?: WorkspaceVisibilityScope;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  confirmAccessChange?: boolean;
}

export class FolderUploadSummaryDto {
  @IsString()
  folderImportId!: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  rootFolderNames?: string[];

  @IsInt()
  rootFolderCount!: number;

  @IsInt()
  folderCount!: number;

  @IsInt()
  totalFiles!: number;

  @IsInt()
  eligibleFiles!: number;

  @IsInt()
  omittedFiles!: number;

  @IsInt()
  preflightErrorFiles!: number;

  @IsInt()
  attemptedFiles!: number;

  @IsInt()
  addedFiles!: number;

  @IsInt()
  duplicateFiles!: number;

  @IsInt()
  failedFiles!: number;

  @IsInt()
  notSentFiles!: number;
}
