/**
 * Google Drive API Integration Service
 * 
 * Interacts with Google Drive API v3 to list non-trashed Google Sheets files
 * associated with user's OAuth access token.
 */
import { google } from 'googleapis';

// Normalized data structure for Google Sheet metadata
export interface GoogleSheetFile {
    id: string;              // Unique Google Drive file ID
    name: string;            // File display name in Google Drive
    createdTime?: string     // ISO timestamp string of creation date
    modifiedTime?: string;   // ISO timestamp string of last modification date
    hasFormUrl?: boolean;    // True if sheet is linked to a Google Form
    tabNames?: string[];     // Tab titles
    headers?: string[];      // Header row values from primary sheet
    sampleData?: string[][]; // Sample body rows for inspectable data matching
}

export interface StreamOptions {
    signal?: AbortSignal;
    startIndex?: number;
}

/**
 * Interruptible delay helper that resolves immediately if the abort signal fires
 */
const delayWithSignal = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve) => {
        if (signal?.aborted) return resolve();

        const timer = setTimeout(() => resolve(), ms);

        signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            resolve();
        }, { once: true });
    }
);

//const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchSheetHeadersWithRetry(
    sheetsApi: any, 
    spreadsheetId: string, 
    retries = 3, 
    baseDelay = 1000,
    signal?: AbortSignal
): Promise<string[]> {
    for (let attempt = 0; attempt < retries; attempt++) {
        if (signal?.aborted) return [];
        try {
            const rangeRes = await sheetsApi.spreadsheets.values.get({
                spreadsheetId,
                range: 'A1:Z1',
            });
            const rows = rangeRes.data.values || [];
            return rows.length > 0 ? rows[0].map((val: any) => String(val).trim()) : [];
        } catch (err: any) {
            if (err.status === 429 && attempt < retries - 1) {
                const waitTime = baseDelay * Math.pow(2, attempt);
                console.warn(`[429 Rate Limit] Backing off for ${waitTime}ms on sheet ${spreadsheetId}...`);
                await delayWithSignal(waitTime, signal);
            } else {
                throw err;
            }
        }
    }
    return [];
}

/**
 * Fetches all Google Sheets spreadsheets accessible by given access token
 * Handles pagination automatically using Google's `nextPageToken`.
 * @param accessToken Active Google OAuth access token
 * @param sendEvent Event handler that sends state of processing to frontend for immediate display
 * @returns Promise resolving to array of GoogleSheetFile objects
 */
