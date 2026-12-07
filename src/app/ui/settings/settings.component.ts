import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { GlobalService } from 'src/app/infra/global.service';
import { Observable } from 'rxjs';
import { ISymptom } from 'src/app/models/symptom.model';
import { TranslocoService } from '@ngneat/transloco';
import { ImporterExporterService, SettingsService } from 'src/app/infra';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BottomSheetImportConfirmComponent } from '../bottom-sheet/bottom-sheet-import-confirm';
import { BottomSheetImportErrorComponent } from '../bottom-sheet/bottom-sheet-import-error';
import { BottomSheetForceLoadWarningComponent } from '../bottom-sheet/bottom-sheet-force-load-warning';
import { BottomSheetInfoComponent } from '../bottom-sheet/bottom-sheet-info';
import { BottomSheetAutoOverviewHelpComponent } from '../bottom-sheet/bottom-sheet-auto-overview-help';
import { BottomSheetExportPdfComponent } from '../bottom-sheet/bottom-sheet-export-pdf';
import { BottomSheetExportCsvComponent } from '../bottom-sheet/bottom-sheet-export-csv';
import { BottomSheetCorrelationsWarningComponent } from '../bottom-sheet/bottom-sheet-correlations-warning';
import { BottomSheetConfirmComponent } from '../bottom-sheet/bottom-sheet-confirm';
import { DialogSelectBackupComponent } from '../dialog/dialog-select-backup';
import { DialogInfoComponent } from '../dialog/dialog-info';
import { BackupService } from 'src/app/infra/backup.service';
import { ReviewService } from 'src/app/infra/review.service';
import { DialogExportConfirmComponent } from '../dialog/dialog-export-confirm';
import { Router } from '@angular/router';
import {
	CUSTOMIZABLE_EVENT_TYPES, IEventPalettes, completeEventPalettes, getDefaultEventPalettes, getEventOnColor,
	getEventOnFilter
} from 'src/app/models/event-colors.model';
import { CUSTOM_TYPE_COLORS } from 'src/app/models/custom-type.model';
import { LANGUAGES } from 'src/app/models/language.model';
import {
	BottomSheetColorPickerComponent, IBottomSheetColorPickerData
} from '../bottom-sheet/bottom-sheet-color-picker';

interface IPainPalettePreview {
	key: string;
	colors: string[];
}

@Component({
	selector: 'app-settings',
	templateUrl: './settings.component.html',
	styleUrls: ['./settings.component.scss']
})
export class SettingsComponent implements OnInit {

	public symptoms$: Observable<ISymptom[]>;
	public selectedSymptom: string;
	public selectedLanguage: string;
	public readonly languages = LANGUAGES;
	public selectedTimeFormat: string;
	public selectedPainScale: number;
	// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
	// public hideDeveloperUpdates: boolean;
	public showDeveloperMode: boolean;
	public showAdvancedSettings: boolean;
	public calendarStartOnSunday: boolean;
	public calendarBlockView: boolean;
	public weeklyReminder: boolean;
	public dailyReminder: boolean;
	public painPalette: string;
	public autoCalculateOverview: boolean;
	public missingIntensityAsZero = true;
	public selectedTimePicker: string;
	public darkMode: boolean;
	public landscapeMode: boolean;
	public uiVersion: string;
	public sleepChartMode: string;
	// V2: the buttons opening the correlations, off by default (experimental, advanced settings)
	public showCorrelations = false;
	// V2: the manual save of the advanced settings (and the forced import), folded until asked for
	public manualSaveOpen = false;
	// When the invitation to rate the app was shown, 0 if never (developer mode)
	public reviewPromptDate = 0;
	public eventPalettes: IEventPalettes;
	// The palette edited is the one of the theme currently displayed
	public get currentTheme(): 'light' | 'dark' {
		return this.darkMode ? 'dark' : 'light';
	}

