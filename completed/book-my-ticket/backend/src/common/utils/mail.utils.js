import nodemailer from "nodemailer";

import { env } from "../config/env.js";

function createTransporter() {
  if (!env.mail.host) {
    return nodemailer.createTransport({
      jsonTransport: true,
    });
  }

  return nodemailer.createTransport({
    host: env.mail.host,
    port: env.mail.port,
    secure: env.mail.secure,
    auth: env.mail.user
      ? {
          user: env.mail.user,
          pass: env.mail.password,
        }
      : undefined,
  });
}

const transporter = createTransporter();

export async function sendVerificationEmail({ email, name, token }) {
  const verificationLink = `${env.appBaseUrl}/api/v1/auth/verify-account?token=${token}`;

  const info = await transporter.sendMail({
    from: env.mail.from,
    to: email,
    subject: "Verify your Book My Ticket account",
    text: [
      `Hi ${name},`,
      "",
      "Welcome to Book My Ticket.",
      `Please verify your account using this link: ${verificationLink}`,
    ].join("\n"),
  });

  if (!env.mail.host) {
    console.log("Verification email preview:", info.message);
  }

  return info;
}
