import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { MemberRole } from '@prisma/client';

export class GroupMemberInput {
  @ApiProperty({ example: 'johndoe' })
  @IsString()
  @MinLength(3)
  username!: string;

  @ApiPropertyOptional({ enum: MemberRole, default: MemberRole.MEMBER })
  @IsOptional()
  @IsEnum(MemberRole)
  role?: MemberRole;
}

export class CreateGroupDto {
  @ApiProperty({ example: 'My awesome group' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiProperty({ type: [GroupMemberInput] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GroupMemberInput)
  members!: GroupMemberInput[];
}