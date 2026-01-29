import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
  ) {}

  async register(input: { username: string; password: string; displayName?: string }) {
    const existed = await this.users.findByUsername(input.username);
    if (existed) throw new ConflictException('Username already exists');

    const passwordHash = await bcrypt.hash(input.password, 10);

    const user = await this.users.createUser({
      username: input.username,
      passwordHash,
      displayName: input.displayName,
    });

    const accessToken = await this.signToken(user.id, user.username);

    return {
      user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl },
      accessToken,
    };
  }

  async login(input: { username: string; password: string }) {
    const user = await this.users.findByUsername(input.username);
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    const accessToken = await this.signToken(user.id, user.username);

    return {
      user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl },
      accessToken,
    };
  }

  private signToken(userId: string, username: string) {
    return this.jwt.signAsync({ sub: userId, username });
  }
}
