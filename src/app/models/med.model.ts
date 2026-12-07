export interface IMed {
	type: string;
	key: string;
	time: string;
	// As typed (a string, "500", "0,5", "10ml"), a number from a former list edition, or nothing
	quantity: number;
}

export interface IMedHistory {
	key: string;
	// The dose of its latest entry, as typed
	quantity: number;
	occurrences: number;
	lastEntry: string;
}

export const MED_UNIT = 'mg';

// Value of a dose: a number when one was typed (with a comma or a dot), the text typed otherwise ("10ml", "2 cp"),
// null without dose (empty, 0, or the "undefined" / "NaN" left by the former parsing of the suggestions)
export function medDoseValue(quantity: any): number | string {
	if (quantity == null) {
		return null;
	}
	const text = String(quantity).trim();
	if (text === '' || ['undefined', 'null', 'nan'].includes(text.toLowerCase())) {
		return null;
	}
	const number = Number(text.replace(',', '.'));
	if (!isFinite(number)) {
		return text;
	}
	return number === 0 ? null : number;
}

// Two doses are the same when they have the same value: "0,5" and 0.5, "1000" and 1000
export function sameMedDose(a: any, b: any): boolean {
	return medDoseId(a) === medDoseId(b);
}

export function medDoseId(quantity: any): string {
	const value = medDoseValue(quantity);
	return value == null ? '' : typeof value === 'number' ? 'n' + value : 't' + value;
}

// The dose as shown: "500 mg" ("500mg" with the separator of the classic interface), the text typed as is ("10ml"),
// nothing without dose: neither the value nor the unit
export function medDoseLabel(quantity: any, unitSeparator: string = ' '): string {
	const value = medDoseValue(quantity);
	if (value == null) {
		return '';
	}
	return typeof value === 'number' ? String(quantity).trim() + unitSeparator + MED_UNIT : value;
}

// Name and dose of a medication on one line: "Doliprane 1000 mg", "Ventoline"
export function medLabel(key: string, quantity: any): string {
	const dose = medDoseLabel(quantity);
	return dose === '' ? key : key + ' ' + dose;
}
