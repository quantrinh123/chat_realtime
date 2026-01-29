import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID } from 'class-validator';

export class MarkReadDto {
  @ApiProperty({ description: 'Last read message id in this conversation' })
  @IsString()
  @IsUUID()
  messageId!: string;
}