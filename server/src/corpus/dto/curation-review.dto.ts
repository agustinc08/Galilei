import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';

export class CurationDecisionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';
}

export class ClassificationReviewDto extends CurationDecisionDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  value?: string;
}

export class ClassificationBatchDto extends CurationDecisionDto {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}

export class ClassificationRevertDto {
  @IsString()
  reason!: string;
}

export class DocumentBatchDto {
  @IsArray()
  @IsString({ each: true })
  documentIds!: string[];
}

export class EditorialReviewDto {
  @IsIn(['REVIEW_PENDING', 'SELECTED', 'NOT_SELECTED'])
  status!: 'REVIEW_PENDING' | 'SELECTED' | 'NOT_SELECTED';

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
