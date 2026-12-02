// NEON FREEWAY — the traffic: slower cars to overtake, each with its own
// silhouette, colour and cruising speed. A car that slides from ahead to
// behind you is a pass; a close one at speed is a near miss.
import { SEGMENT_LENGTH, TRAFFIC_COUNT } from './config.js';
import { mulberry32, pick, range } from './random.js';
import { segmentAt } from './track.js';

export const CAR_TYPES = [
  { kind: 'sedan', name: 'Sedan', color: '#3fa9ff', roof: '#1c4e80', width: 0.17, height: 0.1 },
  { kind: 'taxi', name: 'Taxi', color: '#ffd319', roof: '#8a6d00', width: 0.17, height: 0.1 },
  { kind: 'sport', name: 'Sport', color: '#ff2bd6', roof: '#7a115f', width: 0.16, height: 0.085 },
  { kind: 'truck', name: 'Hauler', color: '#7cff6b', roof: '#2c6b24', width: 0.21, height: 0.16 },
  { kind: 'coupe', name: 'Coupe', color: '#ff7a3c', roof: '#7a2f0c', width: 0.165, height: 0.09 },
  { kind: 'van', name: 'Van', color: '#b78cff', roof: '#4c2a86', width: 0.19, height: 0.13 },
];

/** Fresh traffic for a race: cars scattered ahead of the start line. */
export function createTraffic(seed, trackLength, lap) {
  const random = mulberry32(seed * 7919 + 13);
  const cars = [];
  for (let index = 0; index < TRAFFIC_COUNT; index += 1) {
    cars.push(spawnCar(random, trackLength, 6000 + index * 9000, lap, cars));
  }
  return cars;
}

function spawnCar(random, trackLength, ahead, lap, others) {
  const type = pick(random, CAR_TYPES);
  const speed = range(random, 3600, 6200) + lap * 260;
  let z = (ahead + range(random, 0, trackLength * 0.4)) % trackLength;
  let offset = range(random, -0.8, 0.8);
  // Keep a gap from every car already on the road.
  for (let tries = 0; tries < 12; tries += 1) {
    const crowded = others.some((other) => Math.abs(other.z - z) < 3200 && Math.abs(other.offset - offset) < 0.5);
    if (!crowded) break;
    z = (z + 4200) % trackLength;
    offset = range(random, -0.8, 0.8);
  }
  return { type, z, offset, speed, laps: 0, passed: false, total: z };
}

/** Roll every car forward; one that falls far behind re-enters far ahead. */
export function updateTraffic(cars, dt, playerZ, trackLength, lap, random) {
  for (const car of cars) {
    car.z += car.speed * dt;
    if (car.z >= trackLength) {
      car.z -= trackLength;
      car.laps += 1;
    }
    car.total = car.laps * trackLength + car.z;
    // Signed distance along the loop: positive ahead, negative behind.
    const signed = ((((car.z - playerZ) % trackLength) + trackLength * 1.5) % trackLength) - trackLength / 2;
    if (signed < -trackLength * 0.3) {
      const fresh = spawnCar(random, trackLength, playerZ + trackLength * 0.45, lap, cars.filter((c) => c !== car));
      car.type = fresh.type;
      car.z = fresh.z;
      car.offset = fresh.offset;
      car.speed = fresh.speed;
      car.laps = Math.floor((playerZ + trackLength * 0.45) / trackLength);
      car.total = car.laps * trackLength + car.z;
      car.passed = false;
    }
  }
}

/** Pin each car to the segment it sits on, for the renderer and collisions. */
export function placeTrafficOnSegments(cars, track) {
  for (const segment of track.segments) segment.cars.length = 0;
  for (const car of cars) {
    segmentAt(track, car.z).cars.push(car);
  }
}
