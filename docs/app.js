import { findTrips, formatTime, japanNow, routeNames, scheduleRange, transferDefaults, relaxedTransfers } from "./planner.js";
import { romancecarVehicle } from "./romancecar-vehicles.js";

const get = (id) => document.getElementById(id);
const startDate = get("start-date");
const startTime = get("start-time");
const odakyuPreference = get("odakyu-pref");
const transferFields = Object.keys(transferDefaults).map((key) => [key, get(`transfer-${key}`)]);
const transferPresets = { short: transferDefaults, relaxed: relaxedTransfers };
const presetButtons = document.querySelectorAll("[data-transfer-preset]");
const hamamatsuEta = get("hamamatsu-eta");
const etaDate = get("eta-date");
const etaDuration = get("eta-duration");
const summary = get("route-summary");
const steps = get("route-steps");
const warning = get("input-warning");
const buttons = [...document.querySelectorAll(".route-options button")];

const reservationUrl = "https://www.web-odakyu.com/e-romancecar/";
const fareUrl = "https://www.odakyu.jp/romancecar/charges/";
const romancecarTimetable = "https://www.odakyu.jp/romancecar/timetable/";
const nagayamaStation = "https://www.odakyu.jp/station/odakyu_nagayama/";
const shinyuriMap = "https://www.odakyu.jp/station/shin_yurigaoka/homeview/";
const boardingInfo = {
  shinjuku: {
    station: "小田急新宿駅",
    platform: "小田急新宿駅1階の2・3番ホーム",
    adult: [950, 1000],
    child: [480, 500],
  },
  shinyuri: {
    station: "新百合ヶ丘駅",
    platform: "新百合ヶ丘駅の小田原方面1・2番ホーム",
    adult: [700, 750],
    child: [350, 380],
  },
};

let live = true;
let mode = "auto";
let lastRendered = "";

get("schedule-range").textContent = `ページ内で計算できる期間は ${dateText(scheduleRange.first)}〜${dateText(scheduleRange.last)} です。`;

function dateText(date, includeYear = true) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    ...(includeYear && { year: "numeric" }),
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

