import { test, expect, App, NOW, TODAY } from '../support/app';

function jsonFile(name: string, content: any) {
	return { name, mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) };
}

test.describe('Backups', () => {

	test.beforeEach(async ({ app }) => {
		await app.start();
		await app.addSymptom('Tête');
		await app.targetSymptom('Tête');
		await app.goToTimeline();
		await app.addEvent('med', { key: 'Doliprane', quantity: '1000' });
		await app.setDayIntensity(4);
	});

	test('a backup contains the days, the symptoms and the settings', async ({ app }) => {
		const { fileName, content } = await app.exportBackup();
		expect(fileName).toBe('life-notes-save-202603181030.json');
		expect(content.symptoms.map(s => s.label)).toEqual(['Tête']);
		const today = content.days.find(d => d.date === TODAY);
		// The dose is saved as typed
		expect(today.meds[0]).toMatchObject({ key: 'Doliprane', quantity: '1000' });
		expect(today.symptomOverviews[0].pain).toBeGreaterThan(0);
		expect(content.settings).toMatchObject({ language: 'fr', eventColors: expect.any(Object) });
	});

	test('importing a backup replaces the current data, after confirmation', async ({ app, page }) => {
		const { content } = await app.exportBackup();
		await app.goToTimeline();
		await app.addEvent('log', { key: 'Ajoutée après la sauvegarde' });

		// Declined: nothing changes
		await app.importBackup(jsonFile('backup.json', content));
		await page.locator('.import-confirm .cancel-button').click();
		await expect(page.locator('.import-confirm')).toHaveCount(0);
		await app.goToTimeline();
		await expect(app.eventRows(TODAY, 'log')).toHaveCount(1);

		await app.importBackup(jsonFile('backup.json', content));
		await page.locator('.import-confirm .confirm-button').click();
		await expect(page.locator('simple-snack-bar')).toContainText('Les données ont été importées avec succès');
		await app.afterImport(async () => {
			await expect(app.eventRows(TODAY, 'med').locator('.event-card-title')).toHaveText('Doliprane', { timeout: 1000 });
			await expect(app.eventRows(TODAY, 'log')).toHaveCount(0, { timeout: 1000 });
		});
	});

	// A copy of the data is made before an import: it can be put back from the Import / Export section (V2)
	test('an import can be undone from the Import / Export section', async ({ app, page }) => {
		const { content } = await app.exportBackup();
		await app.goToTimeline();
		await app.addEvent('log', { key: 'Avant l\'import' });
		const undoRow = page.locator('.undo-import');

		await app.importBackup(jsonFile('backup.json', content));
		await expect(undoRow).toHaveCount(0);
		await page.locator('.import-confirm .confirm-button').click();
		// The message keeps its button "Fermer": an "Annuler" there would be tapped by habit
		const snackBar = page.locator('simple-snack-bar');
		await expect(snackBar).toContainText('Les données ont été importées avec succès');
		await expect(snackBar.locator('button')).toHaveText('Fermer');
		await expect(undoRow).toContainText('Revenir à vos données d\'avant l\'import du 18 mars 2026');
		await app.afterImport(async () => {
			await expect(app.eventRows(TODAY, 'log')).toHaveCount(0, { timeout: 1000 });
		});

		// Still there later, confirmed in a sheet which warns about the entries made since
		await app.goToSettings('Importer / Exporter');
		await undoRow.click();
		const confirm = page.locator('.confirm-sheet');
		await expect(confirm.locator('.title')).toHaveText('Annuler le dernier import');
		await expect(confirm).toContainText('Ce que vous avez saisi depuis cet import sera perdu');
		await confirm.locator('.confirm-button').click();
		await expect(snackBar.filter({ hasText: 'Vos données d\'avant l\'import sont de retour' })).toBeVisible();
		await expect(undoRow).toHaveCount(0);
		await app.afterImport(async () => {
			await expect(app.eventRows(TODAY, 'log').locator('.event-card-title')).toHaveText('Avant l\'import', { timeout: 1000 });
			await expect(app.eventRows(TODAY, 'med')).toHaveCount(1, { timeout: 1000 });
		});
		// Once put back, nothing more to undo, even after a restart
		await app.reload();
		await app.goToSettings('Importer / Exporter');
		await expect(page.locator('.data-row.import').first()).toBeVisible();
		await expect(undoRow).toHaveCount(0);
	});

	// The symptoms become the ones of the backup: those of the phone absent from it are removed
	test('an import replaces the symptoms', async ({ app, page }) => {
		const { content } = await app.exportBackup();
		await app.addSymptom('Ventre');
		await app.importBackup(jsonFile('backup.json', content));
		await page.locator('.import-confirm .confirm-button').click();
		await expect(page.locator('simple-snack-bar')).toContainText('Les données ont été importées avec succès');
		await app.goToManage('symptomLog');
		await expect(page.locator('.symptom-card:not(.add-card) .symptom-label')).toHaveText(['Tête']);
	});

	// A backup that can't be written to the end (here a day with an id the database refuses): the data of before is
	// put back, and the failure said
	test('an import which fails puts the data of before back', async ({ app, page }) => {
		const { content } = await app.exportBackup();
		const broken = { ...content, days: [...content.days, { ...content.days[0], _id: '_not-a-day', _rev: undefined }] };
		await app.goToTimeline();
		await app.addEvent('log', { key: 'Gardée' });
		await app.importBackup(jsonFile('backup.json', broken));
		await page.locator('.import-confirm .confirm-button').click();
		await expect(page.locator('.import-error')).toContainText(
			'L\'import n\'a pas pu aller jusqu\'au bout. Vos données d\'avant l\'import ont été remises.');
		await page.locator('.import-error .confirm-button').click();
		await expect(page.locator('simple-snack-bar')).toHaveCount(0);
		await app.afterImport(async () => {
			await expect(app.eventRows(TODAY, 'log').locator('.event-card-title')).toHaveText('Gardée', { timeout: 1000 });
			await expect(app.eventRows(TODAY, 'med')).toHaveCount(1, { timeout: 1000 });
		});
		await app.goToManage('symptomLog');
		await expect(page.locator('.symptom-card:not(.add-card) .symptom-label')).toHaveText(['Tête']);
	});

	test('a backup moves the data and the settings to another phone', async ({ app, browser }) => {
		await app.goToSettings('Apparence');
		await app.setToggle('Mode sombre', true);
		const { content } = await app.exportBackup();

		const otherPhone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
		const page = await otherPhone.newPage();
		await page.clock.setFixedTime(NOW);
		const other = new App(page);
		await other.start();
		await other.importBackup(jsonFile('backup.json', content));
		await page.locator('.import-confirm .confirm-button').click();
		await other.afterImport(async () => {
			await expect(other.eventRows(TODAY, 'med').locator('.event-card-title')).toHaveText('Doliprane', { timeout: 1000 });
		});
		await expect(page.locator('#menu-icon-target-symptom .targetSymptomKey')).toHaveText('Tête');
		await expect(page.locator('body')).toHaveClass(/dark-theme/);
		// The new phone had nothing: no copy of before the import, so nothing to undo
		await other.goToSettings('Importer / Exporter');
		await expect(page.locator('.data-row.import').first()).toBeVisible();
		await expect(page.locator('.undo-import')).toHaveCount(0);
		await otherPhone.close();
	});

	test('files that are not Life Notes backups are refused with an explanation', async ({ app, page }) => {
		const error = page.locator('.import-error');
		const cases: [any, string][] = [
			[{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }, 'Le fichier doit être un fichier .json.'],
			[jsonFile('broken.json', '{ "days": '), 'Les données ne sont pas au format attendu.'],
			[jsonFile('other.json', { foo: 'bar' }), 'Les données ne correspondent pas à un fichier de sauvegarde Life Notes.']
		];
		for (const [file, message] of cases) {
			await app.importBackup(file);
			await expect(error).toContainText(message);
			await error.locator('.confirm-button').click();
			await expect(error).toBeHidden();
		}
	});

	test('the PDF report of a month only shows the symptoms filled in that month', async ({ app, page }) => {
		await app.addSymptom('Ventre');
		await app.goToSettings('Importer / Exporter');
		await page.locator('mat-list-option, .data-action', { hasText: 'Exporter en PDF' }).click();
		await page.locator('.export-pdf .confirm-button').click();
		await expect(page).toHaveURL(/#\/monthlyreport\/2026-0?3$/);
		// Hidden placeholders complete the layout of the report
		await expect(page.locator('.sympmtom-container label').filter({ hasText: /\S/ })).toHaveText(['Tête']);
		await expect(page.locator('.stats-container')).toContainText('Doliprane');
	});
});
