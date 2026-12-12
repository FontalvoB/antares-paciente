import { EXERCISE_GUIDE } from "../exercise/exercise-catalog";
import { exerciseDemo } from "../exercise/exercise-media";
import { FOODS } from "../nutrition/meal-catalog";
import { foodArt } from "../nutrition/food-art";

const normalize = (text: string) => text.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const illustrations = [
  ...Object.entries(EXERCISE_GUIDE).map(([code, guide]) => ({
    labels: [guide.es.name, guide.en.name], src: exerciseDemo(code)?.a,
  })),
  ...Object.entries(FOODS).map(([code, [es, en]]) => ({ labels: [es, en], src: foodArt(code) })),
].flatMap(({ labels, src }) => labels.map(label => ({ label, src, key: normalize(label) })))
  .filter(item => item.src && item.key.length > 2).sort((a, b) => b.key.length - a.key.length);

// Illustrate only named items, never derive portions or instructions from the local catalog.
export function mentionedItems(text: string) {
  const words = " " + normalize(text) + " ";
  const selected = new Map<string, string>();
  for (const { key, label, src } of illustrations) {
    if (src && words.includes(" " + key + " ") && !selected.has(src)) selected.set(src, label);
    if (selected.size === 3) break;
  }
  return [...selected];
}
