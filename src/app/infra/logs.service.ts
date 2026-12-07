import { Observable, of } from 'rxjs';
import { Injectable } from '@angular/core';
import { map, switchMap } from 'rxjs/operators';
import { ILogHistory } from '../models/log.model';
import { getEntryHistories } from '../models/entry-history.model';
import { DaysService } from '.';

// The logs logged, computed from the days (see entry-history.model.ts)
@Injectable()
export class LogsService {

	constructor(
		private readonly daysService: DaysService
	) { }

	// The latest first
	public getLogs(): Observable<ILogHistory[]> {
		return this.daysService.getDays().pipe(
			map(days => getEntryHistories(days, day => day.logs))
		);
	}

	public getLogOccurrences(key: string): Observable<{ date: string, time: string, detail: string }[]> {
		return this.daysService.getDays().pipe(
			map(days => {
				const occurrences: { date: string, time: string, detail: string }[] = [];
				days.forEach(day => {
					(day.logs || []).forEach(entry => {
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
	public deleteLogEntry(key: string): Observable<ILogHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.logs == null) {
						return;
					}
					const initialLength = day.logs.length;
					day.logs = day.logs.filter(entry => entry.key !== key);
					if (day.logs.length !== initialLength) {
						changedDays.push(day);
					}
				});
				if (changedDays.length === 0) {
					return of(null);
				}
				return this.daysService.addDays(changedDays);
			}),
			switchMap(() => this.getLogs())
		);
	}

	// Renames the entries of a name, in every day
	public editLogEntry(oldKey: string, newKey: string): Observable<ILogHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.logs == null) {
						return;
					}
					let changed = false;
					day.logs.forEach(entry => {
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
			switchMap(() => this.getLogs())
		);
	}

}
