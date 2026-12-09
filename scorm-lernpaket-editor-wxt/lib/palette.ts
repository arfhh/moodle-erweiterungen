// 24 Standardfarben (Werte im hellen Thema; im dunklen Thema spiegelt folien.css dunkel <-> hell).
export const GRAU = [
  ['tf-g1', '#000000', 'Schwarz'], ['tf-g2', '#404040', 'Dunkelgrau'], ['tf-g3', '#737373', 'Grau'],
  ['tf-g4', '#A6A6A6', 'Hellgrau'], ['tf-g5', '#D9D9D9', 'Sehr hellgrau'], ['tf-g6', '#FFFFFF', 'Weiß'],
];
const F: [string, string, string[]][] = [
  ['rot', 'Rot', ['#9B1C1C', '#D32F2F', '#EF9A9A']], ['orange', 'Orange', ['#B45309', '#F57C00', '#FFCC80']],
  ['gelb', 'Gelb', ['#A16207', '#FBC02D', '#FFF59D']], ['gruen', 'Grün', ['#1B5E20', '#388E3C', '#A5D6A7']],
  ['blau', 'Blau', ['#0D47A1', '#1976D2', '#90CAF9']], ['lila', 'Lila', ['#4A148C', '#7B1FA2', '#CE93D8']],
];
const STUFE = ['dunkel', 'mittel', 'hell'];
export const FARBEN = F.map(([k, n, w]) => w.map((hex, i) => [`tf-${k}-${i + 1}`, hex, `${n} ${STUFE[i]}`]));
