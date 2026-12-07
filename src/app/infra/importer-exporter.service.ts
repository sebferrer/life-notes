import { Injectable } from '@angular/core';
import { DaysService } from './days.service';
import { getDetailedDate } from 'src/app/util/date.utils';
import { Observable, of, from, throwError } from 'rxjs';
import { map, switchMap, catchError, tap } from 'rxjs/operators';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import FileSaver from './file-saver-plugin';
import { BackupService } from './backup.service';
import { SymptomsService } from './symptoms.service';
import { SettingsService } from './settings.service';
import { IBackup } from '../models/backup.model';
import { GlobalService } from './global.service';
import { CustomTypesService } from './custom-types.service';
import { DbContext } from './database';
import { ISettings } from '../models/settings.model';
import { TranslocoService } from '@ngneat/transloco';
import * as moment from 'moment';
import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// Width of the reports in CSS pixels when they are drawn in the PDF (A4 pages)
export const PDF_REPORT_WIDTH = 800;
const PDF_PAGE_HEIGHT = PDF_REPORT_WIDTH * 297 / 210;
// Space kept at the top and the bottom of the pages of the modern report
const PDF_PAGE_MARGIN = 40;

// The data as it was before the last import (a backup, as text), kept until the next import to undo it
interface IImportSnapshot {
	_id: string;
	// ISO date of the import
	date: string;
	backup: string;
}
const IMPORT_SNAPSHOT_ID = 'snapshot';

@Injectable({
	providedIn: 'root'
})
export class ImporterExporterService {

	private readonly BACKUP_DIRECTORY = 'LifeNotes';
	private readonly BACKUP_FILE = 'backup.json';
	private readonly AUTO_BACKUP_FILE = 'autobackup.json';

	public debug = 'no error';

	constructor(
		private globalService: GlobalService,
		private daysService: DaysService,
		private symptomsService: SymptomsService,
		private settingsService: SettingsService,
		private backupService: BackupService,
		private customTypesService: CustomTypesService,
		private translocoService: TranslocoService,
		private dbContext: DbContext
	) { }

	private getBackupFile(isAuto: boolean): Observable<string> {
		const fileName = isAuto ? this.AUTO_BACKUP_FILE : this.BACKUP_FILE;
		return this.settingsService.getSettings().pipe(
			map(settings => fileName.replace('.json', settings.lastInstall + '.json'))
		);
	}

	// Every data of the phone replaced by the one of a backup (days, symptoms, types, settings), after a copy of the
	// current data: if a step fails, that copy is put back and the import fails. Once done, undoImport() can still put
	// it back: the copy is kept until the next import (none when the phone was empty). Completes once all is written.
	public importBackup(content: string): Observable<null> {
		return this.backupService.getBackup().pipe(
			switchMap(current => this.saveImportSnapshot(current).pipe(map(() => current))),
			switchMap(current => this.replaceData(content).pipe(
				catchError(error => {
					this.debug += 'IMPORT DATA --> ' + error;
					// The data of before put back, then the failure reported (restoreFailed: not even put back)
					return this.replaceData(JSON.stringify(current)).pipe(
						catchError(restoreError => {
							this.debug += 'IMPORT DATA, RESTORE --> ' + restoreError;
							return throwError({ restoreFailed: true, error });
						}),
						switchMap(() => throwError(error))
					);
				})
			))
		);
	}

	// The copy of the data made before the last import: its date, null without any
	public getImportSnapshot(): Observable<{ date: string }> {
		return from(this.dbContext.importSnapshotCollection.get<IImportSnapshot>(IMPORT_SNAPSHOT_ID)).pipe(
			map(snapshot => ({ date: snapshot.date })),
			catchError(() => of(null))
		);
	}

	// Puts the data of before the last import back, then forgets that copy
	public undoImport(): Observable<null> {
		return from(this.dbContext.importSnapshotCollection.get<IImportSnapshot>(IMPORT_SNAPSHOT_ID)).pipe(
			switchMap(snapshot => this.replaceData(snapshot.backup)),
			switchMap(() => this.dbContext.importSnapshotCollection.reset())
		);
	}

	// An empty phone (a new one, before its first import) has nothing to go back to: no copy then
	private saveImportSnapshot(current: IBackup): Observable<null> {
		const empty = (current.days || []).length === 0 && (current.symptoms || []).length === 0
			&& (current.customTypes || []).length === 0;
		return this.dbContext.importSnapshotCollection.reset().pipe(
			switchMap(() => empty ? of(null) : from(this.dbContext.importSnapshotCollection.put<IImportSnapshot>({
				_id: IMPORT_SNAPSHOT_ID,
				date: new Date().toISOString(),
				backup: JSON.stringify(current)
			})).pipe(map(() => null)))
		);
	}

