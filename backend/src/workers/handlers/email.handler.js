function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function emailHandler(payload) {
  const { to, subject, body } = payload;

  // Demo hooks for testing retries and timeouts
  if (subject.includes('[SLOW]')) {
    await sleep(15000);
  } else {
    await sleep(300 + Math.floor(Math.random() * 400));
  }

  if (subject.includes('[FAIL]')) {
    throw new Error(`Simulated SMTP failure delivering to ${to}`);
  }

  console.log(`[EmailHandler] Sent email to ${to} | Subject: "${subject}" (${body.length} chars)`);
  return { deliveredTo: to };
}

module.exports = emailHandler;