	// Their colors are set with the types themselves, in the manage menu
	public get hasCustomTypes(): boolean {
		return this.globalService.customTypes.length > 0;
	}
	// Intensity palettes, previewed in the colors of the theme displayed
	public painPalettesByTheme: { light: IPainPalettePreview[], dark: IPainPalettePreview[] };
	// The built-in types, in the order of the manage menu
	public readonly eventColorItems = [
		{ type: 'symptomLog', label: 'MANAGE_SYMPTOMS', icon: 'spa' },
		{ type: 'meal', label: 'MANAGE_MEALS', svg: '/assets/svg/curry-chronicles.svg' },
		{ type: 'med', label: 'MANAGE_MEDS', svg: '/assets/svg/pill-capsule.svg' },
		{ type: 'sport', label: 'MANAGE_SPORTS', icon: 'fitness_center' },
		{ type: 'log', label: 'MANAGE_LOGS', icon: 'event_note' }
	];

	public debug = 'no error';
	// The data of before the last import, which can be put back: its date, null without any
	public importSnapshot: { date: string } = null;
	public backupData = '';
	public generateData = false;
	@ViewChild('jsonBackupTextArea')
	public jsonBackupTextArea: ElementRef<HTMLTextAreaElement>;
	public showCopySuccessMessage = false;

	constructor(
		private globalService: GlobalService,
		private translocoService: TranslocoService,
		private importerExporterService: ImporterExporterService,
		private backupService: BackupService,
		private settingsService: SettingsService,
		private bottomSheet: MatBottomSheet,
		private dialog: MatDialog,
		private snackBar: MatSnackBar,
		private reviewService: ReviewService,
		private router: Router
	) { }

	public ngOnInit(): void {
		this.symptoms$ = this.globalService.symptoms$;
		this.selectedSymptom = this.globalService.targetSymptomKey;
		this.selectedLanguage = this.globalService.language;
		this.selectedTimeFormat = this.globalService.timeFormat;
		this.selectedPainScale = this.globalService.painScale;
		this.darkMode = this.globalService.darkMode;
		this.landscapeMode = this.globalService.landscapeMode;
		this.uiVersion = this.globalService.uiVersion;
		this.sleepChartMode = this.globalService.sleepChartMode;
		this.eventPalettes = {
			light: { ...this.globalService.eventPalettes.light },
			dark: { ...this.globalService.eventPalettes.dark }
		};
		// The default palette first, as the default choice of the other settings
		const defaultPalette = this.globalService.DEFAULT_PAIN_PALETTE;
		const paletteKeys = [defaultPalette, ...Object.keys(this.globalService.PALETTES).filter(key => key !== defaultPalette)];
		this.painPalettesByTheme = {
			light: paletteKeys.map(key => ({ key, colors: this.globalService.PALETTES[key] })),
			dark: paletteKeys.map(key => ({ key, colors: this.globalService.DARK_PALETTES[key] }))
		};
		this.settingsService.getSettings().subscribe(settings => {
			// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
			// this.hideDeveloperUpdates = settings.hideDeveloperUpdates;
			this.showDeveloperMode = settings.showDeveloperMode;
			this.showAdvancedSettings = settings.showAdvancedSettings;
			this.calendarStartOnSunday = settings.calendarStartOnSunday;
			this.calendarBlockView = settings.calendarBlockView;
			this.weeklyReminder = settings.weeklyReminder;
			this.dailyReminder = settings.dailyReminder;
			this.painPalette = settings.painPalette;
			this.autoCalculateOverview = settings.autoCalculateOverview;
			this.missingIntensityAsZero = settings.missingIntensityAsZero !== false;
			this.selectedTimePicker = settings.timePicker || 'material';
			// GlobalService may not be initialized yet when the app is opened on this page
			this.darkMode = !!settings.darkMode;
			this.landscapeMode = !!settings.landscapeMode;
			this.uiVersion = settings.uiVersion || 'v2';
			this.sleepChartMode = settings.sleepChartMode || 'bars';
			this.showCorrelations = settings.showCorrelations === true;
			this.eventPalettes = completeEventPalettes(settings.eventColors);
			this.reviewPromptDate = settings.reviewPromptDate || 0;
		});
		this.loadImportSnapshot();
	}

	public setActiveLanguage(): void {
		this.translocoService.setActiveLang(this.selectedLanguage);
		this.settingsService.setLanguage(this.selectedLanguage).subscribe();
	}

