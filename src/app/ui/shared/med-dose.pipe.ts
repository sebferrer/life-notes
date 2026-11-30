import { Pipe, PipeTransform } from '@angular/core';
import { medDoseLabel } from 'src/app/models/med.model';

// Dose of a medication: "500 mg", the text typed ("10ml"), nothing without dose (see medDoseLabel)
@Pipe({ name: 'medDose' })
export class MedDosePipe implements PipeTransform {
	public transform(quantity: any, unitSeparator: string = ' '): string {
		return medDoseLabel(quantity, unitSeparator);
	}
}
