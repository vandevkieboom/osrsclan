// Every boss on the Clan Records tab. RuneProfile gets the times from the
// RuneLite plugin; `page` and `label` are what it calls them.

export interface TimedBoss {
  group: "Raids" | "Challenges" | "Bosses";
  /** Wise Old Man's name for it: gives the icon and, by default, the name. */
  metric: string;
  page: string;
  label: string;
  name?: string;
  isAwakened?: boolean;
}

// Left out: Brutus, who dies so fast that the times say nothing.
export const TIMED_BOSSES: TimedBoss[] = [
  {
    group: "Raids",
    metric: "chambers_of_xeric",
    page: "Chambers of Xeric",
    label: "Normal",
  },
  {
    group: "Raids",
    metric: "theatre_of_blood",
    page: "Theatre of Blood",
    label: "Normal",
  },
  {
    group: "Raids",
    metric: "tombs_of_amascut",
    page: "Tombs of Amascut",
    label: "Normal",
  },
  {
    group: "Raids",
    metric: "chambers_of_xeric_challenge_mode",
    page: "Chambers of Xeric",
    label: "Challenge",
  },
  {
    group: "Raids",
    metric: "theatre_of_blood_hard_mode",
    page: "Theatre of Blood",
    label: "Hard",
  },
  {
    group: "Raids",
    metric: "tombs_of_amascut_expert",
    page: "Tombs of Amascut",
    label: "Expert",
  },
  {
    group: "Raids",
    metric: "the_fractured_archive",
    page: "The Fractured Archive",
    label: "Personal Best",
  },
  {
    group: "Challenges",
    metric: "tztok_jad",
    page: "The Fight Caves",
    label: "Personal Best",
    name: "Fight Caves",
  },
  {
    group: "Challenges",
    metric: "sol_heredit",
    page: "Fortis Colosseum",
    label: "Personal Best",
    name: "Fortis Colosseum",
  },
  {
    group: "Challenges",
    metric: "tzkal_zuk",
    page: "The Inferno",
    label: "Personal Best",
    name: "The Inferno",
  },
  {
    group: "Bosses",
    metric: "alchemical_hydra",
    page: "Alchemical Hydra",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "amoxliatl",
    page: "Amoxliatl",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "araxxor",
    page: "Araxxor",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_corrupted_gauntlet",
    page: "The Gauntlet",
    label: "Personal Best Corrupted",
  },
  {
    group: "Bosses",
    metric: "duke_sucellus",
    page: "Duke Sucellus",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "duke_sucellus",
    page: "Duke Sucellus",
    label: "Personal Best (awakened)",
    isAwakened: true,
  },
  {
    group: "Bosses",
    metric: "grotesque_guardians",
    page: "Grotesque Guardians",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "hespori",
    page: "Hespori",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_hueycoatl",
    page: "The Hueycoatl",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_leviathan",
    page: "The Leviathan",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_leviathan",
    page: "The Leviathan",
    label: "Personal Best (awakened)",
    isAwakened: true,
  },
  {
    group: "Bosses",
    metric: "mad_angel",
    page: "The Mad Angel",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "maggot_king",
    page: "Maggot King",
    label: "Personal Best",
  },
  { group: "Bosses", metric: "nex", page: "Nex", label: "Personal Best" },
  {
    group: "Bosses",
    metric: "nightmare",
    page: "The Nightmare",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "phantom_muspah",
    page: "Phantom Muspah",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "phosanis_nightmare",
    page: "The Nightmare",
    label: "Personal Best (Phosani's)",
  },
  {
    group: "Bosses",
    metric: "shellbane_gryphon",
    page: "Shellbane Gryphon",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "tempoross",
    page: "Tempoross",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_gauntlet",
    page: "The Gauntlet",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_royal_titans",
    page: "Royal Titans",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_whisperer",
    page: "The Whisperer",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "the_whisperer",
    page: "The Whisperer",
    label: "Personal Best (awakened)",
    isAwakened: true,
  },
  {
    group: "Bosses",
    metric: "vardorvis",
    page: "Vardorvis",
    label: "Personal Best",
  },
  {
    group: "Bosses",
    metric: "vardorvis",
    page: "Vardorvis",
    label: "Personal Best (awakened)",
    isAwakened: true,
  },
  {
    group: "Bosses",
    metric: "vorkath",
    page: "Vorkath",
    label: "Personal Best",
  },
  { group: "Bosses", metric: "yama", page: "Yama", label: "Personal Best" },
  { group: "Bosses", metric: "zulrah", page: "Zulrah", label: "Personal Best" },
];