	// Completes once everything is written, fails at the first step which can't be
	private replaceData(content: string): Observable<null> {
		let backup: IBackup;
		try {
			backup = JSON.parse(content);
		} catch (error) {
			return throwError(error);
		}
		// Without the revisions of the database they come from, refused by an empty one (the backup files have none, the
		// copy made before an import has them)
		const withoutRevision = <T>(doc: T): T => {
			const copy = { ...doc };
			delete copy['_rev'];
			return copy;
		};
		// One document per id, the first one, as the database keeps it (a second one is refused, which fails the import)
		const firstOfEachId = <T>(docs: T[]): T[] => {
			const ids = new Set<string>();
			return docs.filter(doc => {
				const id = doc != null ? doc['_id'] : null;
				if (id == null) {
					return true;
				}
				const first = !ids.has(id);
				ids.add(id);
				return first;
			});
		};
		const days = firstOfEachId((backup.days || []).map(withoutRevision));
		days.forEach(day => day.detailedDate = getDetailedDate(moment(day.date).format('YYYY-MM-DD')));
		return this.daysService.reset().pipe(
			switchMap(() => this.daysService.importDays(days)),
			// The symptoms of the backup only: the ones of the phone absent from it are removed
			switchMap(() => this.symptomsService.replaceSymptoms(firstOfEachId((backup.symptoms || []).map(withoutRevision)))),
			switchMap(() => this.globalService.loadSymptoms()),
			// The types of the backup replace the current ones (see importCustomTypes for the backups without types)
			switchMap(() => this.customTypesService.importCustomTypes(backup.customTypes, days)),
			switchMap(() => backup.settings == null ? of(null) : this.settingsService.editSettings(backup.settings).pipe(
				tap(settings => this.applySettings(backup.settings, settings))
			)),
			map(() => null)
		);
	}

	private applySettings(imported: ISettings, settings: ISettings): void {
		this.globalService.language = imported.language;
		this.globalService.targetSymptomKey = imported.targetSymptomKey;
		this.globalService.darkMode = settings.darkMode;
		this.globalService.landscapeMode = settings.landscapeMode;
		this.globalService.uiVersion = settings.uiVersion;
		this.globalService.sleepChartMode = settings.sleepChartMode;
		this.globalService.showCorrelations = settings.showCorrelations;
		this.globalService.missingIntensityAsZero = settings.missingIntensityAsZero;
		this.globalService.eventPalettes = settings.eventColors;
		this.translocoService.setActiveLang(imported.language);
	}

	public importDataNative(isAuto?: boolean): Observable<null> {
		isAuto = isAuto || false;

		return this.getBackupFile(isAuto).pipe(
			switchMap(fileName => {
				return from(Filesystem.readFile({
					path: `${this.BACKUP_DIRECTORY}/${fileName}`,
					directory: Directory.Documents,
					encoding: Encoding.UTF8
				})).pipe(
					map(result => {
						const fileContent = result.data as string;
						if (!fileContent) {
							throw new Error('Empty file');
						}
						return fileContent;
					}),
					switchMap(content => this.importBackup(content)),
					catchError(error => {
						this.debug += 'IMPORT DATA NATIVE ERROR --> ' + error;
						return of(null);
					})
				);
			})
		);
	}

	public cleanBackupData(backup: IBackup): IBackup {
		backup.days.map(day => {
			delete day['_rev'];
			delete day['detailedDate'];
		});
		backup.symptoms.map(symptom => {
			delete symptom['_rev'];
		});
		delete backup.settings['_rev'];
		(backup.customTypes || []).map(customType => {
			delete customType['_id'];
			delete customType['_rev'];
		});

		return backup;
	}

	public shareBackup(): void {
		this.backupService.getBackup().subscribe(async backup => {
			backup = this.cleanBackupData(backup);
			const jsonBackup = JSON.stringify(backup);

			if (this.emptyBackup(backup)) {
				return;
			}

			const fileName = this.generateBackupFileName();

			try {
				const result = await Filesystem.writeFile({
					path: fileName,
					data: jsonBackup,
					directory: Directory.Cache,
					encoding: Encoding.UTF8
				});

				await Share.share({
					title: 'Life Notes Backup',
					text: 'Here is your Life Notes backup data',
					url: result.uri,
					dialogTitle: 'Share Backup'
				});
			} catch (error) {
				this.debug += 'SHARE ERROR: ' + error;
			}
		});
	}

