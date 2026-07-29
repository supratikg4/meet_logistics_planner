import { ResponseCookies } from "next/dist/server/web/spec-extension/cookies";
import { cookies } from "next/headers";

export const AUTH_COOKIES = {
    ACCESS_TOKEN: 'google_access_token',
    REFRESH_TOKEN: 'google_refresh_token',
};

export function setAuthCookies(cookies: ResponseCookies, tokens: { access_token: string; refresh_token?: string; expires_in: number }) {
    const isProd = process.env.NODE_ENV === 'production';

    cookies.set(AUTH_COOKIES.ACCESS_TOKEN, tokens.access_token, {
        httpOnly: true,
        secure: isProd,
        maxAge: tokens.expires_in,
        path: '/',
        sameSite: 'lax',
    });

    if (tokens.refresh_token) {
        cookies.set(AUTH_COOKIES.REFRESH_TOKEN, tokens.refresh_token, {
            httpOnly: true,
            secure: isProd,
            maxAge: 60 * 60 * 24 * 30, // 30 days
            path: '/',
            sameSite: 'lax',
        });
    }
}

export async function getAccessToken(): Promise<string | undefined> {
    const cookieStore = await cookies();
    return cookieStore.get(AUTH_COOKIES.ACCESS_TOKEN)?.value;
}

export async function getRefreshToken(): Promise<string | undefined> {
    const cookieStore = await cookies();
    return cookieStore.get(AUTH_COOKIES.REFRESH_TOKEN)?.value;
}