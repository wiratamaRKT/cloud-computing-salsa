const { createApp, initApp } = require('../src/server');

const app = createApp();
let initPromise = null;

module.exports = async function handler(req, res) {
  if (!initPromise) {
    initPromise = initApp().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return app(req, res);
};
