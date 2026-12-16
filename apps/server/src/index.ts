import { createServerApp } from './app.js';

const port = Number(process.env.PORT ?? 4000);

const { httpServer } = createServerApp();

httpServer.listen(port, () => {
  console.log(`[fuseword] server listening on http://localhost:${port}`);
});
