const toMinute = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

const sunStreet = "サンストリート浜北行";
const uchinodai = "内野台車庫行";
const toBusRuns = (rows) => rows.map(([departure, destination]) => [
  toMinute(departure),
  destination,
]);

// 浜松駅12番のりば → 遠鉄ストアフードワン高林店（遠鉄バス61）。
// 発車時刻は遠鉄バス公式。
// https://transfer-cloud.navitime.biz/entetsu/courses/timetables?busstop=00460001&course-sequence=0007700176-1
export const ENTETSU_BUS_WEEKDAY = toBusRuns([
  ["06:33", uchinodai],
  // 開校日と閉校日で行先は変わるが、店舗までの区間は共通。
  ["07:13", "上島・内野台方面"],
  ["09:25", sunStreet],
  ["10:20", sunStreet],
  ["11:20", sunStreet],
  ["12:20", sunStreet],
  ["13:20", sunStreet],
  ["14:20", sunStreet],
  ["15:20", sunStreet],
  ["16:20", sunStreet],
  ["17:20", uchinodai],
  ["17:50", uchinodai],
  ["18:20", uchinodai],
  ["18:50", uchinodai],
  ["19:20", uchinodai],
  ["20:20", uchinodai],
]);

export const ENTETSU_BUS_WEEKEND = toBusRuns([
  ["07:25", sunStreet],
  ["09:25", sunStreet],
  ["10:20", sunStreet],
  ["11:20", sunStreet],
  ["12:20", sunStreet],
  ["13:20", sunStreet],
  ["14:20", sunStreet],
  ["15:20", sunStreet],
  ["16:20", sunStreet],
  ["17:20", sunStreet],
  ["18:20", uchinodai],
  ["19:20", uchinodai],
  ["20:20", uchinodai],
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
