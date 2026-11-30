import { Observable, defer, from, of } from 'rxjs';
import { Injectable } from '@angular/core';
import { DbContext } from './database';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { ISettings } from '../models/settings.model';
import { GlobalService } from './global.service';
import { IEventPalettes, completeEventPalettes, getDefaultEventPalettes } from '../models/event-colors.model';
import { LANGUAGE_CODES } from '../models/language.model';

const KEY = 'settings';

@Injectable()
export class SettingsService {

	public readonly AVAILABLE_LANGS = LANGUAGE_CODES;
	public readonly AVAILABLE_TIME_FORMATS = ['us', 'eu'];
	public readonly AVAILABLE_PAIN_SCALES = [5, 10];

	public readonly CURRENT_VERSION = "0.4.2";

	constructor(
		private readonly dbContext: DbContext,
		private readonly globalService: GlobalService
	) { }

	// The settings are a single document: concurrent read-modify-write cycles conflict (409) and lose one
	// of the changes (e.g. at first launch, the time format and the version were written at the same time).
	// The writes are therefore run one after the other.
	private writeQueue: Promise<unknown> = Promise.resolve();

	private queueWrite<T>(write: () => Observable<T>): Observable<T> {
		return defer(() => {
			const result = this.writeQueue.then(() => write().toPromise());
			// A failed write must not block the next ones
			this.writeQueue = result.catch(() => undefined);
			return from(result);
		});
	}

	public getSettings(): Observable<ISettings> {
		return this.dbContext.asObservable<ISettings>(
			this.dbContext.settingsCollection.get(KEY)
		).pipe(
			catchError(() => of(null))
		);
	}

