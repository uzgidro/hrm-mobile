import { tabWidths, fitLabelFontSize, longestWord, tabLabelSize } from '@/utils/fitLabel';

describe('fitLabel — uzun ruscha yorliqlar so‘z o‘rtasidan bo‘linmasin', () => {
  it('eng uzun so‘z', () => {
    expect(longestWord('Интерактивные услуги')).toBe(13);
    expect(longestWord('Zoom-совещания')).toBe(9);
    expect(longestWord('KPI')).toBe(3);
    expect(longestWord('')).toBe(0);
  });

  it('qisqa yorliq — asosiy o‘lcham saqlanadi', () => {
    expect(fitLabelFontSize('Главная', 78, { base: 11, min: 8.5 })).toBe(11);
    expect(fitLabelFontSize('Davomat', 78, { base: 11, min: 8.5 })).toBe(11);
  });

  it('«Посещаемость» 390 px dagi 5 tabli bar slotiga (78 px) sig‘adi', () => {
    const size = fitLabelFontSize('Посещаемость', 78, { base: 11, min: 8.5 });
    expect(size).toBeLessThan(11);
    expect(12 * 0.7 * size).toBeLessThanOrEqual(78);
  });

  it('modul plitkasi: «Интерактивные» va «Техподдержка» so‘zi butun qatorga sig‘adi', () => {
    for (const label of ['Интерактивные услуги', 'Техподдержка']) {
      const size = fitLabelFontSize(label, 92, { base: 13, min: 9 });
      expect(longestWord(label) * 0.7 * size).toBeLessThanOrEqual(92);
    }
  });

  it('pastki chegara va o‘lchanmagan kenglik', () => {
    expect(fitLabelFontSize('Очень-оченьдлинноеслово', 40, { base: 11, min: 8.5 })).toBe(8.5);
    expect(fitLabelFontSize('Посещаемость', 0, { base: 11, min: 8.5 })).toBe(11);
  });
});

describe('tabWidths', () => {
  it('keeps the tabs equal while the labels fit', () => {
    expect(tabWidths(['Asosiy', 'Davomat', 'Profil'], 300, 11)).toEqual([100, 100, 100]);
  });

  it('gives a long word its room and keeps the total', () => {
    const w = tabWidths(['Главная', 'Посещаемость', 'Документы', 'Модули', 'Профиль'], 320, 11);
    expect(w[1]).toBeGreaterThan(80);
    expect(Math.min(...w)).toBeGreaterThanOrEqual(44);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(320);
  });

  it('falls back to equal tabs when nothing can fit', () => {
    expect(tabWidths(['Посещаемость', 'Посещаемость'], 100, 11)).toEqual([50, 50]);
  });
});

describe('tabLabelSize', () => {
  const ru = ['Главная', 'Посещаемость', 'Документы', 'Модули', 'Профиль'];
  it('gives all labels one size that fits the bar, even at the largest text', () => {
    const size = tabLabelSize(ru, 320, 13.2);
    expect(size).toBeGreaterThanOrEqual(11);
    expect(tabWidths(ru, 320, size).every((w, i) => w >= ru[i].length * size * 0.66)).toBe(true);
  });
  it('keeps room beside the outer labels, where the end of the bar and the snow cut in', () => {
    const size = tabLabelSize(ru, 350 - 13 * 4, 11);
    const w = tabWidths(ru, 350, size, 13);
    expect(w[0]).toBeGreaterThanOrEqual(ru[0].length * size * 0.66 + 26);
    expect(w[w.length - 1]).toBeGreaterThanOrEqual(ru[ru.length - 1].length * size * 0.66 + 26);
    expect(w.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(350.01);
  });
  it('keeps the wished size when there is room or no width yet', () => {
    expect(tabLabelSize(ru, 440, 11)).toBe(11);
    expect(tabLabelSize(ru, 0, 11)).toBe(11);
  });
});
