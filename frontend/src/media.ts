export type Picture = {
  id: string;
  name: string;
  origin: 'upload' | 'generated' | 'edited' | 'assistant';
  width: number;
  height: number;
  shared: boolean;
};

export const origins = {
  upload: 'Z urządzenia',
  generated: 'Utworzony przez AI',
  edited: 'Twoja kopia',
  assistant: 'Kopia od asystenta',
};
export const frames = [
  ['Oryginalny', 0],
  ['16:9', 16 / 9],
  ['4:3', 4 / 3],
  ['1:1', 1],
  ['4:5', 0.8],
  ['9:16', 9 / 16],
] as const;
export const adjustments = [
  ['brightness', 'Jasność'],
  ['contrast', 'Kontrast'],
  ['saturation', 'Nasycenie'],
] as const;

export class PhotoEdit {
  ratio = 0;
  zoom = 100;
  horizontal = 50;
  vertical = 50;
  brightness = 0;
  contrast = 0;
  saturation = 0;
  format: string;
  width: number | null = null;
  quality = 90;
  constructor(readonly source: Picture) {
    this.format = source.id.endsWith('.jpg') ? 'jpg' : 'png';
  }
  get aspect() {
    return this.ratio || this.source.width / this.source.height;
  }
  get crop() {
    const scale = (this.aspect * this.source.height) / this.source.width;
    const w = (Math.min(scale, 1) * 10000) / this.zoom;
    const h = (Math.min(1 / scale, 1) * 10000) / this.zoom;
    return { x: ((100 - w) * this.horizontal) / 100, y: ((100 - h) * this.vertical) / 100, w, h };
  }
  get croppedWidth() {
    return Math.max(1, Math.round((this.source.width * this.crop.w) / 100));
  }
  get preview() {
    const { x, y, w, h } = this.crop;
    return {
      width: 10000 / w + '%',
      left: (-x * 100) / w + '%',
      top: (-y * 100) / h + '%',
      filter:
        'saturate(' +
        (100 + this.saturation) +
        '%) brightness(' +
        (100 + this.brightness) +
        '%) contrast(' +
        (100 + this.contrast) +
        '%)',
    };
  }
  get options() {
    const { format, quality, width, brightness, contrast, saturation } = this;
    return { ...this.crop, format, quality, width, brightness, contrast, saturation };
  }
}
