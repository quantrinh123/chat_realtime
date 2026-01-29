import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({ example: 'Hello world' })
  @IsString()
  @MinLength(1)
  content!: string;

  @ApiPropertyOptional({ example: 'client-msg-123' })
  @IsOptional()
  @IsString()
  clientMsgId?: string;

  @ApiPropertyOptional({ example: 'message-id-being-replied-to' })
  @IsOptional()
  @IsString()
  replyToMessageId?: string;
}