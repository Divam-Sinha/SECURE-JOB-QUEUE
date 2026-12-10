const emailHandler = require('./email.handler');
const webhookHandler = require('./webhook.handler');

const handlers = {
  email: emailHandler,
  webhook: webhookHandler,
};

function getHandler(type) {
  return handlers[type] || null;
}

module.exports = {
  getHandler,
};