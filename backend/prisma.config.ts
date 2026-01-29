import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'src/modules/database/prisma/schema.prisma',
  datasource: {
    // Use DATABASE_URL from environment; fall back to empty string for commands that don't need a DB
    url: process.env.DATABASE_URL ?? '',
  },
});


