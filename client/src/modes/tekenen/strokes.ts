// De tekening is een lijst lijnen op een vast vel; zo blijft ongedaan maken en herladen simpel.
export const SHEET = { width: 600, height: 800, paper: '#fdf6e9' };
export type Stroke = { color: string; width: number; points: [number, number][] } | { clear: true };

export function paint(context: CanvasRenderingContext2D, strokes: Stroke[]) {
  const blank = () => { context.fillStyle = SHEET.paper; context.fillRect(0, 0, SHEET.width, SHEET.height); };
  blank();
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of strokes) {
    if ('clear' in stroke) { blank(); continue; }
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.beginPath();
    context.moveTo(...stroke.points[0]);
    for (const point of stroke.points.length > 1 ? stroke.points.slice(1) : stroke.points) context.lineTo(...point);
    context.stroke();
  }
}