function elapsed(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}時間${rest}分` : `${rest}分`;
}

function expressFares(prices) {
  return prices.map((price) => `${price.toLocaleString("ja-JP")}円`).join("／");
}

function fareText(info) {
  return `特急料金は大人${expressFares(info.adult)}、小児${expressFares(info.child)}（チケットレス／通常）。乗車券は別途必要です。`;
}

function ride(run, category, label, name, detail, link) {
  return { category, label, name, detail, link, departure: run[0], arrival: run[1] };
}

function connection(previous, next, minimumTransfer, name, detail, link) {
  const waiting = next[0] - previous[1];
  return {
    category: "walk",
    label: "乗換",
    name,
    detail: `乗り換え ${waiting}分（設定 ${minimumTransfer}分）。${detail}`,
    link,
  };
}

function shinjukuLegs(trip, transfer) {
  const [keioRun] = trip.feeder;
  return [
    ride(keioRun, "rail", "京王線", "聖蹟桜ヶ丘駅 → 京王新宿駅", `京王線 ${keioRun[2]} 新宿行・聖蹟桜ヶ丘2番線。`),
    connection(
      keioRun, trip.odakyu, transfer.shinjuku, "新宿駅で小田急線へ",
      "京王ホーム前方のエレベーターから西口改札へ。小田急西口地下改札手前のエレベーターで1階の小田急西口地上改札へ。",
      ["小田急新宿駅の構内図", "https://www.odakyu.jp/station/shinjuku/"],
    ),
  ];
}

function nagayamaLegs(trip, transfer) {
  const feeder = trip.feeder;
  const trainToShinyuri = feeder.at(-1);
  const toNagayama = feeder.at(-2);
  const bus = trip.route === "nagayama-bus";
  const legs = [];
  if (bus) {
    const platform = toNagayama[3] ? `聖蹟桜ヶ丘駅の${toNagayama[3]}から乗車。` : "";
    legs.push(ride(
      toNagayama, "bus", "バス", "聖蹟桜ヶ丘駅 → 永山駅",
      `${toNagayama[2]}系統。${platform}永山駅で下車。`,
      ["聖蹟桜ヶ丘駅のバスのりば", "https://transfer.navitime.biz/bus-navi/pc/transfer/DepArrTimeList?gnode=00020143&snode=00020654"],
    ));
  } else {
    const [toChofu] = feeder;
    legs.push(
      ride(toChofu, "rail", "京王線", "聖蹟桜ヶ丘駅 → 調布駅", `京王線 ${toChofu[2]}・聖蹟桜ヶ丘2番線。`),
      connection(
        toChofu, toNagayama, transfer.chofu, "調布駅で京王相模原線へ",
        "地下3階の到着ホームからエレベーターで地下2階へ。京王多摩センター・橋本方面の発車案内を確認。",
        ["調布駅の構内図", "https://www.keio.co.jp/train/station/station_map/pdf/ko18_chofu.pdf"],
      ),
      ride(toNagayama, "rail", "京王線", "調布駅 → 京王永山駅", `京王相模原線 ${toNagayama[2]}。`),
    );
  }
  legs.push(
    connection(
      toNagayama, trainToShinyuri, transfer.nagayama, "永山駅で小田急多摩線へ",
      bus
        ? "バス停から小田急永山駅の改札へ向かい、改札内のエレベーターで新百合ヶ丘方面ホームへ。"
        : "京王永山のホームからエレベーターで2階の改札へ。隣の小田急永山駅の改札を入り、エレベーターで新百合ヶ丘方面ホームへ。",
      ["小田急永山駅の構内図", nagayamaStation],
    ),
    ride(
      trainToShinyuri, "rail", "小田急", "小田急永山駅 → 新百合ヶ丘駅",
      `小田急多摩線 ${trainToShinyuri[2]}・新百合ヶ丘方面2番ホーム。`,
    ),
    connection(
      trainToShinyuri, trip.odakyu, transfer.shinyuri, "新百合ヶ丘駅で小田急小田原線へ",
      "エレベーターで改札階を経由し、エレベーターで小田原方面の1・2番ホームへ。",
      ["新百合ヶ丘駅の構内図", shinyuriMap],
    ),
  );
  return legs;
}

function odakyuLeg(trip, boarding) {
  const name = trip.odakyu[2];
  if (!trip.romance) {
    return ride(trip.odakyu, "rail", "小田急", `小田急線 ${name} → 小田原駅`,
      `${boarding.station}の発車案内で番線をご確認ください。`);
  }

  const number = name.match(/\d+号$/u)?.[0];
  const service = number ? name.slice(0, -number.length) : name;
  const vehicle = romancecarVehicle(name, trip.dayType, trip.date);
  const leg = ride(
    trip.odakyu, "romance", "特急", "ロマンスカー → 小田原駅",
    `${boarding.platform}から乗車。当日の発車案内で番線と車型をご確認ください。`,
    ["空席確認・特急券購入", reservationUrl],
  );
  return {
    ...leg,
    facts: [
      { title: "種別", value: service },
      ...(number ? [{ title: "号数", value: number }] : []),
      {
        title: vehicle?.status === "scheduled" ? "車型（予定）" : "車型",
        value: vehicle?.label ?? "公式時刻表で確認",
        url: vehicle?.sourceUrl ?? romancecarTimetable,
      },
      { title: "大人の特急料金", value: expressFares(boarding.adult), fare: true },
      { title: "小児の特急料金", value: expressFares(boarding.child), fare: true },
    ],
  };
}

function routeLegs(trip, transfer) {
  const viaShinjuku = trip.route === "shinjuku";
  const boarding = viaShinjuku ? boardingInfo.shinjuku : boardingInfo.shinyuri;
  const feeder = viaShinjuku ? shinjukuLegs(trip, transfer) : nagayamaLegs(trip, transfer);
  const legs = [
    ...feeder,
    odakyuLeg(trip, boarding),
    connection(
      trip.odakyu, trip.shinkansen, transfer.odawara, "小田原駅で東海道新幹線へ",
      "エレベーターで小田急改札へ。「西口・新幹線」の表示に沿って西口側のエレベーターで新幹線改札階へ。改札内のエレベーターで下り13番線へ。",
      ["小田原駅のエレベーター案内", "https://railway.jr-central.co.jp/station-guide/shinkansen/odawara/barrier-free.html"],
    ),
    ride(trip.shinkansen, "shinkansen", "新幹線", `${trip.shinkansen[2]} → 浜松駅`, "小田原駅13番線から乗車。"),
  ];
  const busDirections = "新幹線ホームのエレベーターから北口へ。北口前のバスターミナル12番のりばから乗車。";
  const busStopLink = ["浜松駅のバスのりば", "https://transfer-cloud.navitime.biz/entetsu/courses?busstop=00460001"];
  if (trip.local) {
    legs.push(connection(
      trip.shinkansen, trip.local, transfer.hamamatsu,
      "浜松駅北口からバスターミナルへ", busDirections, busStopLink,
    ));
  }
  legs.push({
    category: "bus",
    label: "バス",
    name: "遠鉄バス61系統 → フードワン高林店",
    departure: trip.local?.[0],
    detail: trip.local
      ? `${trip.local[1]}。「遠鉄ストアフードワン高林店」下車、店舗は停留所のすぐ前。`
      : `浜松駅で乗り換えに${transfer.hamamatsu}分かけると、今日乗れる便はありません。${busDirections}`,
    link: trip.local ? undefined : busStopLink,
  });
  return legs;
}

function externalLink(text, url) {
  const link = document.createElement("a");
  link.textContent = text + " ↗";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function addRomancecarFacts(body, facts) {
  const list = document.createElement("dl");
  list.className = "train-facts";
  for (const fact of facts) {
    const item = document.createElement("div");
    item.className = fact.fare ? "train-fact train-fare" : "train-fact";
    const title = document.createElement("dt");
    title.textContent = fact.title;
    const value = document.createElement("dd");
    if (fact.url) value.append(externalLink(fact.value, fact.url));
    else value.textContent = fact.value;
    item.append(title, value);
    list.append(item);
  }
  const note = document.createElement("p");
  note.textContent = "特急料金はチケットレス／通常の順です。乗車券は別途必要です。";
  body.append(list, note);
}

function makeStep(leg) {
  const item = document.createElement("li");
  item.className = "step";
  const times = document.createElement("div");
  times.className = "step-time";

  for (const [minute, caption] of [[leg.departure, "発"], [leg.arrival, "着"]]) {
    if (minute === undefined) continue;
    const time = document.createElement("div");
    const value = document.createElement("time");
    value.textContent = formatTime(minute);
    value.dateTime = formatTime(minute);
    const label = document.createElement("small");
    label.textContent = caption;
    time.append(value, label);
    times.append(time);
  }

  const tag = document.createElement("span");
  tag.className = "step-mode";
  tag.dataset.mode = leg.category;
  tag.textContent = leg.label;
  const body = document.createElement("div");
  const heading = document.createElement("h3");
  heading.textContent = leg.name;
  const detail = document.createElement("p");
  detail.textContent = leg.detail;
  body.append(heading, detail);

  if (leg.facts) addRomancecarFacts(body, leg.facts);
  if (leg.link) body.append(externalLink(...leg.link));

  item.append(times, tag, body);
  return item;
}

function updateReservation(trip) {
  const info = trip?.route === "shinjuku" ? boardingInfo.shinjuku : boardingInfo.shinyuri;
  get("romancecar-boarding").textContent = `${trip ? routeNames[trip.route] + "の場合、" : "永山経由の場合、"}${info.platform}から乗車します。発車案内で番線をご確認ください。`;
  get("romancecar-fare").replaceChildren(fareText(info) + " ", externalLink("料金表", fareUrl));
}

function displayNoRoute(message) {
  hamamatsuEta.textContent = "--:--";
  etaDate.textContent = "";
  etaDuration.textContent = "到着予定を表示できません";
  summary.textContent = message;
  steps.replaceChildren();
  updateReservation(null);
}

function showRouteEstimates(plans = {}) {
  for (const button of buttons) {
    const plan = plans[button.dataset.mode];
    button.querySelector("strong").textContent = plan ? formatTime(plan.shinkansen[1]) : "—";
  }
}

function update(force = false) {
  const now = japanNow();
  get("clock-status").textContent = live ? "現在時刻に連動 · 日本時間（JST）" : "指定した出発時刻 · 日本時間（JST）";
  if (live && startTime.value !== now.time) startTime.value = now.time;

  const transfer = Object.fromEntries(transferFields.map(([key, input]) => [key, input.valueAsNumber]));
  const cacheKey = JSON.stringify([now.date, startTime.value, transfer, live, mode, odakyuPreference.value]);
  if (!force && cacheKey === lastRendered) return;
  lastRendered = cacheKey;
  for (const button of presetButtons) {
    const preset = transferPresets[button.dataset.transferPreset];
    button.setAttribute("aria-pressed", String(transferFields.every(([key]) => transfer[key] === preset[key])));
  }
  warning.hidden = true;
  startDate.dateTime = now.date;
  startDate.textContent = dateText(now.date, false);
  get("odakyu-note").hidden = odakyuPreference.value !== "prefer-romance";

  if (now.date < scheduleRange.first || now.date > scheduleRange.last) {
    showRouteEstimates();
    displayNoRoute(`今日の時刻表は収録期間外です。収録期間は ${dateText(scheduleRange.first)}〜${dateText(scheduleRange.last)} です。`);
    return;
  }

  if (!startTime.validity.valid) {
    showRouteEstimates();
    displayNoRoute("出発時刻を入力してください。");
    return;
  }

  if (transferFields.some(([, input]) => !input.validity.valid)) {
    showRouteEstimates();
    displayNoRoute("各乗り換え時間を5〜90分の整数で入力してください。");
    return;
  }

  const chosenMinute = startTime.valueAsNumber / 60_000;
  const plans = findTrips({
    date: now.date,
    minute: chosenMinute + (live ? 1 : 0),
    transfer,
    odakyuPreference: odakyuPreference.value,
  });
  showRouteEstimates(plans);
  const trip = plans[mode];
  if (!trip) {
    displayNoRoute("今日の指定時刻以降に、条件を満たす便が見つかりませんでした。");
    return;
  }

  const usedKeys = trip.route === "shinjuku" ? ["shinjuku"] : ["nagayama", "shinyuri"];
  if (trip.route === "nagayama-rail") usedKeys.push("chofu");
  usedKeys.push("odawara", "hamamatsu");
  if (usedKeys.some((key) => transfer[key] < transferDefaults[key])) {
    warning.textContent = "短めの乗り換え時間が設定されています。ベビーカーでの移動やエレベーター待ちには余裕を見てください。";
    warning.hidden = false;
  }

  hamamatsuEta.textContent = formatTime(trip.shinkansen[1]);
  etaDate.textContent = dateText(trip.date, false);
  etaDuration.textContent = `出発設定から 約${elapsed(trip.shinkansen[1] - chosenMinute)}`;
  const fallback = odakyuPreference.value === "prefer-romance" && !trip.romance
    ? ` この経由地では${trip.odakyu[2]}で接続します。`
    : "";
  summary.textContent = `${routeNames[trip.route]}。聖蹟桜ヶ丘 ${formatTime(trip.feeder[0][0])} 発。${fallback}`;
  steps.replaceChildren(...routeLegs(trip, transfer).map(makeStep));
  updateReservation(trip);
}

function shiftTime(minutes) {
  if (!startTime.validity.valid) return;
  const start = startTime.valueAsNumber / 60_000;
  const shifted = Math.max(0, Math.min(23 * 60 + 59, start + minutes));
  live = false;
  startTime.value = formatTime(shifted);
  update();
}

startTime.addEventListener("input", () => {
  live = false;
  update();
});

function applyTransferPreset(preset) {
  for (const [key, field] of transferFields) field.value = preset[key];
  update();
}

for (const button of presetButtons) {
  button.addEventListener("click", () => applyTransferPreset(transferPresets[button.dataset.transferPreset]));
}
for (const [, field] of transferFields) field.addEventListener("input", () => update());
for (const button of document.querySelectorAll("[data-shift]")) {
  button.addEventListener("click", () => shiftTime(Number(button.dataset.shift)));
}

odakyuPreference.addEventListener("change", () => update());
get("trip-settings").addEventListener("submit", (event) => event.preventDefault());
get("now-button").addEventListener("click", () => {
  live = true;
  update(true);
});

for (const button of buttons) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
    update();
  });
}

applyTransferPreset(transferDefaults);
setInterval(update, 5_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) update();
});
