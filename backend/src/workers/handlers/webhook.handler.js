function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function webhookHandler(payload) {
  const { url, method, data } = payload;

  await sleep(250 + Math.floor(Math.random() * 350));

  if (data && data.fail === true) {
    throw new Error(`Simulated HTTP 502 Bad Gateway from ${url}`);
  }

  console.log(`[WebhookHandler] ${method} ${url} succeeded`);
  return { url, method, status: 200 };
}

module.exports = webhookHandler;