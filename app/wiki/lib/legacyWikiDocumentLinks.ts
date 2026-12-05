// Exact pre-reorganization addresses from the verified 2026-12-04 DB backup.
// Only used when an old address has no current path/title match. Never guess by title.
const legacyDocuments = [
  {
    "id": 184,
    "path": "47",
    "title": "명령어"
  },
  {
    "id": 185,
    "path": "47",
    "title": "랭크"
  },
  {
    "id": 186,
    "path": "47",
    "title": "전투"
  },
  {
    "id": 187,
    "path": "47",
    "title": "대장간"
  },
  {
    "id": 188,
    "path": "47",
    "title": "초월"
  },
  {
    "id": 189,
    "path": "34",
    "title": "성물"
  },
  {
    "id": 193,
    "path": "34",
    "title": "렌독퀘스트"
  },
  {
    "id": 206,
    "path": "34",
    "title": "보스"
  },
  {
    "id": 207,
    "path": "34",
    "title": "도감"
  },
  {
    "id": 240,
    "path": "47",
    "title": "유저 거래"
  },
  {
    "id": 241,
    "path": "34",
    "title": "알"
  },
  {
    "id": 252,
    "path": "82",
    "title": "다리안"
  },
  {
    "id": 253,
    "path": "82",
    "title": "베른"
  },
  {
    "id": 254,
    "path": "82",
    "title": "라디시터스"
  },
  {
    "id": 255,
    "path": "82",
    "title": "언네임드"
  },
  {
    "id": 256,
    "path": "82",
    "title": "이동권"
  },
  {
    "id": 257,
    "path": "82",
    "title": "전사 전직관 : 로이로"
  },
  {
    "id": 258,
    "path": "82",
    "title": "도적 전직관 : 니사사"
  },
  {
    "id": 259,
    "path": "82",
    "title": "마법사 전직관 : 드레이즈"
  },
  {
    "id": 260,
    "path": "82",
    "title": "궁수 전직관 : 레크라"
  },
  {
    "id": 261,
    "path": "47",
    "title": "추천"
  },
  {
    "id": 265,
    "path": "34",
    "title": "PvP"
  },
  {
    "id": 266,
    "path": "47",
    "title": "전직소"
  },
  {
    "id": 267,
    "path": "47",
    "title": "광산"
  },
  {
    "id": 268,
    "path": "47",
    "title": "잠수"
  },
  {
    "id": 270,
    "path": "47",
    "title": "편의기능"
  },
  {
    "id": 286,
    "path": "34",
    "title": "도장"
  },
  {
    "id": 287,
    "path": "47",
    "title": "후원"
  },
  {
    "id": 329,
    "path": "47",
    "title": "잡화점"
  },
  {
    "id": 340,
    "path": "34",
    "title": "귀중품"
  },
  {
    "id": 342,
    "path": "34",
    "title": "미니보스"
  },
  {
    "id": 346,
    "path": "34",
    "title": "전투력 측정"
  }
] as const;

export function findLegacyWikiDocumentId(path: string, title: string): number | null {
  return legacyDocuments.find((doc) => doc.path === path && doc.title === title)?.id ?? null;
}
