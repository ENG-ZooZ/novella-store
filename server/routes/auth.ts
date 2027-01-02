import crypto from 'crypto';
import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db.js';
import {
  type AuthenticatedRequest,
  createRateLimiter,
  hashPassword,
  isValidEmail,
  isValidPhoneNumber,
  normalizePhoneNumber,
  requireCustomerAuth,
  resolvePublicBaseUrl,
  signAuthToken,
  verifyPassword,
} from '../security.js';
import { sendPasswordResetEmail } from '../services/notifications.js';

export const authRouter = Router();
const authLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 25, keyPrefix: 'customer_auth' });

authRouter.post('/register', authLimiter, async (req, res) => {
  const { fullName, email, phone, password, whatsappOptIn, smsOptIn, emailOptIn } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Please provide your full name.' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (typeof phone === 'string' && phone.trim() && !isValidPhoneNumber(phone)) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = typeof phone === 'string' && phone.trim() ? normalizePhoneNumber(phone) : '';
  const [existing] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM users WHERE email=? LIMIT 1',
    [normalizedEmail]
  );
  if (existing.length) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const waOpt = typeof whatsappOptIn === 'boolean' ? (whatsappOptIn ? 1 : 0) : null;
  const smsOpt = typeof smsOptIn === 'boolean' ? (smsOptIn ? 1 : 0) : null;
  const emOpt = typeof emailOptIn === 'boolean' ? (emailOptIn ? 1 : 0) : null;
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users
     (full_name, email, phone, password, role, status, whatsapp_opt_in, sms_opt_in, email_opt_in)
     VALUES (?, ?, ?, ?, 'customer', 'active', ?, ?, ?)`,
    [fullName.trim(), normalizedEmail, normalizedPhone, hashPassword(password), waOpt, smsOpt, emOpt]
  );
  const token = signAuthToken({ sub: result.insertId, email: normalizedEmail, role: 'customer' });
  res.status(201).json({
    token,
    user: {
      id: result.insertId,
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      whatsappOptIn: Boolean(whatsappOptIn),
      smsOptIn: smsOptIn === true,
      emailOptIn: emailOptIn !== false,
    },
  });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, full_name, email, phone, password, status,
            whatsapp_opt_in, sms_opt_in, email_opt_in
     FROM users WHERE email=? LIMIT 1`,
    [normalizedEmail]
  );
  const user = rows[0];
  if (!user || user.status !== 'active' || !verifyPassword(password, user.password)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = signAuthToken({ sub: user.id, email: user.email, role: 'customer' });
  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      whatsappOptIn: user.whatsapp_opt_in === null ? false : Boolean(user.whatsapp_opt_in),
      smsOptIn: Boolean(user.sms_opt_in),
      emailOptIn: user.email_opt_in === null ? false : Boolean(user.email_opt_in),
    },
  });
});

authRouter.post('/forgot-password', authLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, status FROM users WHERE email=? LIMIT 1`,
    [email]
  );
  let emailDispatched = false;
  if (rows[0]?.status === 'active') {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await pool.execute(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [rows[0].id, tokenHash, expiresAt]
    );
    const resetUrl = `${resolvePublicBaseUrl(req)}/account?resetToken=${encodeURIComponent(rawToken)}`;
    emailDispatched = await sendPasswordResetEmail(email, resetUrl).catch(() => false);
  }
  res.json({
    emailDispatched,
    message: 'If an active account matches this email, password reset instructions will be dispatched when SMTP email delivery is configured.',
  });
});

authRouter.post('/reset-password', authLimiter, async (req, res) => {
  const { token, newPassword } = req.body ?? {};
  if (typeof token !== 'string' || token.trim().length < 16 || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid reset token and a password of at least 8 characters are required.' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, user_id, expires_at, used_at FROM password_resets
     WHERE token_hash=? LIMIT 1`,
    [tokenHash]
  );
  const record = rows[0];
  if (!record || record.used_at || new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset token is invalid or expired.' });
    return;
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      'UPDATE users SET password=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [hashPassword(newPassword), record.user_id]
    );
    await connection.execute(
      'UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE id=?',
      [record.id]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ message: 'Password reset successfully.' });
});

