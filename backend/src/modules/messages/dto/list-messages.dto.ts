import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';

export class ListMessagesQueryDto {
  @ApiPropertyOptional({ description: 'Cursor message id (paginate backwards from this id)' })
  @IsOptional()
  @IsString()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}