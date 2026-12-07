import { test, expect, Phone } from './support/phone';
import { EDGE_V1, RICH_V2, V037, CUSTOM_TYPES, expectedCounts } from './support/corpus';
import { V1_SETTINGS_KEYS, VERSION_KEY, diff, diffDocs, pick, summary } from './support/compare';

// What an import does to a phone that already holds data, the other ways to save and import (advanced settings), and
// the imports that don't happen (cancelled, refused): the V2 must do exactly what the V1 does, except for the symptoms.
// Since 2026-11-28 the V2 gives the phone the symptoms of the backup only (the V1 adds them to the ones of the phone,
// and keeps the name of the phone for a symptom of both): an import puts the phone in the state of the backup.

function check(label: string, differences: string[]): void {
	expect.soft(differences, `${label}: ${summary(differences)}`).toEqual([]);
}

// The backup of the 0.3.7, one of its symptoms renamed: it is also a symptom of the phone (migraine)
const RENAMED = (() => {
	const backup = JSON.parse(V037.text);
	backup.symptoms.find(s => s.key === 'migraine').label = 'Migraine (renommée dans la sauvegarde)';
	return { name: 'renamed.json', text: JSON.stringify(backup), backup };
})();

const SYMPTOMS_AFTER = new Set([...EDGE_V1.backup.symptoms.map(s => s._id), ...RENAMED.backup.symptoms.map(s => s._id)]).size;

// Symptoms of a phone after an import: the ones of the backup in the V2, added to the ones of the phone in the V1
function symptomsAfter(p: Phone, phoneSymptoms: { _id: string }[], backupSymptoms: { _id: string }[]): number {
	return new Set([...(p.version === 'v1' ? phoneSymptoms : []), ...backupSymptoms].map(s => s._id)).size;
}

function ids(symptoms: { _id: string }[]): string[] {
	return Array.from(new Set(symptoms.map(s => s._id))).sort();
}

test.describe('Import into a phone that has data', () => {

	test('the days are replaced as in the V1, the symptoms become the ones of the backup', async ({ phone }) => {
		const run = async (p: Phone) => {
			await p.firstLaunch('fr');
			await p.importBackup(EDGE_V1.name, EDGE_V1.text, expectedCounts(EDGE_V1));
			await p.importBackup(RENAMED.name, RENAMED.text, { days: RENAMED.backup.days.length,
				symptoms: symptomsAfter(p, EDGE_V1.backup.symptoms, RENAMED.backup.symptoms), language: 'fr' });
			return (await p.exportBackup()).json;
		};
		const [e1, e2] = await Promise.all([run(await phone('phone-v1', 'v1')), run(await phone('phone-v2', 'v2'))]);

		check('V2 vs V1: days', diffDocs('days', e1.days, e2.days));
		// lastWeeklyReminder and lastInstall come from the phone (see v1-backups.spec.ts)
		const compared = V1_SETTINGS_KEYS.filter(key => key !== 'lastWeeklyReminder' && key !== VERSION_KEY);
		check('V2 vs V1: settings', diff(pick(e1.settings, compared), pick(e2.settings, compared)));
		// Both versions: only the days of the backup
		check('days of the backup', diffDocs('days', RENAMED.backup.days, e2.days));
		// The V1 keeps the symptoms of the phone (with their name) and adds the others: SYMPTOMS_AFTER of them
		expect.soft(e1.symptoms.length).toBe(SYMPTOMS_AFTER);
		expect.soft(e1.symptoms.find(s => s.key === 'migraine').label).toBe('Migraine');
		// The V2: the symptoms of the backup, as they are in it (the name changed in the backup included)
		check('V2: symptoms of the backup', diffDocs('symptoms', RENAMED.backup.symptoms, e2.symptoms));
		expect.soft(ids(e2.symptoms)).toEqual(ids(RENAMED.backup.symptoms));
		expect.soft(e2.symptoms.find(s => s.key === 'migraine').label).toBe('Migraine (renommée dans la sauvegarde)');
	});

	// The backup has no types and no custom entry: no type of the phone is kept (see v2-backups.spec.ts for a backup
	// of the V2 saved again by the V1, whose entries keep the types of the phone)
	test('a V2 phone with custom types: a V1 backup replaces them, as it replaces the days', async ({ phone }) => {
		const run = async (p: Phone) => {
			await p.firstLaunch('fr');
			await p.importBackup(RICH_V2.name, RICH_V2.text, expectedCounts(RICH_V2));
			if (p.version === 'v2') {
				await p.waitForStableData(d => d.customTypes.length === CUSTOM_TYPES.length);
			}
			const symptoms = symptomsAfter(p, RICH_V2.backup.symptoms, V037.backup.symptoms);
			await p.importBackup(V037.name, V037.text, { days: V037.backup.days.length, symptoms, language: 'fr' });
			return { exported: (await p.exportBackup()).json, dump: await p.dump() };
		};
		const [r1, r2] = await Promise.all([run(await phone('phone-v1', 'v1')), run(await phone('phone-v2', 'v2'))]);
		check('V2 vs V1: days', diffDocs('days', r1.exported.days, r2.exported.days));
		check('V2: symptoms of the backup', diffDocs('symptoms', V037.backup.symptoms, r2.exported.symptoms));
		check('days of the backup', diffDocs('days', V037.backup.days, r2.exported.days));
		expect.soft(r2.exported.customTypes).toEqual([]);
		expect.soft(r2.dump.customTypes).toEqual([]);
	});

	test('a cancelled or refused import changes nothing', async ({ phone }) => {
		const run = async (p: Phone) => {
			await p.firstLaunch('fr');
			await p.importBackup(EDGE_V1.name, EDGE_V1.text, expectedCounts(EDGE_V1));
			const before = await p.dump();
			expect(await p.selectBackup(V037.name, V037.text)).toEqual({ accepted: true });
			await p.cancelImport();
			expect((await p.selectBackup('broken.json', '{"days": [')).accepted).toBe(false);
			await p.page.waitForTimeout(1500);
			const after = await p.dump();
			// Same documents, same revisions
			check(`${p.version}: days`, diffDocs('days', before.days, after.days));
			check(`${p.version}: symptoms`, diffDocs('symptoms', before.symptoms, after.symptoms));
			check(`${p.version}: settings`, diffDocs('settings', before.settings, after.settings));
		};
		await Promise.all([run(await phone('phone-v1', 'v1')), run(await phone('phone-v2', 'v2'))]);
	});
});

