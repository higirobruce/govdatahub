import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsInt, IsBoolean, IsOptional, Min, Max } from 'class-validator';

export class UpdateConnectionDto {
  @ApiProperty({ example: 'Finance DB', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: 'localhost', required: false })
  @IsOptional()
  @IsString()
  host?: string;

  @ApiProperty({ example: 5432, required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;

  @ApiProperty({ example: 'admin', required: false })
  @IsOptional()
  @IsString()
  username?: string;

  /** Omit or send empty string to keep the existing password. */
  @ApiProperty({ example: 'secret', required: false })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ example: 'finance_db', required: false })
  @IsOptional()
  @IsString()
  database?: string;

  @ApiProperty({ example: false, required: false })
  @IsOptional()
  @IsBoolean()
  ssl?: boolean;

  @ApiProperty({ example: 'MY_WAREHOUSE', required: false })
  @IsOptional()
  @IsString()
  warehouse?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  keyFile?: string;
}
