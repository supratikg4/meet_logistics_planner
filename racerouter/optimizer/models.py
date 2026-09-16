class Athlete:
    id: str
    name: str
    gender: str
    classYear: str
    
    events: str
    transportation: TransportationInfo
    comments: str
    
class TransportationInfo:
    transportType: str
    driverPrefTransportType: str
    earliestDeparture: int
    vehicle: Vehicle
    
class Vehicle:
    seats: int
    fuelType: str
    cityMPG: int
    hwyMPG: int
    
class Meet:
    id: str
    name: str
    athletes: list[Athlete]
    settings: MeetInfo
    
class MeetInfo:
    distance: float
    minutesAway: int
    hotelRequired: bool
    schedule: str