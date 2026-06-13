import { buildApp } from './app';

const app = buildApp();
const port = parseInt(process.env.PORT || '4000');
const host = process.env.HOST || '0.0.0.0';

const start = async () => {
  try {
    await app.listen({ port, host });
    console.log(`🚀 API server is running on http://${host}:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