	public setTimeFormat(): void {
		this.settingsService.setTimeFormat(this.selectedTimeFormat).subscribe();
	}

	public setPainScale(): void {
		this.settingsService.setPainScale(this.selectedPainScale).subscribe();
	}

	// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
	// public setHideDeveloperUpdates(): void {
	// 	this.settingsService.setHideDeveloperUpdates(this.hideDeveloperUpdates).subscribe();
	// }

	public setShowDeveloperMode(): void {
		this.settingsService.setShowDeveloperMode(this.showDeveloperMode).subscribe();
	}

	public setShowAdvancedSettings(): void {
		this.settingsService.setShowAdvancedSettings(this.showAdvancedSettings).subscribe();
	}

	public setCalendarStartOnSunday(): void {
		this.settingsService.setCalendarStartOnSunday(this.calendarStartOnSunday).subscribe();
	}

	public setCalendarBlockView(): void {
		this.settingsService.setCalendarBlockView(this.calendarBlockView).subscribe();
	}

	public setWeeklyReminder(): void {
		this.settingsService.setWeeklyReminder(this.weeklyReminder).subscribe();
	}

	public setDailyReminder(): void {
		this.settingsService.setDailyReminder(this.dailyReminder).subscribe();
	}

	public setPainPalette(): void {
		this.settingsService.setPainPalette(this.painPalette).subscribe();
	}

	public setAutoCalculateOverview(): void {
		this.settingsService.setAutoCalculateOverview(this.autoCalculateOverview).subscribe();
	}

	public setMissingIntensityAsZero(): void {
		this.settingsService.setMissingIntensityAsZero(this.missingIntensityAsZero).subscribe();
	}

	// What a day without intensity becomes, on or off
	public openMissingIntensityHelp(): void {
		this.openInfoBottomSheet('MISSING_INTENSITY_HELP_TITLE', [
			'MISSING_INTENSITY_HELP_CONTENT_1',
			'MISSING_INTENSITY_HELP_CONTENT_2',
			'MISSING_INTENSITY_HELP_CONTENT_3',
			'MISSING_INTENSITY_HELP_CONTENT_4'
		]);
	}

	public setTimePicker(): void {
		this.settingsService.setTimePicker(this.selectedTimePicker).subscribe();
	}

	public setDarkMode(): void {
		this.settingsService.setDarkMode(this.darkMode).subscribe();
	}

	public setUiVersion(): void {
		this.settingsService.setUiVersion(this.uiVersion).subscribe();
	}

	// Turned on only once the warning is accepted (experimental, reverse correlations): the toggle goes back off when it
	// is cancelled or closed. Turned off at once.
	public setShowCorrelations(): void {
		if (!this.showCorrelations) {
			this.settingsService.setShowCorrelations(false).subscribe();
			return;
		}
		this.bottomSheet.open(BottomSheetCorrelationsWarningComponent, {
			panelClass: ['event-bottom-sheet', 'correlations-help-panel']
		}).afterDismissed().subscribe(result => {
			if (result?.answer === 'yes') {
				this.settingsService.setShowCorrelations(true).subscribe();
			} else {
				this.showCorrelations = false;
			}
		});
	}

	public setSleepChartMode(): void {
		this.settingsService.setSleepChartMode(this.sleepChartMode).subscribe();
	}

	public setLandscapeMode(): void {
		this.settingsService.setLandscapeMode(this.landscapeMode).subscribe();
	}

	public setEventColor(theme: 'light' | 'dark', type: string, color: string): void {
		this.eventPalettes = { ...this.eventPalettes, [theme]: { ...this.eventPalettes[theme], [type]: color } };
		this.saveEventColors();
	}

	public resetEventColors(theme: 'light' | 'dark'): void {
		this.eventPalettes = { ...this.eventPalettes, [theme]: getDefaultEventPalettes()[theme] };
		this.saveEventColors();
	}

	private saveEventColors(): void {
		this.settingsService.setEventColors(this.eventPalettes).subscribe();
	}

