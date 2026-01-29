import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { MessagesModule } from '../messages/messages.module';

@Module({
  imports: [ConfigModule, JwtModule.register({}), MessagesModule],
  providers: [ChatGateway],
  exports: [ChatGateway],
})
export class RealtimeModule {}