authRouter.get('/me', requireCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.sub;
  const [userRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, full_name, email, phone, status, whatsapp_opt_in, sms_opt_in, email_opt_in, created_at
     FROM users WHERE id=? LIMIT 1`,
    [userId]
  );
  const user = userRows[0];
  if (!user || user.status !== 'active') {
    res.status(404).json({ error: 'Account not found or inactive.' });
    return;
  }
  const [addresses] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM addresses WHERE user_id=? ORDER BY is_default DESC, id DESC',
    [userId]
  );
  const [orders] = await pool.execute<RowDataPacket[]>(
    `SELECT id, order_number, order_status AS status, payment_method,
            payment_status, subtotal, discount_amount, shipping_cost AS shipping_fee,
            total_amount, currency, created_at
     FROM orders
     WHERE user_id=?
        OR (user_id IS NULL AND LOWER(TRIM(customer_email))=LOWER(TRIM(?)))
     ORDER BY id DESC`,
    [userId, user.email]
  );
  for (const order of orders) {
    const [items] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM order_items WHERE order_id=?',
      [order.id]
    );
    (order as any).subtotal = Number(order.subtotal ?? 0);
    (order as any).discount_amount = Number(order.discount_amount ?? 0);
    (order as any).shipping_fee = Number(order.shipping_fee ?? 0);
    (order as any).total_amount = Number(order.total_amount ?? 0);
    (order as any).items = items.map((item) => ({
      ...item,
      unit_price: Number(item.unit_price ?? 0),
      line_total: Number(item.line_total ?? 0),
      quantity: Number(item.quantity ?? 0),
      size_ml: Number(item.size_ml ?? 0),
    }));
  }
  res.json({
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      whatsappOptIn: user.whatsapp_opt_in === null ? false : Boolean(user.whatsapp_opt_in),
      smsOptIn: Boolean(user.sms_opt_in),
      emailOptIn: user.email_opt_in === null ? false : Boolean(user.email_opt_in),
      createdAt: user.created_at,
    },
    addresses,
    orders,
  });
});

authRouter.put('/profile', requireCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const { fullName, phone, whatsappOptIn, smsOptIn, emailOptIn } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (typeof phone === 'string' && phone.trim() && !isValidPhoneNumber(phone)) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  const normalizedPhone = typeof phone === 'string' && phone.trim() ? normalizePhoneNumber(phone) : '';
  await pool.execute(
    `UPDATE users
     SET full_name=?, phone=?, whatsapp_opt_in=?, sms_opt_in=?, email_opt_in=?,
         updated_at=CURRENT_TIMESTAMP
     WHERE id=?`,
    [
      fullName.trim(),
      normalizedPhone,
      typeof whatsappOptIn === 'boolean' ? (whatsappOptIn ? 1 : 0) : null,
      typeof smsOptIn === 'boolean' ? (smsOptIn ? 1 : 0) : null,
      typeof emailOptIn === 'boolean' ? (emailOptIn ? 1 : 0) : null,
      req.auth!.sub,
    ]
  );
  res.json({
    user: {
      id: req.auth!.sub,
      fullName: fullName.trim(),
      email: req.auth!.email,
      phone: normalizedPhone,
      whatsappOptIn: whatsappOptIn === true,
      smsOptIn: smsOptIn === true,
      emailOptIn: emailOptIn === true,
    },
  });
});

authRouter.post('/change-password', requireCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
    return;
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT password FROM users WHERE id=? LIMIT 1',
    [req.auth!.sub]
  );
  if (!rows[0] || !verifyPassword(currentPassword, rows[0].password)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  await pool.execute(
    'UPDATE users SET password=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
    [hashPassword(newPassword), req.auth!.sub]
  );
  res.json({ message: 'Password updated successfully.' });
});

authRouter.post('/addresses', requireCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const { label, fullName, phone, city, streetAddress, notes, isDefault } = req.body ?? {};
  if (typeof fullName !== 'string' || typeof phone !== 'string' || typeof city !== 'string' ||
      typeof streetAddress !== 'string' || !fullName.trim() || !isValidPhoneNumber(phone) ||
      !city.trim() || !streetAddress.trim()) {
    res.status(400).json({ error: 'Full name, valid phone, city, and street address are required.' });
    return;
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (isDefault) {
      await connection.execute('UPDATE addresses SET is_default=0 WHERE user_id=?', [req.auth!.sub]);
    }
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO addresses
       (user_id, label, full_name, phone, city, address_details, notes, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.auth!.sub,
        typeof label === 'string' && label.trim() ? label.trim() : null,
        fullName.trim(),
        normalizePhoneNumber(phone),
        city.trim(),
        streetAddress.trim(),
        typeof notes === 'string' ? notes.trim() : '',
        isDefault ? 1 : 0,
      ]
    );
    await connection.commit();
    const [created] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM addresses WHERE id=? LIMIT 1',
      [result.insertId]
    );
    res.status(201).json({ address: created[0] });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

authRouter.delete('/addresses/:id', requireCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const addressId = Number(req.params.id);
  const [existing] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM addresses WHERE id=? AND user_id=? LIMIT 1',
    [addressId, req.auth!.sub]
  );
  if (!existing.length) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  await pool.execute('DELETE FROM addresses WHERE id=? AND user_id=?', [addressId, req.auth!.sub]);
  res.json({ deleted: true });
});