test.describe('Advanced settings', () => {

	// The manual save (JSON to copy) and the forced import (without checking the file) of the advanced settings
	test('the manual save gives the saved file, the forced import imports it as in the V1', async ({ phone }) => {
		const run = async (p: Phone) => {
			await p.firstLaunch('fr');
			await p.importBackup(EDGE_V1.name, EDGE_V1.text, expectedCounts(EDGE_V1));
			const [settings] = (await p.dump(['settings'])).settings;
			await p.writeDocs('settings', [{ ...settings, showAdvancedSettings: true }]);
			await p.restart();
			const saved = await p.exportBackup();

			// Manual save: the same backup as the file. The V2 folds it under its row.
			const manualSave = p.page.locator('.manual-save-toggle');
			if (await manualSave.count() > 0) {
				await manualSave.dispatchEvent('click');
			}
			await p.page.locator('button[transloco="SETTINGS_MANUAL_SAVE_BUTTON"]').dispatchEvent('click');
			const textarea = p.page.locator('textarea[cdkAutosizeMinRows]');
			await expect(textarea).not.toHaveValue('');
			const manual = JSON.parse(await textarea.inputValue());
			check(`${p.version}: manual save vs saved file`, diff(saved.json, manual));

			// Forced import of the 0.3.7 backup
			await p.page.locator('#file-force-import').setInputFiles({ name: V037.name, mimeType: 'application/json', buffer: Buffer.from(V037.text) });
			const symptoms = symptomsAfter(p, EDGE_V1.backup.symptoms, V037.backup.symptoms);
			await p.confirmImport({ days: V037.backup.days.length, symptoms, language: 'fr' });
			return (await p.exportBackup()).json;
		};
		const [e1, e2] = await Promise.all([run(await phone('phone-v1', 'v1')), run(await phone('phone-v2', 'v2'))]);
		check('forced import, V2 vs V1: days', diffDocs('days', e1.days, e2.days));
		check('forced import, V2: symptoms of the backup', diffDocs('symptoms', V037.backup.symptoms, e2.symptoms));
		check('forced import: days of the backup', diffDocs('days', V037.backup.days, e2.days));
	});
});
