import { findTrips, formatTime, japanNow, routeNames, scheduleRange, transferDefaults } from "./planner.js?v=2";

const get = (id) => document.getElementById(id);
const startDate = get("start-date");
const startTime = get("start-time");
const odakyuPreference = get("odakyu-pref");
const transferFields = Object.keys(transferDefaults).map((key) => [key, get(`transfer-${key}`)]);
const etaTime = get("eta-time");
const hamamatsuEta = get("hamamatsu-eta");
const etaDate = get("eta-date");
const etaDuration = get("eta-duration");
const summary = get("route-summary");
const steps = get("route-steps");
const warning = get("input-warning");
const buttons = [...document.querySelectorAll(".route-options button")];

const reservationUrl = "https://www.web-odakyu.com/e-romancecar/";
const fareUrl = "https://www.odakyu.jp/romancecar/charges/";
const nagayamaStation = "https://www.odakyu.jp/station/odakyu_nagayama/";
const shinyuriMap = "https://www.odakyu.jp/station/shin_yurigaoka/homeview/";
const boardingInfo = {
  shinjuku: {
    station: "小田急新宿駅",
    platform: "小田急新宿駅1階の2・3番ホーム",
    fare: "大人950円／1,000円、小児480円／500円",
  },
  shinyuri: {
    station: "新百合ヶ丘駅",
    platform: "新百合ヶ丘駅の小田原方面1・2番ホーム",
    fare: "大人700円／750円、小児350円／380円",
  },
};

let live = true;
let mode = "auto";
let lastRendered = "";

startDate.min = scheduleRange.first;
startDate.max = scheduleRange.last;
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

