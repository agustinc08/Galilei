import { IsBoolean, IsEnum, IsString } from 'class-validator';
import { WorkspaceDependencyType } from '../generated/prisma/client';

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
