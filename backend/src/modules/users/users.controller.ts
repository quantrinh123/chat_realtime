import { Body, Controller, Get, Param, Patch, UseGuards, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/UpdateProfile.dto';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@CurrentUser() user: { userId: string; username: string }) {
    const me = await this.users.getMe(user.userId);
    if (!me) throw new NotFoundException('User not found');
    return me;
  }

  @Get('by-username/:username')
  async byUsername(@Param('username') username: string) {
    const u = await this.users.findPublicByUsername(username);
    if (!u) throw new NotFoundException('User not found');
    return u;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me/profile')
  updateProfile(@CurrentUser() user: { userId: string }, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.userId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('contacts')
  listContacts(@CurrentUser() user: { userId: string }) {
    return this.users.listContacts(user.userId);
  }
}