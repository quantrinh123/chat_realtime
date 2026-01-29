import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../modules/database/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  findByUsername(username: string) {
    return this.prisma.user.findUnique({ where: { username } });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  createUser(data: { username: string; passwordHash: string; displayName?: string }) {
    return this.prisma.user.create({ data });
  }

  private readonly publicUserSelect = {
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    createdAt: true,
    updatedAt: true,
  } as const;
  
  getMe(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: this.publicUserSelect,
    });
  }
  
  findPublicByUsername(username: string) {
    return this.prisma.user.findUnique({
      where: { username },
      select: this.publicUserSelect,
    });
  }
  
  updateProfile(userId: string, data: { displayName?: string; avatarUrl?: string }) {
    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: this.publicUserSelect,
    });
  }

  listContacts(excludeUserId: string) {
    return this.prisma.user.findMany({
      where: { id: { not: excludeUserId } },
      select: this.publicUserSelect,
      orderBy: { createdAt: 'asc' },
    });
  }
}
