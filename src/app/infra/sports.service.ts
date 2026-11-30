import { Observable, of } from 'rxjs';
import { Injectable } from '@angular/core';
import { map, switchMap } from 'rxjs/operators';
import { ISportHistory } from '../models/sport.model';
import { getEntryHistories } from '../models/entry-history.model';
import { DaysService } from '.';

// The sports logged, computed from the days (see entry-history.model.ts)
@Injectable()
export class SportsService {

	constructor(
		private readonly daysService: DaysService
	) { }

	// The latest first
	public getSports(): Observable<ISportHistory[]> {
		return this.daysService.getDays().pipe(
			map(days => getEntryHistories(days, day => day.sports))
		);
	}

	public getSportOccurrences(key: string): Observable<{ date: string, time: string, detail: string }[]> {
		return this.daysService.getDays().pipe(
			map(days => {
				const occurrences: { date: string, time: string, detail: string }[] = [];
				days.forEach(day => {
					(day.sports || []).forEach(entry => {
						if (entry.key === key) {
							occurrences.push({ date: day.date, time: entry.time, detail: entry.detail });
						}
					});
				});
				return occurrences.sort((a, b) => b.date.localeCompare(a.date));
			})
		);
	}

	// Deletes the entries of a name, in every day
	public deleteSportEntry(key: string): Observable<ISportHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.sports == null) {
						return;
					}
					const initialLength = day.sports.length;
					day.sports = day.sports.filter(entry => entry.key !== key);
					if (day.sports.length !== initialLength) {
						changedDays.push(day);
					}
				});
				if (changedDays.length === 0) {
					return of(null);
				}
				return this.daysService.addDays(changedDays);
			}),
			switchMap(() => this.getSports())
		);
	}

	// Renames the entries of a name, in every day
	public editSportEntry(oldKey: string, newKey: string): Observable<ISportHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.sports == null) {
						return;
					}
					let changed = false;
					day.sports.forEach(entry => {
						if (entry.key === oldKey) {
							entry.key = newKey;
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
			switchMap(() => this.getSports())
		);
	}

}
