import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
  } from '@nestjs/common';
  import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
  import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
  import { CurrentUser } from '../../common/decorators/current-user.decorator';
  import { MessagesService } from './messages.service';
  import { SendMessageDto } from './dto/send-message.dto';
  import { ListMessagesQueryDto } from './dto/list-messages.dto';
  import { MarkReadDto } from './dto/mark-read.dto';
  
  @ApiTags('Messages')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Controller('conversations/:conversationId/messages')
  export class MessagesController {
    constructor(private messages: MessagesService) {}
  
    @Post()
    sendMessage(
      @Param('conversationId') conversationId: string,
      @CurrentUser() user: { userId: string; username: string },
      @Body() dto: SendMessageDto,
    ) {
      return this.messages.sendMessage(conversationId, user.userId, dto);
    }
  
    @Get()
    listMessages(
      @Param('conversationId') conversationId: string,
      @CurrentUser() user: { userId: string; username: string },
      @Query() query: ListMessagesQueryDto,
    ) {
      return this.messages.listMessages(conversationId, user.userId, {
        cursor: query.cursor,
        limit: query.limit,
      });
    }
  
    @Patch('read')
    markAsRead(
      @Param('conversationId') conversationId: string,
      @CurrentUser() user: { userId: string; username: string },
      @Body() dto: MarkReadDto,
    ) {
      return this.messages.markAsRead(conversationId, user.userId, dto.messageId);
    }
  }