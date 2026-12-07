export type VillageTheme =
  | "slime"
  | "desert"
  | "frost"
  | "under"
  | "seloterain"
  | "atlantis"
  | "cretora"
  | "hell"
  | "finalis"
  | "default";

function normalizeVillageName(
  value?: string | null,
) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(
      /[\s_\-·ㆍ.,()[\]{}]+/g,
      "",
    );
}

export function resolveVillageTheme(
  value?: string | null,
): VillageTheme {
  const village =
    normalizeVillageName(value);

  if (!village) {
    return "default";
  }

  if (
    village.includes(
      "슬라임빌리지",
    ) ||
    village === "슬라임"
  ) {
    return "slime";
  }

  if (
    village.includes(
      "데저트빌리지",
    ) ||
    village.includes("데저트") ||
    village.includes("사막")
  ) {
    return "desert";
  }

  if (
    village.includes(
      "프로스트타운",
    ) ||
    village.includes("프로스트") ||
    village.includes("설원")
  ) {
    return "frost";
  }

  if (
    village.includes(
      "언더빌리지",
    ) ||
    village.includes("언더") ||
    village.includes("지하")
  ) {
    return "under";
  }

  if (
    village.includes(
      "셀로테레인",
    ) ||
    village.includes(
      "셀로테라인",
    )
  ) {
    return "seloterain";
  }

  if (
    village.includes(
      "아틀란티스",
    )
  ) {
    return "atlantis";
  }

  if (
    village.includes(
      "크레토라",
    )
  ) {
    return "cretora";
  }

  if (
    village.includes(
      "헬스토니아",
    )
  ) {
    return "hell";
  }

  if (
    village.includes(
      "피날리스",
    ) ||
    village.includes("공허")
  ) {
    return "finalis";
  }

  return "default";
}

export function readVillageNameFromPage() {
  if (
    typeof window ===
    "undefined"
  ) {
    return "";
  }

  const search =
    new URLSearchParams(
      window.location.search,
    );

  const titleParam =
    search.get("title");

  if (titleParam) {
    return titleParam.replace(
      /_/g,
      " ",
    );
  }

  const titleElement =
    document.querySelector(
      ".wiki-content-title",
    );

  return String(
    titleElement?.textContent ??
      "",
  ).trim();
}
