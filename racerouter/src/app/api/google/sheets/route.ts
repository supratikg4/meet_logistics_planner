/**
 * API endpoint for retrieving Google Sheets with access token
 * 
 * 
 */
import { NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/cookies';
import { streamGoogleSheets } from '@/services/google/drive.service';

let isStreamActive = false;

export async function GET() {
    const accessToken = await getAccessToken();

    if (!accessToken) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (isStreamActive) {
        console.warn("Stream already in progress on server. Rejecting duplicate connection attempt.");
        return new Response("A scanning session is already active.", { status: 429 });
    }

    // Set up a ReadableStream for streaming real-time updates to the browser
    const stream = new ReadableStream({
        async start(controller) {
            const encoder = new TextEncoder();

            const sendEvent = (event: string, data: any) => {
                const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
                controller.enqueue(encoder.encode(payload));
            };

            try {
                await streamGoogleSheets(accessToken, sendEvent);
            } catch (err: any) {
                sendEvent('error', { error: err.message || 'Stream processing error' });
            } finally {
                controller.close();
            }
        },
        cancel() {
            // Clears server lock if client drops/closes tab early
            isStreamActive = false;
        }
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
        },
    })
}


// Simple in-memory cache for in-flight requests to prevent duplicate execution
/*let activeFetchPromise: Promise<any> | null = null;

export async function GET() {
    // Read token via cookie layer
    const accessToken = await getAccessToken();

    if (!accessToken) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // If a request is already processing, reuse its result instead of firing second call
    if (activeFetchPromise) {
        console.log("Reusing active in-flight getGoogleSheets request...");
        try {
            const sheets = await activeFetchPromise;
            return NextResponse.json({ sheets });
        } catch (error: any) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }
    }

    try {
        activeFetchPromise = getGoogleSheets(accessToken);
        const sheets = await activeFetchPromise;
        return NextResponse.json({ sheets });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    } finally {
        activeFetchPromise = null;
    }
}*/