	// The picker starts from the current color. Saved only when applied.
	public openEventColorPicker(theme: 'light' | 'dark', item: { type: string, label: string, icon?: string, svg?: string }): void {
		const data: IBottomSheetColorPickerData = {
			title: item.label,
			color: this.eventPalettes[theme][item.type],
			swatches: this.getSuggestedEventColors(theme, item.type),
			icon: item.icon,
			svg: item.svg,
			darkTheme: theme === 'dark'
		};
		this.bottomSheet.open(BottomSheetColorPickerComponent, {
			panelClass: 'color-picker-panel',
			// Only the close button can dismiss it, to avoid losing an ongoing choice
			disableClose: true,
			data
		}).afterDismissed().subscribe(response => {
			if (response == null || response.answer !== 'yes') {
				return;
			}
			this.setEventColor(theme, item.type, response.color);
		});
	}

	// Colors made for the theme: the default one of the type first, then the other default ones and the ready-made
	// colors of the custom types
	private getSuggestedEventColors(theme: 'light' | 'dark', type: string): string[] {
		const defaults = getDefaultEventPalettes()[theme];
		const colors = [defaults[type], ...CUSTOMIZABLE_EVENT_TYPES.map(other => defaults[other]),
			...CUSTOM_TYPE_COLORS.map(preset => preset[theme])].map(color => color.toUpperCase());
		return colors.filter((color, index) => colors.indexOf(color) === index);
	}

	// Color of the icon drawn on a swatch, as it would be drawn in the app
	public getOnColor(theme: 'light' | 'dark', type: string): string {
		return getEventOnColor(this.eventPalettes[theme][type], theme === 'dark');
	}

	public getOnFilter(theme: 'light' | 'dark', type: string): string {
		return getEventOnFilter(this.getOnColor(theme, type));
	}

	public openInfoBottomSheet(titleKey: string, contentKeys: string[]): void {
		this.bottomSheet.open(BottomSheetInfoComponent, {
			panelClass: 'bottom-sheet-container',
			data: { titleKey, contentKeys }
		});
	}

	// What the overview of the day is, calculated or entered by hand, illustrated
	public openAutoOverviewHelp(): void {
		this.bottomSheet.open(BottomSheetAutoOverviewHelpComponent, {
			panelClass: 'event-bottom-sheet'
		});
	}

	public openBackupWhyManualInfo(): void {
		this.openInfoBottomSheet('BACKUP_WHY_MANUAL_TITLE', [
			'BACKUP_WHY_MANUAL_CONTENT_1',
			'BACKUP_WHY_MANUAL_CONTENT_2',
			'BACKUP_WHY_MANUAL_CONTENT_3',
			'BACKUP_WHY_MANUAL_CONTENT_4',
			'BACKUP_WHY_MANUAL_CONTENT_5',
			'BACKUP_WHY_MANUAL_CONTENT_6'
		]);
	}

	public openManualBackupInfo(): void {
		this.openInfoBottomSheet('MANUAL_BACKUP_INFO_TITLE', [
			'MANUAL_BACKUP_INFO_CONTENT_1',
			'MANUAL_BACKUP_INFO_CONTENT_2',
			'MANUAL_BACKUP_INFO_CONTENT_3',
			'MANUAL_BACKUP_INFO_CONTENT_4'
		]);
	}

	public setTargetSymptom(): void {
		this.settingsService.setTargetSymptomKey(this.selectedSymptom).subscribe();
		this.globalService.targetSymptomKey = this.selectedSymptom;
	}

	public fileClickFire(): void {
		const fileInput: HTMLInputElement = document.getElementById('file-import') as HTMLInputElement;
		fileInput.value = '';
		fileInput.click();
	}

	public importDataWeb(event: any): void {
		const selectedFile = event.target.files[0];
		if (!selectedFile) {
			return;
		}

		// Check file extension
		if (!selectedFile.name.toLowerCase().endsWith('.json')) {
			this.showImportError('IMPORT_ERROR_NOT_JSON_FILE');
			return;
		}

		// Read file content and validate before asking for confirmation
		const reader = new FileReader();
		reader.onload = (readerLoadEvent: any) => {
			const fileContent = readerLoadEvent.target.result as string;

			// Validate JSON and schema
			const validation = this.importerExporterService.validateBackupContent(fileContent);
			if (!validation.valid) {
				this.showImportError(validation.errorKey);
				return;
			}

			// File is valid, ask for confirmation
			this.bottomSheet.open(BottomSheetImportConfirmComponent, {
				panelClass: 'bottom-sheet-container'
			}).afterDismissed().subscribe(response => {
				if (response == null || response.answer !== 'yes') {
					return;
				}
				this.runImport(fileContent);
			});
		};
		reader.readAsText(selectedFile);
	}