export async function streamGoogleSheets(
    accessToken: string,
    sendEvent: (event: string, data: any) => void,
    options?: StreamOptions
): Promise<GoogleSheetFile[]> {
    const { signal, startIndex = 0 } = options || {};

    console.log("<< streamGoogleSheets (drive.service.ts) starting >>");
    // Instantiate an unconfigured OAuth2 client and attach bearer token
    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token: accessToken });

    // Initialize Google Drive v3 client using authenticated credentials
    const driveApi = google.drive({ version: 'v3', auth: oauth2Client });
    const sheetsApi = google.sheets({ version: 'v4', auth: oauth2Client });

    const sheets: GoogleSheetFile[] = [];
    let nextPageToken: string | undefined = undefined;

    // Loop through paginated Drive API results until nextPageToken is null/undefined
    do {
        if (signal?.aborted) return [];

        const response: any = await driveApi.files.list({
            // Filter Google Sheets mimeType and exclude trashed files
            q: "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
            spaces: 'drive',
            fields: 'nextPageToken, files(id, name, createdTime, modifiedTime, description, properties)',
            pageSize: 100,
            pageToken: nextPageToken,
            orderBy: 'createdTime desc', // Process newest created files first
        });

        // Extract file list from response
        const files = response.data.files || [];

        for (const file of files) {
            if (!file.id || !file.name) continue;

            let hasFormUrl = false;
            const nameLower = file.name.toLowerCase();

            // Check if file description or properties indicates linked form
            if (file.description?.toLowerCase().includes('google form') ||
                nameLower.endsWith('(responses)') ||
                nameLower.includes('response')
            ) {
                hasFormUrl = true;
            }

            // Add sheet to array
            sheets.push({
                id: file.id,
                name: file.name,
                createdTime: file.createdTime || undefined,
                modifiedTime: file.modifiedTime || undefined,
                hasFormUrl,
                tabNames: [],
                headers: [],
                sampleData: [],
            });
        }

        // Extract token for next page iteration (if over 100 files exist)
        nextPageToken = response.data.nextPageToken || undefined;
    } while (nextPageToken);

    // If stream was aborted while listing Drive files, stop immediately
    if (signal?.aborted) return sheets;

    // Immediately emit all initial sheets so frontend displays everything instantly
    sendEvent('initial_list', { sheets });

    // Selectively inspect contents for sheets that need header/tab info
    const candidateKeywords = [
        'meet', 'form', 'track', 'invitational', 'race',
        'invite', '(responses)', 'response', 'relays',
        'sign up', 'signup', 'signups', 'sign-up', 'sign-ups',
    ];
    const candidateSheets = sheets.filter((s) =>
        candidateKeywords.some(kw => s.name.toLowerCase().includes(kw))
    );
    console.log(`Inspecting headers for ${candidateSheets.length} out of ${sheets.length} candidate sheets.`);

    // Number of newest candidates to process first with zero delay
    const FAST_BURST_COUNT = 5;

    for (let i = startIndex; i < candidateSheets.length; i++) {
        // Stop scanning immediately if client disconnected or navigated away
        if (signal?.aborted) {
            console.log(`[Scan Paused] Aborted at candidate index ${i}/${candidateSheets.length}.`);
            return sheets;
        }

        const sheet = candidateSheets[i];
        try {
            const headers = await fetchSheetHeadersWithRetry(sheetsApi, sheet.id, 3, 1000, signal);

            if (signal?.aborted) return sheets;

            if (headers.length > 0) {
                sheet.headers = headers;
                // Emit updated sheet header as soon as it is processed
                sendEvent('sheet_updated', { id: sheet.id, headers, nextIndex: i + 1 });

                console.log(`[${i + 1}/${candidateSheets.length}] Headers fetched for: ${sheet.name}`);
            } else {
                sendEvent('scan_progress', { nextIndex: i + 1 });
            }

        } catch (err: any) {
            if (signal?.aborted) return sheets;
            console.warn(`Could not fetch headers for ${sheet.name}:`, err.message);
            sendEvent('scan_progress', { nextIndex: i + 1 });
        }

        // Apply delay only after initial burst
        if ((i - startIndex) < FAST_BURST_COUNT) {
            await delayWithSignal(100, signal);
        } else {
            await delayWithSignal(1050, signal);
        }
    }

    sendEvent('complete', { message: 'Finished header scanning' });

    console.log("<< getGoogleSheets finished >>");
    return sheets;
}

/**
 * Fetches raw values (headers and rows) for a specific Google Sheet by ID
 * @param accessToken Active Google OAuth access token
 * @param spreadsheetId ID of the spreadsheet requested
 * @returns Header and row data of the first tab in Google Sheet
 */
export async function getSpreadsheetData(accessToken: string, spreadsheetId: string) {
    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token: accessToken });

    const sheetsApi = google.sheets({ version: 'v4', auth: oauth2Client });

    // Retrieve spreadsheet metadata to target the primary tab
    const meta = await sheetsApi.spreadsheets.get({ spreadsheetId });
    const firstSheetTitle = meta.data.sheets?.[0]?.properties?.title || 'Sheet1';

    // Fetch all rows from the primary tab
    const response = await sheetsApi.spreadsheets.values.get({
        spreadsheetId,
        range: `'${firstSheetTitle.replace(/'/g, "\\'")}'`,
    });

    const values = response.data.values || [];
    if (values.length === 0) {
        return { headers: [], rows: [] };
    }

    // First row as column headers, remaining rows as data records
    const headers = values[0].map((val: any) => String(val || '').trim());
    const rows = values.slice(1).map((row: any[]) => 
        row.map((val: any) => String(val || '').trim())
    );

    return { headers, rows };
}