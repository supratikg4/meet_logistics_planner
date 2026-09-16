/**
 * app/dashboard/page.tsx
 * 
 * Home landing page after login.
 * Handles OAuth callback processing, session verification, Google Sheets integration.
 * Filters Google Sheets using confidence scoring algorithm to display only race sign-up sheets.
 */
'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import type { GoogleSheetFile } from '@/services/google/drive.service';

// Defines possible authentication states during lifecycle
type AuthStatus = 'idle' | 'loading' | 'success' | 'error';

// Scored wrapper interface
interface ScoredSheet {
    file: GoogleSheetFile;
    title: string;
    score: number;
    reasons: string[];
    headersLower: string[];
    createdTime: string | undefined;
}

function SheetListItem({ 
    file, 
    title,
    score, 
    reasons, 
    headersLower,
    createdTime,
    scoreThreshold 
}: { 
    file: any; 
    title: string;
    score: number; 
    reasons: string[]; 
    headersLower: string[];
    createdTime: string | undefined;
    scoreThreshold: number; 
}) {
    const router = useRouter();
    const [isHovered, setIsHovered] = useState(false);

    const handleSelect = () => {
        router.push(`/dashboard/${file.id}?${file.name}`);
    }

    return (
        <li 
            style={{ 
                display: 'flex', 
                flexDirection: 'column',
                padding: '12px 16px', 
                backgroundColor: 'white', 
                border: '1px solid #e0e0e0', 
                borderRadius: '6px', 
                marginBottom: '8px' 
            }}
            onMouseOver={(e) => {
                e.currentTarget.style.borderColor = '#cbd5e1';
                e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
            }}
            onMouseOut={(e) => {
                e.currentTarget.style.borderColor = '#e2e8f0';
                e.currentTarget.style.boxShadow = 'none';
            }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontWeight: 500, color: '#222' }}>{title}</span>

                    {/* Confidence Score Percent Badge with Hover Tooltip */}
                    <div 
                        style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
                        onMouseEnter={() => setIsHovered(true)}
                        onMouseLeave={() => setIsHovered(false)}
                    >
                        <span style={{ 
                            padding: '2px 8px', 
                            borderRadius: '12px', 
                            fontSize: '12px', 
                            fontWeight: 600,
                            backgroundColor: score >= scoreThreshold ? '#e8f5e9' : '#fff3e0',
                            color: score >= scoreThreshold ? '#2e7d32' : '#e65100'
                        }}>
                            {Math.min((score / 230 * 100), 100).toFixed(0)} %
                        </span>

                        {/* Reasons Floating Tooltip */}
                        {isHovered && reasons.length > 0 && (
                            <div style={{
                                position: 'absolute',
                                bottom: 'calc(100% + 8px)',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                backgroundColor: '#1e293b',
                                color: '#ffffff',
                                padding: '8px 12px',
                                borderRadius: '6px',
                                fontSize: '12px',
                                whiteSpace: 'nowrap',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                zIndex: 50,
                                pointerEvents: 'none'
                            }}>
                                <div style={{ fontWeight: 600, marginBottom: '4px', borderBottom: '1px solid #334155', paddingBottom: '2px' }}>
                                    Match Indicators | {Math.min((score / 230 * 100), 100).toFixed(0)}% Confidence
                                </div>
                                <ul style={{ margin: 0, paddingLeft: '16px', textAlign: 'left' }}>
                                    {reasons.map((reason, idx) => (
                                        <li key={idx} style={{ marginTop: '2px' }}>{reason}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ 
                            padding: '2px 8px', 
                            borderRadius: '12px', 
                            fontSize: '12px', 
                            fontWeight: 500,
                            backgroundColor: '#f1f3f4',
                            color: '#777'
                        }}>
                            {createdTime}
                        </span>
                    </div>
                </div>

                <button 
                    onClick={(e) => {
                        e.stopPropagation();
                        handleSelect();
                    }}
                    style={{
                        padding: '8px 16px',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: 500,
                        fontSize: '13px'
                    }}
                >
                    View Optimization Data
                </button>
            </div>
        </li>
    );
}

export default function DashboardPage() {
    // Access URL query parameter context
    const searchParams = useSearchParams();
    const authCode = searchParams.get('code');

    // State management for authentication status and user notifications
    const [status, setStatus] = useState<AuthStatus>('idle');
    const [message, setMessage] = useState<string>('');
    
    // Guard to prevent double-firing API exchange and sheets fetching
    const hasExchanged = useRef<boolean>(false);
    const hasCheckedSession = useRef<boolean>(false);
    const hasFetchedSheets = useRef<boolean>(false);

    // Initialize sheets state from sessionStorage if available to keep previous scan results across page reloads
    const [sheets, setSheets] = useState<GoogleSheetFile[]>(() => {
        if (typeof window !== 'undefined') {
            const cached = sessionStorage.getItem('cached_sheets_list');
            if (cached) {
                try { return JSON.parse(cached); } catch (_) {}
            }
        }
        return [];
    });

    // State management for retrieved Google Sheets
    const [isLoadingSheets, setIsLoadingSheets] = useState<boolean>(false);
    const [sheetsError, setSheetsError] = useState<string>('');

    // Filter controls
    const [showOnlyRaceSheets, setShowOnlyRaceSheets] = useState<boolean>(true);
    const [scoreThreshold, setScoreThreshold] = useState<number>(140);

    const eventSourceRef = useRef<EventSource | null>(null);

    // Save updated sheets array to session storage as scanning progresses
    useEffect(() => {
        if (sheets.length > 0) {
            sessionStorage.setItem('cached_sheets_list', JSON.stringify(sheets));
        }
    }, [sheets]);

    const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    /**
     * Fetches google sheets
     */
    const fetchGoogleSheets = useCallback((resetProgress = false) => {
        // If a stream is already active, don't start a second one
        if (eventSourceRef.current && eventSourceRef.current.readyState !== EventSource.CLOSED) {
            console.log("SSE connection already active. Skipping duplicate request.");
            return;
        }

        if (resetProgress) {
            sessionStorage.removeItem('sheets_scan_index');
            sessionStorage.removeItem('cached_sheets_list');
            setSheets([]);
        }

        const savedIndex = sessionStorage.getItem('sheets_scan_index') || '0';

        setIsLoadingSheets(true);
        setSheetsError('');

        console.log(`[Dashboard] Initializing EventSource starting at index ${savedIndex}...`);
        // Pass savedIndex as query parameter to endpoint
        const eventSource = new EventSource(`/api/google/sheets?startIndex=${savedIndex}`);
        eventSourceRef.current = eventSource;

        // Initial burst: Receive all sheets data immediately
        eventSource.addEventListener('initial_list', (event) => {
            const data = JSON.parse(event.data);
            
            setSheets((prevSheets) => {
                if (prevSheets.length > 0) {
                    // Retain existing scanned headers if returning to dashboard
                    const headerMap = new Map(prevSheets.map(s => [s.id, s.headers]));
                    return (data.sheets || []).map((s: GoogleSheetFile) => ({
                        ...s,
                        headers: headerMap.get(s.id) || s.headers || []
                    }));
                }
                return data.sheets || [];
            });

            setIsLoadingSheets(false); // Enable immediate interaction
        });

        // Progressive updates: Update individual headers in place
        eventSource.addEventListener('sheet_updated', (event) => {
            const updated = JSON.parse(event.data);

            if (updated.nextIndex !== undefined) {
                sessionStorage.setItem('sheets_scan_index', updated.nextIndex.toString());
            }

            setSheets((prevSheets) =>
                prevSheets.map((sheet) =>
                    sheet.id === updated.id ? { ...sheet, headers: updated.headers } : sheet
                )
            );
        });

        // Track index progress even for sheets with no matched headers
        eventSource.addEventListener('scan_progress', (event) => {
            const data = JSON.parse(event.data);
            if (data.nextIndex !== undefined) {
                sessionStorage.setItem('sheets_scan_index', data.nextIndex.toString());
            }
        });

        // Completion event
        eventSource.addEventListener('complete', () => {
            console.log("[Dashboard] Header scan completed.");
            eventSource.close();
            eventSourceRef.current = null;
        });

        // Error
        eventSource.onerror = (err) => {
            console.warn('SSE Connection error or 429 lock waiting to clear. Retrying in 1s...', err);
            eventSource.close();
            eventSourceRef.current = null;

            // Retries connection cleanly if server is in middle of releasing stream lock
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
            retryTimeoutRef.current = setTimeout(() => {
                fetchGoogleSheets(false);
            }, 1000);
        };
    }, []);

    // Scoring algorithm
    const scoredSheets = useMemo<ScoredSheet[]>(() => {
        // Keywords in Sheet name
        const titleKeywords = [
            'meet', 'form', 'track', 'invitational', 
            'invite', '(responses)', 'relays'
        ];
        // Keywords in sheet column headers (form questions)
        const headerKeywords = [
            'gender', 'compete',
            'drive', 'meet', 'gas', 'reimburse',
            'get to the meet', 'not selected', 'driver',
            'how many', 'including yourself',
            'fuel', 'car',
            'city', 'highway', 'mpg', 'reimbursement',
            'additional comments'
        ];
        return sheets.map((sheet) => {
            let score = 0;
            const reasons: string[] = [];

            // Convert names to lowercase
            const nameLower = sheet.name.toLowerCase();
            const headersLower = (sheet.headers || []).map((h) => h.toLowerCase());

            // Linked Google Form Check (+40)
            if (sheet.hasFormUrl) {
                score += 40;
                reasons.push('Linked to Google Form');
            }

            // Title Keyword Matches (+25 max)
            const matchedTitleKw = titleKeywords.filter((kw) => nameLower.includes(kw));
            if (matchedTitleKw.length > 0) {
                score += 25;
                reasons.push(`Title keyword matches: "${matchedTitleKw.join(', ')}"`);
            }

            // Column header matches (+15 per match)
            let headerScore = 0;
            headersLower.forEach((h) => {
                headerKeywords.forEach((kw) => {
                    if (h.includes(kw)) {
                        headerScore += 15;
                    }
                });
            });
            if (headerScore > 0) {
                score += headerScore;
                reasons.push(`${headerScore / 15} relevant column headers found`);
            }

            // Get creation date as "YYYY-MM-DD"
            const creationDate = sheet.createdTime;
            const monthCreated = parseInt(creationDate?.substring(5, 7) || ''); // Parse just the inner MM value as integer
            const year = creationDate?.substring(0, 4); // Get just the year YYYY

            // Set semester value
            let semester = null;
            if (monthCreated >= 0 && monthCreated < 6) { semester = 'Spring'; }
            else if (monthCreated >= 6 && monthCreated < 8) { semester = 'Summer'; }
            else { semester = 'Fall'; }

            const createdTime = semester + " " + year;

            // Get title without "(responses)" at the end
            let title: string;
            if (sheet.name.includes("(Responses)")) {
                title = sheet.name.substring(0, sheet.name.length - "(Responses)".length);
            } else {
                title = sheet.name;
            }

            return { file: sheet, title, score, reasons, headersLower, createdTime };
        });
    }, [sheets]);

    // Calculate categorized and sorted lists based on score threshold and timestamp
    const processedSheets = useMemo(() => {
        // helper to get reliable date timestamp for sorting
        const getTime = (modifiedTime?: string) => modifiedTime ? new Date(modifiedTime).getTime() : 0;

        if (showOnlyRaceSheets) {
            // Mode 1: Filtered by only race sign-up sheets (score >= threshold)
            // Sorted chronologically by modified time (TODO: switch to created time later)
            const raceSheets = scoredSheets
                .filter((item) => item.score >= scoreThreshold)
                .sort((a, b) => getTime(b.file.modifiedTime) - getTime(a.file.modifiedTime));

            return { mode: 'filtered', raceSheets, nonRaceSheets: [] };
        } else {
            // Mode 2: Display all
            // primary list: non-race sheets (score < threshold), sorted by score
            const nonRaceSheets = scoredSheets
                .filter((item) => item.score < scoreThreshold)
                .sort((a, b) => b.score - a.score);
            
            // Secondary List: excluded race sheets (score >= threshold)
            const raceSheets = scoredSheets
                .filter((item) => item.score >= scoreThreshold)
                .sort((a, b) => b.score - a.score);
            
            return { mode: 'all', nonRaceSheets, raceSheets };
        }
    }, [scoredSheets, showOnlyRaceSheets, scoreThreshold]);

    // Effect 1: Handle OAuth code exchange (runs once on mount / code  change)
    useEffect(() => {
        if (!authCode) return;
        if (hasExchanged.current) return;
        hasExchanged.current = true;

        const exchangeToken = async () => {
            setStatus('loading');
            setMessage('Validating handshake credentials with backend servers...');

            try {
                const response = await fetch('/api/auth/callback/google', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: authCode }),
                });

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || 'Failed exchange transaction.');
                }

                setStatus('success');
                setMessage('Security context initialized. System credentials successfully cached.');

                // Clean raw query string from browser history logs
                window.history.replaceState({}, document.title, '/dashboard');
            } catch (err: any) {
                setStatus('error');
                setMessage(err.message || 'An unexpected connection failure occurred.');
            }
        };

        exchangeToken();
    }, [authCode]);

    // Effect 2: Check active session only if no code was passed and exchange has not run
    useEffect(() => {
        if (authCode || hasExchanged.current || hasCheckedSession.current) return;
        hasCheckedSession.current = true;

        setStatus('success');
        setMessage('Security context active from existing session.');
    }, [authCode]);

    // Effect 3: Trigger stream exactly once when status turns successs
    useEffect(() => {
        if (status === 'success' && !hasFetchedSheets.current) {
            hasFetchedSheets.current = true;
            fetchGoogleSheets();
        }

        return () => {
            if (eventSourceRef.current) {
                console.log("[Dashboard] Leaving page. Closing SSE stream and pausing scanner...");
                eventSourceRef.current.close();
                eventSourceRef.current = null;
            }
        };
    }, [status, fetchGoogleSheets]);

    return (
        <>
            {/*<div style={{ paddingTop: '75px', paddingRight: '200px', paddingLeft: '200px', backgroundColor: '#f8fafc', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>*/}
            <div style={{ 
                paddingTop: '75px', 
                paddingRight: 'clamp(20px, 10vw, 200px)', 
                paddingLeft: 'clamp(20px, 10vw, 200px)', 
                paddingBottom: '60px',
                minHeight: '100vh',
                width: '100%',
                boxSizing: 'border-box',
                backgroundColor: '#f8fafc', 
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' 
            }}>
                {/* Header & Refresh Action */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <div>
                        <h3 style={{ color: '#111827', fontSize: '20px', fontWeight: 600, margin: '0 0 4px 0' }}>Google Drive Sheets</h3>
                        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>Sheets will be scanned and displayed here</p>
                    </div>
                    <button 
                        onClick={() => fetchGoogleSheets(true)}
                        disabled={isLoadingSheets}
                        style={{
                            padding: '10px 18px',
                            backgroundColor: '#2563eb',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontSize: '14px',
                            fontWeight: 500,
                            boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
                            transition: 'background-color 0.2s',
                        }}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#1d4ed8'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#2563eb'}
                    >
                        {isLoadingSheets ? 'Refreshing...' : 'Refresh Sheets'}
                    </button>
                </div>

                {/* Filter Bar Controls */}
                <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between', 
                    backgroundColor: '#ffffff', 
                    padding: '16px 20px', 
                    borderRadius: '12px', 
                    border: '1px solid #e5e7eb', 
                    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05)',
                    marginBottom: '24px' 
                }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 500, color: '#374151', cursor: 'pointer' }}>
                        <input 
                            type="checkbox"
                            checked={showOnlyRaceSheets}
                            onChange={(e) => setShowOnlyRaceSheets(e.target.checked)}
                            style={{ width: '18px', height: '18px', accentColor: '#2563eb', cursor: 'pointer' }}
                        />
                        Show Only Race Sign-up Sheets
                    </label>
                </div>

                {sheetsError && (
                    <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', fontSize: '14px' }}>
                        {sheetsError}
                    </div>
                )}

                {isLoadingSheets ? (
                    <div style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280', fontSize: '14px' }}>
                        Scanning Google Drive for spreadsheets...
                    </div>
                ) : (
                    <div>
                        {showOnlyRaceSheets ? (
                            /* MODE 1: Show Only Race Sign-up Sheets */
                            processedSheets.raceSheets.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280', fontSize: '14px', backgroundColor: '#f9fafb', borderRadius: '12px', border: '1px dashed #e5e7eb' }}>
                                    No sheets met the race sign-up criteria (Score ≥ {scoreThreshold}).
                                </div>
                            ) : (
                                <div>
                                    <h4 style={{ color: '#4b5563', marginTop: 0, marginBottom: '12px', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        Race Sheets (&gt;60% confidence)
                                    </h4>
                                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                        {processedSheets.raceSheets.map(({ file, title, score, reasons, headersLower, createdTime }) => (
                                            <SheetListItem key={file.id} file={file} title={title} score={score} reasons={reasons} headersLower={headersLower} createdTime={createdTime} scoreThreshold={scoreThreshold} />
                                        ))}
                                    </ul>
                                </div>
                            )
                        ) : (
                            /* MODE 2: Display All Sheets */
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                                
                                {/* Main Non-Race Sheets Section */}
                                <div>
                                    <h4 style={{ color: '#4b5563', marginTop: 0, marginBottom: '12px', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        Non-Race Sheets (&lt;60% confidence)
                                    </h4>

                                    {processedSheets.nonRaceSheets.length === 0 ? (
                                        <p style={{ color: '#9ca3af', fontStyle: 'italic', fontSize: '14px', margin: 0 }}>No non-race sheets found.</p>
                                    ) : (
                                        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {processedSheets.nonRaceSheets.map(({ file, title, score, reasons, headersLower, createdTime }) => (
                                                <SheetListItem key={file.id} file={file} title={title} score={score} reasons={reasons} headersLower={headersLower} createdTime={createdTime} scoreThreshold={scoreThreshold} />
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {/* Excluded Race Sheets Section */}
                                {processedSheets.raceSheets.length > 0 && (
                                    <div style={{ paddingTop: '20px', borderTop: '1px solid #e5e7eb' }}>
                                        <h4 style={{ color: '#166534', marginTop: 0, marginBottom: '12px', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            Race Sign-up Sheets (Excluded from Main List — Score ≥ {scoreThreshold})
                                        </h4>
                                        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {processedSheets.raceSheets.map(({ file, title, score, reasons, headersLower, createdTime }) => (
                                                <SheetListItem key={file.id} file={file} title={title} score={score} reasons={reasons} headersLower={headersLower} createdTime={createdTime} scoreThreshold={scoreThreshold} />
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </>
    );
}