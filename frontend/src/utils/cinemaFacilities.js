import { Accessibility, Armchair, Clapperboard, DoorOpen, Glasses, Monitor, ParkingCircle, Popcorn, Snowflake, Volume2 } from 'lucide-react';

export const commonFacilities = [
  'Comfortable seating', 'Food and beverages', 'Digital projection', 'Surround sound', 'Air conditioning',
  'Wheelchair accessibility', 'Accessible seating', 'Parking', 'Lift', 'Restrooms', '3D screenings',
];

const icons = [
  [/wheelchair|accessib/i, Accessibility], [/parking/i, ParkingCircle], [/seat|reclin/i, Armchair],
  [/food|beverage|snack|popcorn/i, Popcorn], [/projection|screen(?!ings)|imax|digital/i, Monitor],
  [/surround|sound|atmos/i, Volume2], [/air.condition|climate/i, Snowflake],
  [/lift|elevator|restroom|toilet/i, DoorOpen], [/3d/i, Glasses],
];

export function getFacilityIcon(label) {
  return icons.find(([pattern]) => pattern.test(label))?.[1] ?? Clapperboard;
}
