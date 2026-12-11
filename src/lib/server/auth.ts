import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import * as dbSchema from "$lib/server/db/schema";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { env as privateEnv } from "$env/dynamic/private";
import { getRequestEvent } from "$app/server";
import { getDb } from "$lib/server/db";
import { and, eq, inArray } from "drizzle-orm";
import { admin, anonymous, emailOTP, phoneNumber, username, captcha } from "better-auth/plugins";
import { sendEmailOTP } from "$lib/server/email";

const authConfig = {
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false, // don't allow user to set role
      },
      lang: { type: "string", required: false, defaultValue: "en" },
    },
  },
  // A password reset signs out every existing session, including a squatter's.
  emailAndPassword: { enabled: true, revokeSessionsOnPasswordReset: true },
  // Sign-in methods the app does not offer. The plugins stay for their database columns.
  disabledPaths: [
    "/sign-in/anonymous",
    "/delete-anonymous-user",
    "/sign-in/phone-number",
    "/phone-number/send-otp",
    "/phone-number/verify",
    "/phone-number/request-password-reset",
    "/phone-number/reset-password",
  ],
} satisfies Omit<
  Parameters<typeof betterAuth>[0],
  "database" | "secret" | "baseURL" | "socialProviders" | "plugins"
>;

export function getEnv(
  env: Env | Record<string, string | undefined> | undefined,
  key: keyof Env,
): string {
  return ((env && env[key]) || privateEnv[key as keyof typeof privateEnv]) as string;
}

export const createAuth = (
  env: Env | Record<string, string | undefined> | undefined,
  d1: D1Database,
  origin?: string,
) => {
  const plugins = [
    admin(),
    anonymous(),
    username(),
    // No SMS provider is wired up, so the phone endpoints are disabled above.
    phoneNumber({ sendOTP: () => {} }),
    emailOTP({
      sendVerificationOnSignUp: true,
      sendVerificationOTP: async ({ email, otp, type }) => {
        const resendApiKey = getEnv(env, "RESEND_API_KEY");
        const emailFrom = getEnv(env, "EMAIL_FROM");
        if (!resendApiKey) {
          console.error("RESEND_API_KEY is not set");
          return;
        }
        await sendEmailOTP(email, otp, type, resendApiKey, emailFrom || undefined);
      },
    }),
    captcha({
      provider: "cloudflare-turnstile",
      // No fallback on purpose: without a secret the protected endpoints fail closed.
      secretKey: getEnv(env, "TURNSTILE_SECRET_KEY") ?? "",
      endpoints: [
        "/sign-up/email",
        "/sign-in/email",
        "/request-password-reset",
        "/forget-password/email-otp",
        "/email-otp/request-password-reset",
        "/email-otp/send-verification-otp",
      ],
    }),
    sveltekitCookies(getRequestEvent), // make sure this is the last plugin in the array
  ];

  /** Trees the account owns would be unreachable afterwards, so they go with it. */
  const deleteOwnedTrees = async (user: { id: string }) => {
    const db = getDb(d1);
    const owned = db
      .select({ id: dbSchema.TreeMember.treeId })
      .from(dbSchema.TreeMember)
      .where(and(eq(dbSchema.TreeMember.userId, user.id), eq(dbSchema.TreeMember.role, "OWNER")));
    await db.delete(dbSchema.Tree).where(inArray(dbSchema.Tree.id, owned));
  };

  return betterAuth({
    ...authConfig,
    user: {
      ...authConfig.user,
      deleteUser: { enabled: true, beforeDelete: deleteOwnedTrees },
    },
    plugins,
    baseURL: origin || getEnv(env, "ORIGIN"),
    secret: getEnv(env, "BETTER_AUTH_SECRET"),
    socialProviders: {
      google: {
        clientId: getEnv(env, "GOOGLE_CLIENT_ID"),
        clientSecret: getEnv(env, "GOOGLE_CLIENT_SECRET"),
      },
      github: {
        clientId: getEnv(env, "GITHUB_CLIENT_ID"),
        clientSecret: getEnv(env, "GITHUB_CLIENT_SECRET"),
      },
    },
    database: drizzleAdapter(getDb(d1), {
      provider: "sqlite",
      schema: {
        user: dbSchema.User,
        session: dbSchema.Session,
        account: dbSchema.Account,
        verification: dbSchema.Verification,
      },
    }),
  });
};

/**
 * DO NOT USE!
 *
 * This instance is used by the `better-auth` CLI for schema generation ONLY.
 * To access `auth` at runtime, use `event.locals.auth`.
 */
// `vite build` loads this module with no secrets set; this instance never signs anything,
// so placeholders keep the build from needing real values.
export const auth = createAuth(
  {
    ...process.env,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || "build-time-placeholder-never-used-to-sign",
  },
  null!,
  process.env.ORIGIN || "http://localhost:5173",
);