	public editSettings(newSettings: ISettings): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.language = newSettings.language;
				s.targetSymptomKey = newSettings.targetSymptomKey;
				// Backups made before the appearance settings existed don't contain them
				if (newSettings.darkMode != null) {
					s.darkMode = newSettings.darkMode;
				}
				if (newSettings.uiVersion != null) {
					s.uiVersion = newSettings.uiVersion;
				}
				if (newSettings.sleepChartMode != null) {
					s.sleepChartMode = newSettings.sleepChartMode;
				}
				if (newSettings.showCorrelations != null) {
					s.showCorrelations = newSettings.showCorrelations;
				}
				if (newSettings.missingIntensityAsZero != null) {
					s.missingIntensityAsZero = newSettings.missingIntensityAsZero;
				}
				if (newSettings.landscapeMode != null) {
					s.landscapeMode = newSettings.landscapeMode;
				}
				if (newSettings.eventColors != null) {
					s.eventColors = completeEventPalettes(newSettings.eventColors);
				}
				// Shown once: neither a new phone nor an older backup brings the invitation to rate the app back
				if (!s.reviewPromptDate && newSettings.reviewPromptDate) {
					s.reviewPromptDate = newSettings.reviewPromptDate;
				}
				s.lastInstall = this.CURRENT_VERSION
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setLanguage(newDefaultLanguage: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.language = newDefaultLanguage;
				this.globalService.language = newDefaultLanguage;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setTimeFormat(newDefaultTimeFormat: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.timeFormat = newDefaultTimeFormat;
				this.globalService.timeFormat = newDefaultTimeFormat;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setPainScale(newPainScale: number): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.painScale = newPainScale;
				this.globalService.painScale = newPainScale;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setCurrentVersion(): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.lastInstall = this.CURRENT_VERSION;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public getSettingsCurrentVersion(): Observable<string> {
		return this.getSettings().pipe(
			map(s => s.lastInstall ?? this.CURRENT_VERSION)
		);
	}

	public getCurrentVersion(): Observable<string> {
		return this.getSettings().pipe(
			map(s => this.CURRENT_VERSION)
		);
	}

	public setTargetSymptomKey(newTargetSymptomKey: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.targetSymptomKey = newTargetSymptomKey;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setFirstStart(firstStart: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.firstStart = firstStart;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	/*public updateLastInstall(): Observable<ISettings> {
		const settings = this.getSettings();
		return settings.pipe(
			switchMap(s => {
				s.lastInstall = moment().format().replace(/[^\w\s]/gi, '');
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		);
	}

	public updateLastInstallFromSettings(settings: ISettings): Observable<ISettings> {
		settings.lastInstall = moment().format().replace(/[^\w\s]/gi, '');
		return this.dbContext.asObservable(this.dbContext.settingsCollection.put(settings)).pipe(
			map(() => settings)
		);

	}*/

	public setLastUpdate(lastUpdate: number): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.lastUpdate = lastUpdate;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setWeeklyReminder(weeklyReminder: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.weeklyReminder = weeklyReminder;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setLastWeeklyReminder(lastWeeklyReminder: number): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.lastWeeklyReminder = lastWeeklyReminder;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setDailyReminder(dailyReminder: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.dailyReminder = dailyReminder;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setLastDailyReminder(lastDailyReminder: number): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.lastDailyReminder = lastDailyReminder;
				// A backup reminder has just been shown: no need for the weekly one too
				s.lastWeeklyReminder = lastDailyReminder;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
	// public setHideDeveloperUpdates(hide: boolean): Observable<ISettings> {
	// 	const settings = this.getSettings();
	// 	return settings.pipe(
	// 		switchMap(s => {
	// 			s.hideDeveloperUpdates = hide;
	// 			this.globalService.hideDeveloperUpdates = hide;
	// 			return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
	// 				map(() => s)
	// 			);
	// 		})
	// 	);
	// }

	public setShowAdvancedSettings(show: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.showAdvancedSettings = show;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setShowDeveloperMode(show: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.showDeveloperMode = show;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setCalendarStartOnSunday(startOnSunday: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.calendarStartOnSunday = startOnSunday;
				this.globalService.calendarStartOnSunday = startOnSunday;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setCalendarBlockView(blockView: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.calendarBlockView = blockView;
				this.globalService.calendarBlockView = blockView;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setPainPalette(palette: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.painPalette = palette;
				this.globalService.painPalette = palette;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setAutoCalculateOverview(auto: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.autoCalculateOverview = auto;
				this.globalService.autoCalculateOverview = auto;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setTimePicker(picker: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.timePicker = picker;
				this.globalService.timePicker = picker;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setDarkMode(darkMode: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.darkMode = darkMode;
				this.globalService.darkMode = darkMode;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setShowCorrelations(show: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.showCorrelations = show;
				this.globalService.showCorrelations = show;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setMissingIntensityAsZero(asZero: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.missingIntensityAsZero = asZero;
				this.globalService.missingIntensityAsZero = asZero;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setSleepChartMode(sleepChartMode: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.sleepChartMode = sleepChartMode;
				this.globalService.sleepChartMode = sleepChartMode;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setUiVersion(uiVersion: string): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.uiVersion = uiVersion;
				this.globalService.uiVersion = uiVersion;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setNewUiPopupSeen(seen: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.newUiPopupSeen = seen;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setReviewPromptDate(reviewPromptDate: number): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.reviewPromptDate = reviewPromptDate;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setLandscapeMode(landscapeMode: boolean): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.landscapeMode = landscapeMode;
				this.globalService.landscapeMode = landscapeMode;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public setEventColors(eventColors: IEventPalettes): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				s.eventColors = completeEventPalettes(eventColors);
				this.globalService.eventPalettes = s.eventColors;
				return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
					map(() => s)
				);
			})
		));
	}

	public initSettings(): Observable<ISettings> {
		return this.queueWrite(() => this.getSettings().pipe(
			switchMap(s => {
				if (s == null) {
					const settings = {
						'_id': KEY,
						'targetSymptomKey': '',
						'language': '',
						'timeFormat': '',
						'painScale': 10, // Default 10 for new users
						'firstStart': true,
						'lastInstall': this.CURRENT_VERSION,
						'lastUpdate': 0,
						// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
						// 'hideDeveloperUpdates': false,
						'showDeveloperMode': false,
						'showAdvancedSettings': false,
						'calendarStartOnSunday': true,
						'calendarBlockView': false,
						'painPalette': '2',
						'weeklyReminder': true,
						// Counted from the installation: no backup reminder before the user has any data
						'lastWeeklyReminder': Date.now(),
						'dailyReminder': false,
						'lastDailyReminder': Date.now(),
						'autoCalculateOverview': true, // Default ON for new users
						'autoOverviewPopupSeen': false,
						'timePicker': 'material',
						'darkMode': false,
						'landscapeMode': false,
						'uiVersion': 'v2', // The V1 is for the users of the former versions
						'sleepChartMode': 'bars',
						'newUiPopupSeen': true,
						'eventColors': getDefaultEventPalettes(),
						'reviewPromptDate': 0
					};
					return this.dbContext.asObservable(this.dbContext.settingsCollection.put(settings)).pipe(
						tap(() => {
							this.globalService.painScale = settings.painScale;
							this.globalService.autoCalculateOverview = settings.autoCalculateOverview;
							this.globalService.timePicker = settings.timePicker;
							this.globalService.darkMode = settings.darkMode;
							this.globalService.landscapeMode = settings.landscapeMode;
							this.globalService.uiVersion = settings.uiVersion;
							this.globalService.sleepChartMode = settings.sleepChartMode;
							this.globalService.eventPalettes = settings.eventColors;
							this.globalService.showCorrelations = false;
						}),
						map(() => settings)
					);
				}
				else {
					let changed = false;
					if (s.weeklyReminder == null) {
						s.weeklyReminder = true;
						changed = true;
					}
					if (s.lastWeeklyReminder == null) {
						s.lastWeeklyReminder = 0;
						changed = true;
					}
					if (s.dailyReminder == null) {
						s.dailyReminder = false;
						changed = true;
					}
					if (s.lastDailyReminder == null) {
						s.lastDailyReminder = 0;
						changed = true;
					}
					if (s.painScale == null) {
						s.painScale = 5; // Sustain 5 for existing users
						changed = true;
					}
					if (s.lastUpdate == null) {
						s.lastUpdate = 0;
						changed = true;
					}
					// DEVELOPER UPDATES NOTIFICATION FEATURE DISABLED
					// if (s.hideDeveloperUpdates == null) {
					// 	s.hideDeveloperUpdates = false;
					// 	changed = true;
					// }
					if (s.showAdvancedSettings == null) {
						s.showAdvancedSettings = false;
						changed = true;
					}
					if (s.showDeveloperMode == null) {
						s.showDeveloperMode = false;
						changed = true;
					}
					if (s.calendarStartOnSunday == null) {
						s.calendarStartOnSunday = true;
						changed = true;
					}
					if (s.calendarBlockView == null) {
						s.calendarBlockView = false;
						changed = true;
					}
					if (s.painPalette == null) {
						s.painPalette = '2';
						changed = true;
					}
					if (s.autoCalculateOverview == null) {
						s.autoCalculateOverview = false; // Default OFF for existing users
						changed = true;
					}
					if (s.autoOverviewPopupSeen == null) {
						s.autoOverviewPopupSeen = false;
						changed = true;
					}

					if (s.timePicker == null) {
						s.timePicker = 'material';
						changed = true;
					}

					if (s.darkMode == null) {
						s.darkMode = false;
						changed = true;
					}

					// Existing users keep the interface they know (V1), a popup tells them about the V2.
					// The first builds of the V2 had a style per screen instead: the one of the timeline gives the version.
					if (s.uiVersion == null) {
						const styles = s as any;
						if (styles.timelineStyle == null) {
							s.uiVersion = 'v1';
							s.newUiPopupSeen = false;
						} else {
							s.uiVersion = styles.timelineStyle === 'modern' ? 'v2' : 'v1';
						}
						delete styles.timelineStyle;
						delete styles.calendarStyle;
						changed = true;
					}

					if (s.newUiPopupSeen == null) {
						s.newUiPopupSeen = true;
						changed = true;
					}

					if (s.sleepChartMode == null) {
						s.sleepChartMode = 'bars';
						changed = true;
					}

					if (s.landscapeMode == null) {
						s.landscapeMode = false;
						changed = true;
					}

					if (s.eventColors == null) {
						s.eventColors = getDefaultEventPalettes();
						changed = true;
					}

					if (s.reviewPromptDate == null) {
						s.reviewPromptDate = 0;
						changed = true;
					}

					// Update GlobalService with loaded values
					this.globalService.painScale = s.painScale;
					this.globalService.autoCalculateOverview = s.autoCalculateOverview;
					this.globalService.timePicker = s.timePicker;
					this.globalService.darkMode = s.darkMode;
					this.globalService.landscapeMode = s.landscapeMode;
					this.globalService.uiVersion = s.uiVersion;
					this.globalService.sleepChartMode = s.sleepChartMode;
					this.globalService.eventPalettes = s.eventColors;
					// Missing in the settings saved before them: off, without writing anything
					this.globalService.showCorrelations = s.showCorrelations;
					// Missing: the days without intensity count as no symptom, as before this setting
					this.globalService.missingIntensityAsZero = s.missingIntensityAsZero;

					if (!changed) {
						return of(s);
					}
					return this.dbContext.asObservable(this.dbContext.settingsCollection.put(s)).pipe(
						map(() => s)
					);
				}
			})
		));
	}

}
