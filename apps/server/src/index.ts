import { startServer } from './app';

startServer()
  .then(({ port }) => console.log(`[gbj] servidor de jogo ouvindo na porta ${port}`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
