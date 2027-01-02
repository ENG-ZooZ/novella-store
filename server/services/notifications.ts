import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db.js';

export interface NotificationConfigurationStatus {
  configured: boolean;
  missingVars: string[];
  whatsapp: boolean;
  email: boolean;
  sms: boolean;
}

export function getNotificationConfigurationStatus(): NotificationConfigurationStatus {
  const whatsapp = Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const email = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const sms = Boolean(process.env.SMS_PROVIDER);
  return { configured: whatsapp || email || sms, missingVars: [], whatsapp, email, sms };
}

export function buildOrderTrackingUrl(order: { order_number: string; customer_email: string }, baseUrl: string): string {
  const params = new URLSearchParams({ email: order.customer_email });
  return `${baseUrl.replace(/\/+$/, '')}/order/${encodeURIComponent(order.order_number)}?${params.toString()}`;
}

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<boolean> {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return false;
  void email;
  void resetUrl;
  return false;
}

export async function dispatchOrderStatusNotifications(params: {
  order: any;
  statusTrigger: string;
  baseUrl: string;
}): Promise<void> {
  const recipient = params.order.customer_email || '';
  await pool.execute(
    `INSERT INTO order_notifications
     (order_id, channel, recipient, status_trigger, template_name, message_body, provider, delivery_status)
     VALUES (?, 'email', ?, ?, '', 'Status notification', 'unconfigured', 'skipped_unconfigured')`,
    [params.order.id, recipient, params.statusTrigger]
  );
}

export async function retryNotificationById(notificationId: number): Promise<void> {
  await pool.execute(
    `UPDATE order_notifications
     SET delivery_status='skipped_unconfigured', attempt_count=attempt_count+1,
         updated_at=CURRENT_TIMESTAMP
     WHERE id=?`,
    [notificationId]
  );
}
