require('dotenv').config();
const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { createSequelize } = require('./db/sequelize');
const { createSqlUsageStore } = require('./usage/usageStore');
const { createProvider } = require('./providers');
const { createAppClient } = require('./appClient');
const { createApp } = require('./app');

const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;

const main = async () => {
  const config = loadConfig();
  const logger = createLogger(config);
  const sequelize = createSequelize(config.db, logger);
  await sequelize.authenticate();
  const usage = createSqlUsageStore({ sequelize, timezone: config.timezone });
  const provider = createProvider(config.ai);
  const appClient = createAppClient(config.app);
  const app = createApp({ config, provider, usage, appClient, logger });

  const server = app.listen(config.http.port, config.http.host, () => {
    logger.info({ host: config.http.host, port: config.http.port, provider: provider.name, model: provider.model }, 'assistant-service started');
  });
  const purge = () => usage.purgeOld(30).catch((err) => logger.warn({ err: { message: err.message } }, 'purge usage failed'));
  purge();
  const timer = setInterval(purge, PURGE_EVERY_MS);
  timer.unref();

  const shutdown = (signal) => {
    logger.info({ signal }, 'shutting down');
    clearInterval(timer);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

main().catch((err) => {
  console.error(`[assistant-service] Không khởi động được: ${err.message}`);
  process.exit(1);
});
