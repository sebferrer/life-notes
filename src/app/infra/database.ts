import { Injectable, NgZone } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Collection } from './collection';

@Injectable({
	providedIn: 'root'
})
export class DbContext {
	public readonly daysCollection: Collection;
	public readonly symptomsCollection: Collection;
	public readonly customTypesCollection: Collection;
	public readonly settingsCollection: Collection;
	// The data as it was before the last import, to undo it (ImporterExporterService)
	public readonly importSnapshotCollection: Collection;

	constructor(zone: NgZone) {
		this.daysCollection = new Collection('days', zone);
		this.symptomsCollection = new Collection('symptoms', zone);
		// The databases 'meds', 'logs', 'sports' and 'meals' of the former versions are no longer opened: these lists are
		// computed from the days (entry-history.model.ts). Their content stays on the phone, unused.
		this.customTypesCollection = new Collection('customTypes', zone);
		this.settingsCollection = new Collection('settings', zone);
		this.importSnapshotCollection = new Collection('importSnapshot', zone);
	}

	public asArrayObservable<T>(dbSet: Promise<{ rows: { doc: T }[] }>): Observable<T[]> {
		return from(dbSet).pipe(
			map(set => set.rows.map(row => row.doc))
		);
	}

	public asObservable<T>(dbSet: Promise<any>): Observable<T> {
		return from(dbSet);
	}
}
