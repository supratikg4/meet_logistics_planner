/**
 * Data structures for optimization algorithm.
 * Contains definitions for data types (Athlete, Meet, Vehicle, etc.)
 * Contains functions for parsing types from sheet
 */

// Meet
export interface Meet {
    id: string; // Meet id? What should this be?
    name: string; // meet name
    athletes: Athlete[]; // list of competing athletes
    settings: MeetInfo;
}

// Logistical information about the meet
interface MeetInfo {
    destination: string; // location of meet
    date: Date; // date of meet
    meetDistance: number; // distance in miles away from Raleigh
    hotelRequired: boolean;
}

// Data structure to hold all necessary information about an athlete
export interface Athlete {
    id: string; // Unique identifier, unity id
    timestamp: Date; // form submission time (for duplicate detection)

    // Personal
    name: string;
    gender: Gender;
    class: ClassYear;

    // Competition
    events: string[]; // autoset to 8k/6k for XC?
    //events: Events[];

    // Transportation
    transportation: TransportationInfo;

    // Additional athlete comments
    comments: string;
}

interface TransportationInfo {

    transportType: TransportType;
    
    // If not selected for driver
    driverPreferredTransportation: TransportType;

    // Earliest the athlete can depart for the meet the day before (if overnight)
    earliestDeparture: Date | undefined;

    vehicle?: Vehicle; // Driver car info
}

// Driver car information
interface Vehicle {
    seats: number; // capacity of the car (EXCLUDING driver)
    fuelType: FuelType; // type of fuel car takes
    cityMPG: number;
    hwyMPG: number;
}


// === Athlete gender ===
enum Gender { MALE, FEMALE }

export function parseGender(val: string | undefined): Gender {
    const text = (val || '').toLowerCase();
    if (text.includes('female') || text.includes('women')) return Gender.FEMALE;
    return Gender.MALE;
}

export const formatGender = (g?: number) => {
    if (g === undefined || g === null) return '-';
    return g === 0 ? 'Male' : 'Female';
};


// === Vehicle fuel types ===
enum FuelType { REG87, MID89, PREM93, DIESEL, ELECTRIC }

export function parseFuelType(val: string | undefined): FuelType {
    const text = (val || '').toLowerCase();
    if (text.includes('electric') || text.includes('ev')) return FuelType.ELECTRIC;
    if (text.includes('diesel')) return FuelType.DIESEL;
    if (text.includes('93') || text.includes('91') || text.includes('premium')) return FuelType.PREM93;
    if (text.includes('89') || text.includes('mid')) return FuelType.MID89;
    return FuelType.REG87;
}

export const formatFuelType = (fuel?: number) => {
    if (fuel === undefined || fuel === null) return 'N/A';
    const names = ['Regular 87', 'Mid-grade 89', 'Premium 93', 'Diesel', 'Electric'];
    return names[fuel] || 'Unknown';
};


// === Athlete age ===
enum ClassYear { FRESHMAN, SOPHOMORE, JUNIOR, SENIOR, GRAD, ALUMNI }

export function parseClassYear(val: string | undefined): ClassYear {
    const text = (val || '').toLowerCase();
    if (text.includes('freshman')) return ClassYear.FRESHMAN;
    if (text.includes('sophomore')) return ClassYear.SOPHOMORE;
    if (text.includes('junior')) return ClassYear.JUNIOR;
    if (text.includes('senior')) return ClassYear.SENIOR;
    if (text.includes('grad')) return ClassYear.GRAD;
    return ClassYear.ALUMNI;
}

export const formatClassYear = (c?: number) => {
    if (c === undefined || c === null) return '-';
    const classes = ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Grad', 'Alumni'];
    return classes[c] || 'Unknown';
};


// === Driver transportation preference (if not selected) ===
export enum TransportType {
    DRIVER,
    RIDER,         // Prefer to meet at Miller
    SELF_TRANSPORT // Prefer to self transport
}

export function parseTransportType(val: string | undefined): TransportType {
    const text = (val || '').toLowerCase();
    if (text.includes('self')) return TransportType.SELF_TRANSPORT;
    else if (text.startsWith('y')) return TransportType.DRIVER;
    return TransportType.RIDER;
}

export const formatTransportType = (type?: number) => {
    if (type === undefined || type === null) return '-';
    if (type === TransportType.SELF_TRANSPORT) {
        return 'Self Transport';
    } else if (type === TransportType.DRIVER) {
        return 'Driver'
    } else {
        return 'Rider (Meet at Miller)'
    }
};


/*enum TransporationPreference {
    RIDER,         // Prefer to meet at Miller
    SELF_TRANSPORT // Prefer to self transport
}

export function parseTransportPref(val: string | undefined): TransporationPreference {
    const text = (val || '').toLowerCase();
    if (text.includes('self')) return TransporationPreference.SELF_TRANSPORT;
    return TransporationPreference.RIDER;
}

export const formatTransportPref = (pref?: number) => {
    if (pref === undefined || pref === null) return '-';
    return pref === 0 ? 'Rider (Meet at Miller)' : 'Self Transport';
};*/