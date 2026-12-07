import { test, expect } from '@playwright/test';
import { medDoseLabel, medDoseValue, medLabel, sameMedDose } from '../../src/app/models/med.model';
import { getEntryHistories, getMedHistories } from '../../src/app/models/entry-history.model';

function day(date: string, entries: { meds?: any[], meals?: any[] }): any {
	return { date, meds: [], meals: [], ...entries };
}

// Doses of the medications: typed freely in the timeline ("500", "0,5", "10ml" or nothing)
test.describe('Doses of the medications', () => {

	test('a dose is a number typed with a comma or a dot, a text otherwise, nothing when empty', () => {
		expect([500, '500', ' 1000 ', '0,5', '0.5'].map(medDoseValue)).toEqual([500, 500, 1000, 0.5, 0.5]);
		expect(['10ml', '2 cp'].map(medDoseValue)).toEqual(['10ml', '2 cp']);
		// Without dose: never shown as "undefined" or "NaN" (left by the former parsing of the suggestions), nor 0
		expect([undefined, null, '', '  ', 'undefined', 'NaN', NaN, 0, '0', '0,0'].map(medDoseValue))
			.toEqual(new Array(10).fill(null));
	});

	test('is shown with its unit after a number only, as typed', () => {
		expect(medDoseLabel('0,5')).toBe('0,5 mg');
		expect(medDoseLabel(1000)).toBe('1000 mg');
		expect(medDoseLabel('1000', '')).toBe('1000mg');
		expect(medDoseLabel('10ml')).toBe('10ml');
		expect(medDoseLabel(undefined)).toBe('');
		expect(medDoseLabel('NaN')).toBe('');
		expect(medLabel('Doliprane', '1000')).toBe('Doliprane 1000 mg');
		expect(medLabel('Ventoline', undefined)).toBe('Ventoline');
	});

	test('two doses are the same when they have the same value', () => {
		expect(sameMedDose('0,5', 0.5)).toBe(true);
		expect(sameMedDose('1000', 1000)).toBe(true);
		expect(sameMedDose(undefined, '')).toBe(true);
		expect(sameMedDose('10', '10ml')).toBe(false);
		expect(sameMedDose('500', '1000')).toBe(false);
	});
});

// The lists of the manage menu and the suggestions of the forms, computed from the days
test.describe('Entries computed from the days', () => {

	test('one per name, counted, the latest first (the day, then the hour)', () => {
		const days = [
			day('2026-03-18', { meals: [{ key: 'Soupe', time: '19:00' }, { key: 'Salade', time: '12:00' }] }),
			day('2026-03-17', { meals: [{ key: 'Salade', time: '20:00' }, { key: 'Pâtes', time: '12:30' }] }),
			{ date: '2026-03-16' }
		];
		expect(getEntryHistories(days, d => d.meals)).toEqual([
			{ key: 'Soupe', occurrences: 1, lastEntry: '2026-03-18' },
			{ key: 'Salade', occurrences: 2, lastEntry: '2026-03-18' },
			{ key: 'Pâtes', occurrences: 1, lastEntry: '2026-03-17' }
		]);
	});

	test('the medications by name and dose, with the dose of their latest entry as typed', () => {
		const days = [
			day('2026-03-17', { meds: [{ key: 'Xanax', quantity: 0.5, time: '08:00' }, { key: 'Ventoline', time: '09:00' }] }),
			day('2026-03-18', { meds: [{ key: 'Xanax', quantity: '0,5', time: '08:00' }, { key: 'Xanax', quantity: '1', time: '21:00' },
				{ key: 'Ventoline', quantity: '', time: '07:00' }, { key: 'Sirop', quantity: '10ml', time: '06:00' }] })
		];
		expect(getMedHistories(days)).toEqual([
			{ key: 'Xanax', quantity: '1', occurrences: 1, lastEntry: '2026-03-18' },
			{ key: 'Xanax', quantity: '0,5', occurrences: 2, lastEntry: '2026-03-18' },
			{ key: 'Ventoline', quantity: '', occurrences: 2, lastEntry: '2026-03-18' },
			{ key: 'Sirop', quantity: '10ml', occurrences: 1, lastEntry: '2026-03-18' }
		]);
	});
});
