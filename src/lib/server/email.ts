import { Resend } from "resend";

export const sendEmail = async (
  apiKey: string,
  from: string | undefined,
  message: { to: string; subject: string; html: string },
) => {
  const { data, error } = await new Resend(apiKey).emails.send({
    from: from || "Family Tree <onboarding@resend.dev>",
    to: [message.to],
    subject: message.subject,
    html: message.html,
  });

  if (error) {
    console.error("Failed to send email:", error);
    throw new Error(error.message);
  }
  return data;
};

export const sendEmailOTP = async (
  email: string,
  otp: string,
  type: string,
  resendApiKey: string,
  emailFrom?: string,
) => {
  let subject = "Your verification code";
  let html = `<p>Your verification code is: <strong>${otp}</strong></p>`;

  if (type === "sign-in") {
    subject = "Sign in to Family Tree";
    html = `<p>Your sign-in code is: <strong>${otp}</strong></p>`;
  } else if (type === "email-verification") {
    subject = "Verify your email address";
    html = `<p>Your email verification code is: <strong>${otp}</strong></p>`;
  } else if (type === "forget-password") {
    subject = "Reset your password";
    html = `<p>Your password reset code is: <strong>${otp}</strong></p>`;
  }

  return sendEmail(resendApiKey, emailFrom, { to: email, subject, html });
};
