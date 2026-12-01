import { IsString, IsOptional, IsArray, IsIn } from 'class-validator';

export class UpdateSavedDashboardDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsOptional()
  widgets?: any[];

  @IsArray()
  @IsOptional()
  layout?: any[];

  @IsString()
  @IsOptional()
  @IsIn(['private', 'org'])
  visibility?: 'private' | 'org';
}
