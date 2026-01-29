import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ConversationsService } from './conversations.service';
import { CreateDmDto } from './dto/create-dm.dto';
import { CreateGroupDto } from './dto/create-group.dto';

@ApiTags('Conversations')
@Controller('conversations')
export class ConversationsController {
  constructor(private conversations: ConversationsService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('dm')
  createOrGetDm(
    @CurrentUser() user: { userId: string; username: string },
    @Body() dto: CreateDmDto,
  ) {
    return this.conversations.createOrGetDmByUsername(user.userId, dto.username);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('group')
  createGroup(
    @CurrentUser() user: { userId: string; username: string },
    @Body() dto: CreateGroupDto,
  ) {
    return this.conversations.createGroupConversation(user.userId, {
      title: dto.title,
      members: dto.members,
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('inbox')
  listInbox(@CurrentUser() user: { userId: string; username: string }) {
    return this.conversations.listInbox(user.userId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(':conversationId/leave')
  leaveConversation(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: { userId: string; username: string },
  ) {
    return this.conversations.leaveConversation(user.userId, conversationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(':conversationId/members/kick')
  kickMembers(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: { userId: string; username: string },
    @Body()
    body: {
      usernames: string[];
    },
  ) {
    return this.conversations.kickMembersFromGroup(user.userId, conversationId, body.usernames);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post(':conversationId/members')
  addMembers(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: { userId: string; username: string },
    @Body()
    body: {
      usernames: string[];
      defaultRole?: 'OWNER' | 'ADMIN' | 'MEMBER';
    },
  ) {
    return this.conversations.addMembersToGroup(user.userId, conversationId, {
      usernames: body.usernames,
      defaultRole: body.defaultRole,
    });
  }
}