import nodemailer from 'nodemailer';
import { env } from '../config/env';

/** Envía un correo si hay SMTP configurado; devuelve false si no lo hay */
export async function enviarCorreo(para: string, asunto: string, html: string): Promise<boolean> {
  if (!env.SMTP_HOST) return false;
  const transporte = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  await transporte.sendMail({ from: env.SMTP_FROM, to: para, subject: asunto, html });
  return true;
}
