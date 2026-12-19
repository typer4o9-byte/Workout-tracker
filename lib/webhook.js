'use strict';

const crypto = require('crypto');

function signPayload(secret, unixSeconds, rawJsonBody) {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${unixSeconds}.${rawJsonBody}`)
    .digest('hex');
  return `t=${unixSeconds},v1=${digest}`;
}

function dispatchWorkoutWebhook(payload) {
  const url = process.env.WORKOUT_WEBHOOK_URL;
  if (!url) return;

  const rawJsonBody = JSON.stringify(payload);
  const unixSeconds = Math.floor(Date.now() / 1000);
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'workout-tracker/1.0',
  };

  if (process.env.WORKOUT_WEBHOOK_SECRET) {
    headers['X-Workout-Signature'] = signPayload(
      process.env.WORKOUT_WEBHOOK_SECRET,
      unixSeconds,
      rawJsonBody
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  fetch(url, {
    method: 'POST',
    headers,
    body: rawJsonBody,
    signal: controller.signal,
  })
    .then(async (response) => {
      const text = await response.text().catch(() => '');
      if (!response.ok) {
        console.error(
          `[webhook] workout_completed failed status=${response.status} body=${text.slice(0, 300)}`
        );
        return;
      }
      console.error(`[webhook] workout_completed delivered status=${response.status}`);
    })
    .catch((error) => {
      console.error(`[webhook] workout_completed error: ${error.message}`);
    })
    .finally(() => {
      clearTimeout(timeout);
    });
}

module.exports = {
  signPayload,
  dispatchWorkoutWebhook,
};
