import { config } from './config.js';

// Small helpers over a channel's programme list (sorted by start).
export const onNow = (progs, now) => progs.find((p) => p.s <= now && now < p.e) || null;
// A guide slot that is not a programme: the channel is off air ("Sem Emissão", "Fim de Emissão", "Sem programação",
// "No broadcast", "Off air", "Closedown", "To be announced"…). Home leaves these out of its rows and its big card; the guide
// still shows them.
const FILLER = /^\s*(sem\s+emiss[ãa]o|fim\s+de\s+emiss[ãa]o|sem\s+programa[çc][ãa]o|sem\s+informa[çc][ãa]o|em\s+breve|no\s+(broadcast|programme|program|information|info)|off[\s-]*air|close\s*down|end\s+of\s+(transmission|broadcast)|to\s+be\s+announced|tba|tbc)\s*\.?\s*$/i;
export const isFiller = (p) => !!p && FILLER.test(p.title || '');

export const nextUp = (progs, now) => progs.find((p) => p.s >= now) || null;

// Ended, archived by the provider, and catch-up switched on.
export const canReplay = (channel, prog, now) => !!(config.catchup && prog.e <= now && prog.archive && channel.archiveDays > 0);
