import { env } from './env';
import { app } from './app';
import { prisma } from './db';

const server = app.listen(env.PORT, () => {
  console.log(`RM Lab API ouvindo na porta ${env.PORT}`);
});

const shutdown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
