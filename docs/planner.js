import { keio } from "./keio-timetable.js";
import { odakyu, odakyuRegular } from "./odakyu-timetable.js";
import { nagayamaBus } from "./nagayama-bus-timetable.js";
import { keioToChofu, chofuToKeioNagayama } from "./nagayama-keio-timetable.js";
import { nagayamaToShinyuri, shinyuriToOdawaraRegular, shinyuriToOdawaraRomance } from "./nagayama-odakyu-timetable.js";
import { shinkansen, shinkansenValidFrom, shinkansenValidThrough } from "./intercity-timetable.js";
import { getHamamatsuBusRuns } from "./hamamatsu-timetable.js";

const minutesPerDay = 24 * 60;
const millisecondsPerMinute = 60_000;
const jstOffset = 9 * 60 * millisecondsPerMinute;
const holidays = new Set(["2027-01-01", "2027-01-11", "2027-02-11", "2027-02-23"]);
export const transferDefaults = {
  shinjuku: 12,
  chofu: 5,
  nagayama: 8,
  shinyuri: 7,
  odawara: 10,
  hamamatsu: 10,
};
export const relaxedTransfers = {
  shinjuku: 18,
  chofu: 10,
  nagayama: 12,
  shinyuri: 12,
  odawara: 15,
  hamamatsu: 15,
};
export const scheduleRange = { first: shinkansenValidFrom, last: shinkansenValidThrough };
export const routeNames = {
  shinjuku: "新宿経由",
  "nagayama-bus": "永山経由・バス",
  "nagayama-rail": "永山経由・電車",
};

export function japanNow(now = Date.now()) {
  const minute = Math.floor((now + jstOffset) / millisecondsPerMinute);
  const dayMinute = minute % minutesPerDay;
  return {
    date: new Date(now + jstOffset).toISOString().slice(0, 10),
    time: formatTime(dayMinute),
  };
}

export function formatTime(minute) {
  const time = minute % minutesPerDay;
  const hour = String(Math.floor(time / 60)).padStart(2, "0");
  return `${hour}:${String(time % 60).padStart(2, "0")}`;
}

function japaneseDayType(date) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const endOfYear = date >= "2026-12-30" && date <= "2027-01-03";
  return weekday === 0 || weekday === 6 || holidays.has(date) || endOfYear
    ? "weekend"
    : "weekday";
}

function compareTrips(first, second) {
  return first.shinkansen[1] - second.shinkansen[1]
    || Number(first.romance) - Number(second.romance) || first.feeder.length - second.feeder.length
    || second.feeder[0][0] - first.feeder[0][0] || first.odakyu[1] - second.odakyu[1];
}

function compareFeeder(first, second) {
  return second[0][0] - first[0][0] || first.at(-1)[1] - second.at(-1)[1];
}

function initialLegs(runs, minute) {
  return runs.filter(([departure, arrival]) => departure >= minute && arrival < minutesPerDay)
    .map((run) => [run]);
}

function addLeg(feederRoutes, trains, minimumTransfer) {
  const connected = [];
  for (const train of trains) {
    if (train[1] >= minutesPerDay) continue;
    const feeder = feederRoutes.find((route) => route.at(-1)[1] + minimumTransfer <= train[0]);
    if (feeder) connected.push([...feeder, train]);
  }
  return connected.sort(compareFeeder);
}

function availableTrains(regular, romance, preference) {
  return [
    ...(preference !== "regular" ? romance.map((train) => ({ train, romance: true })) : []),
    ...(preference !== "romance" ? regular.map((train) => ({ train, romance: false })) : []),
  ];
}

export function findTrips({ date, minute, transfer: requestedTransfer, odakyuPreference = "prefer-romance" }) {
  const results = { auto: null, shinjuku: null, "nagayama-bus": null, "nagayama-rail": null };
  if (date < scheduleRange.first || date > scheduleRange.last) return results;
  const transfer = { ...transferDefaults, ...requestedTransfer };
  const sortTrips = odakyuPreference === "prefer-romance"
    ? (first, second) => Number(second.romance) - Number(first.romance) || compareTrips(first, second)
    : compareTrips;

  const dayType = japaneseDayType(date);
  const buses = getHamamatsuBusRuns(date, holidays.has(date));
  const newYearBus = date >= "2026-12-29" && date <= "2027-01-03";
  const saturday = new Date(`${date}T00:00:00Z`).getUTCDay() === 6;
  const nagayamaBusDay = newYearBus || holidays.has(date) ? "weekend" : saturday ? "saturday" : dayType;
  const shinjukuTrains = availableTrains(odakyuRegular[dayType], odakyu[dayType], odakyuPreference);
  const shinyuriTrains = availableTrains(shinyuriToOdawaraRegular[dayType], shinyuriToOdawaraRomance[dayType], odakyuPreference);

  const viaShinjuku = initialLegs(keio[dayType], minute).sort(compareFeeder);
  const viaNagayamaBus = initialLegs(nagayamaBus[nagayamaBusDay], minute).sort(compareFeeder);
  const toChofu = initialLegs(keioToChofu[dayType], minute).sort(compareFeeder);
  const viaNagayamaRail = addLeg(toChofu, chofuToKeioNagayama[dayType], transfer.chofu);
  const viaShinyuriBus = addLeg(viaNagayamaBus, nagayamaToShinyuri[dayType], transfer.nagayama);
  const viaShinyuriRail = addLeg(viaNagayamaRail, nagayamaToShinyuri[dayType], transfer.nagayama);
  const alternatives = [
    ["shinjuku", viaShinjuku, shinjukuTrains, transfer.shinjuku],
    ["nagayama-bus", viaShinyuriBus, shinyuriTrains, transfer.shinyuri],
    ["nagayama-rail", viaShinyuriRail, shinyuriTrains, transfer.shinyuri],
  ];

  for (const [route, feederRoutes, odawaraTrains, transferTime] of alternatives) {
    const choices = [];
    for (const express of odawaraTrains) {
      const feeder = feederRoutes.find((legs) => legs.at(-1)[1] + transferTime <= express.train[0]);
      if (!feeder) continue;

      for (const bullet of shinkansen) {
        if (bullet[0] < express.train[1] + transfer.odawara) continue;
        choices.push({
          route,
          date,
          dayType,
          feeder,
          odakyu: express.train,
          romance: express.romance,
          shinkansen: bullet,
        });
      }
    }
    const trip = choices.sort(sortTrips)[0];
    if (trip) {
      const earliestBus = trip.shinkansen[1] + transfer.hamamatsu;
      const local = buses.find(([departure]) => departure >= earliestBus) ?? null;
      results[route] = { ...trip, local };
    }
  }

  results.auto = Object.keys(routeNames).map((route) => results[route]).filter(Boolean).sort(sortTrips)[0] ?? null;
  return results;
}