function fareText(info) {
  return `特急料金は${info.fare}（チケットレス／通常）。乗車券は別途必要です。`;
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

function routeLegs(trip, transfer) {
  const viaShinjuku = trip.route === "shinjuku";
  const boarding = viaShinjuku ? boardingInfo.shinjuku : boardingInfo.shinyuri;
  const feeder = viaShinjuku ? shinjukuLegs(trip, transfer) : nagayamaLegs(trip, transfer);
  const odakyuName = trip.odakyu[2];
  return [
    ...feeder,
    ride(
      trip.odakyu, trip.romance ? "romance" : "rail", trip.romance ? "特急" : "小田急",
      `${trip.romance ? "ロマンスカー " : "小田急線 "}${odakyuName} → 小田原駅`,
      trip.romance
        ? `${boarding.platform}から乗車。当日の発車案内で番線を確認。${fareText(boarding)}`
        : `${boarding.station}の発車案内で番線をご確認ください。`,
      trip.romance ? ["空席確認・特急券購入", reservationUrl] : undefined,
    ),
    connection(
      trip.odakyu, trip.shinkansen, transfer.odawara, "小田原駅で東海道新幹線へ",
      "エレベーターで小田急改札へ。「西口・新幹線」の表示に沿って西口側のエレベーターで新幹線改札階へ。改札内のエレベーターで下り13番線へ。",
      ["小田原駅のエレベーター案内", "https://railway.jr-central.co.jp/station-guide/shinkansen/odawara/barrier-free.html"],
    ),
    ride(trip.shinkansen, "shinkansen", "新幹線", `${trip.shinkansen[2]} → 浜松駅`, "小田原駅13番線から乗車。"),
    connection(
      trip.shinkansen, trip.local, transfer.hamamatsu, "浜松駅北口からバスターミナルへ",
      "新幹線ホームのエレベーターから北口へ。北口前のバスターミナル12番のりばから乗車。",
      ["浜松駅のバスのりば", "https://transfer-cloud.navitime.biz/entetsu/courses?busstop=00460001"],
    ),
    ride(
      trip.local, "bus", "バス", "遠鉄バス61系統 → フードワン高林店",
      `${trip.local[2]}。「遠鉄ストアフードワン高林店」下車、店舗は停留所のすぐ前。`,
    ),
  ];
}

function externalLink(text, url) {
  const link = document.createElement("a");
  link.textContent = text + " ↗";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function makeStep(leg) {
  const item = document.createElement("li");
  item.className = "step";
  const times = document.createElement("div");
  times.className = "step-time";

  if (leg.departure !== undefined) {
    for (const [minute, caption] of [[leg.departure, "発"], [leg.arrival, "着"]]) {
      const time = document.createElement("div");
      const value = document.createElement("time");
      value.textContent = formatTime(minute);
      value.dateTime = formatTime(minute);
      const label = document.createElement("small");
      label.textContent = caption;
      time.append(value, label);
      times.append(time);
    }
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
  etaTime.textContent = "--:--";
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
    button.querySelector("strong").textContent = plan
      ? `${plan.days ? "翌日 " : ""}${formatTime(plan.arrival)}`
      : "—";
  }
}

function update(force = false) {
  const now = japanNow();
  get("clock-status").textContent = live ? "現在時刻に連動 · 日本時間（JST）" : "指定した出発日時 · 日本時間（JST）";
  if (live) {
    startDate.value = now.date;
    startTime.value = now.time;
  }

  const transfer = Object.fromEntries(transferFields.map(([key, input]) => [key, input.valueAsNumber]));
  const cacheKey = JSON.stringify([startDate.value, startTime.value, transfer, live, mode, odakyuPreference.value]);
  if (!force && cacheKey === lastRendered) return;
  lastRendered = cacheKey;
  warning.hidden = true;

  if (!startDate.validity.valid || !startTime.validity.valid) {
    showRouteEstimates();
    displayNoRoute(`日付は ${dateText(scheduleRange.first)}〜${dateText(scheduleRange.last)} の範囲で指定してください。`);
    return;
  }

  if (transferFields.some(([, input]) => !input.validity.valid)) {
    showRouteEstimates();
    displayNoRoute("各乗り換え時間を5〜90分の整数で入力してください。");
    return;
  }

  const [hour, minutes] = startTime.value.split(":").map(Number);
  const chosenMinute = hour * 60 + minutes;
  const plans = findTrips({
    date: startDate.value,
    minute: chosenMinute + (live ? 1 : 0),
    transfer,
    odakyuPreference: odakyuPreference.value,
  });
  showRouteEstimates(plans);
  const trip = plans[mode];
  if (!trip) {
    displayNoRoute("収録した時刻表の範囲で、出発日または翌日に条件を満たす便が見つかりませんでした。");
    return;
  }

  const usedKeys = trip.route === "shinjuku" ? ["shinjuku"] : ["nagayama", "shinyuri"];
  if (trip.route === "nagayama-rail") usedKeys.push("chofu");
  usedKeys.push("odawara", "hamamatsu");
  if (usedKeys.some((key) => transfer[key] < transferDefaults[key])) {
    warning.textContent = "短めの乗り換え時間が設定されています。ベビーカーでの移動やエレベーター待ちには余裕を見てください。";
    warning.hidden = false;
  }

  etaTime.textContent = formatTime(trip.arrival);
  hamamatsuEta.textContent = formatTime(trip.shinkansen[1]);
  etaDate.textContent = dateText(trip.date, false);
  etaDuration.textContent = `${trip.days ? "翌日 · " : ""}出発設定から 約${elapsed(trip.shinkansen[1] + trip.days * 1440 - chosenMinute)}`;
  const notes = [
    trip.days ? "翌日の便を表示。" : "",
    `${routeNames[trip.route]}。聖蹟桜ヶ丘 ${formatTime(trip.feeder[0][0])} 発。`,
    trip.arrival < 570 || trip.arrival >= 1260 ? "通常営業時間外の到着予定です。" : "",
  ];
  summary.textContent = notes.filter(Boolean).join(" ");
  steps.replaceChildren(...routeLegs(trip, transfer).map(makeStep));
  updateReservation(trip);
}

function shiftTime(minutes) {
  const start = Date.parse(`${startDate.value}T${startTime.value}:00Z`);
  if (!Number.isFinite(start)) return;
  const shifted = new Date(start + minutes * 60_000).toISOString();
  live = false;
  startDate.value = shifted.slice(0, 10);
  startTime.value = shifted.slice(11, 16);
  update();
}

for (const input of [startDate, startTime]) {
  input.addEventListener("input", () => {
    live = false;
    update();
  });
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

update();
setInterval(update, 5_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) update();
});
