/**
 * Returns Google Access and Refresh token from authorization code
 * 
 * Handles backend interaction with Google OAuth endpoints,
 * including authorization URL generation and one-time code token exchange
 */
import { CONFIG } from "@/config/env";

// Shape of OAuth response returned by Google token endpoint
export interface GoogleTokens {
    access_token: string; // Short-lived token to authenticate Google API requests
    refresh_token?: string; // Long-lived token to issue new access tokens
    expires_in: number; // Lifetime duration of access token (in seconds)
    scope: string; // Space-delimited string of granted permissions/scopes
    token_type: string; // Specifies token HTTP header
}

/**
 * Exchanges temporary authorization code for long-term/short-term API access tokens
 * @param code Single-use authorization code returned from Google login popup
 * @param origin Raw origin string to resolve redirect URI
 * @returns Promise resolving to validated GoogleTokens object
 */
export async function exchangeCodeForTokens(code: string, origin: string): Promise<GoogleTokens> {
    // Resolve target redirect URI
    const redirectUri = origin.includes('localhost') ? CONFIG.routes.localRedirect : CONFIG.routes.prodRedirect;

    // POST request formatted as 'application/x-www-form-urlencoded' per Google OAuth RFC specification
    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: CONFIG.google.clientId,
            client_secret: CONFIG.google.clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        // Failed API response (invalid/expired code, client secret mismatch)
        throw new Error(data.error_description || `Google Token exchange failed with status ${response.status}`);
    }

    return data as GoogleTokens;
}