export interface TurkishMessage {
  id: number;
  text: string;
}
export interface FarsiMessage {
  id: number;
  text: string;
  meaning: string;
}
export interface MessageDb {
  turkish: TurkishMessage[];
  farsi: FarsiMessage[];
}

export interface TitledScene {
  index: string;
  titleLead: string;
  titleRest: string;
  leadFirst: boolean;
  copy: string;
  next: string;
}
export interface FarsiScene {
  index: string;
  farsi: string;
  meaning: string;
  next: string;
}
export interface NoteScene {
  index: string;
  titleLead: string;
  aiLabel: string;
  loading: string;
  newNote: string;
  next: string;
}
export interface FinaleScene {
  mark: string;
  index: string;
  title: string;
  copy: string;
  signature: string;
  teaser: string;
  teaserMark: string;
}

export interface LoginContent {
  seal: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  placeholder: string;
  ariaLabel: string;
  button: string;
  errors: { empty: string; wrong: string; network: string; notConfigured: string; tooMany: string };
}

export interface LegacyContent {
  documentTitle: string;
  login: LoginContent;
  stageLabel: string;
  carbonHeartAria: string;
  angelAria: string;
  angelWord: string;
  envelope: { miniFarsi: string; preview: string; seal: string; caption: string; button: string; opening: string };
  scenes: [TitledScene, TitledScene, FarsiScene, TitledScene, NoteScene, FinaleScene];
  footer: string;
  easter: { heart: string; title: string; copy: string; farsi: string; close: string };
  noteStatus: {
    loading: string;
    wait: string;
    failed: string;
    offline: string;
    unauthorized: string;
    cooldown: string;
    notReady: string;
    notNow: string;
  };
}

export type AtmosphereId = "obsidian" | "roseGarden" | "constellation" | "carbon" | "dawn";

export interface V3Content {
  giftBoxHint: string;
  skip: string;
  music: { on: string; off: string; label: string };
  sound: { on: string; off: string };
  motion: { full: string; calm: string };
  atmosphere: { title: string; manual: string; auto: string; names: Record<AtmosphereId, string> };
  lab: {
    open: string;
    title: string;
    intro: string;
    textLabel: string;
    textPlaceholder: string;
    textAction: string;
    toneNote: string;
    imageLabel: string;
    imageNote: string;
    similar: string;
    unsure: string;
    loadingModel: string;
    modelFailed: string;
    close: string;
    constellationHint: string;
    toneTitle: string;
    tone: { soft: string; heavy: string; unsure: string };
    suggested: string;
    apply: string;
    prefsTitle: string;
    prefs: {
      light: { label: string; dim: string; soft: string; bright: string };
      feel: { label: string; calm: string; dreamy: string; lively: string };
      motif: { label: string; roses: string; stars: string; carbon: string; wings: string };
    };
    image: { roses: string; other_flowers: string; not_flower: string; unsure: string };
    neural: string;
    lexical: string;
  };
}

export interface GiftContent {
  legacy: LegacyContent;
  messages: MessageDb;
  v3: V3Content;
}

/** What the client receives after authentication. */
export type ClientGiftContent = GiftContent;