	// The success once everything is written, else the failure: the data of before is then back. The message keeps its
	// button "Close": an "Undo" in its place would be tapped by habit (the undo is a row of the section, in V2)
	private runImport(content: string): void {
		this.importerExporterService.importBackup(content).subscribe(
			() => {
				this.debug = this.importerExporterService.debug;
				this.loadImportSnapshot();
				this.snackBar.open(this.translocoService.translate('DATA_IMPORT_SNACKBAR_SUCCESS'),
					this.translocoService.translate('CLOSE'),
					{ duration: 2000 });
			},
			error => {
				this.debug = this.importerExporterService.debug;
				this.showImportError(error != null && error.restoreFailed ? 'IMPORT_ERROR_RESTORE_FAILED' : 'IMPORT_ERROR_FAILED');
			}
		);
	}

	private loadImportSnapshot(): void {
		this.importerExporterService.getImportSnapshot().subscribe(snapshot => this.importSnapshot = snapshot);
	}

	// Date of the import in the words of the language: "28 nov. 2026"
	public get importSnapshotDate(): { day: number, month: string, year: number } {
		const date = new Date(this.importSnapshot.date);
		return {
			day: date.getDate(),
			month: this.translocoService.translate('MONTH-SHORT-' + (date.getMonth() + 1)),
			year: date.getFullYear()
		};
	}

	// Row of the section (V2): confirmed in a sheet, the entries made since the import being lost
	public openUndoImportSheet(): void {
		this.bottomSheet.open(BottomSheetConfirmComponent, {
			panelClass: 'event-bottom-sheet',
			data: {
				icon: 'undo',
				title: 'UNDO_IMPORT_TITLE',
				content: ['UNDO_IMPORT_CONTENT_1', 'UNDO_IMPORT_CONTENT_2']
			}
		}).afterDismissed().subscribe(response => {
			if (response == null || response.answer !== 'yes') {
				return;
			}
			this.undoImport();
		});
	}

	private undoImport(): void {
		this.importerExporterService.undoImport().subscribe(
			() => {
				this.importSnapshot = null;
				this.snackBar.open(this.translocoService.translate('UNDO_IMPORT_DONE'),
					this.translocoService.translate('CLOSE'), { duration: 3000 });
			},
			() => this.showImportError('UNDO_IMPORT_FAILED')
		);
	}

	public importDataNative(auto?: boolean): void {
		auto = auto || false;
		this.bottomSheet.open(BottomSheetImportConfirmComponent, {
			panelClass: 'bottom-sheet-container'
		}).afterDismissed().subscribe(response => {
			if (response == null || response.answer !== 'yes') {
				return;
			}
			this.importerExporterService.importDataNative(auto).subscribe(() => {
				this.debug = this.importerExporterService.debug;
				this.loadImportSnapshot();
			});
		});
	}

	private showImportError(errorKey: string): void {
		this.bottomSheet.open(BottomSheetImportErrorComponent, {
			panelClass: 'bottom-sheet-container',
			data: { errorMessageKey: errorKey }
		});
	}

	public forceLoadFileClickFire(): void {
		this.bottomSheet.open(BottomSheetForceLoadWarningComponent, {
			panelClass: 'bottom-sheet-container'
		}).afterDismissed().subscribe(response => {
			if (response == null || response.answer !== 'yes') {
				return;
			}
			const fileInput: HTMLInputElement = document.getElementById('file-force-import') as HTMLInputElement;
			fileInput.value = '';
			fileInput.click();
		});
	}

