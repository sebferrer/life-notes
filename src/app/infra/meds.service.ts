import { Observable, of } from 'rxjs';
import { Injectable } from '@angular/core';
import { map, switchMap } from 'rxjs/operators';
import { IMedHistory, sameMedDose } from '../models/med.model';
import { getMedHistories } from '../models/entry-history.model';
import { DaysService } from '.';

// The medications logged, one per name and dose, computed from the days (see entry-history.model.ts). The doses are
// compared by value: the timeline saves them as typed ("0,5", "10ml"), a former edition of the list as numbers.
@Injectable()
export class MedsService {

	constructor(
		private readonly daysService: DaysService
	) { }

	// The latest first
	public getMeds(): Observable<IMedHistory[]> {
		return this.daysService.getDays().pipe(
			map(days => getMedHistories(days))
		);
	}

	public getMedOccurrences(key: string, quantity: number | string): Observable<{ date: string, time: string, quantity: number }[]> {
		return this.daysService.getDays().pipe(
			map(days => {
				const occurrences: { date: string, time: string, quantity: number }[] = [];
				days.forEach(day => {
					(day.meds || []).forEach(med => {
						if (med.key === key && sameMedDose(med.quantity, quantity)) {
							occurrences.push({ date: day.date, time: med.time, quantity: med.quantity });
						}
					});
				});
				return occurrences.sort((a, b) => b.date.localeCompare(a.date));
			})
		);
	}

	// Deletes the entries of a name and dose, in every day
	public deleteMedication(key: string, quantity: number | string): Observable<IMedHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.meds == null) {
						return;
					}
					const initialLength = day.meds.length;
					day.meds = day.meds.filter(m => !(m.key === key && sameMedDose(m.quantity, quantity)));
					if (day.meds.length !== initialLength) {
						changedDays.push(day);
					}
				});
				if (changedDays.length === 0) {
					return of(null);
				}
				return this.daysService.addDays(changedDays);
			}),
			switchMap(() => this.getMeds())
		);
	}

	// Renames the entries of a name and dose and changes their dose, in every day
	public editMedication(oldKey: string, oldQuantity: number | string, newKey: string, newQuantity: number): Observable<IMedHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					let changed = false;
					(day.meds || []).forEach(med => {
						if (med.key === oldKey && sameMedDose(med.quantity, oldQuantity)) {
							med.key = newKey;
							med.quantity = newQuantity;
							changed = true;
						}
					});
					if (changed) {
						changedDays.push(day);
					}
				});
				if (changedDays.length === 0) {
					return of(null);
				}
				return this.daysService.addDays(changedDays);
			}),
			switchMap(() => this.getMeds())
		);
	}

}
