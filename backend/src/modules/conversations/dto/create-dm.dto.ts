import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateDmDto {
  @ApiProperty({ example: 'johndoe' })
  @IsString()
  @MinLength(3)
  username!: string;
}