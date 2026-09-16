/**
 * app/dashboard/[sheetId]/page.tsx
 * 
 * Data display view for travel logistics optimization.
 * Parses raw Google Sheet records into optimization datasets:
 * Drivers, Passengers, Vehicle Metrics, and Meet Constraints.
 */
'use client';

import { use, useEffect, useState } from 'react';
import { 
    Meet, Athlete, 
    parseGender, formatGender, 
    parseClassYear, formatClassYear, 
    parseFuelType, formatFuelType, 
    TransportType, parseTransportType, formatTransportType 
} from '@/types/meet';
import Link from 'next/link';

// Maps required fields for optimizer to the index of that question (header) in this specific Sheet
interface FieldIndices {
    timestamp: number;
    email: number;
    name: number;
    gender: number;
    classYear: number;
    events: number;
    seed: number;
    transportType: number;
    driverPrefTransport: number;
    numSeats: number;
    fuelType: number;
    cityMPG: number;
    hwyMPG: number;
    earliestDeparture: number;
    comments: number;
}

function mapHeadersToIndices(headers: string[]): FieldIndices {
    const indices: FieldIndices = {
        timestamp: -1,
        email: -1,
        name: -1,
        gender: -1,
        classYear: -1,
        events: -1,
        seed: -1,
        transportType: -1,
        driverPrefTransport: -1,
        numSeats: -1,
        fuelType: -1,
        cityMPG: -1,
        hwyMPG: -1,
        earliestDeparture: -1,
        comments: -1,
    };

    // iterate through all headers, and match (w/ regex) to index of required field
    headers.forEach((header, idx) => {
        // name of header in sheet
        const text = header.toLowerCase();

        if (/timestamp/.test(text)) indices.timestamp = idx;
        else if (/email/.test(text)) indices.email = idx; // confirm
        else if (/name/.test(text)) indices.name = idx;
        else if (/gender/.test(text)) indices.gender = idx;
        else if (/age|class|year/.test(text)) indices.classYear = idx;
        else if (/event/.test(text)) indices.events = idx;
        else if (/can you drive/.test(text)) indices.transportType = idx; // confirm
        else if (/seed/.test(text)) indices.seed = idx;
        else if (/not selected|how would you like to get/.test(text)) indices.driverPrefTransport = idx;
        else if (/how many|capacity|seats|including yourself/.test(text)) indices.numSeats = idx;
        else if (/fuel/.test(text)) indices.fuelType = idx;
        else if (/city/.test(text)) indices.cityMPG = idx;
        else if (/highway|hwy/.test(text)) indices.hwyMPG = idx;
        else if (/earliest|leave|before/.test(text)) indices.earliestDeparture = idx;
        else if (/additional|comments/.test(text)) indices.comments = idx;
    });

    return indices;
}

/**
 * Averages ranges such as "19-21" to 20, or converts single number strings "22" to value 22
 * @param val string value of single number, or range of values
 * @returns numerical value of average of ranges, or single number
 */
