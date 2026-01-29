import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { UsersService } from '../users/users.service';
import { Prisma, MemberRole } from '@prisma/client';
import { ChatGateway } from '../realtime/chat.gateway';

function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

@Injectable()
export class ConversationsService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private chatGateway: ChatGateway,
  ) {}

  async createOrGetDmByUsername(currentUserId: string, otherUsername: string) {
    const other = await this.users.findByUsername(otherUsername);
    if (!other) throw new NotFoundException('User not found');

    return this.createOrGetDmByUserId(currentUserId, other.id);
  }

  async createOrGetDmByUserId(currentUserId: string, otherUserId: string) {
    if (currentUserId === otherUserId) {
      throw new BadRequestException('Cannot DM yourself');
    }

    const [user1Id, user2Id] = canonicalPair(currentUserId, otherUserId);

    const existed = await this.prisma.dmConversation.findUnique({
      where: { user1Id_user2Id: { user1Id, user2Id } }, // composite id
      select: { conversationId: true },
    });

    if (existed) {
      const conv = await this.prisma.conversation.findUnique({
        where: { id: existed.conversationId },
        include: {
          members: {
            include: {
              user: true,
            },
          },
          lastMessage: true,
        },
      });

      if (conv) {
        // thông báo cho hai user nếu cần
        this.notifyConversationCreated(conv);
      }

      return conv;
    }

    try {
      const conv = await this.prisma.$transaction(async (tx) => {
        const conv = await tx.conversation.create({
          data: { type: 'DM', createdById: currentUserId },
        });

        await tx.conversationMember.createMany({
          data: [
            { conversationId: conv.id, userId: currentUserId },
            { conversationId: conv.id, userId: otherUserId },
          ],
        });

        await tx.dmConversation.create({
          data: { user1Id, user2Id, conversationId: conv.id },
        });

        return tx.conversation.findUnique({
          where: { id: conv.id },
          include: {
            members: {
              include: {
                user: true,
              },
            },
            lastMessage: true,
          },
        });
      });

      if (conv) {
        this.notifyConversationCreated(conv);
      }

      return conv;
    } catch (e) {
      // Handle race: someone else created mapping first
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dm = await this.prisma.dmConversation.findUnique({
          where: { user1Id_user2Id: { user1Id, user2Id } },
          select: { conversationId: true },
        });
        if (!dm) throw e;

        return this.prisma.conversation.findUnique({
          where: { id: dm.conversationId },
          include: {
            members: {
              include: {
                user: true,
              },
            },
            lastMessage: true,
          },
        });
      }
      throw e;
    }
  }
  async createGroupConversation(
    creatorId: string,
    input: { title: string; members: { username: string; role?: MemberRole }[] },
  ) {
    if (!input.members || input.members.length === 0) {
      throw new BadRequestException('Group must have at least one other member');
    }

    // Lấy user theo username
    const users = await this.prisma.user.findMany({
      where: { username: { in: input.members.map((m) => m.username) } },
      select: { id: true, username: true },
    });

    if (users.length !== input.members.length) {
      const foundUsernames = new Set(users.map((u) => u.username));
      const missing = input.members
        .filter((m) => !foundUsernames.has(m.username))
        .map((m) => m.username);
      throw new NotFoundException(`Users not found: ${missing.join(', ')}`);
    }

    const memberMap = new Map(input.members.map((m) => [m.username, m.role ?? MemberRole.MEMBER]));

    const conv = await this.prisma.$transaction(async (tx) => {
      const conv = await tx.conversation.create({
        data: {
          type: 'GROUP',
          title: input.title,
          createdById: creatorId,
        },
      });

      // Creator luôn là OWNER
      const membersData = [
        {
          conversationId: conv.id,
          userId: creatorId,
          role: MemberRole.OWNER,
        },
        ...users.map((u) => ({
          conversationId: conv.id,
          userId: u.id,
          role: memberMap.get(u.username) ?? MemberRole.MEMBER,
        })),
      ];

      await tx.conversationMember.createMany({ data: membersData });

      return tx.conversation.findUnique({
        where: { id: conv.id },
        include: {
          members: {
            include: {
              user: true,
            },
          },
          lastMessage: true,
        },
      });
    });

    if (conv) {
      this.notifyConversationCreated(conv);
    }

    return conv;
  }

  async listInbox(userId: string) {
    // Lấy tất cả conversation mà user là member, kèm lastMessage + members
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      include: {
        conversation: {
          include: {
            lastMessage: true,
            members: {
              where: { leftAt: null }, // Chỉ lấy active members
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        conversation: {
          lastMessageAt: 'desc',
        },
      },
    });

    // Tính unreadCount cho từng conversation dựa trên lastReadAt
    const items = await Promise.all(
      memberships.map(async (member) => {
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: member.conversationId,
            deletedAt: null,
            createdAt: member.lastReadAt
              ? { gt: member.lastReadAt }
              : undefined,
          },
        });

        return {
          conversationId: member.conversationId,
          role: member.role,
          lastReadAt: member.lastReadAt,
          unreadCount,
          conversation: member.conversation,
        };
      }),
    );

    return items;
  }

  async leaveConversation(userId: string, conversationId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });

    if (!member) {
      throw new NotFoundException('Bạn không nằm trong cuộc hội thoại này');
    }

    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        leftAt: new Date(),
        isPinned: false,
        muteUntil: null,
      },
    });

    return { success: true };
  }

  async kickMembersFromGroup(
    actingUserId: string,
    conversationId: string,
    usernames: string[],
  ) {
    if (!usernames?.length) {
      throw new BadRequestException('Danh sách username không được rỗng');
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: true,
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể kick thành viên trong group');
    }

    const actingMember = conversation.members.find(
      (m) => m.userId === actingUserId && m.leftAt === null,
    );
    if (!actingMember || (actingMember.role !== 'OWNER' && actingMember.role !== 'ADMIN')) {
      throw new ForbiddenException('Chỉ OWNER hoặc ADMIN mới được kick thành viên');
    }

    const users = await this.prisma.user.findMany({
      where: { username: { in: usernames } },
      select: { id: true, username: true },
    });

    if (!users.length) {
      throw new NotFoundException('Không tìm thấy user nào với các username đã cho');
    }

    const userById = new Map(users.map((u) => [u.id, u]));

    const membersToKick = conversation.members.filter(
      (m) =>
        m.leftAt === null &&
        userById.has(m.userId),
    );

    if (!membersToKick.length) {
      throw new BadRequestException('Không có thành viên hợp lệ để kick');
    }

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      for (const m of membersToKick) {
        // Không cho kick OWNER
        if (m.role === 'OWNER') {
          continue;
        }
        // ADMIN chỉ được kick MEMBER
        if (actingMember.role === 'ADMIN' && m.role !== 'MEMBER') {
          continue;
        }

        await tx.conversationMember.update({
          where: {
            conversationId_userId: {
              conversationId,
              userId: m.userId,
            },
          },
          data: {
            leftAt: now,
            isPinned: false,
            muteUntil: null,
          },
        });
      }
    });

    const updated = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          include: {
            user: true,
          },
        },
        lastMessage: true,
      },
    });

    if (updated) {
      this.notifyConversationCreated(updated);
    }

    return updated;
  }

  async addMembersToGroup(
    actingUserId: string,
    conversationId: string,
    input: { usernames: string[]; defaultRole?: MemberRole },
  ) {
    if (!input.usernames?.length) {
      throw new BadRequestException('Danh sách username không được rỗng');
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: true,
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể thêm thành viên cho nhóm');
    }

    const actingMember = conversation.members.find((m) => m.userId === actingUserId && m.leftAt === null);
    if (!actingMember || (actingMember.role !== 'OWNER' && actingMember.role !== 'ADMIN')) {
      throw new ForbiddenException('Chỉ OWNER hoặc ADMIN mới được thêm thành viên');
    }

    const users = await this.prisma.user.findMany({
      where: { username: { in: input.usernames } },
      select: { id: true, username: true },
    });

    if (!users.length) {
      throw new NotFoundException('Không tìm thấy user nào với các username đã cho');
    }

    const existingMembers = await this.prisma.conversationMember.findMany({
      where: {
        conversationId,
        userId: { in: users.map((u) => u.id) },
      },
    });

    const existingByUserId = new Map(existingMembers.map((m) => [m.userId, m]));

    const now = new Date();
    const defaultRole = input.defaultRole ?? MemberRole.MEMBER;

    const toReactivate = users
      .map((u) => existingByUserId.get(u.id))
      .filter((m): m is (typeof existingMembers)[number] => !!m && m.leftAt !== null);

    const toCreate = users.filter((u) => !existingByUserId.has(u.id));

    await this.prisma.$transaction(async (tx) => {
      if (toReactivate.length) {
        for (const m of toReactivate) {
          await tx.conversationMember.update({
            where: {
              conversationId_userId: {
                conversationId,
                userId: m.userId,
              },
            },
            data: {
              leftAt: null,
              joinedAt: now,
              role: defaultRole,
            },
          });
        }
      }

      if (toCreate.length) {
        await tx.conversationMember.createMany({
          data: toCreate.map((u) => ({
            conversationId,
            userId: u.id,
            role: defaultRole,
            joinedAt: now,
          })),
        });
      }
    });

    const updated = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          include: {
            user: true,
          },
        },
        lastMessage: true,
      },
    });

    if (updated) {
      this.notifyConversationCreated(updated);
    }

    return updated;
  }

  private notifyConversationCreated(conv: Prisma.ConversationGetPayload<{
    include: {
      members: {
        include: { user: true };
      };
      lastMessage: true;
    };
  }>) {
    const payload = {
      id: conv.id,
      type: conv.type,
      title: conv.title,
      createdById: conv.createdById,
      lastMessageAt: conv.lastMessageAt,
      lastMessage: conv.lastMessage,
      members: conv.members.map((m) => ({
        userId: m.userId,
        role: m.role,
        user: {
          id: m.user.id,
          username: m.user.username,
          displayName: m.user.displayName,
          avatarUrl: m.user.avatarUrl,
        },
      })),
    };

    for (const m of conv.members) {
      this.chatGateway.server
        .to(`user:${m.userId}`)
        .emit('conversation.created', payload);
    }
  }
}