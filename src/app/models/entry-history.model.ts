import { IDay } from './day.model';
import { IMedHistory, medDoseId } from './med.model';

// The names logged in the days (meals, sports, notes, medications): how many times, and the last day. They make the
// lists of the manage menu and the suggestions of the forms. Computed from the days each time, as the entries of the
// types created by the user, so never out of date: after an import, an edition or a deletion in the timeline...
// (they used to be copies kept in their own databases, rebuilt by hand with a refresh button)
export interface IEntryHistory {
	key: string;
	occurrences: number;
	lastEntry: string;
}

interface IEntryGroup<E> {
	last: E;
	occurrences: number;
	lastEntry: string;
	lastTime: string;
}

function groupEntries<E extends { key: string, time?: string }>(days: IDay[], entriesOf: (day: IDay) => E[],
	groupOf: (entry: E) => string): IEntryGroup<E>[] {
	const groups = new Map<string, IEntryGroup<E>>();
	// Oldest day and hour first, so that the last entry of a group is its latest one
	[...days].sort((a, b) => a.date.localeCompare(b.date)).forEach(day => {
		(entriesOf(day) || []).filter(entry => entry != null)
			.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
			.forEach(entry => {
				const id = groupOf(entry);
				const group = groups.get(id) || { last: entry, occurrences: 0, lastEntry: null, lastTime: null };
				group.last = entry;
				group.occurrences++;
				group.lastEntry = day.date;
				group.lastTime = entry.time || '';
				groups.set(id, group);
			});
	});
	// The latest first (the day, then the hour)
	return Array.from(groups.values())
		.sort((a, b) => (b.lastEntry + b.lastTime).localeCompare(a.lastEntry + a.lastTime));
}

// One per name
export function getEntryHistories(days: IDay[], entriesOf: (day: IDay) => { key: string, time?: string }[]): IEntryHistory[] {
	return groupEntries(days, entriesOf, entry => entry.key)
		.map(group => ({ key: group.last.key, occurrences: group.occurrences, lastEntry: group.lastEntry }));
}

// One per name and dose ("0,5" and 0.5 are the same dose, see medDoseValue), with the dose of its latest entry as typed
export function getMedHistories(days: IDay[]): IMedHistory[] {
	return groupEntries(days, day => day.meds, med => med.key + '\u0000' + medDoseId(med.quantity))
		.map(group => ({
			key: group.last.key,
			quantity: group.last.quantity,
			occurrences: group.occurrences,
			lastEntry: group.lastEntry
		}));
}
