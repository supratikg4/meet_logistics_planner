/**
 * API endpoint for retrieving Google Sheets with access token
 */
import { NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/cookies';
import { streamGoogleSheets } from '@/services/google/drive.service';

let isStreamActive = false;

export async function GET(request: Request) {
    const accessToken = await getAccessToken();

    if (!accessToken) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (isStreamActive) {
        console.warn("Stream already in progress on server. Rejecting duplicate connection attempt.");
        return new Response("A scanning session is already active.", { status: 429 });
    }

    // Parse startIndex query param from incoming request URL
    const { searchParams } = new URL(request.url);
    const startIndex = parseInt(searchParams.get('startIndex') || '0', 10);

    isStreamActive = true;
    const abortController = new AbortController();

    // Listen for browser disconnect or page navigation
    request.signal.addEventListener('abort', () => {
        console.log("Client request aborted. Triggering scanning pause...");
        abortController.abort();
        isStreamActive = false;
    });

    // Set up a ReadableStream for streaming real-time updates to the browser
    const stream = new ReadableStream({
        async start(controller) {
            const encoder = new TextEncoder();

            const sendEvent = (event: string, data: any) => {
                if (abortController.signal.aborted) return;

                try {
                    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
                    controller.enqueue(encoder.encode(payload));
                } catch (_) {
                    // Controller already closed or cancelled
                }

                //const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
                //controller.enqueue(encoder.encode(payload));
            };

            try {
                await streamGoogleSheets(accessToken, sendEvent, {
                    signal: abortController.signal,
                    startIndex: isNaN(startIndex) ? 0 : startIndex,
                });
                //await streamGoogleSheets(accessToken, sendEvent);
            } catch (err: any) {
                if (!abortController.signal.aborted) {
                    sendEvent('error', { error: err.message || 'Stream processing error' });
                }
                //sendEvent('error', { error: err.message || 'Stream processing error' });
            } finally {
                isStreamActive = false;
                try {
                    controller.close();
                } catch (_) {}
                //controller.close();
            }
        },
        cancel() {
            // Clears server lock if client drops/closes tab early
            // Fires when the client drops the stream reader
            console.log("ReadableStream cancelled by client.");
            abortController.abort();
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