/** Identifies a boss in the saved times. */
export function getTimedBossKey(boss: TimedBoss): string {
  return boss.isAwakened ? `${boss.metric}_awakened` : boss.metric;
}

/** Raid times only compare within the same team size. */
export const TEAM_SIZES = ["Solo", "2", "3", "4", "5", "6", "7", "8"];

interface BossLook {
  /** File name on the OSRS Wiki. */
  picture: string;
  /** Of the specks floating around it. */
  color: string;
}

// The backgrounds are in public/bosses, one per boss listed here.
const BOSS_LOOKS: Record<string, BossLook> = {
  chambers_of_xeric: { picture: "Great_Olm", color: "#8fe88a" },
  theatre_of_blood: { picture: "Verzik_Vitur", color: "#ff7a9a" },
  tombs_of_amascut: { picture: "Tumeken's_Warden", color: "#ffd76a" },
  the_fractured_archive: { picture: "Archive_Guardian", color: "#cfe08a" },
  tztok_jad: { picture: "TzTok-Jad", color: "#ff9a3c" },
  sol_heredit: { picture: "Sol_Heredit", color: "#ffd9b0" },
  tzkal_zuk: { picture: "TzKal-Zuk", color: "#ff7030" },
  alchemical_hydra: {
    picture: "Alchemical_Hydra_(serpentine)",
    color: "#b8f040",
  },
  amoxliatl: { picture: "Amoxliatl", color: "#c4efff" },
  araxxor: { picture: "Araxxor", color: "#5ce0a0" },
  the_corrupted_gauntlet: { picture: "Corrupted_Hunllef", color: "#ff6a5c" },
  duke_sucellus: { picture: "Duke_Sucellus", color: "#a8d0ff" },
  grotesque_guardians: { picture: "Dusk", color: "#c0c4f0" },
  hespori: { picture: "Hespori", color: "#8cf078" },
  the_hueycoatl: { picture: "The_Hueycoatl", color: "#ffc4cc" },
  the_leviathan: { picture: "The_Leviathan", color: "#ff94a0" },
  mad_angel: { picture: "Mad_Angel", color: "#ffe59a" },
  maggot_king: { picture: "Maggot_King", color: "#e8b058" },
  nex: { picture: "Nex", color: "#c79bff" },
  nightmare: { picture: "The_Nightmare", color: "#f08ad8" },
  phantom_muspah: { picture: "Phantom_Muspah_(ranged)", color: "#86dce4" },
  phosanis_nightmare: { picture: "The_Nightmare", color: "#48e0c8" },
  shellbane_gryphon: { picture: "Shellbane_gryphon", color: "#ffbc70" },
  tempoross: { picture: "Tempoross", color: "#b4ecf0" },
  the_gauntlet: { picture: "Crystalline_Hunllef", color: "#60fff0" },
  the_royal_titans: { picture: "Branda_the_Fire_Queen", color: "#ffb060" },
  the_whisperer: { picture: "The_Whisperer", color: "#80b4ff" },
  vardorvis: { picture: "Vardorvis", color: "#ff7a5c" },
  vorkath: { picture: "Vorkath", color: "#9cd4ff" },
  yama: { picture: "Yama", color: "#ff7a2a" },
  zulrah: { picture: "Zulrah_(serpentine)", color: "#e0f060" },
};

export function getBossScene(boss: TimedBoss) {
  // A harder version of a raid is the same boss in the same place.
  const id = boss.metric.replace(/_(challenge_mode|hard_mode|expert)$/, "");
  const { picture, color } = BOSS_LOOKS[id];
  const file = encodeURIComponent(picture.replaceAll(" ", "_"));
  return {
    id,
    color,
    pictureUrl: `https://oldschool.runescape.wiki/images/${file}.png`,
    backgroundUrl: `/bosses/${id}.webp`,
  };
}
