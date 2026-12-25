import { describe, expect, it, vi } from 'vitest';
import { cleanUrl } from '../utils/apiUrl';
import { drawFaceBoxes, placeLabel } from '../utils/faceBoxes';

const AREA = { w: 640, h: 360 };
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe('Where a name goes', () => {
    it('is above the face when there is room', () => {
        expect(placeLabel({ x: 100, y: 100, w: 50, h: 50 }, 80, AREA, [])).toEqual({ x: 100, y: 74, w: 80, h: 22 });
    });

    it('stays inside the picture at the right edge and at the top', () => {
        const label = placeLabel({ x: 620, y: 2, w: 20, h: 40 }, 80, AREA, []);
        expect(label.x).toBe(560);
        expect(label.y).toBeGreaterThanOrEqual(0);
    });

    it('does not cover the names of students who sit close together', () => {
        const placed = [];
        for (const x of [100, 130, 160, 190]) {
            const label = placeLabel({ x, y: 150, w: 25, h: 30 }, 120, AREA, placed);
            expect(placed.some((other) => overlap(other, label))).toBe(false);
            placed.push(label);
        }
    });
});

describe('Drawing', () => {
    const fakeCanvas = () => {
        const ctx = {
            ...Object.fromEntries(
                ['setTransform', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fillRect', 'fillText', 'clearRect'].map(
                    (name) => [name, vi.fn()],
                ),
            ),
            measureText: (text) => ({ width: text.length * 7 }),
        };
        return { canvas: { width: 10, height: 10, getContext: () => ctx }, ctx };
    };
    const face = { bbox: [100, 100, 50, 50], status: 'Identified', name: 'Asha', roll_number: 'CS1' };

    it('puts the box on the face of a photo that has empty bars beside it', () => {
        const { canvas, ctx } = fakeCanvas();
        // 400x400 shown whole in 640x360: scale 0.9 and a bar of 140 on both sides
        const photo = { naturalWidth: 400, naturalHeight: 400, clientWidth: 640, clientHeight: 360 };
        drawFaceBoxes(canvas, photo, [face], true);
        expect(ctx.lineTo.mock.calls[0]).toEqual([230, 90]);
        expect(ctx.fillText.mock.calls[0][0]).toBe('Asha (CS1)');
    });

    it('on a phone, five students side by side keep their names apart and their faces free', () => {
        const { canvas, ctx } = fakeCanvas();
        ctx.measureText = (text) => ({ width: text.length * 6 });
        const names = ['Karthik Selvam', 'Amara Okafor', 'Rohan Malhotra', 'David Leota', 'Priya Reddy'];
        // The places of the faces in the demo's sample photo, on a screen 390 wide
        const boxes = [55, 103, 151, 201, 255].map((x, i) => [x, [57, 62, 53, 52, 67][i], 20, 27]);
        const faces = names.map((name, i) => ({ ...face, name, bbox: boxes[i] }));
        const photo = { naturalWidth: 324, naturalHeight: 182, clientWidth: 324, clientHeight: 182 };
        drawFaceBoxes(canvas, photo, faces, true);

        expect(ctx.fillText.mock.calls.map(([text]) => text)).toEqual(names); // without roll numbers
        const labels = ctx.fillRect.mock.calls.map(([x, y, w, h]) => ({ x, y, w, h }));
        labels.forEach((label, i) => {
            expect(labels.slice(i + 1).some((other) => overlap(label, other))).toBe(false);
            expect(boxes.some(([x, y, w, h]) => overlap(label, { x, y, w, h }))).toBe(false);
        });
    });

    it('uses more pixels on a sharp screen', () => {
        vi.stubGlobal('devicePixelRatio', 2);
        const { canvas, ctx } = fakeCanvas();
        drawFaceBoxes(canvas, { videoWidth: 640, videoHeight: 360, clientWidth: 640, clientHeight: 360 }, [], false);
        vi.unstubAllGlobals();
        expect([canvas.width, canvas.height]).toEqual([1280, 720]);
        expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    });

    it('wipes the old boxes when the camera is off', () => {
        const { canvas, ctx } = fakeCanvas();
        drawFaceBoxes(canvas, undefined, [face], false);
        expect(ctx.clearRect).toHaveBeenCalled();
        expect(ctx.fillText).not.toHaveBeenCalled();
    });
});

it('the address of the API never ends with a slash', () => {
    expect(cleanUrl('https://api.example.com//')).toBe('https://api.example.com');
    expect(cleanUrl(undefined)).toBe('http://localhost:8000');
});
