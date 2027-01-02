export type Lang = "ar" | "en";
export type ISODate = string;

export interface TranscribeOk {
  text: string;
  voiceId: string | null;
  voice: "ok" | "fewWords";
}

export interface CaptureItem {
  id: string;
  type: "entry" | "transaction";
  kind: "task" | "note" | "expense" | "income";
  text: string | null;
  amount: number | null;
  currency: string | null;
  category: string | null;
  person: string | null;
  timing: string | null;
  remindAt: ISODate | null;
}

export interface LifeTouched {
  id: string;
  name: string;
  kind: string;
  isNew: boolean;
  sentiment: string;
  saidBy: string | null;
}

export interface CaptureResponse {
  ok: true;
  created: { type: "transaction" | "entry"; id: string; label: string }[];
  reply: string;
  result: {
    text: string;
    rawTranscript: string | null;
    items: CaptureItem[];
    life: string[];
    done: string[];
    recall: string[];
    openLeft: { id: string; text: string }[] | null;
    lifeItems: LifeTouched[];
  };
}

export type AskItem =
  | {
      id: string;
      type: "transaction";
      dayIndex: number;
      text: string;
      createdAt: ISODate;
    }
  | {
      id: string;
      type: "entry";
      dayIndex: number;
      text: string;
      createdAt: ISODate;
    }
  | {
      id: string;
      type: "life";
      dayIndex: 0;
      label: string;
      text: string;
      createdAt: ISODate;
    };

export interface AskResponse {
  answer: string;
  items: AskItem[];
  from?: "life";
}

export interface LifeMention {
  what: string;
  saidBy: string | null;
  sentiment: string;
  createdAt: ISODate;
  entryId: string | null;
}

export interface LifeRecord {
  id: string;
  kind: string;
  name: string;
  role: string | null;
  sentiment: string;
  wish: boolean;
  lastAt: ISODate;
  mentions: LifeMention[];
}

export interface LifeResponse {
  items: LifeRecord[];
}

export interface MeEntry {
  id: string;
  dayIndex: number;
  text: string;
  source: string;
  kind: "task" | "note";
  done: boolean;
  task: string | null;
  person: string | null;
  timing: string | null;
  remindAt: ISODate | null;
  hasAudio: boolean;
  createdAt: ISODate;
}

export interface MeTransaction {
  id: string;
  dayIndex: number;
  kind: "expense" | "income";
  amount: number;
  currency: string | null;
  category: string;
  note: string | null;
  createdAt: ISODate;
}

export interface MeResponse {
  consented: boolean;
  sharedAt: ISODate | null;
  demoCode: string | null;
  status: string;
  dayIndex: number;
  totalDays: number;
  daysLeft: number;
  todayCheckIn: { sleep: number; pressure: number } | null;
  plan: {
    activeModules: string[];
    durationDays: number;
    focusNote: string | null;
  };
  entries: MeEntry[];
  transactions: MeTransaction[];
}

export interface EntryPatch {
  kind?: "task" | "note";
  done?: boolean;
  text?: string;
  remindAt?: ISODate | null;
}

export interface MonthlyResponse {
  period: { from: ISODate; to: ISODate };
  user: {
    patterns: string[];
    problems: { problem: string; howOut: string | null }[];
    lessons: string[];
    added: { people: string[]; places: string[]; wishes: string[] };
  };
  specialist: { lines: string[]; hash: string };
  sentAt: ISODate | null;
  demoCode: string | null;
}
