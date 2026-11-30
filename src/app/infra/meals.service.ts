import { Observable, of } from 'rxjs';
import { Injectable } from '@angular/core';
import { map, switchMap } from 'rxjs/operators';
import { IMealHistory } from '../models/meal.model';
import { getEntryHistories } from '../models/entry-history.model';
import { DaysService } from '.';

// The meals logged, computed from the days (see entry-history.model.ts)
@Injectable()
export class MealsService {

	constructor(
		private readonly daysService: DaysService
	) { }

	// The latest first
	public getMeals(): Observable<IMealHistory[]> {
		return this.daysService.getDays().pipe(
			map(days => getEntryHistories(days, day => day.meals))
		);
	}

	public getMealOccurrences(key: string): Observable<{ date: string, time: string, detail: string }[]> {
		return this.daysService.getDays().pipe(
			map(days => {
				const occurrences: { date: string, time: string, detail: string }[] = [];
				days.forEach(day => {
					(day.meals || []).forEach(entry => {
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
	public deleteMealEntry(key: string): Observable<IMealHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.meals == null) {
						return;
					}
					const initialLength = day.meals.length;
					day.meals = day.meals.filter(entry => entry.key !== key);
					if (day.meals.length !== initialLength) {
						changedDays.push(day);
					}
				});
				if (changedDays.length === 0) {
					return of(null);
				}
				return this.daysService.addDays(changedDays);
			}),
			switchMap(() => this.getMeals())
		);
	}

	// Renames the entries of a name, in every day
	public editMealEntry(oldKey: string, newKey: string): Observable<IMealHistory[]> {
		return this.daysService.getDays().pipe(
			switchMap(days => {
				const changedDays = [];
				days.forEach(day => {
					if (day.meals == null) {
						return;
					}
					let changed = false;
					day.meals.forEach(entry => {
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
			switchMap(() => this.getMeals())
		);
	}

}