	// Without the checks of the file: if it can't be imported, the data of before is put back
	public forceImportDataWeb(event: any): void {
		const selectedFile = event.target.files[0];
		if (!selectedFile) {
			return;
		}

		this.bottomSheet.open(BottomSheetImportConfirmComponent, {
			panelClass: 'bottom-sheet-container'
		}).afterDismissed().subscribe(response => {
			if (response == null || response.answer !== 'yes') {
				return;
			}
			const reader = new FileReader();
			reader.onload = (readerLoadEvent: any) => this.runImport(readerLoadEvent.target.result as string);
			reader.readAsText(selectedFile);
		});
	}

	public importData(): void {
		this.dialog.open(DialogSelectBackupComponent, {
			autoFocus: false,
			width: '20rem',
			panelClass: 'custom-modalbox'
		}).afterClosed().subscribe(response => {
			if (response == null) {
				return;
			}
			if (response.answer === 'auto') {
				this.importDataNative(true);
			} else if (response.answer === 'manual') {
				this.importDataNative();
			} else if (response.answer === 'web') {
				this.fileClickFire();
			}
		});
	}

	public shareBackup(): void {
		this.importerExporterService.shareBackup();
	}

	public saveBackup(): void {
		this.importerExporterService.saveBackup()
			.then(() => {
				// Success handled via browser download
			})
			.catch((err) => {
				this.debug = 'Save Error: ' + JSON.stringify(err);
				this.snackBar.open('Error: ' + (err.message || JSON.stringify(err)),
					this.translocoService.translate('CLOSE'),
					{ duration: 5000 });
			});
	}

	public generateBackupData(): void {
		this.backupService.getBackup().subscribe(backup => {
			backup = this.importerExporterService.cleanBackupData(backup);
			this.backupData = JSON.stringify(backup);
			this.generateData = true;
		});
	}

	public copyToClipboard(): void {
		this.jsonBackupTextArea.nativeElement.hidden = false;
		this.jsonBackupTextArea.nativeElement.select();
		document.execCommand('copy');
		this.showCopySuccessMessage = true;
		setTimeout(() => {
			this.showCopySuccessMessage = false;
		}, 2000);
	}

	public exportHtml(): void {
		this.importerExporterService.exportHtml();
	}



	public getWindowLocationOrigin() {
		return window.location.origin;
	}

	// Developer mode: the invitation to rate the app, shown once (see ReviewService)
	public get reviewPromptDateLabel(): string {
		return new Date(this.reviewPromptDate).toLocaleString(this.globalService.locale);
	}

	public previewReviewPrompt(): void {
		this.reviewService.openPrompt();
	}

	// Shown again at the next event added, if it is due
	public resetReviewPrompt(): void {
		this.settingsService.setReviewPromptDate(0).subscribe(() => {
			this.reviewPromptDate = 0;
			this.reviewService.resetSession();
		});
	}

	public openBackupHelpDialog(): void {
		this.dialog.open(DialogInfoComponent, {
			autoFocus: false,
			width: '20rem',
			panelClass: 'custom-modalbox',
			data: {
				title: 'BACKUP_HELP_DIALOG_TITLE',
				content: [
					'BACKUP_HELP_DIALOG_CONTENT_1',
					'BACKUP_HELP_DIALOG_CONTENT_2',
					'BACKUP_HELP_DIALOG_CONTENT_3',
					'BACKUP_HELP_DIALOG_CONTENT_4',
					'BACKUP_HELP_DIALOG_CONTENT_5',
					'BACKUP_HELP_DIALOG_CONTENT_6',
					'BACKUP_HELP_DIALOG_CONTENT_7'
				]
			}
		}).afterClosed().subscribe(response => {
			if (response == null || response.answer !== 'close') {
				return;
			}
		});
	}

	public openExportPdfDialog(): void {
		this.bottomSheet.open(BottomSheetExportPdfComponent, {
			panelClass: 'bottom-sheet-container'
		}).afterDismissed().subscribe(result => {
			if (result) {
				this.router.navigate(['/monthlyreport', result.year + '-' + result.month]);
			}
		});
	}

	// The entries for a spreadsheet: one line per day or per entry, saved or shared from the sheet
	public openExportCsvSheet(): void {
		this.bottomSheet.open(BottomSheetExportCsvComponent, {
			panelClass: ['event-bottom-sheet', 'export-csv-panel']
		});
	}
}
