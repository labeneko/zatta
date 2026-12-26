import { findTrip, formatTime, japanNow, scheduleRange, transferDefaults } from "./planner.js";

const get = (id) => document.getElementById(id);
const startDate = get("start-date");
const startTime = get("start-time");
const odakyuPreference = get("odakyu-pref");
const fields = {
  shinjuku: get("transfer-shinjuku"),
  odawara: get("transfer-odawara"),
  hamamatsu: get("transfer-hamamatsu"),
};
const etaTime = get("eta-time");
const etaDate = get("eta-date");
const etaDuration = get("eta-duration");
const summary = get("route-summary");
const steps = get("route-steps");
const warning = get("input-warning");
const buttons = [...document.querySelectorAll("[data-mode]")];
const fare = "特急料金は大人950円（チケットレス）・1,000円（通常）、小児480円・500円。乗車券は別途必要です。";
const fareUrl = "https://www.odakyu.jp/romancecar/charges/";
const romancecarStation = "小田急新宿駅1Fの2・3番ホーム。当日の発車案内で番線を確認。";

let live = true;
let mode = "auto";
let lastRendered = "";
startDate.min = scheduleRange.first;
startDate.max = scheduleRange.last;
get("schedule-range").textContent = `ページ内で計算できる期間は ${dateText(scheduleRange.first)}〜${dateText(scheduleRange.last)} です。`;

const fareLink = document.createElement("a");
fareLink.href = fareUrl;
fareLink.target = "_blank";
fareLink.rel = "noopener";
fareLink.textContent = "料金の詳細 ↗";
get("romancecar-fare").append(fare + " ", fareLink);

function dateText(date, includeYear = true) {
  const serviceDate = new Date(`${date}T00:00:00Z`);
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "UTC",
    ...(includeYear && { year: "numeric" }),
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(serviceDate);
}

