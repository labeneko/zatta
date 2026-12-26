const toMinute = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

// 新浜松 → 助信（遠鉄電車、西鹿島行）。曜日による時刻の違いはない。
// https://train.entetsu.co.jp/station/shinhamamatsu/timetable
// https://train.entetsu.co.jp/station/sukenobu/timetable
export const ENTETSU_RAIL = [
  [toMinute("06:00"), toMinute("06:06")],
  [toMinute("06:24"), toMinute("06:29")],
  [toMinute("06:48"), toMinute("06:53")],
  ...Array.from({ length: 14 }, (_, index) => index + 7).flatMap((hour) =>
    [0, 12, 24, 36, 48].map((minute) => {
      const departure = hour * 60 + minute;
      return [departure, departure + 6];
    }),
  ),
  ...[0, 12, 24, 40].map((minute) => [21 * 60 + minute, 21 * 60 + minute + 6]),
  ...[22, 23].flatMap((hour) =>
    [0, 20, 40].map((minute) => {
      const departure = hour * 60 + minute;
      return [departure, departure + 6];
    }),
  ),
];

const sunStreet = "サンストリート浜北行";
const uchinodai = "内野台車庫行";
const toBusRuns = (rows) => rows.map(([departure, arrival, destination]) => [
  toMinute(departure),
  toMinute(arrival),
  destination,
]);

// 浜松駅12番のりば → 遠鉄ストアフードワン高林店（遠鉄バス61）。
// 発車時刻は遠鉄バス公式、降車時刻の目安はNAVITIMEの掲載時刻。
// https://transfer-cloud.navitime.biz/entetsu/courses/timetables?busstop=00460001&course-sequence=0007700176-1
// https://www.navitime.co.jp/diagram/bus/00038029/00010982/0/
export const ENTETSU_BUS_WEEKDAY = toBusRuns([
  ["06:33", "06:43", uchinodai],
  // 開校日と閉校日で行先は変わるが、店舗までの区間は共通。
  ["07:13", "07:24", "上島・内野台方面"],
  ["09:25", "09:36", sunStreet],
  ["10:20", "10:30", sunStreet],
  ["11:20", "11:30", sunStreet],
  ["12:20", "12:30", sunStreet],
  ["13:20", "13:30", sunStreet],
  ["14:20", "14:30", sunStreet],
  ["15:20", "15:32", sunStreet],
  ["16:20", "16:32", sunStreet],
  ["17:20", "17:37", uchinodai],
  ["17:50", "18:07", uchinodai],
  ["18:20", "18:37", uchinodai],
  ["18:50", "19:05", uchinodai],
  ["19:20", "19:31", uchinodai],
  ["20:20", "20:31", uchinodai],
]);

export const ENTETSU_BUS_WEEKEND = toBusRuns([
  ["07:25", "07:33", sunStreet],
  ["09:25", "09:34", sunStreet],
  ["10:20", "10:29", sunStreet],
  ["11:20", "11:29", sunStreet],
  ["12:20", "12:29", sunStreet],
  ["13:20", "13:29", sunStreet],
  ["14:20", "14:30", sunStreet],
  ["15:20", "15:31", sunStreet],
  ["16:20", "16:32", sunStreet],
  ["17:20", "17:32", sunStreet],
  ["18:20", "18:31", uchinodai],
  ["19:20", "19:30", uchinodai],
  ["20:20", "20:30", uchinodai],
]);

// dateKey は日本時間の YYYY-MM-DD。曜日判定を端末の時間帯から独立させる。
export function getHamamatsuBusRuns(dateKey, isHoliday) {
  const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  if (Number.isNaN(weekday)) return [];

  // 2026年度は12/29〜1/1が日祝ダイヤ。
  // https://bus.entetsu.co.jp/news/tfx6t2k8h
  const isNewYearSchedule = dateKey >= "2026-12-29" && dateKey <= "2027-01-01";
  const isWeekend = weekday === 0 || weekday === 6;

  return isWeekend || isHoliday || isNewYearSchedule
    ? ENTETSU_BUS_WEEKEND
    : ENTETSU_BUS_WEEKDAY;
}
