/**
 * src/app/api/google/sheets/[sheetId]/route.ts
 * 
 * API endpoint for retrieving header and row data of a single Google Sheet
 */
import { NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/cookies';
import { getSpreadsheetData } from '@/services/google/drive.service';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ sheetId: string }> }
) {
    const accessToken = await getAccessToken();

    if (!accessToken) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    const sheetId = resolvedParams.sheetId;

    if (!sheetId) {
        return NextResponse.json({ error: 'Missing sheet ID' }, { status: 400 });
    }

    try {
        const data = await getSpreadsheetData(accessToken, sheetId);
        return NextResponse.json(data);
    } catch (err: any) {
        console.error(`Error fetching spreadsheet ID ${sheetId}:`, err);
        return NextResponse.json(
            { error: err.message || 'Failed to fetch spreadsheet data' },
            { status: 500 }
        );
    }
}