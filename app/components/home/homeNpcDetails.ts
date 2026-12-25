import type { Npc } from '@/components/wiki/NpcDetailModal';

export function normalizeNpcPayload(
  payload: unknown,
): Npc {
  const raw =
    payload &&
    typeof payload === 'object'
      ? payload as Record<
          string,
          unknown
        >
      : {};

  const rewards = (
    Array.isArray(raw.rewards)
      ? raw.rewards
      : []
  )
    .map(
      (
        reward,
      ): {
        icon?: string;
        text: string;
      } | null => {
        if (
          !reward ||
          typeof reward !== 'object'
        ) {
          return null;
        }

        const record =
          reward as Record<
            string,
            unknown
          >;

        const text = String(
          record.text ?? '',
        ).trim();

        if (!text) {
          return null;
        }

        return record.icon
          ? {
              icon: String(
                record.icon,
              ),
              text,
            }
          : { text };
      },
    )
    .filter(
      (
        reward,
      ): reward is {
        icon?: string;
        text: string;
      } => reward !== null,
    );

  return {
    id: Number(raw.id ?? 0),
    village_name: raw.village_name == null ? null : String(raw.village_name),
    name: String(
      raw.name ??
        '이름 없는 NPC',
    ),
    icon: String(
      raw.icon ?? '',
    ),
    pictures:
      Array.isArray(
        raw.pictures,
      )
        ? raw.pictures.map(
            (picture) =>
              String(picture),
          )
        : [],
    location_x: Number(
      raw.location_x ?? 0,
    ),
    location_y: Number(
      raw.location_y ?? 0,
    ),
    location_z: Number(
      raw.location_z ?? 0,
    ),
    line:
      raw.line == null
        ? undefined
        : String(raw.line),
    quest:
      raw.quest == null
        ? undefined
        : String(raw.quest),
    rewards,
    requirement:
      raw.requirement == null
        ? undefined
        : String(
            raw.requirement,
          ),
    tag:
      raw.tag == null
        ? null
        : String(raw.tag),
  };
}

