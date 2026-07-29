/**
 * API endpoint for token exchange
 * Calls GoogleAuthService to handle handshake
 */
import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForTokens } from "@/services/google/auth.service";
import { setAuthCookies } from "@/lib/cookies";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { code } = body;

        if (!code || typeof code !== 'string') {
            return NextResponse.json({ error: 'Valid authorization code required' }, { status: 400 });
        }

        // Extract origin header to determine redirect URI
        const origin = request.headers.get('origin') || '';

        // Execute token exchange via service layer
        const tokens = await exchangeCodeForTokens(code, origin);

        const response = NextResponse.json({
            success: true,
            message: 'Authentication handshake finalized successfully'
        });

        setAuthCookies(response.cookies, tokens);

        return response;
    } catch (error: any) {
        console.error('[OAuth API Error]: ', error.message || error);
        return NextResponse.json(
            { error: error.message || 'Internal Server Error' },
            { status: 500 }
        );
    }
}