	public saveBackup(): Promise<string> {
		return new Promise((resolve, reject) => {
			this.backupService.getBackup().subscribe(async backup => {
				backup = this.cleanBackupData(backup);
				const jsonBackup = JSON.stringify(backup);

				if (this.emptyBackup(backup)) {
					reject('Empty backup');
					return;
				}

				const fileName = this.generateBackupFileName();

				if (Capacitor.isNativePlatform()) {
					try {
						// 1. Write jsonBackup to temp file in Cache
						const tempFileName = `temp_${fileName}`;
						const writeResult = await Filesystem.writeFile({
							path: tempFileName,
							data: jsonBackup,
							directory: Directory.Cache,
							encoding: Encoding.UTF8
						});

						// 2. Pass path to FileSaver
						const result = await FileSaver.saveFile({
							path: writeResult.uri,
							filename: fileName,
							contentType: 'application/json'
						});

						// 3. Clean up temp file
						await Filesystem.deleteFile({
							path: tempFileName,
							directory: Directory.Cache
						});

						resolve(result.uri);
					} catch (error) {
						reject(error);
					}
				} else {
					const blob = new Blob([jsonBackup], { type: 'application/json' });
					saveAs(blob, fileName);
					resolve('download');
				}
			});
		});
	}

	private generateBackupFileName(): string {
		const now = new Date();
		const yyyy = now.getFullYear();
		const mm = String(now.getMonth() + 1).padStart(2, "0");
		const dd = String(now.getDate()).padStart(2, "0");
		const hh = String(now.getHours()).padStart(2, "0");
		const min = String(now.getMinutes()).padStart(2, "0");

		return `life-notes-save-${yyyy}${mm}${dd}${hh}${min}.json`;
	}

	private emptyBackup(backup: IBackup): boolean {
		return backup.days.length === 0;
	}

	public async htmltoPDF(element: HTMLElement, fileName: string = 'LifeNotes_Report.pdf', action: 'save' | 'share' = 'save'): Promise<void> {
		let clone: HTMLElement | null = null;
		try {
			// Manual Cloning Strategy
			clone = element.cloneNode(true) as HTMLElement;

			// Setup Container for Clone
			clone.style.width = `${PDF_REPORT_WIDTH}px`; // Fixed width
			clone.style.position = 'absolute';
			clone.style.top = '0';
			clone.style.left = '0';
			clone.style.zIndex = '-9999'; // Hide behind
			clone.style.background = 'white';
			clone.style.height = 'auto';
			clone.style.overflow = 'visible';

			// The modern report (V2) is already laid out at the width of the PDF, the classic one (V1) is fixed here
			const modern = clone.classList.contains('modern-report');
			if (!modern) {
				this.fixClassicReport(clone);
			}

			// Copy Canvas Content (Pie Charts)
			const originalCanvases = element.querySelectorAll('canvas');
			const clonedCanvases = clone.querySelectorAll('canvas');
			originalCanvases.forEach((orig, index) => {
				if (clonedCanvases[index]) {
					const ctx = clonedCanvases[index].getContext('2d');
					if (ctx) {
						ctx.drawImage(orig, 0, 0);
					}
				}
			});

			// The PDF is always rendered with the light theme, even when the app is in dark mode
			clone.classList.add('force-light-theme');
			document.body.appendChild(clone);

			// Wait a tick for rendering
			await new Promise(resolve => setTimeout(resolve, 200));
			if (modern) {
				this.paginate(clone);
			}

			const canvas = await html2canvas(clone, {
				scale: 2,
				useCORS: true,
				logging: false, // Turn off logging if fixed
				allowTaint: true,
				scrollY: 0,
				windowWidth: PDF_REPORT_WIDTH
			});

			const imgData = canvas.toDataURL('image/jpeg', 0.95);
			const pdf = new jsPDF('p', 'mm', 'a4');
			const pdfWidth = pdf.internal.pageSize.getWidth();
			const pdfHeight = pdf.internal.pageSize.getHeight();

			if (canvas.width === 0 || canvas.height === 0) {
				throw new Error(`Canvas has 0 dimensions: ${canvas.width}x${canvas.height}`);
			}

			const imgHeight = (canvas.height * pdfWidth) / canvas.width;

			let heightLeft = imgHeight;
			let position = 0;

			pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeight);
			heightLeft -= pdfHeight;

			while (heightLeft > 0) {
				position = position - pdfHeight;
				pdf.addPage();
				pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeight);
				heightLeft -= pdfHeight;
			}

