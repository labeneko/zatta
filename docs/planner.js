import { keio } from "./keio-timetable.js";
import { odakyu, odakyuRegular } from "./odakyu-timetable.js";
import { shinkansen, shinkansenValidFrom, shinkansenValidThrough } from "./intercity-timetable.js";
import { ENTETSU_RAIL, getHamamatsuBusRuns } from "./hamamatsu-timetable.js";

const minutesPerDay = 24 * 60;
const millisecondsPerMinute = 60_000;
const jstOffset = 9 * 60 * millisecondsPerMinute;
const holidays = new Set(["2027-01-01", "2027-01-11", "2027-02-11", "2027-02-23"]);
export const transferDefaults = { shinjuku: 18, odawara: 15, hamamatsu: 15 };
export const scheduleRange = { first: shinkansenValidFrom, last: shinkansenValidThrough };

export function japanNow(now = Date.now()) {
  const minute = Math.floor((now + jstOffset) / millisecondsPerMinute);
  const dayMinute = minute % minutesPerDay;
  return {
    date: new Date(now + jstOffset).toISOString().slice(0, 10),
    time: formatTime(dayMinute),
    minute: dayMinute,
    remainingFraction: (now + jstOffset) % millisecondsPerMinute,
  };
}

export function formatTime(minute) {
  const time = minute % minutesPerDay;
  const hour = String(Math.floor(time / 60)).padStart(2, "0");
  return `${hour}:${String(time % 60).padStart(2, "0")}`;
}

export function offsetDate(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * minutesPerDay * millisecondsPerMinute)
    .toISOString().slice(0, 10);
}

function japaneseDayType(date) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const endOfYear = date >= "2026-12-30" && date <= "2027-01-03";
  return weekday === 0 || weekday === 6 || holidays.has(date) || endOfYear
    ? "weekend"
    : "weekday";
}

function sortedItineraries(first, second) {
  return first.arrival - second.arrival || second.keio[0] - first.keio[0]
    || first.odakyu[1] - second.odakyu[1] || first.shinkansen[1] - second.shinkansen[1];
}

function possibleAtStop(runs, earliest) {
  return runs.find(([departure]) => departure >= earliest);
}

export function findTrip({ date, minute, transfer, mode = "auto", odakyuPreference = "auto" }) {
  if (date < scheduleRange.first || date > scheduleRange.last) return null;

  const choices = [];
  for (const days of [0, 1]) {
    const serviceDate = offsetDate(date, days);
    if (serviceDate > scheduleRange.last) break;
    const dayType = japaneseDayType(serviceDate);
    const allowedDeparture = days === 0 ? minute : 0;
    const trains = keio[dayType].filter(([departure, arrival]) => departure >= allowedDeparture && arrival < minutesPerDay);
    const buses = getHamamatsuBusRuns(serviceDate, holidays.has(serviceDate));
    const odakyuTrains = [
      ...(odakyuPreference !== "regular" ? odakyu[dayType].map((train) => ({ train, romance: true })) : []),
      ...(odakyuPreference !== "romance" ? odakyuRegular[dayType].map((train) => ({ train, romance: false })) : []),
    ];

    for (const express of odakyuTrains) {
      if (express.train[1] >= minutesPerDay) continue;
      const entry = trains.filter(([, arrival]) => arrival + transfer.shinjuku <= express.train[0]).at(-1);
      if (!entry) continue;

      for (const bullet of shinkansen) {
        if (bullet[0] < express.train[1] + transfer.odawara) continue;
        const ready = bullet[1] + transfer.hamamatsu;
        const common = { date: serviceDate, days, keio: entry, odakyu: express.train, romance: express.romance, shinkansen: bullet };

        if (mode !== "rail") {
          const bus = possibleAtStop(buses, ready);
          if (bus) choices.push({ ...common, local: bus, mode: "bus", arrival: bus[1] });
        }

        if (mode !== "bus") {
          const rail = possibleAtStop(ENTETSU_RAIL, ready);
          if (rail) choices.push({ ...common, local: rail, mode: "rail", arrival: rail[1] + 10 });
        }
      }
    }

    if (choices.length) return choices.sort(sortedItineraries)[0];
  }

  return null;
}
