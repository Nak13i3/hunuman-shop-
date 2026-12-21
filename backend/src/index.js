import http from 'node:http';
import express from 'express';
import { syncAdmin } from './auth.js';
import { config } from './config.js';
import { migrate, pool } from './db.js';
import { router } from './routes.js';
import { seed } from './seed.js';
import { ApiError } from './validate.js';
import { attachWs } from './ws.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind nginx: req.ip is the real visitor
app.use(express.json({ limit: '100kb' }));
app.use('/api', router);

app.use('/api', (_req, _res, next) => next(new ApiError(404, 'Not found')));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error('[error]', err);
  res.status(500).json({ error: 'Something went wrong' });
});

await migrate();
await syncAdmin();
await seed();

const server = http.createServer(app);
attachWs(server);
server.listen(config.port, () => console.log(`[shop] api listening on :${config.port}`));

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close();
    pool.end().finally(() => process.exit(0));
  });
}
