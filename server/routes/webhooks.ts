import crypto from 'crypto';
import { Router, type Request } from 'express';
import { pool } from '../db.js';
import { verifyTimingSafeString } from '../security.js';

export const webhooksRouter = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

webhooksRouter.get('/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
  const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
  const expectedToken = (process.env.WHATSAPP_VERIFY_TOKEN ?? '').trim();
  if (!expectedToken) {
    res.status(503).send('WHATSAPP_VERIFY_TOKEN is not configured.');
    return;
  }
  if (mode === 'subscribe' && token && verifyTimingSafeString(token, expectedToken)) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).send('Verification failed.');
});

webhooksRouter.post('/whatsapp', async (req: RawBodyRequest, res) => {
  const appSecret = (process.env.WHATSAPP_APP_SECRET ?? '').trim();
  if (appSecret) {
    const signature = req.headers['x-hub-signature-256'];
    if (typeof signature !== 'string' || !signature.startsWith('sha256=')) {
      res.status(401).json({ error: 'Missing Meta webhook signature.' });
      return;
    }
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
    if (!verifyTimingSafeString(signature, expected)) {
      res.status(401).json({ error: 'Invalid Meta webhook signature.' });
      return;
    }
  }

  const body = req.body as {
    entry?: Array<{ changes?: Array<{ value?: { statuses?: Array<{
      id?: string;
      status?: string;
      errors?: Array<{ title?: string; message?: string; code?: number }>;
    }> } }> }>;
  };
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const status of change.value?.statuses ?? []) {
        if (!status.id || !status.status) continue;
        const normalized = status.status.toLowerCase();
        if (!['sent', 'delivered', 'read', 'failed'].includes(normalized)) continue;
        const errText = normalized === 'failed'
          ? status.errors?.map((error) => error.message || error.title || `Error ${error.code}`).join('; ')
            || 'WhatsApp delivery failed at carrier.'
          : '';
        await pool.execute(
          `UPDATE order_notifications
           SET delivery_status=?,
               error_details=CASE WHEN ?!='' THEN ? ELSE error_details END,
               delivered_at=CASE WHEN ? IN ('delivered','read')
                 THEN COALESCE(delivered_at,CURRENT_TIMESTAMP) ELSE delivered_at END,
               updated_at=CURRENT_TIMESTAMP
           WHERE provider_message_id=?`,
          [normalized, errText, errText, normalized, status.id]
        );
      }
    }
  }
  res.status(200).json({ received: true });
});