function elapsed(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}時間${rest}分` : `${rest}分`;
}

function routeLegs(trip, transfer) {
  const [keioDeparture, keioArrival, keioType] = trip.keio;
  const [odakyuDeparture, odakyuArrival, odakyuName] = trip.odakyu;
  const [bulletDeparture, bulletArrival, bulletName] = trip.shinkansen;
  const [localDeparture, localArrival, busDestination] = trip.local;

  const legs = [
    {
      category: "rail",
      label: "京王線",
      name: "聖蹟桜ヶ丘駅 → 京王新宿駅",
      detail: `京王線${keioType ? " " + keioType : ""} 新宿行・聖蹟桜ヶ丘2番線。`,
      departure: keioDeparture,
      arrival: keioArrival,
    },
    {
      category: "walk",
      label: "乗換",
      name: "新宿駅で小田急線へ",
      detail: `乗り換え ${odakyuDeparture - keioArrival}分（設定 ${transfer.shinjuku}分）。京王ホーム前方のエレベーターから西口改札へ。小田急西口地下改札手前のエレベーターで1階の小田急西口地上改札へ。`,
      link: ["小田急新宿駅の構内図", "https://www.odakyu.jp/station/shinjuku/"],
    },
    {
      category: trip.romance ? "romance" : "rail",
      label: trip.romance ? "特急" : "小田急",
      name: `${trip.romance ? "ロマンスカー " : "小田急線 "}${odakyuName} → 小田原駅`,
      detail: trip.romance ? `${romancecarStation} ${fare}` : "小田急新宿駅の発車案内で番線をご確認ください。",
      link: trip.romance ? ["空席確認・特急券購入", "https://www.web-odakyu.com/e-romancecar/"] : undefined,
      departure: odakyuDeparture,
      arrival: odakyuArrival,
    },
    {
      category: "walk",
      label: "乗換",
      name: "小田原駅で東海道新幹線へ",
      detail: `乗り換え ${bulletDeparture - odakyuArrival}分（設定 ${transfer.odawara}分）。エレベーターで小田急改札へ。「西口・新幹線」の表示に沿って西口側のエレベーターで新幹線改札階へ。改札内のエレベーターで下り13番線へ。`,
      link: ["小田原駅のエレベーター案内", "https://railway.jr-central.co.jp/station-guide/shinkansen/odawara/barrier-free.html"],
    },
    {
      category: "shinkansen",
      label: "新幹線",
      name: `${bulletName} → 浜松駅`,
      detail: "小田原駅13番線から乗車。",
      departure: bulletDeparture,
      arrival: bulletArrival,
    },
  ];

  const atHamamatsu = `乗り換え ${localDeparture - bulletArrival}分（設定 ${transfer.hamamatsu}分）。浜松駅は新幹線ホームのエレベーターで北口へ。`;
  if (trip.mode === "bus") {
    legs.push({
      category: "walk",
      label: "乗換",
      name: "浜松駅北口からバスターミナルへ",
      detail: `${atHamamatsu} 北口前のバスターミナルへ進み、12番のりばから乗車。`,
      link: ["浜松駅のバスのりば", "https://transfer-cloud.navitime.biz/entetsu/courses?busstop=00460001"],
    }, {
      category: "bus",
      label: "バス",
      name: "遠鉄バス61系統 → フードワン高林店",
      detail: `${busDestination}。「遠鉄ストアフードワン高林店」下車、徒歩0分。到着時刻は目安です。`,
      departure: localDeparture,
      arrival: localArrival,
    });
  } else {
    legs.push({
      category: "walk",
      label: "乗換",
      name: "浜松駅北口から新浜松駅へ",
      detail: `${atHamamatsu} 北口を出て左手に徒歩約5分。新浜松駅では地上から2階を経由し、エレベーターを乗り継いでホームへ。`,
      link: ["新浜松駅の案内", "https://train.entetsu.co.jp/station/shinhamamatsu"],
    }, {
      category: "rail",
      label: "遠鉄",
      name: "遠州鉄道 西鹿島行 → 助信駅",
      detail: "助信駅では2階を経由し、エレベーターを乗り継いで地上へ。",
      departure: localDeparture,
      arrival: localArrival,
    }, {
      category: "walk",
      label: "徒歩",
      name: "助信駅 → フードワン高林店",
      detail: "駅出口から徒歩約8分。エレベーター移動も含めて約10分で計算しています。",
      link: ["助信駅からお店までの地図", "https://www.google.com/maps/dir/?api=1&origin=%E5%8A%A9%E4%BF%A1%E9%A7%85&destination=%E9%9D%99%E5%B2%A1%E7%9C%8C%E6%B5%9C%E6%9D%BE%E5%B8%82%E4%B8%AD%E5%A4%AE%E5%8C%BA%E9%AB%98%E6%9E%971-5-20&travelmode=walking"],
      departure: localArrival,
      arrival: trip.arrival,
    });
  }

  return legs;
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

  if (leg.link) {
    const [text, url] = leg.link;
    const link = document.createElement("a");
    link.textContent = text + " ↗";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    body.append(link);
  }

  item.append(times, tag, body);
  return item;
}

function displayNoRoute(message) {
  etaTime.textContent = "--:--";
  etaDate.textContent = "";
  etaDuration.textContent = "到着予定を表示できません";
  summary.textContent = message;
  steps.replaceChildren();
}

function update(force = false) {
  const now = japanNow();
  get("clock-status").textContent = live ? "現在時刻に連動 · 日本時間（JST）" : "指定した出発日時 · 日本時間（JST）";
  if (live) {
    startDate.value = now.date;
    startTime.value = now.time;
  }

  const transfer = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.valueAsNumber]));
  const cacheKey = JSON.stringify([startDate.value, startTime.value, transfer, live, mode, odakyuPreference.value]);
  if (!force && cacheKey === lastRendered) return;
  lastRendered = cacheKey;
  warning.hidden = true;

  if (!startDate.validity.valid || !startTime.validity.valid) {
    displayNoRoute(`日付は ${dateText(scheduleRange.first)}〜${dateText(scheduleRange.last)} の範囲で指定してください。`);
    return;
  }

  if (Object.values(fields).some((input) => !input.validity.valid)) {
    displayNoRoute("各乗り換え時間を5〜90分の整数で入力してください。");
    return;
  }

  const tight = Object.keys(transferDefaults).some((key) => transfer[key] < transferDefaults[key]);
  if (tight) {
    warning.textContent = "短めの乗り換え時間が設定されています。ベビーカーでの移動やエレベーター待ちには余裕を見てください。";
    warning.hidden = false;
  }

  const [hour, minutes] = startTime.value.split(":").map(Number);
  const chosenMinute = hour * 60 + minutes;
  const earliestMinute = chosenMinute + (live && now.remainingFraction > 0 ? 1 : 0);
  const trip = findTrip({
    date: startDate.value,
    minute: earliestMinute,
    transfer,
    mode,
    odakyuPreference: odakyuPreference.value,
  });

  if (!trip) {
    displayNoRoute("収録した時刻表の範囲で、出発日または翌日に条件を満たす便が見つかりませんでした。");
    return;
  }

  etaTime.textContent = formatTime(trip.arrival);
  etaDate.textContent = dateText(trip.date, false);
  etaDuration.textContent = `出発設定から 約${elapsed(trip.arrival + trip.days * 1440 - chosenMinute)}`;
  const notes = [
    trip.days ? "当日の接続が間に合わないため翌日の便を表示。" : "",
    `聖蹟桜ヶ丘 ${formatTime(trip.keio[0])} 発・浜松から${trip.mode === "bus" ? "バス" : "遠鉄電車＋徒歩"}。`,
    trip.arrival < 570 || trip.arrival >= 1260 ? "通常営業時間外の到着予定です。" : "",
  ];

  summary.textContent = notes.filter(Boolean).join(" ");
  steps.replaceChildren(...routeLegs(trip, transfer).map(makeStep));
}

for (const input of [startDate, startTime]) {
  input.addEventListener("input", () => {
    live = false;
    update();
  });
}

for (const field of Object.values(fields)) {
  field.addEventListener("input", () => update());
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
