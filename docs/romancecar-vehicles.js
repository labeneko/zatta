const diagramSources = {
  weekday: "https://www.odakyu.jp/romancecar/timetable/weekday/down/",
  weekend: "https://www.odakyu.jp/romancecar/timetable/holiday/down/",
};

const gseSource = "https://www.odakyu.jp/romancecar/news/makhce0000003vqg-att/makhce0000003vqn.pdf";

const vehicleLabels = {
  GSE: "GSE（70000形）",
  MSE: "MSE（60000形）",
  EXE: "EXE／EXEα（30000形）",
};

// 小田急公式の定期ダイヤの車型。第2要素は日別GSE運行予定表の列車番号と新宿発時刻。
const regularVehicles = {
  weekday: {
    "さがみ91号": ["varies", "0791-420"],
    "はこね41号": ["EXE"],
    "はこね21号": ["varies"],
    "はこね1号": ["EXE"],
    "はこね71号": ["MSE"],
    "さがみ51号": ["varies"],
    "はこね3号": ["varies", "0003-600"],
    "はこね5号": ["EXE"],
    "はこね23号": ["EXE"],
    "はこね7号": ["varies"],
    "はこね25号": ["EXE"],
    "はこね9号": ["MSE"],
    "はこね27号": ["varies", "0727-800"],
    "はこね11号": ["varies"],
    "さがみ53号": ["EXE"],
    "はこね13号": ["EXE"],
    "さがみ55号": ["varies"],
    "はこね29号": ["varies", "0729-960"],
    "ホームウェイ1号": ["varies", "0601-1020"],
    "ホームウェイ3号": ["varies"],
    "ホームウェイ5号": ["EXE"],
    "ホームウェイ9号": ["EXE"],
    "ホームウェイ13号": ["EXE"],
    "ホームウェイ19号": ["EXE"],
  },
  weekend: {
    "はこね1号": ["EXE"],
    "はこね31号": ["EXE"],
    "はこね3号": ["varies", "0003-480"],
    "はこね33号": ["EXE"],
    "スーパーはこね5号": ["EXE"],
    "はこね7号": ["EXE"],
    "さがみ11号": ["MSE"],
    "スーパーはこね9号": ["GSE", "0709-600"],
    "はこね35号": ["EXE"],
    "はこね11号": ["varies"],
    "はこね13号": ["EXE"],
    "はこね15号": ["varies", "0315-680"],
    "はこね17号": ["EXE"],
    "はこね37号": ["EXE"],
    "はこね61号": ["MSE"],
    "はこね19号": ["EXE"],
    "はこね21号": ["GSE", "0321-800"],
    "はこね23号": ["EXE"],
    "はこね39号": ["EXE"],
    "はこね25号": ["varies", "0025-900"],
    "はこね41号": ["EXE"],
    "はこね27号": ["EXE"],
    "さがみ51号": ["MSE"],
    "はこね29号": ["EXE"],
    "さがみ53号": ["EXE"],
    "ホームウェイ1号": ["GSE", "0601-1020"],
    "ホームウェイ3号": ["EXE"],
    "ホームウェイ5号": ["varies"],
    "ホームウェイ7号": ["EXE"],
    "ホームウェイ9号": ["EXE"],
    "ホームウェイ11号": ["MSE", "0611-1180"],
    "ホームウェイ13号": ["EXE"],
    "ホームウェイ17号": ["EXE"],
  },
};

// 日付の数字は、各月の小田急公式GSE運行予定表で印のある日。
const gseOperatingDays = {
  "2026-12": {
    "0791-420": [1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 18, 21, 22, 23, 24, 28, 29],
    "0003-480": [27, 30, 31],
    "0003-600": [1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 18, 21, 22, 23, 24, 28, 29],
    "0709-600": [5, 6, 12, 13, 19, 20, 26, 27, 30, 31],
    "0315-680": [27, 30, 31],
    "0727-800": [1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 18, 21, 22, 23, 24, 28, 29],
    "0321-800": [5, 6, 12, 13, 19, 20, 26, 27, 30, 31],
    "0025-900": [27, 30, 31],
    "0729-960": [4, 11, 17, 25, 28],
    "0601-1020": [1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 30, 31],
    "0611-1180": [4, 11, 17, 25, 28],
  },
  "2027-01": {
    "0791-420": [4, 5, 6, 7, 8, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28, 29],
    "0003-480": [1, 2, 3, 9, 10, 11, 16, 17, 23, 24, 30, 31],
    "0003-600": [4, 5, 6, 7, 8, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28, 29],
    "0709-600": [1, 2, 3, 9, 10, 11, 16, 17, 23, 24, 30, 31],
    "0315-680": [1, 2, 3, 9, 10, 11, 16, 17, 23, 24, 30, 31],
    "0727-800": [4, 5, 6, 7, 8, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28, 29],
    "0321-800": [1, 2, 3, 9, 10, 11, 16, 17, 23, 24, 30, 31],
    "0025-900": [1, 2, 3, 9, 10, 11, 16, 17, 23, 24, 30, 31],
    "0729-960": [4, 5, 6, 7, 8, 13, 14, 15, 18, 19, 20, 21, 22, 25, 27, 29],
    "0601-1020": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
    "0611-1180": [4, 5, 6, 7, 8, 13, 14, 15, 18, 19, 20, 21, 22, 25, 27, 29],
  },
};

export function romancecarVehicle(trainName, dayType, serviceDate) {
  if (typeof serviceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)
    || serviceDate < "2026-03-14" || serviceDate > "2027-03-12") return null;

  const schedule = regularVehicles[dayType];
  if (!schedule || !Object.hasOwn(schedule, trainName)) return null;

  const [type, trainKey] = schedule[trainName];
  const month = serviceDate.slice(0, 7);
  const dateSpecificSchedule = gseOperatingDays[month]?.[trainKey];
  const monthlySource = `${gseSource}#page=${month === "2026-12" ? 1 : 2}`;
  if (dateSpecificSchedule?.includes(Number(serviceDate.slice(8)))) {
    return { label: vehicleLabels.GSE, status: "scheduled", sourceUrl: monthlySource };
  }
  if (type === "varies" || (type === "GSE" && dateSpecificSchedule)) {
    return {
      label: "車型は当日の案内で確認",
      status: "varies",
      sourceUrl: type === "GSE" ? monthlySource : diagramSources[dayType],
    };
  }
  return { label: vehicleLabels[type], status: "scheduled", sourceUrl: diagramSources[dayType] };
}
