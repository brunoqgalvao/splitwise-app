import { Resend } from "resend";

// Initialize Resend lazily to avoid build-time errors
let resend: Resend | null = null;

function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) {
    return null;
  }
  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

const FROM_EMAIL = process.env.FROM_EMAIL || "Splitwise <onboarding@resend.dev>";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail({ to, subject, html, text }: SendEmailOptions) {
  const resendClient = getResend();

  if (!resendClient) {
    console.log("RESEND_API_KEY not configured, skipping email send");
    console.log("Would send email to:", to);
    console.log("Subject:", subject);
    return { success: true, skipped: true };
  }

  try {
    const { data, error } = await resendClient.emails.send({
      from: FROM_EMAIL,
      to,
      subject,
      html,
      text,
    });

    if (error) {
      console.error("Failed to send email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Email send error:", error);
    return { success: false, error };
  }
}

// Email Templates

export function getInvitationEmailHtml({
  inviterName,
  groupName,
  inviteLink,
}: {
  inviterName: string;
  groupName: string;
  inviteLink: string;
}) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You're invited to join ${groupName}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; margin-bottom: 30px;">
    <h1 style="color: #16a34a; margin: 0; font-size: 28px;">Splitwise</h1>
  </div>

  <div style="background: #f9fafb; border-radius: 12px; padding: 30px; margin-bottom: 20px;">
    <h2 style="margin-top: 0; color: #111;">You're invited!</h2>
    <p style="font-size: 16px; margin-bottom: 20px;">
      <strong>${inviterName}</strong> has invited you to join <strong>${groupName}</strong> on Splitwise to track and split shared expenses.
    </p>

    <div style="text-align: center; margin: 30px 0;">
      <a href="${inviteLink}" style="display: inline-block; background: #16a34a; color: white; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-weight: 600; font-size: 16px;">
        Join Group
      </a>
    </div>

    <p style="font-size: 14px; color: #666; margin-bottom: 0;">
      This invitation will expire in 7 days.
    </p>
  </div>

  <div style="text-align: center; color: #999; font-size: 12px;">
    <p>
      If you didn't expect this invitation, you can safely ignore this email.
    </p>
    <p style="margin-bottom: 0;">
      <a href="${APP_URL}" style="color: #16a34a;">Splitwise</a> - Split expenses, not friendships
    </p>
  </div>
</body>
</html>
`;
}

export function getInvitationEmailText({
  inviterName,
  groupName,
  inviteLink,
}: {
  inviterName: string;
  groupName: string;
  inviteLink: string;
}) {
  return `
You're invited to join ${groupName} on Splitwise!

${inviterName} has invited you to join ${groupName} to track and split shared expenses.

Click the link below to join:
${inviteLink}

This invitation will expire in 7 days.

---
Splitwise - Split expenses, not friendships
${APP_URL}
`;
}

export function getExpenseNotificationHtml({
  payerName,
  groupName,
  description,
  amount,
  currency,
  yourShare,
  groupLink,
}: {
  payerName: string;
  groupName: string;
  description: string;
  amount: string;
  currency: string;
  yourShare: string;
  groupLink: string;
}) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New expense in ${groupName}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; margin-bottom: 30px;">
    <h1 style="color: #16a34a; margin: 0; font-size: 28px;">Splitwise</h1>
  </div>

  <div style="background: #f9fafb; border-radius: 12px; padding: 30px; margin-bottom: 20px;">
    <h2 style="margin-top: 0; color: #111;">New Expense Added</h2>

    <div style="background: white; border-radius: 8px; padding: 20px; margin: 20px 0;">
      <p style="margin: 0 0 10px 0; font-size: 18px; font-weight: 600;">${description}</p>
      <p style="margin: 0 0 5px 0; color: #666;">
        <strong>${payerName}</strong> paid <strong>${currency} ${amount}</strong>
      </p>
      <p style="margin: 0; color: #666;">
        in <strong>${groupName}</strong>
      </p>
    </div>

    <div style="background: #fef3c7; border-radius: 8px; padding: 15px; margin: 20px 0;">
      <p style="margin: 0; font-size: 16px;">
        Your share: <strong style="color: #d97706;">${currency} ${yourShare}</strong>
      </p>
    </div>

    <div style="text-align: center; margin: 30px 0;">
      <a href="${groupLink}" style="display: inline-block; background: #16a34a; color: white; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-weight: 600; font-size: 16px;">
        View Group
      </a>
    </div>
  </div>

  <div style="text-align: center; color: #999; font-size: 12px;">
    <p style="margin-bottom: 0;">
      <a href="${APP_URL}" style="color: #16a34a;">Splitwise</a> - Split expenses, not friendships
    </p>
  </div>
</body>
</html>
`;
}

export function getSettlementNotificationHtml({
  payerName,
  payeeName,
  groupName,
  amount,
  currency,
  isYouPayer,
  groupLink,
}: {
  payerName: string;
  payeeName: string;
  groupName: string;
  amount: string;
  currency: string;
  isYouPayer: boolean;
  groupLink: string;
}) {
  const message = isYouPayer
    ? `You paid <strong>${payeeName}</strong> <strong>${currency} ${amount}</strong>`
    : `<strong>${payerName}</strong> paid you <strong>${currency} ${amount}</strong>`;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Payment recorded in ${groupName}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; margin-bottom: 30px;">
    <h1 style="color: #16a34a; margin: 0; font-size: 28px;">Splitwise</h1>
  </div>

  <div style="background: #f9fafb; border-radius: 12px; padding: 30px; margin-bottom: 20px;">
    <h2 style="margin-top: 0; color: #111;">Payment Recorded</h2>

    <div style="background: #dcfce7; border-radius: 8px; padding: 20px; margin: 20px 0; text-align: center;">
      <p style="margin: 0; font-size: 18px;">
        ${message}
      </p>
      <p style="margin: 10px 0 0 0; color: #666;">
        in <strong>${groupName}</strong>
      </p>
    </div>

    <div style="text-align: center; margin: 30px 0;">
      <a href="${groupLink}" style="display: inline-block; background: #16a34a; color: white; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-weight: 600; font-size: 16px;">
        View Group
      </a>
    </div>
  </div>

  <div style="text-align: center; color: #999; font-size: 12px;">
    <p style="margin-bottom: 0;">
      <a href="${APP_URL}" style="color: #16a34a;">Splitwise</a> - Split expenses, not friendships
    </p>
  </div>
</body>
</html>
`;
}

export { APP_URL };