			// Web: Download
			if (!Capacitor.isNativePlatform()) {
				pdf.save(fileName);
			} else {
				// Native: Save or Share
				console.log('PDF Export Action:', action);
				console.log('Is Native:', Capacitor.isNativePlatform());

				const pdfOutput = pdf.output('datauristring');
				const base64Data = pdfOutput.split(',')[1];

				try {
					// 1. Write to temp file in cache (needed for both operations)
					const tempFileName = `temp_${fileName}`;
					const writeResult = await Filesystem.writeFile({
						path: tempFileName,
						data: base64Data,
						directory: Directory.Cache
					});

					if (action === 'save') {
						// 2a. Pass path to FileSaver
						await FileSaver.saveFile({
							path: writeResult.uri,
							filename: fileName,
							contentType: 'application/pdf'
						});

						// 3. Clean up temp file
						await Filesystem.deleteFile({
							path: tempFileName,
							directory: Directory.Cache
						});
					} else {
						// 2b. Share the temp file
						await Share.share({
							title: 'Life Notes Report',
							url: writeResult.uri,
							dialogTitle: 'Share PDF'
						});
						// Do NOT delete immediately as share intent might need it
					}

					// Optional: Toast or feedback?
				} catch (error) {
					console.error("Export Error", error);
					throw error;
				}
			}

		} catch (error) {
			this.debug += ' PDF Export Error: ' + JSON.stringify(error);
			console.error('PDF Export Error', error);
			throw error;
		} finally {
			if (clone && document.body.contains(clone)) {
				document.body.removeChild(clone);
			}
		}
	}

	// Classic report (V1): its screen layout, made for a phone, adapted to the PDF
	private fixClassicReport(clone: HTMLElement): void {
		const contentElement = clone.querySelector('.content') as HTMLElement;
		if (contentElement) {
			contentElement.style.height = 'auto';
			contentElement.style.overflow = 'visible';
			contentElement.style.position = 'static';
			contentElement.style.marginTop = '2rem';   // Space between header and first symptom
		}

		const calendarHeader = clone.querySelector('.calendar-header') as HTMLElement;
		if (calendarHeader) {
			calendarHeader.style.position = 'static';
			calendarHeader.style.height = '3.5rem';
			calendarHeader.style.width = '100%';
		}

		const calendarContainer = clone.id === 'calendar-container' ? clone : clone.querySelector('#calendar-container') as HTMLElement;
		if (calendarContainer) {
			calendarContainer.style.height = 'auto';
			calendarContainer.style.overflow = 'visible';
			calendarContainer.style.position = 'relative';
		}

		// Spacing for every 4th symptom to avoid cut on page break
		clone.querySelectorAll('.sympmtom-container').forEach((container, index) => {
			if ((index + 1) % 4 === 0) {
				(container as HTMLElement).style.marginBottom = '6rem';
			}
		});
	}

	// Modern report (V2): its blocks (.pdf-block) are never cut by a page break. A block that would reach the bottom
	// margin of a page starts the next one, below its top margin.
	private paginate(report: HTMLElement): void {
		const reportTop = report.getBoundingClientRect().top;
		report.querySelectorAll<HTMLElement>('.pdf-block').forEach(block => {
			// Measured after the blocks above it have moved
			const rect = block.getBoundingClientRect();
			const top = rect.top - reportTop;
			const pageEnd = (Math.floor(top / PDF_PAGE_HEIGHT) + 1) * PDF_PAGE_HEIGHT;
			// A block taller than a page is cut anyway
			if (rect.bottom - reportTop > pageEnd - PDF_PAGE_MARGIN && rect.height <= PDF_PAGE_HEIGHT - 2 * PDF_PAGE_MARGIN) {
				const marginTop = parseFloat(getComputedStyle(block).marginTop) || 0;
				block.style.marginTop = `${marginTop + pageEnd + PDF_PAGE_MARGIN - top}px`;
			}
		});
	}

	public validateBackupContent(content: string): { valid: boolean; errorKey: string } {
		if (!content || content.trim().length === 0) {
			return { valid: false, errorKey: 'IMPORT_ERROR_EMPTY_FILE' };
		}

		let parsed: any;
		try {
			parsed = JSON.parse(content);
		} catch (e) {
			return { valid: false, errorKey: 'IMPORT_ERROR_INVALID_JSON' };
		}

		if (
			parsed == null ||
			typeof parsed !== 'object' ||
			!Array.isArray(parsed.days) ||
			!Array.isArray(parsed.symptoms) ||
			parsed.settings == null ||
			typeof parsed.settings !== 'object' ||
			Array.isArray(parsed.settings) ||
			// Optional, but a list of complete types when there is one: the current types are replaced by it
			(parsed.customTypes != null && (!Array.isArray(parsed.customTypes)
				|| !parsed.customTypes.every(customType => this.isValidCustomType(customType))))
		) {
			return { valid: false, errorKey: 'IMPORT_ERROR_INVALID_SCHEMA' };
		}

		return { valid: true, errorKey: '' };
	}

	// What the screens need to show a type
	private isValidCustomType(customType: any): boolean {
		return customType != null && typeof customType === 'object'
			&& typeof customType.key === 'string' && customType.key !== ''
			&& typeof customType.label === 'string' && typeof customType.icon === 'string'
			&& customType.colors != null && typeof customType.colors.light === 'string'
			&& typeof customType.colors.dark === 'string';
	}

	public exportHtml(): void {
	}
}
