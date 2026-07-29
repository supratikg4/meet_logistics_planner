# meet_logistics_planner
Automates meet logistics planning, selecting driver and rider groups based on form entries.

Factors to consider:
Not as much to deal with when it comes to XC meets, so maybe there is a way to skip the computation altogether for that. Logistics for track meets is where it gets difficult. 

- Drivers
    - Number of seats
    - Earliest possible departure (if applicable)
    - Mileage and fuel type (To choose between drivers)
    - Previous qualitative history (although this can be a manual change by an officer)
- Drivers (Not selected)
    - Preferred method of travel (self-transport/meet at miller)
- Riders
    - Earliest possible departure (if applicable)

# Constraint Optimization Solver

The program will solve for hard and soft constraints, with hard constraints consisting of earliest departure time and number of seats in a driver's car, and soft constraints like driver's with best gas mileage/cheapest fuel type and an attempt to even out the cars so one car doesn't have 8 people while another has 2 (cars are not assigned this way but this ensures that it is possible for an even configuration to exist at Miller).

# Development