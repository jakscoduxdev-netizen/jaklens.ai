import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'fileSize',
  standalone: true
})
export class FileSizePipe implements PipeTransform {
  transform(bytes: number, decimalPoints: number = 1): string {
    if (bytes === 0) return '0 Bytes';
    if (isNaN(bytes) || bytes < 0) return '-';

    const k = 1024;
    const dm = decimalPoints < 0 ? 0 : decimalPoints;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }
}
