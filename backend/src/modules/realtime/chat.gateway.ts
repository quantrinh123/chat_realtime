import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Injectable, Logger } from '@nestjs/common';
import { MessagesService } from '../messages/messages.service';
import { PrismaService } from '../database/prisma.service';

type AuthedSocket = Socket & {
  user?: {
    userId: string;
    username: string;
  };
};

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  },
})
@Injectable()
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly messages: MessagesService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: AuthedSocket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        (client.handshake.query?.token as string | undefined) ??
        (client.handshake.headers['authorization'] as string | undefined)?.replace(
          /^Bearer\s+/i,
          '',
        );

      if (!token) {
        this.logger.warn('Missing JWT token on websocket connection');
        client.disconnect(true);
        return;
      }

      const secret = this.config.getOrThrow<string>('JWT_SECRET');
      const payload = await this.jwt.verifyAsync<{ sub: string; username: string }>(
        token,
        { secret },
      );

      client.user = { userId: payload.sub, username: payload.username };
      client.join(`user:${client.user.userId}`);

      this.logger.debug(
        `Client connected: ${client.id} (userId=${client.user.userId}, username=${client.user.username})`,
      );
    } catch (error) {
      this.logger.warn(`JWT validation failed on websocket connection: ${error}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthedSocket) {
    if (client.user) {
      this.logger.debug(
        `Client disconnected: ${client.id} (userId=${client.user.userId}, username=${client.user.username})`,
      );
    } else {
      this.logger.debug(`Client disconnected: ${client.id}`);
    }
  }

  /**
   * Client join room của 1 conversation để nhận realtime message.
   */
  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ) {
    if (!client.user) return;
    // Membership check to avoid joining conversations user is not part of
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: data.conversationId,
          userId: client.user.userId,
        },
      },
    });

    if (!member) {
      this.logger.warn(
        `User ${client.user.userId} attempted to join conversation ${data.conversationId} without membership`,
      );
      client.emit('conversation.error', {
        type: 'forbidden',
        message: 'Bạn không nằm trong cuộc hội thoại này.',
      });
      return;
    }

    client.join(`conversation:${data.conversationId}`);
  }

  @SubscribeMessage('leave_conversation')
  handleLeaveConversation(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ) {
    if (!client.user) return;
    client.leave(`conversation:${data.conversationId}`);
  }

  /**
   * Gửi tin nhắn qua socket:
   * - Lưu DB qua MessagesService (giống REST)
   * - Emit lại cho tất cả client trong room conversation.
   */
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    data: {
      conversationId: string;
      content: string;
      clientMsgId?: string;
      replyToMessageId?: string;
    },
  ) {
    if (!client.user) return;

    const trimmed = data.content?.trim();
    if (!trimmed) return;

    const message = await this.messages.sendMessage(
      data.conversationId,
      client.user.userId,
      {
        content: trimmed,
        clientMsgId: data.clientMsgId,
        replyToMessageId: data.replyToMessageId,
      },
    );

    this.server
      .to(`conversation:${data.conversationId}`)
      .emit('message.created', message);
  }

  /**
   * Typing indicator: chỉ emit realtime, không lưu DB.
   */
  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    data: { conversationId: string; isTyping: boolean },
  ) {
    if (!client.user) return;

    this.server.to(`conversation:${data.conversationId}`).emit('typing', {
      conversationId: data.conversationId,
      userId: client.user.userId,
      username: client.user.username,
      isTyping: data.isTyping,
    });
  }
}

