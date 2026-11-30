import { Observable } from 'rxjs';
import { Injectable } from '@angular/core';
import { DbContext } from './database';
import { ISymptom } from '../models/symptom.model';
import { map, tap, switchMap } from 'rxjs/operators';

@Injectable()
export class SymptomsService {

	constructor(
		private readonly dbContext: DbContext
	) { }

	public getSymptoms(): Observable<ISymptom[]> {
		return this.dbContext.asArrayObservable<ISymptom>(
			this.dbContext.symptomsCollection.allDocs({ include_docs: true, descending: true })
		);
	}

	public getSymptom(key: string): Observable<ISymptom> {
		return this.dbContext.asObservable<ISymptom>(
			this.dbContext.symptomsCollection.get(key)
		);
	}

	public addSymptom(symptom: ISymptom): Observable<ISymptom> {
		return this.dbContext.asObservable(this.dbContext.symptomsCollection.put(symptom));
	}

	// Every symptom replaced by these ones (backup import): the symptoms absent from them are removed. Fails when one
	// of them can't be written.
	public replaceSymptoms(symptoms: ISymptom[]): Observable<null> {
		return this.dbContext.symptomsCollection.reset().pipe(
			switchMap(() => this.dbContext.asObservable<any[]>(this.dbContext.symptomsCollection.bulkDocs(symptoms || []))),
			map(results => {
				const failed = (results || []).filter(result => result != null && result.error);
				if (failed.length > 0) {
					throw new Error(failed.length + ' symptom(s) not written: ' + JSON.stringify(failed[0]));
				}
				return null;
			})
		);
	}

	public addSymptoms(symptoms: ISymptom[]): Observable<ISymptom[]> {
		return this.dbContext.asObservable(this.dbContext.symptomsCollection.bulkDocs(symptoms));
	}

	public deleteSymptom(key: string): Observable<null> {
		const symptom = this.getSymptom(key);
		return symptom.pipe(
			tap(s => {
				this.dbContext.symptomsCollection.remove(s);
			}),
			map(() => null)
		);
	}

	public editSymptom(key: string, newLabel: string, invertedScale: boolean): Observable<ISymptom> {
		const symptom = this.getSymptom(key);
		return symptom.pipe(
			switchMap(s => {
				s.label = newLabel;
				s.invertedScale = invertedScale;
				return this.dbContext.asObservable(this.dbContext.symptomsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		);
	}

	public createNewSymptom(key: string, label: string, invertedScale: boolean = false): Observable<null> {
		const symptom = {
			'_id': key,
			'key': key,
			'label': label,
			'invertedScale': invertedScale
		};
		return this.dbContext.asObservable(this.dbContext.symptomsCollection.put(symptom)).pipe(
			map(() => null)
		);
	}

	public removeSymptom(symptom: ISymptom): Observable<ISymptom> {
		return this.dbContext.asObservable(this.dbContext.symptomsCollection.remove(symptom)).pipe(
			map(() => symptom)
		);
	}

	public removeSymptomByKey(key: string): Observable<ISymptom> {
		return this.getSymptom(key).pipe(
			switchMap(symptom => {
				return this.dbContext.asObservable(this.dbContext.symptomsCollection.remove(symptom)).pipe(
					map(() => symptom)
				);
			}));
	}

}
