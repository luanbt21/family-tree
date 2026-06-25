import { Resend } from "resend";

export const sendEmailOTP = async (
  email: string,
  otp: string,
  type: string,
  resendApiKey: string,
  emailFrom: string = "Family Tree <onboarding@resend.dev>",
) => {
  const resend = new Resend(resendApiKey);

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

  const { data, error } = await resend.emails.send({
    from: emailFrom,
    to: [email],
    subject,
    html,
  });

  if (error) {
    console.error("Failed to send OTP email:", error);
    throw new Error(error.message);
  }

  return data;
};
