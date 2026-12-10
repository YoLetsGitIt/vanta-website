// Sample day for the studio page's stations section, shared by the phone screen and the desktop tiles: who is on
// each station, from and to (24-hour), and which artist. Two sessions clash when they overlap on one station.
export const stations = ['Station 1', 'Station 2', 'Station 3'];
export const day = 'Thu 3 Dec';
export const sessions = [
  { client: 'Jamie', artist: 'Sam Taylor', station: 0, from: 10, to: 13 },
  { client: 'Ruby', artist: 'Sam Taylor', station: 0, from: 15, to: 17 },
  { client: 'Taylor', artist: 'Riley Chen', station: 1, from: 12, to: 15 },
  { client: 'Noah', artist: 'Jordan Lee', station: 2, from: 11, to: 13 },
];
export const overlaps = (from, to) => sessions.filter(session => session.from < to && session.to > from);
export const takenBy = (station, from, to) => overlaps(from, to).find(session => session.station === station);
export const clock = hour => `${hour > 12 ? hour - 12 : hour}:00 ${hour < 12 ? 'am' : 'pm'}`;
