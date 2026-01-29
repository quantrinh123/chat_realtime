import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
  } from '@nestjs/common';
  import { PrismaService } from '../database/prisma.service';
  import { Prisma } from '@prisma/client';
  
  @Injectable()
  export class MessagesService {
    constructor(private prisma: PrismaService) {}
  
    private async ensureMember(conversationId: string, userId: string) {
      const member = await this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (!member) {
        throw new ForbiddenException('You are not a member of this conversation');
      }
      return member;
    }
  
    /**
     * Send message + update conversation lastMessageId / lastMessageAt
     */
    async sendMessage(
      conversationId: string,
      senderId: string,
      input: { content: string; clientMsgId?: string; replyToMessageId?: string },
    ) {
      await this.ensureMember(conversationId, senderId);
  
      try {
        return await this.prisma.$transaction(async (tx) => {
          const message = await tx.message.create({
            data: {
              conversationId,
              senderId,
              content: input.content,
              clientMsgId: input.clientMsgId,
              replyToMessageId: input.replyToMessageId,
            },
            include: {
              sender: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          });
  
          await tx.conversation.update({
            where: { id: conversationId },
            data: {
              lastMessageId: message.id,
              lastMessageAt: message.createdAt,
            },
          });
  
          return message;
        });
      } catch (e) {
        // Handle unique clientMsgId per sender (idempotent gửi lại)
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          if (input.clientMsgId) {
            const existing = await this.prisma.message.findUnique({
              where: {
                senderId_clientMsgId: {
                  senderId,
                  clientMsgId: input.clientMsgId,
                },
              },
              include: {
                sender: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                  },
                },
              },
            });
            if (existing) return existing;
          }
        }
        throw e;
      }
    }
  
    /**
     * List messages with cursor pagination (by message id), include sender
     * - Trả về newest -> oldest (createdAt desc)
     * - Nếu có cursor: lấy các message "trước" cursor
     */
    async listMessages(
      conversationId: string,
      userId: string,
      opts: { cursor?: string; limit?: number },
    ) {
      await this.ensureMember(conversationId, userId);
  
      const take = opts.limit ?? 20;
  
      const where = {
        conversationId,
        deletedAt: null as Date | null,
      };
  
      const messages = await this.prisma.message.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        cursor: opts.cursor ? { id: opts.cursor } : undefined,
        skip: opts.cursor ? 1 : 0, // bỏ chính cursor
        include: {
          sender: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });
  
      const nextCursor = messages.length === take ? messages[messages.length - 1].id : null;
  
      return {
        items: messages,
        nextCursor,
      };
    }
  
    /**
     * Mark as read: update ConversationMember.lastReadMessageId / lastReadAt
     */
    async markAsRead(
      conversationId: string,
      userId: string,
      messageId: string,
    ) {
      await this.ensureMember(conversationId, userId);
  
      const message = await this.prisma.message.findUnique({
        where: { id: messageId },
        select: { id: true, conversationId: true, createdAt: true },
      });
  
      if (!message || message.conversationId !== conversationId) {
        throw new BadRequestException('Message does not belong to this conversation');
      }
  
      const updated = await this.prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: {
          lastReadMessageId: message.id,
          lastReadAt: message.createdAt, // hoặc new Date() nếu bạn thích
        },
      });
  
      return updated;
    }
  }