function parseNumberOrRange(val: string | undefined): number {
    if (!val) return 0;
    const clean = val.trim();

    // Average ranges
    if (clean.includes('-')) {
        // split range into low and high values
        const [low, high] = clean.split('-').map((v) => parseFloat(v));
        if (!isNaN(low) && !isNaN(high)) return (low + high) / 2;
    }
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parses a 12-hour or 24-hour time string (e.g., "1:00:00 PM", "10:00 AM") into a Date object.
 * Returns current time if the input is empty or unparseable.
 */
function parseTimeStringToDate(timeStr: string | undefined): Date | undefined {
    if (!timeStr || !timeStr.trim()) return undefined;

    const clean = timeStr.trim();

    // Regex to capture hours, minutes, optional seconds, and optional AM/PM
    const match = clean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (!match) return undefined;

    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const seconds = match[3] ? parseInt(match[3], 10) : 0;
    const modifier = match[4]?.toUpperCase();

    // Convert 12-hour format to 24-hour format
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;

    // Use a standard epoch base date (1970-01-01) with parsed 24-hour time values
    const date = new Date(1970, 0, 1, hours, minutes, seconds);
    return isNaN(date.getTime()) ? undefined : date;
}


export default function SheetOptimizationPage({ params }: { params: Promise<{ sheetId: string }> }) {
    // React.use() unwraps the params promise in Next.js 15+ App Router
    const resolvedParams = use(params);
    const sheetId = resolvedParams.sheetId;

    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [rawHeaders, setRawHeaders] = useState<string[]>([]);
    const [rawRows, setRawRows] = useState<string[][]>([]);

    const [activeTab, setActiveTab] = useState<'overview' | 'allAthletes' | 'drivers' | 'passengers' | 'raw'>('overview');

    useEffect(() => {
        async function fetchSheetDetails() {
            setIsLoading(true);
            setFetchError(null);
            try {
                // Fetch sheet responses from backend endpoint
                const res = await fetch(`/api/google/sheets/${sheetId}`);
                if (!res.ok) {
                    // Mock data fallback if backend route isn't created yet
                    console.warn("CANNOT FETCH DATA");
                    throw new Error(`Server returned status ${res.status}`);
                }
                const data = await res.json();
                setRawHeaders(data.headers || []);
                setRawRows(data.rows || []);
                parseOptimizationData(data.headers || [], data.rows || []);
            } catch (err: any) {
                console.error("Failed to fetch sheet rows:", err);
                setFetchError(err.message || "Failed to load sheet data");
            } finally {
                setIsLoading(false);
            }
        }

        if (sheetId) {
            fetchSheetDetails();
        }
    }, [sheetId]);

    const [athletes, setAthletes] = useState<Athlete[]>([]);

    const parseOptimizationData = (headers: string[], rows: string[][]) => {
        const col = mapHeadersToIndices(headers);
        const extractedAthletes: Athlete[] = [];

        // iterate through each form entry (athlete)
        rows.forEach((row, idx) => {
            // function to get the response of the form entry at specified column
            const getVal = ((colIdx: number) => {
                if (colIdx !== -1 && row[colIdx]) {
                    return row[colIdx].trim();
                } else {
                    return '';
                }
            });

            const rawEmail = getVal(col.email);
            // extract unity id from email (sgujulv@ncsu.edu -> sgujulv)
            const unityId = rawEmail.includes('@') ? rawEmail.split('@')[0] : rawEmail || `athlete_${idx + 1}`;

            //const isDriver = getVal(col.transportType).toLowerCase().startsWith('y');
            const isDriver = parseTransportType(getVal(col.transportType)) === TransportType.DRIVER;

            // Drivers list total capacity including themselves in the form.
            // Subtract 1 to get available passenger seats.
            const passengerSeats = Math.max(0, parseNumberOrRange(getVal(col.numSeats)) - 1);

            const athlete: Athlete = {
                id: unityId,
                timestamp: getVal(col.timestamp) ? new Date(getVal(col.timestamp)) : new Date(),
                name: getVal(col.name) || `Athlete ${idx + 1}`,
                gender: parseGender(getVal(col.gender)),
                class: parseClassYear(getVal(col.classYear)),
                events: getVal(col.events) ? getVal(col.events).split(',').map((e) => e.trim()) : [],
                transportation: {
                    transportType: parseTransportType(getVal(col.transportType)),
                    driverPreferredTransportation: parseTransportType(getVal(col.driverPrefTransport)),
                    earliestDeparture: parseTimeStringToDate(getVal(col.earliestDeparture)),
                    vehicle: isDriver ? {
                        seats: passengerSeats,
                        fuelType: parseFuelType(getVal(col.fuelType)),
                        cityMPG: parseNumberOrRange(getVal(col.cityMPG)),
                        hwyMPG: parseNumberOrRange(getVal(col.hwyMPG)),
                    } : undefined,
                },
                comments: getVal(col.comments) ? getVal(col.comments).trim() : '',
            };

            // Add to list of athletes
            extractedAthletes.push(athlete);
            console.log(athlete);
        });

        setAthletes(extractedAthletes);
    }

    if (isLoading) {
        return (
            <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
                Fetching Google Sheet data parameters...
            </div>
        );
    }

    if (fetchError) {
        return (
            <div style={{ padding: '60px', textAlign: 'center', color: '#dc2626' }}>
                <p>Error loading sheet data: {fetchError}</p>
                <Link href="/dashboard" style={{ color: '#2563eb', textDecoration: 'underline' }}>
                    Return to Dashboard
                </Link>
            </div>
        );
    }

    // Calculated metrics for optimization display
    const drivers = athletes.filter((a) => a.transportation.transportType === TransportType.DRIVER);
    const passengers = athletes.filter((a) => a.transportation.transportType === TransportType.RIDER);
    const totalSeats = drivers.reduce((sum, d) => sum + (d.transportation.vehicle?.seats || 0), 0);
    const totalPassengersNeeded = passengers.length;
    const isCapacitySufficient = totalSeats >= totalPassengersNeeded;

    // UI Formatting Helpers for Enums and Dates
    const formatTime = (dateVal: Date | string | undefined) => {
        if (!dateVal) return '-';
        const date = dateVal instanceof Date ? dateVal : new Date(dateVal);
        if (isNaN(date.getTime())) return '-';
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    return (
        <div style={{
            paddingTop: '40px',
            paddingRight: 'clamp(20px, 8vw, 120px)',
            paddingLeft: 'clamp(20px, 8vw, 120px)',
            paddingBottom: '80px',
            minHeight: '100vh',
            backgroundColor: '#f8fafc',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}>
            {/* Header & Back Action */}
            <div style={{ marginBottom: '24px' }}>
                <Link href="/dashboard" style={{ color: '#2563eb', textDecoration: 'none', fontSize: '14px', fontWeight: 500 }}>
                    ← Back to Dashboard
                </Link>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
                    <div>
                        <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                            Logistics Data View
                        </h1>
                        <p style={{ color: '#64748b', fontSize: '14px', margin: '4px 0 0 0' }}>
                            Parsed records for vehicle assignment and route optimization.
                        </p>
                    </div>

                    <button 
                        disabled
                        style={{
                            padding: '10px 20px',
                            backgroundColor: '#94a3b8',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: 600,
                            cursor: 'not-allowed',
                            fontSize: '14px'
                        }}
                    >
                        Run Optimization Algorithm
                    </button>
                </div>
            </div>

            {/* Metrics Overview Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '28px' }}>
                <MetricCard title="Total Roster Size" value={athletes.length} unit="Athletes" />
                <MetricCard title="Available Drivers" value={drivers.length} unit="Vehicles" />
                <MetricCard title="Passenger Seats Available" value={totalSeats} unit="Seats" />
                <MetricCard 
                    title="Passengers Needing Rides" 
                    value={totalPassengersNeeded} 
                    unit="Riders"
                    highlight={!isCapacitySufficient}
                />
            </div>

            {/* Navigation Tabs */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #e2e8f0', marginBottom: '24px' }}>
                <TabButton label="Meet Information" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} />
                <TabButton label={`All Athletes (${athletes.length})`} active={activeTab === 'allAthletes'} onClick={() => setActiveTab('allAthletes')} />
                <TabButton label={`Riders (${passengers.length})`} active={activeTab === 'passengers'} onClick={() => setActiveTab('passengers')} />
                <TabButton label={`Drivers (${drivers.length})`} active={activeTab === 'drivers'} onClick={() => setActiveTab('drivers')} />
                <TabButton label={`Raw Sheet Rows (${rawRows.length})`} active={activeTab === 'raw'} onClick={() => setActiveTab('raw')} />
            </div>

            {/* Tab Content: Overview */}
            {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        {/*<h3 style={{ margin: '0 0 16px 0', color: '#0f172a', fontSize: '18px' }}>Optimization Feasibility Check</h3>*/}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px', color: '#334155' }}>
                            {/*<div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                                <span>Seat Coverage Ratio:</span>
                                <strong>
                                    {totalPassengersNeeded > 0 ? `${((totalSeats / totalPassengersNeeded) * 100).toFixed(0)}%` : '100%'}
                                </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                                <span>Seat Surplus / Deficit:</span>
                                <strong style={{ color: totalSeats >= totalPassengersNeeded ? '#166534' : '#dc2626' }}>
                                    {totalSeats - totalPassengersNeeded >= 0 ? `+${totalSeats - totalPassengersNeeded} extra seats` : `${totalSeats - totalPassengersNeeded} seats missing`}
                                </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Fleet Status:</span>
                                <span style={{ 
                                    color: isCapacitySufficient ? '#166534' : '#991b1b',
                                    fontWeight: 600 
                                }}>
                                    {isCapacitySufficient ? 'Ready — Adequate passenger seats' : 'Warning — Vehicle capacity deficit'}
                                </span>
                            </div>*/}

                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9'  }}>
                                <span>Date:</span>
                                <span>MEET DATE</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9'  }}>
                                <span>Address:</span>
                                <span>MEET ADDRESS</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Schedule:</span>
                                <span>MEET SCHEDULE</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab Content: All Athletes */}
            {activeTab === 'allAthletes' && (
                <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                        <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Unity ID</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Name</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Gender</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Class</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Transport</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Events</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Earliest Departure</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Comments</th>
                            </tr>
                        </thead>
                        <tbody>
                            {athletes.map((a) => (
                                <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{a.id}</td>
                                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>{a.name}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatGender(a.gender)}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatClassYear(a.class)}</td>

                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatTransportType(a.transportation.transportType)}</td>

                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                        {Array.isArray(a.events) ? a.events.join(', ') : '-'}
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatTime(a.transportation.earliestDeparture)}</td>
                                    
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{a.comments || '-'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Tab Content: Passengers */}
            {activeTab === 'passengers' && (
                <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                        <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Unity ID</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Name</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Gender</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Class</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Events</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Earliest Departure</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Comments</th>
                            </tr>
                        </thead>
                        <tbody>
                            {passengers.map((p) => (
                                <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{p.id}</td>
                                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>{p.name}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatGender(p.gender)}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatClassYear(p.class)}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                        {Array.isArray(p.events) ? p.events.join(', ') : '-'}
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatTime(p.transportation.earliestDeparture)}</td>
                                    
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{p.comments || '-'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Tab Content: Drivers */}
            {activeTab === 'drivers' && (
                <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                        <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Unity ID</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Name</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Rider Capacity</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Fuel Type</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>City / Hwy MPG</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Earliest Departure</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Preference</th>
                                <th style={{ padding: '12px 16px', color: '#475569' }}>Comments</th>
                            </tr>
                        </thead>
                        <tbody>
                            {drivers.map((d) => (
                                <tr key={d.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{d.id}</td>
                                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>{d.name}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{d.transportation.vehicle?.seats ?? 0} seats</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatFuelType(d.transportation.vehicle?.fuelType)}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                        {d.transportation.vehicle?.cityMPG ?? 0} / {d.transportation.vehicle?.hwyMPG ?? 0} MPG
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{formatTime(d.transportation.earliestDeparture)}</td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                        {formatTransportType(d.transportation.driverPreferredTransportation)}
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{d.comments || '-'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Tab Content: Raw Sheet Data */}
            {activeTab === 'raw' && (
                <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                        <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                                {rawHeaders.map((header, i) => (
                                    <th key={i} style={{ padding: '12px 16px', color: '#475569', whiteSpace: 'nowrap' }}>{header}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rawRows.map((row, rIdx) => (
                                <tr key={rIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    {row.map((cell, cIdx) => (
                                        <td key={cIdx} style={{ padding: '12px 16px', color: '#334155', whiteSpace: 'nowrap' }}>{cell}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function MetricCard({ title, value, unit, highlight }: { title: string; value: number; unit: string; highlight?: boolean }) {
    return (
        <div style={{
            backgroundColor: 'white',
            padding: '20px',
            borderRadius: '12px',
            border: highlight ? '1px solid #fca5a5' : '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
            <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 500 }}>{title}</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '8px' }}>
                <span style={{ fontSize: '28px', fontWeight: 700, color: highlight ? '#dc2626' : '#0f172a' }}>{value}</span>
                <span style={{ fontSize: '13px', color: '#94a3b8' }}>{unit}</span>
            </div>
        </div>
    );
}

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            style={{
                padding: '10px 16px',
                border: 'none',
                backgroundColor: 'transparent',
                borderBottom: active ? '2px solid #2563eb' : '2px solid transparent',
                color: active ? '#2563eb' : '#64748b',
                fontWeight: active ? 600 : 500,
                fontSize: '14px',
                cursor: 'pointer'
            }}
        >
            {label}
        </button>
    );
}